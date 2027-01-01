import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const fine = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
const BOOK = `Our songbook

Title: Paper Boats
Artist: The Lanterns
Tempo: 84

[Verse]
[G]Lanterns on the [D]water

Title: Small Fires

[Am]Sparks are [Fxx]climbing`

test('many songs come in at once, from one text and from files', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(`${request.url()} ${request.postData() ?? ''}`))
  await page.goto('/#/add')
  await page.getByRole('link', { name: 'Import many songs' }).click()
  await expect(page.getByRole('heading', { name: 'Import songs' })).toBeVisible()
  await fine(page)
  await button(page, 'Find the songs').click()
  await expect(page.getByRole('alert')).toHaveText('Choose files, or paste your songs in the box first.')
  await page.getByLabel('Or paste all your songs').fill(BOOK)
  await button(page, 'Find the songs').click()
  await expect(page.getByText("We found 2 songs. Untick what you don't want.")).toBeVisible()
  const rows = page.locator('.import-list li')
  await expect(rows.nth(0)).toContainText('The Lanterns · 2 chords · 84 BPM')
  await expect(rows.nth(1)).toContainText('no tempo yet')
  await expect(rows.nth(1)).toContainText('1 chord to check')
  await rows.nth(0).getByText('See the chords').click()
  await expect(rows.nth(0)).toContainText('Lanterns on the')
  await fine(page)
  await button(page, 'Add 2 songs').click()
  await expect(page.getByText('Added 2 songs.')).toBeVisible()
  await expect(page.getByText('One song has no tempo yet.')).toBeVisible()
  await page.getByRole('link', { name: 'See your songs' }).click()
  await expect(page.getByText('2 songs', { exact: true })).toBeVisible()

  // What is here already isn't added twice.
  await page.getByRole('link', { name: 'Import many songs' }).click()
  await page.locator('input[type=file]').setInputFiles([
    { name: 'Paper Boats.txt', mimeType: 'text/plain', buffer: Buffer.from('Artist: The Lanterns\n\nG       D\nLanterns on the water') },
    { name: 'Far Shore.cho', mimeType: '', buffer: Buffer.from('{title: Far Shore}\n{tempo: 100}\n[E]Sailing [A]out') },
    { name: 'To do.md', mimeType: 'text/markdown', buffer: Buffer.from('Buy strings') },
    { name: 'Songs.docx', mimeType: '', buffer: Buffer.from('PK\u0003\u0004') },
  ])
  await expect(page.getByText('We found 2 songs.')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^Paper Boats/ })).not.toBeChecked()
  await expect(page.getByText('You have this one already')).toBeVisible()
  await expect(page.getByText('Without chords, so left out: To do.')).toBeVisible()
  await expect(page.getByText("We couldn't read: Songs.docx.")).toBeVisible()
  await button(page, 'Add 1 song').click()
  await page.getByRole('link', { name: 'See your songs' }).click()
  await expect(page.getByText('3 songs', { exact: true })).toBeVisible()
  // The words of a song go nowhere.
  expect(asked.filter((request) => /lanterns on|sailing/i.test(decodeURIComponent(request)))).toEqual([])
})

test('a song without a tempo asks for one until it is set', async ({ page }) => {
  await page.goto('/#/import')
  await page.getByLabel('Or paste all your songs').fill('Title: One\n[G]La la\nTitle: Two\n[D]La la')
  await button(page, 'Find the songs').click()
  await button(page, 'Add 2 songs').click()
  await expect(page.getByText('2 songs have no tempo yet.')).toBeVisible()
  const open = async (title: string) => {
    await page.goto('/#/songs/own')
    await page.getByRole('link', { name: new RegExp(`^${title}`) }).click()
  }
  await open('One')
  const note = page.getByRole('region', { name: 'Tempo' })
  await expect(note).toContainText('This song has no tempo yet')
  await fine(page)
  await note.getByRole('link', { name: 'Set the tempo' }).click()
  await button(page, 'Faster').click()
  await button(page, 'Done editing').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One')
  await expect(note).toHaveCount(0)
  await open('Two')
  await note.getByRole('button', { name: '90 is right' }).click()
  await expect(note).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two')
  await expect(note).toHaveCount(0)
})

test('files that are no text say what to do instead', async ({ page }) => {
  await page.goto('/#/import')
  await page.locator('input[type=file]').setInputFiles([{ name: 'Songs.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }])
  await expect(page.getByRole('alert')).toContainText('In Google Docs choose File, Download, Plain text.')
})
