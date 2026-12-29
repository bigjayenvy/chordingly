import { expect, test, type Page } from '@playwright/test'
import { saved } from './saved'

const FIRST = 'Sparks are climbing to the sky'
const SECOND = 'Every coal a tiny sun'

// What the line says, without the chords stacked above it.
const lyric = (page: Page, id = 'line-now') =>
  page.getByTestId(id).evaluate((el) =>
    [...el.querySelectorAll('.word')]
      .map((w) => [...w.querySelectorAll('.segment-text')].map((s) => s.textContent).join(''))
      .join(' '),
  )
const status = (page: Page) => page.locator('.player')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

// The end of the line, clear of its chords.
const afterWords = (box: { width: number } | null) => ({ x: box!.width - 5, y: 5 })

/** Opens a song with the clock stopped, so the test decides when time passes. */
async function open(page: Page, id = 'tiny-sun') {
  await page.clock.install({ time: 0 })
  await page.goto(`/#/song/${id}`)
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await page.clock.pauseAt(10_000)
  await button(page, 'Play').click()
  await expect(status(page)).toBeVisible()
  await page.clock.runFor(50)
}
async function pass(page: Page, ms: number) {
  await page.clock.fastForward(ms)
  await page.clock.runFor(50)
}

test('opens Campfire View on a phone and Sheet View on a big screen', async ({ page, isMobile }) => {
  await open(page)
  await expect(page.locator(isMobile ? '.campfire' : '.sheet-view')).toBeVisible()
  // The choice is remembered.
  await page.keyboard.press('Space')
  await page.clock.runFor(50)
  await button(page, isMobile ? 'Sheet View' : 'Campfire View').click()
  // Saving takes a moment, and a reload would cut it off.
  await expect.poll(() => saved(page, 'view')).toBe(isMobile ? 'sheet' : 'campfire')
  await page.reload()
  await page.clock.runFor(50)
  await expect(page.locator(isMobile ? '.sheet-view' : '.campfire')).toBeVisible()
  // A reload waits for the player.
  await expect(status(page)).toHaveAttribute('data-status', 'ready')
})

test('counts in, plays, and changes line on time', async ({ page }) => {
  await open(page)
  await expect(status(page)).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Verse 1')
  // At 92 BPM the count-in takes 2.6 seconds and each line 10.4.
  await pass(page, 2_600)
  await expect(status(page)).toHaveAttribute('data-status', 'playing')
  await pass(page, 10_200)
  expect(await lyric(page)).toBe(FIRST)
  await pass(page, 200)
  expect(await lyric(page)).toBe(SECOND)
  await pass(page, 90_000)
  await expect(status(page)).toHaveAttribute('data-status', 'ended')
  await expect(button(page, 'Play again')).toBeVisible()
})

test('a big countdown runs on the beat, also on resume', async ({ page }) => {
  await open(page)
  const countdown = page.getByTestId('countdown')
  // Tiny Sun is at 92 BPM, so a beat is 652 ms.
  for (const number of ['4', '3', '2', '1']) {
    await expect(countdown).toHaveText(number)
    await page.clock.runFor(652)
  }
  await page.clock.runFor(50)
  await expect(countdown).toHaveCount(0)
  await expect(status(page)).toHaveAttribute('data-status', 'playing')

  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(countdown).toHaveText('4')
  // A tap goes through it, and pauses.
  await page.locator('.player-header').click()
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  await expect(countdown).toHaveCount(0)
})

test('fades the controls after 3 seconds and brings them back with a tap that pauses', async ({ page }) => {
  await open(page)
  const controls = page.getByTestId('controls')
  await pass(page, 2_800)
  await expect(controls).not.toHaveAttribute('inert')
  await pass(page, 200)
  await expect(controls).toHaveAttribute('inert')
  await expect(controls).toHaveCSS('opacity', '0')
  // Section and beat stay.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('.beat.on')).toHaveCount(1)

  // Tap where the hidden buttons are. It must pause, not press one.
  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height - 40)
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paused at Verse 1')
  await expect(page.getByText('Ready when you are.')).toBeVisible()
  await expect(controls).not.toHaveAttribute('inert')
})

test('tapping a line moves there only while paused', async ({ page, isMobile }) => {
  await open(page)
  const next = isMobile ? page.getByTestId('line-next') : page.locator('.sheet-line').nth(1)
  await next.click({ position: afterWords(await next.boundingBox()) })
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  expect(await lyric(page)).toBe(FIRST)
  await next.click({ position: afterWords(await next.boundingBox()) })
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  expect(await lyric(page)).toBe(SECOND)
})

test('jumps to a section, and Resume counts in', async ({ page }) => {
  await open(page)
  await page.keyboard.press('PageDown') // A page-turn pedal.
  await page.clock.runFor(50)
  await button(page, 'Chorus').click()
  await page.clock.runFor(50)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paused at Chorus')
  expect(await lyric(page)).toBe('Sing it low, sing it high')
  await button(page, 'Resume').click()
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'count-in')
})

test('remembers a new speed for that song only', async ({ page }) => {
  await open(page)
  await button(page, 'Slower').click()
  await button(page, 'Slower').click()
  await page.clock.runFor(50)
  await expect(page.getByText('88 BPM')).toBeVisible()
  await page.reload()
  await page.clock.runFor(50)
  await expect(page.getByText('88 BPM')).toBeVisible()
  await page.goto('/#/play/amazing-grace')
  await page.clock.runFor(50)
  await expect(page.getByText('80 BPM')).toBeVisible()
})

test('Stop and the back button both lead back to the song, then Home', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Amazing Grace' }).click()
  await button(page, 'Play').click()
  await expect(status(page)).toHaveAttribute('data-status', 'count-in')
  await page.keyboard.press('PageDown')
  await button(page, 'Stop').click()
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeVisible()
  await button(page, 'Play').click()
  await expect(status(page)).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Ready to play' })).toBeVisible()
})

for (const [name, width, height] of [
  ['small phone', 320, 568],
  ['phone', 390, 664],
  ['phone on its side', 750, 342],
] as const) {
  test(`Campfire View fits every line on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page, 'amazing-grace')
    await expect(page.locator('.campfire')).toBeVisible()
    const line = 12 * (60_000 / 80)
    await pass(page, 3 * (60_000 / 80))
    for (let i = 0; i < 12; i++) {
      const box = await page.evaluate(() => {
        const now = document.querySelector('[data-testid=line-now]')!
        const next = document.querySelector('[data-testid=line-next]')
        const controls = document.querySelector('[data-testid=controls]')!.getBoundingClientRect()
        return {
          tooWide: now.scrollWidth - now.clientWidth,
          covered: now.getBoundingClientRect().bottom - controls.top,
          nextBelow: next ? next.getBoundingClientRect().bottom - innerHeight : 0,
          size: parseFloat(getComputedStyle(now).fontSize),
        }
      })
      expect(box.tooWide).toBeLessThanOrEqual(0)
      expect(box.covered).toBeLessThanOrEqual(1)
      expect(box.nextBelow).toBeLessThanOrEqual(0)
      expect(box.size).toBeGreaterThanOrEqual(32)
      await pass(page, line)
    }
  })
}

test('Sheet View keeps the current line in the upper half', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 800, height: 500 })
  await open(page, 'amazing-grace')
  await expect(page.locator('.sheet-view')).toBeVisible()
  await pass(page, 3 * (60_000 / 80))
  for (let i = 0; i < 12; i++) {
    const box = (await page.getByTestId('line-now').boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(250)
    await pass(page, 12 * (60_000 / 80))
  }
})

test('a chord in the middle of a word leaves no gap in it', async ({ page }) => {
  await open(page, 'amazing-grace')
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  for (const view of ['.campfire', '.sheet-view']) {
    if (!(await page.locator(view).isVisible())) {
      await button(page, view === '.campfire' ? 'Campfire View' : 'Sheet View').click()
      await page.clock.runFor(50)
    }
    // "A" and "mazing", with G above the second part.
    const gap = await page.getByTestId('line-now').evaluate((el) => {
      const [a, mazing] = el.querySelectorAll('.word:first-child .segment-text')
      const text = document.createRange()
      text.selectNodeContents(a!)
      return mazing!.getBoundingClientRect().left - text.getBoundingClientRect().right
    })
    expect(gap).toBeLessThan(1)
  }
})
