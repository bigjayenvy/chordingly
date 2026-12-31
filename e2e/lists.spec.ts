import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function add(page: Page, title: string, song = '[Verse]\n[G]Sparks are [D]climbing') {
  await page.goto('/')
  await page.goto('/#/add')
  await page.locator('textarea').fill(`{title: ${title}}\n{artist: The Embers}\n{key: G}\n{tempo: 100}\n${song}`)
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
}

test('my songs can be searched, sorted, played and deleted from their list', async ({ page }) => {
  for (const title of ['Birch', 'Apple Tree', 'Cedar']) await add(page, title)
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Your songs' }).click()
  const titles = page.locator('.song-card .label:first-child')
  await expect(titles).toHaveText(['Apple Tree', 'Birch', 'Cedar'])
  await expect(page.getByText('3 songs')).toBeVisible()
  await button(page, 'Sort').click()
  await page.getByRole('radio', { name: 'Newest' }).check()
  await expect(titles).toHaveText(['Cedar', 'Apple Tree', 'Birch'])
  await page.getByRole('searchbox').fill('app')
  await expect(titles).toHaveText(['Apple Tree'])
  await page.getByRole('searchbox').fill('zzz')
  await expect(page.getByText('None of these songs match.')).toBeVisible()
  await page.getByRole('searchbox').fill('')

  const more = button(page, 'More for Birch')
  await more.click()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('.more-list')).toHaveCount(0)
  await expect(more).toBeFocused()
  await more.click()
  await button(page, 'Delete').click()
  await button(page, 'Keep it').click()
  await button(page, 'Delete').click()
  // The second one means it.
  await button(page, 'Delete').click()
  await expect(titles).toHaveText(['Cedar', 'Apple Tree'])
  await page.reload()
  await expect(titles).toHaveText(['Apple Tree', 'Cedar'])
  await page.getByRole('link', { name: 'Play Cedar now' }).click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
})

test('the bars of one verse can be copied to another with the same chords', async ({ page }) => {
  await add(page, 'Twins', '[Verse 1]\n[G]Sparks are [D]climbing\n[Em]Over the [C]hill\n[Chorus]\n[C]Shine\n[Verse 2]\n[G]Embers are [D]falling\n[Em]Down on the [C]sill')
  await button(page, 'Edit song').click()
  await expect(page.getByRole('button', { name: /^Copy these bars/ })).toHaveCount(0)
  await page.locator('.check-line').first().click({ position: { x: 150, y: 48 } })
  await button(page, 'Longer').click()
  await button(page, 'Longer').click()
  // One Done at a time.
  await expect(button(page, 'Done')).toHaveCount(1)
  await button(page, 'Done').click()
  await expect(page.locator('.line-bars')).toHaveText(['6 bars', '4 bars', '4 bars', '4 bars', '4 bars'])
  await button(page, 'Copy these bars to Verse 2').click()
  await expect(page.locator('.line-bars')).toHaveText(['6 bars', '4 bars', '4 bars', '6 bars', '4 bars'])
  await expect(page.getByText('Copied.')).toBeVisible()
  await expect(page.getByText('All changes saved.')).toBeVisible()
  await page.reload()
  await expect(page.locator('.line-bars')).toHaveText(['6 bars', '4 bars', '4 bars', '6 bars', '4 bars'])
})
