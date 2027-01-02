import { expect, openIncluded, test, type Page } from './test'

const popup = (page: Page) => page.getByTestId('chord-popup')
const player = (page: Page) => page.locator('.player')
const chord = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first()

async function open(page: Page, id = 'tiny-sun', view = 'Sheet') {
  await page.clock.install({ time: 0 })
  await page.goto(`/#/song/${id}`)
  await expect(page.getByRole('button', { name: 'Play Now', exact: true })).toBeVisible()
  // With keys, as a mouse would stay behind and rest on a chord.
  await page.getByRole('radio', { name: view }).press('Space')
  await page.clock.pauseAt(10_000)
  await page.getByRole('button', { name: 'Play Now', exact: true }).press('Enter')
  await expect(player(page)).toBeVisible()
  // Past the count-in, with the controls faded.
  await page.clock.runFor(50)
  await page.clock.fastForward(5_000)
  await page.clock.runFor(50)
  await expect(player(page)).toHaveAttribute('data-status', 'playing')
}

/** How far the pop-up reaches over the current line, and off the screen. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const p = document.querySelector('[data-testid=chord-popup]')!.getBoundingClientRect()
    const line = document.querySelector('[data-current]')!.getBoundingClientRect()
    const header = document.querySelector('.player-header')!.getBoundingClientRect()
    return {
      overLine: Math.min(p.bottom, line.bottom) - Math.max(p.top, line.top) > 1,
      offScreen: p.left < 0 || p.right > innerWidth || p.bottom > innerHeight || p.top < header.bottom - 1,
    }
  })

test.describe('touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'needs a touch screen')

  test('a tap opens, and tapping again or elsewhere closes without pausing', async ({ page }) => {
    await open(page)
    await chord(page, 'GM7').tap()
    await expect(popup(page)).toContainText('GM7')
    await expect(popup(page).getByRole('img')).toHaveAccessibleName(
      'low E fret 3, finger 3. A fret 2, finger 1. D open. G open. B open. high e fret 2, finger 2',
    )
    await chord(page, 'GM7').tap()
    await expect(popup(page)).toBeHidden()

    await chord(page, 'D').tap()
    await expect(popup(page)).toBeVisible()
    await page.touchscreen.tap(page.viewportSize()!.width - 5, 400)
    await expect(popup(page)).toBeHidden()
    await page.clock.runFor(50)
    await expect(player(page)).toHaveAttribute('data-status', 'playing')

    // With nothing open, the same tap pauses.
    await page.touchscreen.tap(page.viewportSize()!.width - 5, 400)
    await page.clock.runFor(50)
    await expect(player(page)).toHaveAttribute('data-status', 'paused')
  })

  test('closes by itself when the song moves past its line', async ({ page }) => {
    await open(page)
    await chord(page, 'GM7').tap()
    await expect(popup(page)).toBeVisible()
    await page.clock.fastForward(10_000)
    await page.clock.runFor(50)
    await expect(popup(page)).toBeHidden()
    await expect(player(page)).toHaveAttribute('data-status', 'playing')
  })

  for (const [name, width, height] of [
    ['small phone', 320, 568],
    ['phone', 390, 664],
    ['phone on its side', 750, 342],
  ] as const) {
    test(`never covers the current line on a ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await open(page, undefined, 'Campfire')
      for (const view of ['campfire', 'sheet']) {
        const chords = page.locator('[data-chord]:visible')
        for (let i = 0; i < Math.min(await chords.count(), 6); i++) {
          await chords.nth(i).tap()
          await expect(popup(page)).toBeVisible()
          expect(await problems(page), `${view}, chord ${i}`).toEqual({ overLine: false, offScreen: false })
          // Tap the same spot again. On a tiny screen the pop-up may be there.
          const box = (await chords.nth(i).boundingBox())!
          await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
          await expect(popup(page)).toBeHidden()
        }
        await expect(player(page)).toHaveAttribute('data-status', 'playing')
        if (view === 'campfire') {
          await page.keyboard.press('PageDown')
          await page.clock.runFor(50)
          await page.getByRole('button', { name: 'Sheet View' }).tap()
          await page.keyboard.press('PageDown')
          await page.clock.runFor(4_100)
        }
      }
    })
  }
})

test.describe('mouse and keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'needs a mouse')

  test('hovering opens, leaving closes, and a click does not pause', async ({ page }) => {
    await open(page)
    await chord(page, 'GM7').hover()
    await expect(popup(page)).toContainText('GM7')
    expect(await problems(page)).toEqual({ overLine: false, offScreen: false })
    await chord(page, 'GM7').click()
    await expect(popup(page)).toBeVisible()
    await page.mouse.move(5, 5)
    await expect(popup(page)).toBeHidden()
    await page.clock.runFor(50)
    await expect(player(page)).toHaveAttribute('data-status', 'playing')
  })

  test('focus opens and Escape closes', async ({ page }) => {
    await open(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('switch', { name: 'Highlights' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(popup(page)).toContainText('G')
    await page.keyboard.press('Tab')
    await expect(popup(page)).toContainText('GM7')
    await page.keyboard.press('Escape')
    await expect(popup(page)).toBeHidden()
    await page.clock.runFor(50)
    await expect(player(page)).toHaveAttribute('data-status', 'playing')
  })
})

test('Song ready shows the details, and only who added a song can change its key and tempo', async ({ page }) => {
  await page.goto('/')
  await openIncluded(page, 'Amazing Grace')
  await expect(page.locator('main dt')).toHaveText(['Originally played by', 'Composed by', 'Key', 'Capo', 'Tempo', 'Tuning'])
  await expect(page.getByRole('radiogroup', { name: 'View mode' })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Pause when I stop' })).toBeVisible()
  await expect(page.getByText('80 BPM')).toBeVisible()
  await page.getByRole('radio', { name: 'Sheet' }).check()
  await expect(page.getByRole('link', { name: /Edit/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Edit/ })).toHaveCount(0)
  // Not by its old address, nor when it was changed before.
  await page.goto('/#/adjust/amazing-grace')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const request = indexedDB.open('chordingly')
        request.onsuccess = () => {
          const change = request.result.transaction('settings', 'readwrite')
          change.objectStore('settings').put('Bb', 'key:amazing-grace')
          change.objectStore('settings').put(82, 'tempo:amazing-grace')
          change.oncomplete = () => done()
        }
      }),
  )
  await page.goto('/#/song/amazing-grace')
  await expect(page.locator('.tiles dd').first()).toHaveText('G')
  await expect(page.getByText('80 BPM')).toBeVisible()
})
