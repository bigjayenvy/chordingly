import { expect, test } from '@playwright/test'

test('starts dark, switches to Daylight and remembers it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(page.getByRole('img', { name: 'Chordingly' })).toBeVisible()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(html).toHaveCSS('background-color', 'rgb(14, 31, 29)')

  await page.getByRole('radio', { name: 'Daylight' }).check()
  await expect(html).toHaveCSS('background-color', 'rgb(241, 246, 241)')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f1f6f1')

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Daylight' })).toBeChecked()
  await expect(html).toHaveAttribute('data-theme', 'light')
})

test('loads all three brand fonts from our own site', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(baseURL!)) outside.push(r.url())
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Chordingly' })).toBeVisible()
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
  await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('shows the four included songs', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('summary')).toHaveText(['Tiny Sun', 'Amazing Grace', 'Auld Lang Syne', 'Red River Valley'])
  await page.locator('summary', { hasText: 'Amazing Grace' }).click()
  await expect(page.getByText('That saved a wretch like me')).toBeVisible()
})
