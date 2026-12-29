import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const choose = (page: Page, name: string, text: string) =>
  page.getByLabel('Open a copy').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) })

test('songs and sets go to a file, and come back on another device', async ({ page, browser }) => {
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await page.getByRole('link', { name: 'Add to set' }).click()
  await page.getByLabel('Name of the set').fill('Friday')
  await button(page, 'Make a new set').click()
  await expect(page.locator('.set-songs')).toContainText('Mine')
  await page.goto('/#/account')
  const downloading = page.waitForEvent('download')
  await button(page, 'Save a copy').click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^chordingly-songs-\d{4}-\d\d-\d\d\.json$/)
  const text = await readFile(await download.path(), 'utf8')
  await expect(page.getByText('Your copy is in your downloads.')).toBeVisible()

  const other = await (await browser.newContext()).newPage()
  await other.goto('/#/account')
  await choose(other, 'photo.json', 'hello')
  await expect(other.getByText("That isn't a file from Chordingly.")).toBeVisible()
  await choose(other, 'songs.json', text)
  await expect(other.getByText('Added 1 song and 1 set-list.')).toBeVisible()
  // Shown at once, and still there after a reload.
  await expect(other.getByRole('link', { name: 'Your songs 1' })).toBeVisible()
  const { violations } = await new AxeBuilder({ page: other }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await choose(other, 'songs.json', text)
  await expect(other.getByText('Nothing new in that file.')).toBeVisible()
  await other.reload()
  await other.getByRole('link', { name: 'Set-lists' }).click()
  await other.getByRole('link', { name: 'Friday' }).click()
  await expect(other.locator('.set-songs')).toContainText('Mine')
  await other.context().close()
})
