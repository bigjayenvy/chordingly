import { expect, test as base, type Page } from '@playwright/test'

export { expect, type Page } from '@playwright/test'

/** Tests never reach the real music databases. One that needs them fakes the answers. */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route(/brainz\.org|getsong\.co/, (route) => route.abort())
    await use(context)
  },
})

/** From Home, which starts in Campfire. */
export async function chooseTheme(page: Page, theme: string) {
  const other = page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: theme })
  if (theme === 'Daylight') await other.click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme === 'Daylight' ? 'light' : 'dark')
}

/** From Home: the included songs are in the list below the search box. */
export async function openIncluded(page: Page, title: string) {
  await page.getByRole('searchbox').click()
  await page.getByRole('region', { name: 'Songs to start with' }).getByRole('link', { name: title }).click()
}

/** What the list below the search box found. */
export const found = (page: Page) => page.getByRole('region', { name: 'Songs found' }).getByRole('link')
