import { expect, test } from './test'
import { saved } from './saved'

test('starts dark, switches to Daylight and remembers it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(page.getByRole('img', { name: 'Chordingly' })).toBeVisible()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(html).toHaveCSS('background-color', 'rgb(14, 31, 29)')

  await page.getByRole('button', { name: 'Daylight' }).click()
  await expect(html).toHaveCSS('background-color', 'rgb(241, 246, 241)')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f1f6f1')

  await expect.poll(() => saved(page, 'theme')).toBe('light')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Campfire' })).toBeVisible()
  await expect(html).toHaveAttribute('data-theme', 'light')
})

test('loads all three brand fonts from our own site', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(baseURL!)) outside.push(r.url())
  })
  await page.goto('/#/play/tiny-sun')
  // Sheet View uses the third font.
  const other = page.getByRole('button', { name: 'Sheet View' })
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible()
  if (await other.isVisible()) await other.click()
  await expect(page.locator('.sheet-view')).toBeVisible()
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', ''))
  })
  expect(loaded.sort()).toEqual([
    'Atkinson Hyperlegible Mono',
    'Atkinson Hyperlegible Next',
    'Bricolage Grotesque',
  ])
  expect(outside).toEqual([])
})

test('fits a small phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  for (const [name, heading] of [['Set-lists', 'Set-lists'], ['Account', 'Sign in']] as const) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})
