import { AxeBuilder } from '@axe-core/playwright'
import { chooseTheme, expect, test, type Page } from './test'

const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })

for (const theme of ['Campfire', 'Daylight']) {
  test(`the terms and the privacy policy can be read in ${theme}`, async ({ page }) => {
    await page.goto('/')
    await chooseTheme(page, theme)
    for (const [name, heading] of [['Terms of use', 'Songs you publish'], ['Privacy policy', 'What we receive, and why']] as const) {
      await link(page, name).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
      await expect(page.getByText('30 December 2026').first()).toBeVisible()
      await expect(page.getByText(/We last changed (it|them) on/)).toBeVisible()
      await expect(page.getByText("It isn't in force yet.")).toHaveCount(0)
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`))).toEqual([])
      await page.goBack()
    }
  })
}

test('people see both before they sign in', async ({ page }) => {
  await page.goto('/#/account')
  await expect(page.getByText('By continuing, you agree to our Terms of Use and Privacy Policy.')).toBeVisible()
  await link(page, 'Terms of Use').click()
  await link(page, 'privacy policy').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy')
})
