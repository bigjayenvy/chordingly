import { AxeBuilder } from '@axe-core/playwright'
import { TAB_SONG } from './tabSong'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const lit = (page: Page, kind: string) => page.locator(`.tab-${kind}.on`)

/** Adds the song at 120 beats a minute, so a bar lasts two seconds. */
async function add(page: Page) {
  await page.goto('/#/add')
  await page.getByRole('radio', { name: 'Tabs' }).check()
  await page.getByRole('textbox').fill(`{tempo: 120}\n${TAB_SONG}`)
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: 'Lantern Pattern' })).toBeVisible()
}
async function check(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
}

test('reads pasted tab, and shows it for checking', async ({ page }) => {
  await page.goto('/#/add')
  await page.getByRole('radio', { name: 'Tabs' }).check()
  await page.getByRole('textbox').fill(TAB_SONG)
  await button(page, 'Next').click()
  await expect(page.locator('.check-tab')).toHaveCount(4)
  await expect(page.getByText(/skipped/)).toHaveCount(0)
  await page.locator('.check-tab').first().click()
  await expect(page.getByText('Lasts 2 bars')).toBeVisible()
  await expect(page.getByText('This line is')).toHaveCount(0)
  await check(page, 'check')
  await button(page, 'Remove line').click()
  await expect(page.locator('.check-tab')).toHaveCount(3)
})

test('the notes slide past the line in time, with chords and words', async ({ page }) => {
  await page.clock.install({ time: 0 })
  await add(page)
  // Tab can't follow the chords to another key.
  await expect(page.getByRole('combobox', { name: 'Key', exact: true })).toHaveCount(0)
  await page.clock.pauseAt(60_000)
  await button(page, 'Play').click()
  await expect(page.getByTestId('tab')).toBeVisible()
  const pass = async (ms: number) => {
    await page.clock.fastForward(ms)
    await page.clock.runFor(50)
  }
  await page.clock.runFor(60)
  await expect(page.getByTestId('countdown')).toHaveText('4')
  await expect(lit(page, 'note')).toHaveCount(0)
  await pass(2_000)
  const at = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.tab-strip')!).transform).m41)
  const start = await at()
  await expect(lit(page, 'note')).toHaveText(['3'])
  await expect(lit(page, 'name')).toHaveText(['G'])
  // Four beats on is the next bar.
  await pass(1_950)
  await expect(lit(page, 'name')).toHaveText(['D'])
  await expect(lit(page, 'note')).toHaveText(['0'])
  const moved = start - (await at())
  expect(moved).toBeGreaterThan(3.8 * 96)
  expect(moved).toBeLessThan(4.3 * 96)
  // The note that is lit stands at the line.
  const apart = await page.evaluate(() => {
    const middle = (el: Element) => (el.getBoundingClientRect().left + el.getBoundingClientRect().right) / 2
    return Math.abs(middle(document.querySelector('.tab-note.on b')!) - middle(document.querySelector('.tab-head')!))
  })
  expect(apart).toBeLessThan(15)
  // Two lines of two bars later, the verse and its words.
  await pass(6_000)
  await expect(page.getByTestId('section')).toHaveText('Verse')
  await expect(lit(page, 'word')).toHaveText(['Lanterns'])
  // A line without tab runs along the same strip.
  await pass(8_000)
  await expect(page.getByTestId('section')).toHaveText('Chorus')
  await expect(lit(page, 'word')).toHaveText(['Sing'])
})

test('Chords and Tabs can be swapped, and every size fits', async ({ page }) => {
  // Nothing half faded while we look.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await add(page)
  await button(page, 'Play').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await page.keyboard.press('PageDown')
  await expect(button(page, 'Tabs')).toHaveAttribute('aria-pressed', 'true')
  await check(page, 'tabs')
  await button(page, 'Chords').click()
  await expect(page.getByTestId('tab')).toHaveCount(0)
  await expect(page.getByTestId('line-now')).toContainText('G')
  // Remembered, and offered on the song's page too.
  await page.goBack()
  const view = page.getByRole('combobox', { name: 'View' })
  await expect(view).not.toHaveValue('tabs')
  await view.selectOption('tabs')
  await button(page, 'Play').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('tab')).toBeVisible()
  await page.keyboard.press('PageDown')
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'paused')
  await button(page, 'Chords').click()
  await button(page, 'Tabs').click()
  for (const [width, height] of [[320, 568], [390, 664], [750, 342], [1280, 800]] as const) {
    await page.setViewportSize({ width, height })
    // Settled, and clear of the controls with every string in sight.
    const over = () =>
      page.evaluate(() => {
        const at = (name: string) => [...document.querySelectorAll(name)].at(-1)!.getBoundingClientRect()
        const controls = at('.controls').top
        return Math.max(at('.tab-window').bottom - controls, at('.tab-string').top - controls, at('.tab-window').right - innerWidth)
      })
    await expect.poll(over, `${width}`).toBeLessThanOrEqual(1)
  }
  // Songs without tab have no such button.
  await page.goto('/#/play/tiny-sun')
  await expect(button(page, 'Stop')).toBeVisible()
  await expect(button(page, 'Tabs')).toHaveCount(0)
})

test('with less motion the bars stand still and the line moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await add(page)
  await button(page, 'Play').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'playing')
  const places = await page.evaluate(async () => {
    const x = (name: string) => new DOMMatrix(getComputedStyle(document.querySelector(name)!).transform).m41
    const seen: [number, number][] = []
    for (let i = 0; i < 8; i++) {
      seen.push([x('.tab-strip'), x('.tab-head')])
      await new Promise((r) => setTimeout(r, 60))
    }
    return seen
  })
  expect(new Set(places.map(([strip]) => strip)).size).toBeLessThanOrEqual(2)
  expect(new Set(places.map(([, head]) => head)).size).toBeGreaterThan(4)
})

test('both examples can be pasted as they are', async ({ page }) => {
  await page.goto('/#/add')
  for (const [choice, expected] of [['Chords', /I\s*G\s*once was lost, but\s*C\s*now am\s*G\s*found/], ['Tabs', /Nobody/]] as const) {
    await page.getByRole('radio', { name: choice }).check()
    const text = (await page.locator('.example pre').textContent())!
    await page.getByRole('textbox').fill(text)
    await button(page, 'Next').click()
    await expect(page.locator('.check-line')).toHaveCount(1)
    await expect(page.locator('.check-line')).toContainText(expected)
    await expect(page.locator('.check-line [data-chord]')).toHaveCount(choice === 'Chords' ? 3 : 2)
    await expect(page.locator('.check-tab')).toHaveCount(choice === 'Chords' ? 0 : 1)
    await button(page, 'Back').click()
  }
})

test('asks how the song will be played, and never loses tab silently', async ({ page }) => {
  await page.goto('/#/add')
  await expect(page.getByRole('radio', { name: 'Chords' })).toBeChecked()
  await expect(page.getByPlaceholder('Paste/add the chords or tabs and lyrics here')).toBeVisible()
  const example = page.locator('.example')
  await expect(example).toContainText('I once was lost, but now am found')
  await page.getByRole('radio', { name: 'Tabs' }).check()
  await expect(example).toContainText('Nobody    hurries  tonight')
  await check(page, 'tab example')
  await page.getByRole('radio', { name: 'Chords' }).check()
  await check(page, 'add')
  const box = page.getByRole('textbox')
  await box.fill(TAB_SONG)
  await button(page, 'Next').click()
  await expect(page.getByText("There's guitar tab in this song, and we left it out.")).toBeVisible()
  await expect(page.locator('.check-tab')).toHaveCount(0)
  await check(page, 'left out')
  await button(page, 'Use the tab').click()
  await expect(page.locator('.check-tab')).toHaveCount(4)
  await expect(page.getByText('we left it out')).toHaveCount(0)

  // The page before knows it too, and says when the choice doesn't fit.
  await button(page, 'Back').click()
  await expect(page.getByRole('radio', { name: 'Tabs' })).toBeChecked()
  await box.fill('[Verse]\nG   D\nSparks are')
  await button(page, 'Next').click()
  await expect(page.getByRole('alert')).toContainText("We couldn't find guitar tab in that.")
  await page.getByRole('radio', { name: 'Chords' }).check()
  await box.fill(TAB_SONG.split('\n').filter((l) => l.includes('|')).slice(0, 6).join('\n'))
  await button(page, 'Next').click()
  await expect(page.getByRole('alert')).toContainText("That's guitar tab without chords.")
})
