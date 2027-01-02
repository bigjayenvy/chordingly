import { AxeBuilder } from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import type { Browser, Locator } from '@playwright/test'
import { googleSignsIn, idToken, REVIEWER } from './google'
import { recentSongs, chooseTheme, expect, found, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const heading = (page: Page) => page.getByRole('heading', { level: 1 })
// The tests share one server, so each song needs a name of its own.
const newTitle = () => `Tune ${randomUUID().slice(0, 8)}`

async function signedIn(browser: Browser, person: string) {
  const context = await browser.newContext()
  await googleSignsIn(context, person)
  const page = await context.newPage()
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await expect(page.locator('.email')).toBeVisible()
  return page
}
async function addSong(page: Page, title: string, writer = 'Sam Rivera') {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill(`{title: ${title}}\n{tempo: 100}\n{sov: Verse}\n[G]Lanterns on the [D]water\n[Em]Drifting [C]slow`)
  for (const name of ['Next', 'Looks right']) await button(page, name).click()
  if (writer) await page.getByLabel('Composed by').fill(writer)
  for (const name of ['Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
async function send(page: Page) {
  await link(page, 'Publish song').click()
  // Only to read. It is changed in the song's details.
  await expect(page.locator('.rows')).toHaveText('Written bySam Rivera')
  // Their own tick, every time.
  const box = page.getByRole('checkbox', { name: /^Songs you create are stored in your device for personal use/ })
  await expect(box).not.toBeChecked()
  await page.getByRole('button', { name: /^Send/ }).click()
  await expect(page.getByText('Tick the box first.')).toBeVisible()
  await box.check()
  await page.getByRole('button', { name: /^Send/ }).click()
  // It comes into view by itself, as the button is far below.
  await expect(page.getByText('Waiting for approval')).toBeInViewport({ ratio: 1 })
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await expect(box).not.toBeChecked()
}
/** How the song stands, in one line on its own page. */
const state = (page: Page) => page.getByRole('region', { name: 'Publishing' }).getByRole('status')
const card = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true })
async function review(page: Page, title: string) {
  await page.goto('/#/account')
  await page.goto('/#/review')
  // Songs are a list of titles. Reports are all there at once.
  if (!title.startsWith('Reports')) await page.getByRole('link', { name: title }).click()
  await expect(card(page, title)).toBeVisible()
  return card(page, title)
}
async function sizeOf(picture: Locator) {
  await expect(picture).toBeVisible({ timeout: 15000 })
  return picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])
}
async function find(page: Page, title: string) {
  await page.goto('/')
  await page.getByRole('searchbox').fill(title)
}

test('a song is seen by nobody until it is approved, and goes when it is taken back', async ({ page, browser }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  await find(page, title)
  await expect(page.getByText('Not in your songs yet')).toBeVisible()

  const owner = await signedIn(browser, REVIEWER)
  await expect(owner.getByRole('link', { name: /to approve/ })).toBeVisible()
  await expect(writer.getByText(/to approve/)).toHaveCount(0)
  const waiting = await review(owner, title)
  await expect(owner.getByText('Written by Sam Rivera')).toBeVisible()
  await expect(waiting).toContainText('Lanterns')
  await waiting.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)

  // A stranger finds, plays and keeps it.
  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  await expect(page.getByText('Sam Rivera').first()).toBeVisible()
  await expect(button(page, 'Edit song')).toHaveCount(0)
  // An address that says what it is, for people and for search engines.
  const itsPage = new URL(page.url()).pathname
  expect(itsPage).toBe(`/song/chords-lyrics-${title.toLowerCase().replace(' ', '-')}-by-sam-rivera-pub`)
  await expect(page).toHaveTitle(`${title} chords and lyrics by Sam Rivera | Chordingly`)
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://chordingly.com${itsPage}`)
  await button(page, 'Play Now').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('first-line')).toContainText('Lanterns')
  await page.goto('/')
  await expect(await recentSongs(page)).toContainText(title)

  // A new version waits, while the old one stays up.
  await writer.goto('/#/songs/own')
  await writer.getByRole('link', { name: title }).first().click()
  await link(writer, 'Publish song').click()
  await expect(writer.getByText('Your song is out there')).toBeVisible()

  await button(writer, 'Take it back').click()
  await button(writer, 'Take it back').click()
  await expect(writer.getByText('Your song is out there')).toHaveCount(0)
  await page.goto('/#/sets')
  await page.goto('/')
  await page.getByRole('searchbox').fill(title)
  await expect(page.getByText('Not in your songs yet')).toBeVisible()
  await expect(page.getByText(title)).toHaveCount(0)
  await page.goto(itsPage)
  await expect(heading(page)).toHaveText("This song isn't here any more")
  // The writer still has it.
  await writer.goto('/#/songs/own')
  await expect(writer.getByRole('link', { name: title }).first()).toBeVisible()
  await writer.context().close()
  await owner.context().close()
})

test('an edited song offers to publish the changes', async ({ page, browser }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  const approve = async () => {
    await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(card(owner, title)).toHaveCount(0)
  }
  await approve()
  await button(writer, 'Back').click()
  await writer.reload()
  await expect(state(writer)).toHaveText('Published')
  await expect(button(writer, 'Publish changes')).toHaveCount(0)

  await button(writer, 'Edit song').click()
  await writer.locator('.check-line').first().click({ position: { x: 5, y: 5 } })
  await writer.getByRole('button', { name: 'Longer' }).click()
  await button(writer, 'Back').click()
  await expect(writer.getByText("You've changed this song")).toBeVisible()
  await button(writer, 'Publish changes').click()
  await expect(writer.getByText('Waiting for approval')).toBeVisible()
  await approve()

  // To the writer it is one song, also without a signal.
  await writer.goto('/')
  await writer.reload()
  await writer.getByRole('searchbox').fill(title)
  await expect(found(writer)).toHaveCount(1)
  await found(writer).click()
  await expect(button(writer, 'Edit song')).toBeVisible()
  // Friends have the copy everyone sees, so that is what is played together.
  await link(writer, 'Share and Play').click()
  await expect(button(writer, 'Make a link')).toBeVisible()
  // On that copy, the writer is shown the way to their own.
  // By its number too, as in older links.
  await writer.goto(new URL(writer.url()).hash.replace('#/together', '/#/song'))
  await expect(writer).toHaveURL(/\/song\/chords-lyrics-.*-pub$/)
  await expect(writer.getByText('This is your song')).toBeVisible()
  await link(writer, 'Open your copy').click()
  await expect(state(writer)).toHaveText('Published')
  await expect(button(writer, 'Publish changes')).toHaveCount(0)
  // Nobody else sees any of this.
  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  await expect(button(page, 'Report this song')).toBeVisible()
  await expect(page.getByText('This is your song')).toHaveCount(0)
  for (const p of [writer, owner]) await p.context().close()
})

test('a writer can edit their published song on another device', async ({ browser }) => {
  test.slow()
  const title = newTitle()
  const person = randomUUID()
  const writer = await signedIn(browser, person)
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)

  // Signed in, without sync.
  const phone = await signedIn(browser, person)
  await find(phone, title)
  await phone.getByRole('link', { name: title }).click()
  await expect(phone.getByText('You added it on another device.')).toBeVisible()
  await button(phone, 'Edit it here').click()
  await expect(phone.getByRole('heading', { name: 'Edit song' })).toBeVisible()
  await phone.locator('.check-line').first().click({ position: { x: 5, y: 5 } })
  await phone.getByRole('button', { name: 'Longer' }).click()
  await button(phone, 'Done').click()
  await button(phone, 'Done editing').click()
  await button(phone, 'Publish changes').click()
  await expect(phone.getByText('Waiting for approval')).toBeVisible()
  // It is a new version of the same song, not a second one.
  await expect(await review(owner, title)).toContainText('A new version of a song that is already up.')
  for (const p of [writer, owner, phone]) await p.context().close()
})

test('an approver can put a song right, and the writer can take that over', async ({ browser, page }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  const waiting = await review(owner, title)
  await waiting.getByRole('button', { name: 'Preview' }).click()
  await expect(owner.getByRole('dialog')).toContainText('Lanterns')
  await button(owner, 'Close').click()
  await waiting.getByRole('button', { name: 'Edit' }).click()
  await owner.locator('.check-line').first().click({ position: { x: 150, y: 48 } })
  await owner.getByRole('textbox', { name: 'Words' }).fill('Lanterns on the river')
  await button(owner, 'Done').click()
  await button(owner, 'Done editing').click()
  await expect(owner.getByText('You changed this song.')).toBeVisible()
  await expect(card(owner, title)).toContainText('river')
  await card(owner, title).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(owner.getByRole('heading', { level: 1 })).toHaveText('To approve')
  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  await button(page, 'Play Now').click()
  await expect(page.getByTestId('first-line')).toContainText('river')

  // The writer's own is left alone until they say so.
  await writer.goto('/#/songs/own')
  await writer.getByRole('link', { name: title }).first().click()
  await expect(state(writer)).toContainText('We corrected something before publishing')
  await button(writer, 'Use it here too').click()
  await expect(state(writer)).toHaveText('Published')
  await button(writer, 'Play Now').click()
  await expect(writer.getByTestId('first-line')).toContainText('river')
  for (const p of [writer, owner]) await p.context().close()
})

test('a published song says where to hear it, can be shared, and has a picture for links', async ({ page, browser, request, context }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await link(writer, 'Publish song').click()
  await writer.getByLabel('Spotify').fill('https://example.com/track/1')
  await writer.getByLabel('YouTube').fill('https://youtu.be/abc?si=follows-people')
  await writer.getByRole('checkbox').check()
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText("That isn't a link to Spotify.")).toBeVisible()
  await writer.getByLabel('Spotify').fill('https://open.spotify.com/track/1?si=follows-people')
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText('Waiting for approval')).toBeVisible()
  const owner = await signedIn(browser, REVIEWER)
  const waiting = await review(owner, title)
  await expect(waiting.getByRole('link', { name: 'Spotify' })).toBeVisible()
  await waiting.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)

  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  const listen = page.getByRole('region', { name: 'Listen on' })
  await expect(listen.getByRole('link', { name: 'Spotify' })).toHaveAttribute('href', 'https://open.spotify.com/track/1')
  await expect(listen.getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', 'https://youtu.be/abc')
  await expect(listen.getByRole('link', { name: 'Apple Music' })).toHaveCount(0)
  await button(page, 'Share song').click()
  await expect(page.getByText('Link copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())

  const name = new URL(page.url()).pathname.split('/').at(-1)
  const picture = await request.get(`http://localhost:8787/songs/${name}/picture`, { headers: { Origin: 'http://localhost:4173' } })
  expect(picture.headers()['content-type']).toBe('image/png')
  const png = await picture.body()
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])

  // The writer's own copy keeps the links, also after an edit, and shares the public page.
  await writer.goto('/#/songs/own')
  await writer.getByRole('link', { name: title }).first().click()
  await expect(state(writer)).toHaveText('Published')
  await expect(button(writer, 'Share song')).toBeVisible()
  await button(writer, 'Edit song').click()
  await writer.locator('.check-line').first().click({ position: { x: 150, y: 48 } })
  await button(writer, 'Longer').click()
  await button(writer, 'Done').click()
  await button(writer, 'Done editing').click()
  await expect(state(writer)).toContainText("You've changed this song")
  await expect(writer.getByRole('link', { name: 'Spotify' })).toBeVisible()
  for (const p of [writer, owner]) await p.context().close()
})

test('a band gets a page of its own, once it is approved', async ({ page, browser, request }) => {
  test.slow()
  const [title, band] = [newTitle(), `Band ${randomUUID().slice(0, 8)}`]
  const writer = await signedIn(browser, randomUUID())
  const mine = async () => {
    await writer.goto('/#/account')
    await writer.getByRole('link', { name: 'Artist page' }).click()
  }
  const send = async () => {
    await writer.getByRole('checkbox').check()
    await button(writer, 'Send for approval').click()
  }
  // Without a song there is nothing to show, so that comes first.
  await mine()
  await expect(heading(writer)).toHaveText('Publish your first song')
  await expect(writer.getByLabel('Artist or band')).toHaveCount(0)

  await addSong(writer, title)
  await link(writer, 'Publish song').click()
  await writer.getByRole('checkbox').check()
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText('Waiting for approval')).toBeVisible()
  await mine()
  await writer.getByLabel('Artist or band').fill(band)
  await writer.getByLabel('About you (optional)').fill('Songs from the garage.')
  await writer.getByLabel('Instagram').fill('https://example.com/us')
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText("That isn't a link to Instagram.")).toBeVisible()
  await writer.getByLabel('Instagram').fill('https://www.instagram.com/us?igsh=follows')
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText('Tick the box first.')).toBeVisible()
  // As long as real ones are. It must not push the page wider.
  await writer.getByLabel('Spotify').fill('https://open.spotify.com/artist/2EKtVvsrEyoMRmR0DItcwx2EKtVvsrEyoMRmR0DItcwx')
  expect(await writer.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect(await writer.evaluate(() => [...document.querySelectorAll('.card')].filter((card) => card.scrollWidth > card.clientWidth + 1).length)).toBe(0)
  await writer.getByLabel('Spotify').fill('https://open.spotify.com/artist/1')
  await writer.getByLabel('TikTok').fill('https://www.tiktok.com/@us?lang=en')
  await writer.getByLabel('X', { exact: true }).fill('https://twitter.com/us?s=20')
  await writer.locator('input[type=file]').setInputFiles('public/icon-512.png')
  await expect(writer.getByAltText('Your photo')).toBeVisible()
  await send()
  await expect(writer.getByText('Nobody else can see it yet.')).toBeVisible()
  const slug = band.toLowerCase().replace(' ', '-')
  await page.goto(`/artist/${slug}`)
  await expect(heading(page)).toHaveText('No artist here')

  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)
  const waiting = card(owner, `Page of ${band}`)
  await expect(waiting).toContainText('Songs from the garage.')
  await expect(waiting.getByRole('img')).toBeVisible()
  await waiting.getByRole('button', { name: 'Show this page' }).click()
  await expect(waiting).toHaveCount(0)

  // A fan opens it from a bio, and gets to a song and back.
  await page.reload()
  await expect(heading(page)).toHaveText(band)
  await expect(page).toHaveTitle(`${band}: chords and lyrics to play along | Chordingly`)
  await expect(link(page, 'Instagram')).toHaveAttribute('href', 'https://www.instagram.com/us')
  await expect(link(page, 'TikTok')).toHaveAttribute('href', 'https://www.tiktok.com/@us')
  await expect(link(page, 'X')).toHaveAttribute('href', 'https://twitter.com/us')
  await expect.poll(() => page.locator('.artist-photo').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(512)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await page.getByRole('link', { name: title }).click()
  await expect(heading(page)).toHaveText(title)
  // The names on a song's page are only text.
  await expect(page.locator('.song-head')).toContainText('Sam Rivera')
  await expect(page.locator('.song-head').getByRole('link')).toHaveCount(0)
  const at = `http://localhost:8787/artists/${slug}`
  const headers = { Origin: 'http://localhost:4173' }
  expect((await request.get(`${at}/photo`, { headers })).headers()['content-type']).toBe('image/jpeg')
  expect((await request.get(`${at}/picture`, { headers })).headers()['content-type']).toBe('image/png')
  // Nothing in what everyone gets says whose account it is.
  expect(Object.keys(await (await request.get(at, { headers })).json()).sort()).toEqual(['about', 'hasPhoto', 'links', 'name', 'slug', 'songs'])

  // The poster's code leads to the page, and the page to whatever they play now.
  await mine()
  await link(writer, 'Make a gig poster').click()
  await writer.getByLabel('When and where (optional)').fill('Friday 8 PM, Cubao')
  const poster = writer.getByRole('img', { name: `Play along with ${band}, Friday 8 PM, Cubao, with a large QR code to scan` })
  expect(await sizeOf(poster)).toEqual([2480, 3508])
  expect((await new AxeBuilder({ page: writer }).analyze()).violations.map((v) => v.id)).toEqual([])
  const saving = writer.waitForEvent('download')
  await writer.getByRole('link', { name: 'Save picture' }).click()
  expect((await saving).suggestedFilename()).toBe(`${band} gig poster.png`)

  await writer.goto('/song/chords-lyrics-amazing-grace-by-traditional-pub')
  await writer.getByRole('link', { name: 'Share and Play' }).click()
  await writer.getByLabel('Your name').fill('Sam')
  await button(writer, 'Make a link').click()
  const onPage = writer.getByRole('switch', { name: /^Show on your artist page/ })
  // Nobody's group is shown before they say so.
  await expect(onPage).not.toBeChecked()
  await page.goto(`/artist/${slug}`)
  await expect(heading(page)).toHaveText(band)
  await expect(page.getByText('Playing now')).toHaveCount(0)
  const live = writer.waitForResponse((r) => r.url().endsWith('/artist/live') && r.request().method() === 'PUT')
  await onPage.click()
  expect((await live).status()).toBe(200)
  await page.reload()
  await expect(page.getByText('Playing now')).toBeVisible()
  await link(page, 'Join').click()
  await expect(heading(page)).toHaveText("You're in.")
  await expect(writer.getByText('1 person following')).toBeVisible()
  await button(writer, 'Stop sharing').click()
  await page.goto(`/artist/${slug}`)
  await expect(heading(page)).toHaveText(band)
  await expect(page.getByText('Playing now')).toHaveCount(0)

  // A change waits, and the page stays as it was. Taking it down is at once.
  await mine()
  await expect(link(writer, 'Open your page')).toBeVisible()
  await writer.getByLabel('About you (optional)').fill('Something else.')
  await send()
  await expect(writer.getByText('Your page stays as it was until then.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Songs from the garage.')).toBeVisible()
  await button(writer, 'Take the page down').click()
  await button(writer, 'Take it down').click()
  await expect(link(writer, 'Open your page')).toHaveCount(0)
  await page.reload()
  await expect(heading(page)).toHaveText('No artist here')
  for (const p of [writer, owner]) await p.context().close()
})

test('when the last song is taken back, the list remembered here does not bring it back', async ({ page }) => {
  // Reading what is kept on the device takes longer than the server, as it can on a busy phone.
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey) {
      const { transaction } = this
      if (key === 'published-list') Object.defineProperty(transaction, 'oncomplete', { set: (done) => transaction.addEventListener('complete', (event) => setTimeout(done, 800, event)) })
      return get.call(this, key)
    } as typeof get
  })
  let songs = [{ id: `pub-${randomUUID()}`, title: 'Paper Boats', composer: 'Sam Rivera', chords: 3 }]
  await page.route('http://localhost:8787/songs', (route) => route.fulfill({ json: { songs }, headers: { 'access-control-allow-origin': '*' } }))
  await find(page, 'Paper Boats')
  await expect(page.getByRole('link', { name: /^Paper Boats/ })).toBeVisible()
  songs = []
  await page.waitForTimeout(300)
  await page.reload()
  await page.getByRole('searchbox').fill('Paper Boats')
  await page.waitForTimeout(1500)
  await expect(page.getByText('Not in your songs yet')).toBeVisible()
})

test('a picture that never gets drawn does not hold up an approval', async ({ browser }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  const waiting = await review(owner, title)
  await owner.evaluate(() => (HTMLCanvasElement.prototype.toBlob = () => {}))
  await waiting.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(owner.getByRole('heading', { level: 1 })).toHaveText('To approve', { timeout: 10000 })
  for (const p of [writer, owner]) await p.context().close()
})

test('a song goes out with its own picture, which the approver sees first', async ({ page, browser, request }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  // Drawn for them until they add one.
  await expect(writer.locator('.song-head svg.cover')).toBeVisible()
  await button(writer, 'Edit song').click()
  await button(writer, 'Song details').click()
  await writer.getByLabel('Add a picture').setInputFiles('public/icon-512.png')
  await expect(writer.locator('.picture-field img.cover')).toBeVisible()
  await expect(writer.getByText('All changes saved.')).toBeVisible()
  await button(writer, 'Done editing').click()
  const width = (p: Page) => p.locator('.song-head img.cover').evaluate((img: HTMLImageElement) => img.naturalWidth)
  await expect.poll(() => width(writer)).toBe(480)
  await writer.reload()
  await expect.poll(() => width(writer)).toBe(480)
  await link(writer, 'Publish song').click()
  await expect(writer.getByText("The song's picture is published too")).toBeVisible()
  await writer.getByRole('checkbox').check()
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText('Waiting for approval')).toBeVisible()
  const owner = await signedIn(browser, REVIEWER)
  const waiting = await review(owner, title)
  await expect(waiting.locator('img.cover')).toBeVisible()
  await waiting.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)

  await find(page, title)
  const sent = page.waitForResponse((r) => /\/songs\/chords-lyrics-/.test(r.url()))
  await page.getByRole('link', { name: title }).click()
  // The song itself stays small. Its picture comes from an address of its own.
  const song = (await (await sent).json()) as { id: string; picture?: string; pictureMark: string }
  expect(song.picture).toBeUndefined()
  expect(song.pictureMark).toMatch(/^[0-9a-f]{8}$/)
  await find(page, title)
  const thumbnail = page.getByRole('region', { name: 'Songs found' }).locator('img.cover')
  await expect.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await page.goBack()
  await expect.poll(() => width(page)).toBe(480)
  const image = await request.get(`http://localhost:8787/songs/${song.id}/image`, { headers: { Origin: 'http://localhost:4173' } })
  expect(image.headers()['content-type']).toBe('image/jpeg')

  // The writer's copy is the same until the picture changes.
  await writer.goto('/#/songs/own')
  await writer.getByRole('link', { name: title, exact: false }).first().click()
  await expect(state(writer)).toHaveText('Published')
  await button(writer, `More for ${title}`).click()
  await link(writer, 'Change picture').click()
  await button(writer, 'Remove picture').click()
  await expect(writer.getByText('All changes saved.')).toBeVisible()
  await button(writer, 'Done editing').click()
  await expect(state(writer)).toContainText("You've changed this song")
  for (const p of [writer, owner]) await p.context().close()
})

test('an artist sees how often a song is used, and nobody is named', async ({ page, browser }) => {
  test.slow()
  const [title, band] = [newTitle(), `Band ${randomUUID().slice(0, 8)}`]
  const writer = await signedIn(browser, randomUUID())
  await writer.goto('/#/numbers')
  await expect(writer.getByText('Publish a song first.')).toBeVisible()
  await addSong(writer, title)
  await link(writer, 'Publish song').click()
  await writer.getByLabel('Spotify').fill('https://open.spotify.com/track/1')
  await writer.getByRole('checkbox').check()
  await button(writer, 'Send for approval').click()
  await link(writer, 'Your artist page').click()
  await writer.getByLabel('Artist or band').fill(band)
  await writer.getByLabel('Spotify').fill('https://open.spotify.com/artist/1')
  await writer.getByRole('checkbox').check()
  await button(writer, 'Send for approval').click()
  await expect(writer.getByText('Nobody else can see it yet.')).toBeVisible()
  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
  await card(owner, `Page of ${band}`).getByRole('button', { name: 'Show this page' }).click()
  await expect(card(owner, `Page of ${band}`)).toHaveCount(0)

  const sent: { url: string; body: string | null; headers: Record<string, string> }[] = []
  const listen = (p: Page) => p.on('request', (r) => r.url().endsWith('/count') && sent.push({ url: r.url(), body: r.postData(), headers: r.headers() }))
  const kinds = () => sent.map(({ url, body }) => `${url.includes('/artists/') ? 'page' : 'song'} ${JSON.parse(body!).kind}`)
  listen(page)
  await page.context().route('https://open.spotify.com/**', (route) => route.fulfill({ body: 'Spotify' }))
  await page.goto(`/artist/${band.toLowerCase().replace(' ', '-')}`)
  await expect.poll(kinds).toEqual(['page open'])
  await page.getByRole('link', { name: title }).click()
  await expect.poll(kinds).toEqual(['page open', 'song open'])
  await link(page, 'Spotify').click()
  await expect.poll(kinds).toEqual(['page open', 'song open', 'song listen'])
  await button(page, 'Play Now').click()
  await expect.poll(kinds).toEqual(['page open', 'song open', 'song listen', 'song play'])
  for (const { headers, body } of sent) {
    expect(headers.authorization).toBeUndefined()
    expect(headers.cookie).toBeUndefined()
    expect(Object.keys(JSON.parse(body!))).toEqual(['kind'])
  }
  // The same phone counts once a day.
  await page.reload()
  await page.waitForTimeout(4000)
  expect(sent).toHaveLength(4)

  // The writer looks at the page and the song too, which doesn't count.
  listen(writer)
  await writer.goto('/')
  await writer.goto('/#/songs/own')
  await writer.getByRole('link', { name: title }).first().click()
  await expect(state(writer)).toHaveText('Published')
  await writer.goto(`/artist/${band.toLowerCase().replace(' ', '-')}`)
  await writer.getByRole('link', { name: title }).waitFor()
  await writer.waitForTimeout(4000)
  expect(sent).toHaveLength(4)
  // Everyone sees the plays in the search, the writer too. Nothing else is told.
  for (const p of [page, writer]) {
    await find(p, title)
    await expect(p.getByRole('region', { name: 'Songs found' }).getByRole('link', { name: title })).toContainText(/Sam Rivera · 1 play$/)
  }
  const told = (await (await page.request.get('http://localhost:8787/songs', { headers: { Origin: 'http://localhost:4173' } })).json()) as { songs: { title: string; plays?: number }[] }
  expect(Object.keys(told.songs.find((song) => song.title === title)!).sort()).toEqual(['chords', 'composer', 'id', 'originalArtist', 'plays', 'slug', 'title'])
  await writer.goto('/#/account')
  await writer.getByRole('link', { name: 'Your numbers' }).click()
  await expect(card(writer, title).locator('dd')).toHaveText(['1', '1', '1'])
  await expect(card(writer, 'Your artist page').locator('dd')).toHaveText(['1', '0'])
  await writer.getByText('All time').click()
  await expect(card(writer, title).locator('dd')).toHaveText(['1', '1', '1'])
  expect((await new AxeBuilder({ page: writer }).analyze()).violations.map((v) => v.id)).toEqual([])
  for (const p of [writer, owner]) await p.context().close()
})

test('a browser that asks not to be followed is not counted, and nonsense is refused', async ({ page, request }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
  const id = `pub-${randomUUID()}`
  const song = { id, slug: 'chords-lyrics-paper-boats-by-sam-pub', title: 'Paper Boats', composer: 'Sam', rights: 'original', capo: 0, bpm: 90, beatsPerBar: 4, barsPerLine: 4, pickupBeats: 0, sections: [{ name: 'Verse', lines: [{ lyric: 'la', chords: [] }] }] }
  await page.route((url) => [song.id, song.slug].some((name) => url.href.endsWith(`/songs/${name}`)), (route) => route.fulfill({ json: song, headers: { 'access-control-allow-origin': '*' } }))
  let counted = 0
  page.on('request', (r) => r.url().endsWith('/count') && counted++)
  await page.goto(`/song/${song.slug}`)
  await expect(heading(page)).toHaveText('Paper Boats')
  await page.waitForTimeout(3600)
  expect(counted).toBe(0)
  const send = async (data: unknown) => (await request.post(`http://localhost:8787/songs/${id}/count`, { headers: { Origin: 'http://localhost:4173' }, data: JSON.stringify(data) })).status()
  expect(await send({ kind: 'steal' })).toBe(400)
  expect(await send('x')).toBe(400)
})

test('only the one who leads a group can show it on their page', async ({ request }) => {
  const at = 'http://localhost:8787/account'
  const { token } = await (await request.post(`${at}/sign-in`, { headers: { Origin: 'http://localhost:4173' }, data: { idToken: idToken(randomUUID(), 'n'), nonce: 'n' } })).json()
  const headers = { Origin: 'http://localhost:4173', Authorization: `Bearer ${token}` }
  const show = async (data: object) => (await request.put(`${at}/artist/live`, { headers, data })).status()
  expect(await show({ code: 'abc234', secret: 'a guess that is long enough' })).toBe(403)
  expect(await show({ code: 'not a code', secret: 'x' })).toBe(400)
  expect(await show({ code: 'abc234' })).toBe(400)
})

test('a public song has a picture for a story', async ({ page }) => {
  await page.goto('/song/chords-lyrics-bahay-kubo-by-traditional-philippines-pub')
  await link(page, 'Make a story picture').click()
  const picture = page.getByRole('img', { name: 'Bahay Kubo by Traditional, Philippines, with its first chords and a QR code to play along' })
  expect(await sizeOf(picture)).toEqual([1080, 1920])
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await expect(page.getByRole('button').filter({ hasText: 'Copy link' })).toBeVisible()
  await button(page, 'Back').click()
  await expect(heading(page)).toHaveText('Bahay Kubo')
  await page.goto('/#/story/my-song')
  await expect(heading(page)).toHaveText('Nothing here to draw')
})

test('the songs of a writer can be shown by how they stand', async ({ browser }) => {
  test.slow()
  const writer = await signedIn(browser, randomUUID())
  const choice = (name: RegExp) => writer.getByRole('radiogroup', { name: 'Which songs' }).getByRole('radio', { name })
  const cards = writer.locator('.song-card')
  const sources: string[] = []
  for (const title of ['Out There', 'In Line', 'Sent Back', 'Kept']) {
    await addSong(writer, title)
    sources.push((await link(writer, 'Publish song').getAttribute('href'))!.split('/').pop()!)
  }
  await writer.goto('/#/songs/own')
  await expect(cards).toHaveCount(4)
  // Nothing was sent in yet.
  await expect(writer.getByRole('radiogroup', { name: 'Which songs' })).toHaveCount(0)
  const [out, line, back] = sources
  await writer.route('**/account/published', (route) => route.fulfill({
    json: { songs: [
      { source: out, title: 'Out There', id: `pub-${randomUUID()}`, waiting: false },
      { source: line, title: 'In Line', waiting: true },
      { source: back, title: 'Sent Back', waiting: false, refused: 'This was written by someone else.' },
      { source: 'my-on-another-phone', title: 'Elsewhere', waiting: true },
    ] },
    headers: { 'access-control-allow-origin': '*' },
  }))
  await writer.reload()
  for (const [name, title] of [[/^Published 1$/, 'Out There'], [/^Waiting 1$/, 'In Line'], [/^Rejected 1$/, 'Sent Back']] as const) {
    await choice(name).check()
    await expect(cards).toHaveCount(1)
    await expect(cards).toContainText(title)
  }
  await expect(writer.getByText('It stays on your own devices.')).toBeVisible()
  expect((await new AxeBuilder({ page: writer }).analyze()).violations.map((v) => v.id)).toEqual([])
  await choice(/^All 4$/).check()
  await expect(cards).toHaveCount(4)
  await writer.getByRole('link', { name: 'Recent' }).click()
  await expect(writer.getByRole('radiogroup', { name: 'Which songs' })).toHaveCount(0)
  await writer.context().close()
})

test('how a song stands is on top of its page, while there is something to know or do', async ({ browser }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await writer.setViewportSize({ width: 390, height: 780 })
  await addSong(writer, title)
  const note = writer.getByRole('region', { name: 'Publishing' })
  const onTop = async () => expect((await note.boundingBox())!.y).toBeLessThan((await heading(writer).boundingBox())!.y)
  await expect(state(writer)).toContainText('Not published')
  await onTop()
  // Play still shows at once, above the bar at the bottom.
  const playShows = async () => {
    const [play, bar] = [(await button(writer, 'Play Now').boundingBox())!, (await writer.locator('.bottom-bar').boundingBox())!]
    expect(play.y + play.height).toBeLessThanOrEqual(bar.y)
  }
  await playShows()
  expect((await new AxeBuilder({ page: writer }).analyze()).violations.map((v) => v.id)).toEqual([])
  await link(writer, 'Publish it').click()
  await writer.getByRole('checkbox').check()
  await button(writer, 'Send for approval').click()
  await button(writer, 'Back').click()
  await expect(state(writer)).toHaveText('Waiting for approval')
  await onTop()
  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)
  // All is well, so it steps back.
  await writer.reload()
  await expect(state(writer)).toHaveText('Published')
  expect((await note.boundingBox())!.y).toBeGreaterThan((await button(writer, 'Play Now').boundingBox())!.y)
  await button(writer, 'Edit song').click()
  await writer.locator('.check-line').first().click({ position: { x: 150, y: 48 } })
  await button(writer, 'Longer').click()
  await button(writer, 'Done').click()
  await button(writer, 'Done editing').click()
  await expect(state(writer)).toContainText("You've changed this song")
  await onTop()
  await playShows()
  expect((await new AxeBuilder({ page: writer }).analyze()).violations.map((v) => v.id)).toEqual([])
  await button(writer, 'Publish changes').click()
  await expect(state(writer)).toHaveText('Waiting for approval')
  for (const p of [writer, owner]) await p.context().close()
})

test('a song without a composer asks for one before it can be sent', async ({ browser }) => {
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title, '')
  await link(writer, 'Publish song').click()
  await expect(writer.getByRole('button', { name: /^Send/ })).toHaveCount(0)
  await link(writer, 'Add who wrote it').click()
  await writer.getByLabel('Composed by').fill('Sam Rivera')
  await expect(writer.getByText('All changes saved.')).toBeVisible()
  await button(writer, 'Done editing').click()
  await send(writer)
  await writer.context().close()
})

test('a no comes with a reason the writer can read', async ({ browser }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  const waiting = await review(owner, title)
  await waiting.getByRole('button', { name: "Don't publish" }).click()
  await waiting.getByRole('button', { name: "Don't publish" }).click()
  await expect(waiting.getByText('Say why, so the writer knows.')).toBeVisible()
  await waiting.getByLabel('Why not? The writer sees this.').fill('The second verse is missing.')
  await waiting.getByRole('button', { name: "Don't publish" }).click()
  await expect(card(owner, title)).toHaveCount(0)
  await button(writer, 'Back').click()
  await link(writer, 'Publish song').click()
  await expect(writer.getByText('The second verse is missing.')).toBeVisible()
  await writer.context().close()
  await owner.context().close()
})

test('a published song can be played together, put in a set, and reported', async ({ page, browser }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)

  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  await link(page, 'Add to set').click()
  await page.getByLabel('Name of the set').fill('Friday')
  await button(page, 'Make a new set').click()
  await expect(page.locator('.set-songs a .label')).toHaveText([title])
  await link(page, 'Share and Play').click()
  await page.getByLabel('Your name').fill('Sam')
  await button(page, 'Make a link').click()
  await expect(page.getByText('Nobody following yet')).toBeVisible()
  const friend = await (await browser.newContext()).newPage()
  await friend.goto(`/#/join/${(await page.locator('.join-link').textContent())!.split('/').at(-1)}`)
  await expect(friend.getByText(`Waiting for Sam to start ${title}`)).toBeVisible()
  await button(page, 'Start for everyone').click()
  await expect(friend.getByTestId('first-line')).toContainText('Lanterns')
  await friend.context().close()

  await find(page, title)
  await found(page).click()
  await button(page, 'Report this song').click()
  await button(page, 'Send report').click()
  await expect(page.getByText("Tell us what's wrong with it.")).toBeVisible()
  await page.getByLabel("What's wrong with this song?").fill('My uncle wrote this in 1982.')
  await button(page, 'Send report').click()
  await expect(page.getByText("Thanks for telling us.")).toBeVisible()

  const reported = await review(owner, `Reports about ${title}`)
  await expect(reported).toContainText('My uncle wrote this in 1982.')
  await reported.getByRole('button', { name: 'Take it down' }).click()
  await reported.getByLabel('Why not? The writer sees this.').fill('Someone else says they wrote it.')
  await reported.getByRole('button', { name: 'Take it down' }).click()
  await expect(reported).toHaveCount(0)
  await find(page, title)
  await page.reload()
  await page.getByRole('searchbox').fill(title)
  await expect(page.getByText('Not in your songs yet')).toBeVisible()
  for (const p of [writer, owner]) await p.context().close()
})

test('a writer can be stopped from publishing, and let back in', async ({ page, browser }) => {
  test.slow()
  const [up, waiting] = [newTitle(), newTitle()]
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, up)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, up)).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, up)).toHaveCount(0)
  await addSong(writer, waiting)
  await send(writer)

  const it = await review(owner, waiting)
  await it.getByRole('button', { name: "Don't publish" }).click()
  await it.getByLabel('Why not? The writer sees this.').fill('These songs are by someone else.')
  await it.getByRole('checkbox').check()
  await it.getByRole('button', { name: "Don't publish" }).click()
  await expect(owner.getByText("Writers who can't publish")).toBeVisible()
  // The song that was up is gone too.
  await find(page, up)
  await expect(page.getByText('Not in your songs yet')).toBeVisible()
  await writer.goto('/#/songs/own')
  await writer.getByRole('link', { name: up }).first().click()
  await link(writer, 'Publish song').click()
  await expect(writer.getByText('These songs are by someone else.')).toBeVisible()
  await expect(writer.getByRole('button', { name: /^Send/ })).toHaveCount(0)

  const stopped = owner.locator('.review').filter({ hasText: up })
  await stopped.getByRole('button', { name: 'Let them publish again' }).click()
  await expect(stopped).toHaveCount(0)
  await button(writer, 'Back').click()
  await send(writer)
  for (const p of [writer, owner]) await p.context().close()
})

test('an opened song plays without a signal', async ({ page, browser, context }) => {
  test.slow()
  const title = newTitle()
  const writer = await signedIn(browser, randomUUID())
  await addSong(writer, title)
  await send(writer)
  const owner = await signedIn(browser, REVIEWER)
  await (await review(owner, title)).getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)
  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  await expect(button(page, 'Play Now')).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r))
  })
  await context.setOffline(true)
  await page.reload()
  await button(page, 'Play Now').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  for (const p of [writer, owner]) await p.context().close()
})

test('the server lets only reviewers approve, and checks every song itself', async ({ request }) => {
  const at = 'http://localhost:8787'
  const headers = { Origin: 'http://localhost:4173' }
  const tokenOf = async (person: string) => {
    const answer = await request.post(`${at}/account/sign-in`, { headers, data: { idToken: idToken(person, 'n'), nonce: 'n' } })
    return { ...headers, Authorization: `Bearer ${(await answer.json()).token}` }
  }
  const writer = await tokenOf(randomUUID())
  const owner = await tokenOf(REVIEWER)
  const title = newTitle()
  const song = {
    title, composer: 'Sam', capo: 0, bpm: 90, beatsPerBar: 4, barsPerLine: 4, pickupBeats: 0,
    sections: [{ name: 'Verse', lines: [{ lyric: 'la', chords: [{ name: 'G', at: 0 }] }] }],
  }
  const submit = (body: object, as = writer) => request.post(`${at}/account/published`, { headers: as, data: { source: 'my-1', song, agreed: true, ...body } })
  expect((await submit({ agreed: false })).status()).toBe(400)
  expect((await submit({ song: { ...song, sections: 'words' } })).status()).toBe(422)
  expect((await submit({}, headers as typeof writer)).status()).toBe(401)
  expect((await submit({})).status()).toBe(200)

  expect((await request.get(`${at}/account/review`, { headers: writer })).status()).toBe(404)
  const find = async () => {
    const { waiting } = await (await request.get(`${at}/account/review`, { headers: owner })).json()
    return waiting.find((w: { song: { title: string } }) => w.song.title === title)
  }
  const first = await find()
  const decide = async (as: typeof writer, version: number) =>
    (await request.post(`${at}/account/review/${first.id}`, { headers: as, data: { version, yes: true } })).status()
  expect(await decide(writer, first.version)).toBe(404)
  expect((await request.get(`${at}/songs/${first.id}`, { headers })).status()).toBe(404)
  // The writer swaps the words while the reviewer is reading.
  await submit({ song: { ...song, composer: 'Someone else' } })
  expect(await decide(owner, first.version)).toBe(409)
  expect(await decide(owner, (await find()).version)).toBe(200)
  expect(await (await request.get(`${at}/songs/${first.id}`, { headers })).json()).toMatchObject({ title, composer: 'Someone else' })
  // Only a reviewer can stop a writer.
  const stop = async (as: typeof writer) =>
    (await request.post(`${at}/account/review/${first.id}`, { headers: as, data: { yes: false, stop: true, reason: 'x' } })).status()
  const other = await tokenOf(randomUUID())
  expect(await stop(other)).toBe(404)
  // Deleting the account takes the song down.
  expect((await request.delete(`${at}/account`, { headers: writer })).status()).toBe(200)
  expect((await request.get(`${at}/songs/${first.id}`, { headers })).status()).toBe(404)
})

for (const theme of ['Campfire', 'Daylight']) {
  test(`publishing screens have no known accessibility problems in ${theme}`, async ({ browser }) => {
    test.slow()
    const check = async (page: Page, screen: string) => {
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
    }
    const dress = async (page: Page) => {
      await page.goto('/')
      await chooseTheme(page, theme)
    }
    const title = newTitle()
    const writer = await signedIn(browser, randomUUID())
    await dress(writer)
    await addSong(writer, title)
    await send(writer)
    await check(writer, 'publish')
    const owner = await signedIn(browser, REVIEWER)
    await dress(owner)
    const waiting = await review(owner, title)
    await waiting.getByRole('button', { name: "Don't publish" }).click()
    await check(owner, 'review')
    await waiting.getByRole('button', { name: 'Cancel' }).click()
    await waiting.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(card(owner, title)).toHaveCount(0)
    await find(owner, title)
    await expect(owner.getByRole('link', { name: title })).toBeVisible()
    await owner.getByRole('link', { name: title }).click()
    await button(owner, 'Report this song').click()
    await check(owner, 'song by a player')
    for (const p of [writer, owner]) await p.context().close()
  })
}
