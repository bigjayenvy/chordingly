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
  await page.goto('/#/songs/own')
  const downloading = page.waitForEvent('download')
  await button(page, 'Save a copy').click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^chordingly-songs-\d{4}-\d\d-\d\d\.json$/)
  const text = await readFile(await download.path(), 'utf8')
  await expect(page.getByText('Your copy is in your downloads.')).toBeVisible()

  const other = await (await browser.newContext()).newPage()
  await other.goto('/#/songs/own')
  await choose(other, 'photo.json', 'hello')
  await expect(other.getByText("That isn't a file from Chordingly.")).toBeVisible()
  await choose(other, 'songs.json', text)
  await expect(other.getByText('Added 1 song and 1 set-list.')).toBeVisible()
  // Shown at once, and still there after a reload.
  await expect(other.locator('.song-card')).toHaveCount(1)
  const { violations } = await new AxeBuilder({ page: other }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await choose(other, 'songs.json', text)
  await expect(other.getByText('Nothing new in that file.')).toBeVisible()
  await other.reload()
  await other.getByRole('link', { name: 'Set-lists' }).first().click()
  await other.getByRole('link', { name: 'Friday' }).click()
  await expect(other.locator('.set-songs')).toContainText('Mine')
  await other.context().close()
})

test.describe('at the old address', () => {
  const OLD = 'https://chordingly.vercel.app/'
  // Ours, under that name. The new one is only noted.
  test.beforeEach(async ({ context }) => {
    await context.route(`${OLD}**`, async (route) => {
      const url = route.request().url().replace(OLD, 'http://localhost:4173/')
      await route.fulfill({ response: await route.fetch({ url }) })
    })
    await context.route('https://chordingly.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>New home</h1>' }))
  })

  // The app may still be fetching files to keep.
  test.afterEach(({ context }) => context.unrouteAll({ behavior: 'ignoreErrors' }))

  test('whoever has nothing there is sent on, to the same page', async ({ page }) => {
    await page.goto(`${OLD}#/song/bahay-kubo`)
    await expect(page.getByRole('heading', { name: 'New home' })).toBeVisible()
    expect(page.url()).toBe('https://chordingly.com/#/song/bahay-kubo')
  })

  test('whoever has songs there can take them along, or go on for now', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('chordingly-bars-guide', 'off')
      localStorage.setItem('no-account', 'on')
    })
    // Nothing is saved yet, so ask to stay first.
    await page.addInitScript(() => sessionStorage.getItem('begun') || (sessionStorage.setItem('begun', 'yes'), sessionStorage.setItem('stays-here', 'yes')))
    await page.goto(`${OLD}#/add`)
    await page.locator('textarea').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
    for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
    await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
    // Another day.
    await page.evaluate(() => sessionStorage.removeItem('stays-here'))
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chordingly has moved')
    await expect(page.getByText('You still have 1 song here')).toBeVisible()
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => v.id)).toEqual([])
    const downloading = page.waitForEvent('download')
    await button(page, 'Save a copy').click()
    expect(await readFile(await (await downloading).path(), 'utf8')).toContain('climbing')
    await button(page, 'Open my songs here for now').click()
    await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
    await page.evaluate(() => sessionStorage.removeItem('stays-here'))
    await page.reload()
    await page.getByRole('link', { name: 'Go to chordingly.com' }).click()
    await expect(page.getByRole('heading', { name: 'New home' })).toBeVisible()
    expect(page.url()).toBe('https://chordingly.com/#/songs/own')
  })
})
