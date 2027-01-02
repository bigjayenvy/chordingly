import { expect, openIncluded, test, type Page } from './test'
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
async function open(page: Page, id = 'tiny-sun', view = 'Sheet') {
  await page.clock.install({ time: 0 })
  await page.goto(`/#/song/${id}`)
  await expect(page.getByRole('button', { name: 'Play Now', exact: true })).toBeVisible()
  await page.getByRole('radio', { name: view }).check()
  await page.clock.pauseAt(10_000)
  await button(page, 'Play Now').click()
  await expect(status(page)).toBeVisible()
  await page.clock.runFor(50)
}
async function pass(page: Page, ms: number) {
  await page.clock.fastForward(ms)
  await page.clock.runFor(50)
}

test('opens Sheet View on every device, until the player chooses', async ({ page }) => {
  await open(page)
  await expect(page.locator('.sheet-view')).toBeVisible()
  await page.keyboard.press('Space')
  await page.clock.runFor(50)
  await button(page, 'Campfire View').click()
  // Saving takes a moment, and a reload would cut it off.
  await expect.poll(() => saved(page, 'view')).toBe('campfire')
  await page.reload()
  await page.clock.runFor(50)
  await expect(page.locator('.campfire')).toBeVisible()
  // A reload waits for the player.
  await expect(status(page)).toHaveAttribute('data-status', 'ready')
})

test('counts in, plays, and changes line on time', async ({ page }) => {
  await open(page)
  await expect(status(page)).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('section')).toHaveText('Verse 1')
  // The count-in takes four seconds, and at 92 BPM each line 10.4.
  await pass(page, 4_000)
  await expect(status(page)).toHaveAttribute('data-status', 'playing')
  await pass(page, 10_200)
  expect(await lyric(page)).toBe(FIRST)
  await pass(page, 200)
  expect(await lyric(page)).toBe(SECOND)
  await pass(page, 90_000)
  await expect(status(page)).toHaveAttribute('data-status', 'ended')
  await expect(button(page, 'Play again')).toBeVisible()
})

test('a big countdown runs a second a number, also on resume', async ({ page }) => {
  await open(page)
  const countdown = page.getByTestId('countdown')
  for (const number of ['4', '3', '2', '1']) {
    await expect(countdown).toHaveText(number)
    await page.clock.runFor(1_000)
  }
  await page.clock.runFor(50)
  await expect(countdown).toHaveCount(0)
  await expect(status(page)).toHaveAttribute('data-status', 'playing')

  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(countdown).toHaveText('4')
  // A tap pauses.
  await page.locator('.countdown').click()
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  await expect(countdown).toHaveCount(0)
})

test('the countdown shows the first line to play', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('first-line')).toContainText('GM7')
  await expect(page.getByTestId('first-line')).toContainText('climbing')
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await button(page, 'Chorus').click()
  await button(page, 'Resume').click()
  await page.clock.runFor(50)
  await expect(page.getByTestId('first-line')).toContainText('Sing')
})

test('shows the song details while playing', async ({ page }) => {
  await open(page, 'amazing-grace')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Amazing Grace')
  await expect(page.locator('.player-details')).toHaveText('Traditional Key: G 80 BPM')
})

test('one box stays around the whole line until the next one', async ({ page }) => {
  await open(page)
  const box = page.locator('.line-box:visible')
  // Only the bar at its bottom moves.
  const words = () => box.evaluate((el) => [...el.querySelectorAll('.word')].map((word) => word.outerHTML).join())
  await expect(page.getByTestId('first-line')).toHaveClass(/line-box/)
  await pass(page, 4_000)
  for (const sung of [FIRST, SECOND]) {
    await expect(box).toHaveCount(1)
    expect(await lyric(page)).toBe(sung)
    // Halfway through a 10.4 second line nothing in it has changed.
    const before = await words()
    await pass(page, 5_200)
    expect(await words()).toBe(before)
    await pass(page, 5_250)
  }
})

test('the box around the line can be turned off, before and while playing', async ({ page }) => {
  const box = (id = 'line-now') => page.getByTestId(id).evaluate((el) => {
    const { borderTopColor, backgroundColor } = getComputedStyle(el)
    return [borderTopColor, backgroundColor].every((c) => c === 'rgba(0, 0, 0, 0)') ? 'off' : 'on'
  })
  await page.clock.install({ time: 0 })
  await page.goto('/#/song/amazing-grace')
  const before = page.getByRole('switch', { name: 'Highlights on play' })
  await expect(before).toBeChecked()
  await before.click()
  await page.clock.pauseAt(10_000)
  await button(page, 'Play Now').click()
  await expect(status(page)).toBeVisible()
  await page.clock.runFor(50)
  await expect(page.getByTestId('first-line')).toBeVisible()
  expect(await box('first-line')).toBe('off')
  await pass(page, 4_000)
  expect(await box()).toBe('off')
  const place = await page.getByTestId('line-now').boundingBox()
  // On again while it plays. Nothing moves, and the time left goes back to the line.
  const highlights = page.getByRole('switch', { name: 'Highlights' })
  const timer = page.getByTestId('line-timer')
  await expect(page.locator('.player-header').getByTestId('line-timer')).toBeVisible()
  await expect(highlights).not.toBeChecked()
  await highlights.click()
  await expect(highlights).toBeChecked()
  expect(await box()).toBe('on')
  expect(await page.getByTestId('line-now').boundingBox()).toEqual(place)
  await expect(timer).toHaveCount(1)
  await expect(page.getByTestId('line-now').getByTestId('line-timer')).toBeVisible()
  await expect(status(page)).toHaveAttribute('data-status', 'playing')
  await highlights.click()
  expect(await box()).toBe('off')
  // A pedal still pauses it.
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  // It is off in Campfire View too, and remembered for the next song.
  await button(page, 'Campfire View').click()
  expect(await box()).toBe('off')
  await page.goto('/#/song/tiny-sun')
  await page.clock.runFor(50)
  await expect(before).not.toBeChecked()
})

test('the bar runs empty over each line, and starts full on the next', async ({ page }) => {
  await open(page)
  const left = () => page.getByTestId('line-timer').evaluate((el) => new DOMMatrix(getComputedStyle(el.firstElementChild!).transform).a)
  // Full until the first line begins.
  await pass(page, 2_000)
  expect(await left()).toBe(1)
  await pass(page, 2_000)
  // A line lasts 10.4 seconds at 92 BPM.
  await pass(page, 5_200)
  expect(await left()).toBeCloseTo(0.5, 1)
  await pass(page, 4_900)
  expect(await left()).toBeLessThan(0.05)
  await pass(page, 400)
  expect(await left()).toBeGreaterThan(0.95)
  // It waits while the song does.
  await pass(page, 5_000)
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  const paused = await left()
  await pass(page, 5_000)
  expect(await left()).toBe(paused)
})

test("someone else's song shows its bars, and can't be changed", async ({ page }) => {
  await open(page, 'amazing-grace')
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(page.locator('.bars')).toHaveText('4 bars')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(button(page, 'Slower')).toHaveCount(0)
  await expect(button(page, 'Faster')).toHaveCount(0)
  await expect(button(page, 'Resume')).toBeVisible()
})

test('controls are hidden while playing, and a tap that pauses brings them back', async ({ page }) => {
  await open(page)
  const controls = page.getByTestId('controls')
  await expect(controls).toHaveAttribute('inert')
  await pass(page, 4_050)
  await expect(controls).toHaveAttribute('inert')
  await expect(controls).toHaveCSS('opacity', '0')
  await expect(page.getByTestId('section')).toBeVisible()
  await expect(page.getByTestId('line-timer')).toBeVisible()

  // Tap where the hidden buttons are. It must pause, not press one.
  const { width, height } = page.viewportSize()!
  await page.mouse.click(width / 2, height - 40)
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  await expect(page.getByTestId('section')).toHaveText('Paused at Verse 1')
  await expect(page.getByText('Ready when you are.')).toBeVisible()
  await expect(controls).not.toHaveAttribute('inert')
})

test('a pause button stays at the bottom while it plays', async ({ page }) => {
  await open(page)
  const pause = page.locator('.floating-pause')
  // Not over the countdown.
  await expect(pause).toHaveCount(0)
  await pass(page, 4_050)
  const { width, height } = page.viewportSize()!
  const box = (await pause.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2)
  expect(box.y).toBeGreaterThan(height / 2)
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
  await pass(page, 6_000)
  await expect(pause).toBeVisible()
  await pause.click()
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  // The controls are there instead.
  await expect(pause).toHaveCount(0)
  await expect(button(page, 'Resume')).toBeVisible()
  await expect(button(page, 'Stop')).toBeVisible()
})

test('tapping a line moves there only while paused', async ({ page, isMobile }) => {
  await open(page)
  await pass(page, 4_050)
  const next = page.locator('.sheet-line').nth(1)
  // With a finger on a phone, as a mouse brings the controls up over it.
  const press = async () => next[isMobile ? 'tap' : 'click']({ position: afterWords(await next.boundingBox()) })
  await press()
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'paused')
  expect(await lyric(page)).toBe(FIRST)
  await press()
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
  await expect(page.getByTestId('section')).toHaveText('Paused at Chorus')
  expect(await lyric(page)).toBe('Sing it low, sing it high')
  await button(page, 'Resume').click()
  await page.clock.runFor(50)
  await expect(status(page)).toHaveAttribute('data-status', 'count-in')
})

test('Stop and the back button both lead back to the song, then Home', async ({ page }) => {
  await page.goto('/')
  await openIncluded(page, 'Amazing Grace')
  await button(page, 'Play Now').click()
  await expect(status(page)).toHaveAttribute('data-status', 'count-in')
  await page.keyboard.press('PageDown')
  await button(page, 'Stop').click()
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeVisible()
  await button(page, 'Play Now').click()
  await expect(status(page)).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('searchbox')).toBeVisible()
})

for (const [name, width, height] of [
  ['small phone', 320, 568],
  ['phone', 390, 664],
  ['phone on its side', 750, 342],
] as const) {
  test(`Campfire View fits every line on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page, 'amazing-grace', 'Campfire')
    await expect(page.locator('.campfire')).toBeVisible()
    const line = 12 * (60_000 / 80)
    await pass(page, 4_000)
    for (let i = 0; i < 12; i++) {
      // The controls shrink as the song starts, and the line grows a frame later.
      await expect
        .poll(() => page.getByTestId('line-now').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)))
        .toBeGreaterThanOrEqual(32)
      const box = await page.evaluate(() => {
        const now = document.querySelector('[data-testid=line-now]')!
        const next = document.querySelector('[data-testid=line-next]')
        const controls = document.querySelector('[data-testid=controls]')!.getBoundingClientRect()
        return {
          tooWide: now.scrollWidth - now.clientWidth,
          covered: now.getBoundingClientRect().bottom - controls.top,
          nextBelow: next ? next.getBoundingClientRect().bottom - innerHeight : 0,
        }
      })
      expect(box.tooWide).toBeLessThanOrEqual(0)
      expect(box.covered).toBeLessThanOrEqual(1)
      expect(box.nextBelow).toBeLessThanOrEqual(0)
      await pass(page, line)
    }
  })
}

test('Sheet View keeps the current line in the upper half', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 800, height: 500 })
  await open(page, 'amazing-grace')
  await expect(page.locator('.sheet-view')).toBeVisible()
  await pass(page, 4_000)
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

test('a pedal or key draws no ring around the title', async ({ page }) => {
  await open(page)
  await page.keyboard.press('PageDown')
  await page.clock.runFor(50)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('outline-style', 'none')
})
