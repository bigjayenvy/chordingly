import { AxeBuilder } from '@axe-core/playwright'
import { chooseTheme, expect, openIncluded, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const SHEET = '{title: Mine}\n{tempo: 100}\n{sov: Verse 1}\n[G]Sparks are [Dmm]climbing\n{soc}\n[C]Sing it low\n{eoc}'

async function check(page: Page, screen: string) {
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
  const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
  const found = violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`))
  expect(found, screen).toEqual([])
}

for (const theme of ['dark', 'light']) {
  test.describe(`${theme} theme has no known accessibility problems`, () => {
    test.beforeEach(async ({ page }) => {
      // Nothing half faded while we look.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await chooseTheme(page, theme === 'dark' ? 'Campfire' : 'Daylight')
    })

    test('Home', async ({ page }) => {
      await check(page, 'home')
      await page.getByRole('searchbox').fill('a')
      await check(page, 'found')
      await page.getByRole('searchbox').fill('zzz')
      await check(page, 'not found')
    })

    test('adding a song', async ({ page }) => {
      await page.getByRole('link', { name: 'Add a Song' }).click()
      await button(page, 'Next').click()
      await check(page, 'paste')
      await page.getByRole('textbox').fill(SHEET)
      await button(page, 'Next').click()
      await button(page, 'Dmm?').click()
      await check(page, 'check')
      await button(page, 'Looks right').click()
      await page.getByLabel('Title').fill('')
      await button(page, 'Next').click()
      await check(page, 'details')
      await page.getByLabel('Title').fill('Mine')
      await button(page, 'Next').click()
      await check(page, 'tempo')
      await button(page, 'Use this tempo').click()
      await button(page, 'Delete song').click()
      await check(page, 'song ready')
    })

    test('the player', async ({ page }) => {
      await page.goto('/#/play/tiny-sun')
      const other = page.getByRole('button', { name: /^(Sheet|Campfire) View$/ })
      await expect(other).toBeVisible()
      await check(page, 'first view')
      await page.locator('[data-chord]:visible').first().click()
      await check(page, 'chord pop-up')
      await other.click()
      await check(page, 'second view')
    })
  })
}

test('player controls are at least 48px high', async ({ page }) => {
  await page.goto('/#/play/tiny-sun')
  await expect(button(page, 'Stop')).toBeVisible()
  const heights = await page.locator('.controls button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height))
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(48)
})

test('each screen has its own title and takes the focus', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('Chordingly')
  await openIncluded(page, 'Amazing Grace')
  // A song that everyone can open is named. One of the player's own never is, see pages.spec.
  await expect(page).toHaveTitle('Amazing Grace chords and lyrics by Traditional | Chordingly')
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeFocused()
  await button(page, 'Play Now').click()
  await expect(page).toHaveTitle('Player - Chordingly')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // Space plays and pauses straight away.
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await page.keyboard.press('Space')
  await expect(page.getByRole('status').filter({ hasText: 'Paused at' })).toHaveCount(1)
})

test('a song can be found, played and stopped with only a keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard')
  const tabTo = async (name: string) => {
    const at = () => page.evaluate(() => (document.activeElement?.textContent || document.activeElement?.ariaLabel || '').trim())
    for (let i = 0; i < 40 && !(name === 'Play Now' ? (await at()) === name : (await at()).startsWith(name)); i++) await page.keyboard.press('Tab')
    expect(await at()).toContain(name)
  }
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.type('grace')
  await tabTo('Amazing Grace')
  await page.keyboard.press('Enter')
  await expect(button(page, 'Play Now')).toBeVisible()
  await tabTo('Play Now')
  await page.keyboard.press('Enter')
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await page.keyboard.press('Space')
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'paused')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByTestId('line-now')).toContainText('saved')
  await tabTo('Stop')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Amazing Grace' })).toBeFocused()
})

test('the current line and beat still stand out in high-contrast mode', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/')
  await page.getByRole('link', { name: 'Try the demo' }).click()
  const style = (selector: string, property: string) =>
    page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property)
  await expect(page.getByTestId('line-timer')).toBeVisible()
  expect(await style('.line-timer > span', 'background-color')).not.toBe(await style('.line-timer', 'background-color'))
  await page.keyboard.press('PageDown')
  expect(await style('.sheet-line.line-box', 'border-top-color')).not.toBe(
    await style('.sheet-line:not(.line-box)', 'border-top-color'),
  )
})
