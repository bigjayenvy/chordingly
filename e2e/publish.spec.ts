import { AxeBuilder } from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import type { Browser } from '@playwright/test'
import { googleSignsIn, idToken, REVIEWER } from './google'
import { expect, test, type Page } from './test'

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
  await expect(page.getByText('Signed in as')).toBeVisible()
  return page
}
async function addSong(page: Page, title: string) {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill(`{title: ${title}}\n{tempo: 100}\n{sov: Verse}\n[G]Lanterns on the [D]water\n[Em]Drifting [C]slow`)
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
async function send(page: Page, writer = 'Sam Rivera') {
  await link(page, 'Publish song').click()
  await page.getByLabel('Written by').fill(writer)
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: /^Send/ }).click()
  await expect(page.getByText('Waiting for approval')).toBeVisible()
}
const card = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true })
async function review(page: Page, title: string) {
  await page.goto('/#/account')
  await page.goto('/#/review')
  await expect(card(page, title)).toBeVisible()
  return card(page, title)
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
  await expect(owner.getByRole('link', { name: /^Songs to approve/ })).toBeVisible()
  const waiting = await review(owner, title)
  await expect(waiting).toContainText('Written by Sam Rivera')
  await expect(waiting).toContainText('Lanterns')
  await waiting.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(card(owner, title)).toHaveCount(0)

  // A stranger finds, plays and keeps it.
  await find(page, title)
  await page.getByRole('link', { name: title }).click()
  await expect(page.getByText('Sam Rivera').first()).toBeVisible()
  await expect(button(page, 'Edit song')).toHaveCount(0)
  await button(page, 'Play').click()
  await expect(page.locator('.player')).toHaveAttribute('data-status', 'count-in')
  await expect(page.getByTestId('first-line')).toContainText('Lanterns')
  const itsPage = new URL(page.url()).hash.replace('play', 'song')
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText(title)

  // A new version waits, while the old one stays up.
  await writer.goto('/')
  await writer.getByRole('link', { name: title }).first().click()
  await link(writer, 'Publish song').click()
  await expect(writer.getByText('Your song is out there')).toBeVisible()

  await button(writer, 'Take it back').click()
  await button(writer, 'Take it back').click()
  await expect(writer.getByText('Your song is out there')).toHaveCount(0)
  await page.goto('/#/players')
  await page.goto('/')
  await expect(page.getByText(title)).toHaveCount(0)
  await page.goto(`/${itsPage}`)
  await expect(heading(page)).toHaveText("This song isn't here any more")
  // The writer still has it.
  await writer.goto('/')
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
  await expect(writer.getByText('Your song is out there')).toBeVisible()
  await expect(button(writer, 'Publish your changes')).toHaveCount(0)

  await button(writer, 'Edit song').click()
  await writer.locator('.check-line').first().click({ position: { x: 5, y: 5 } })
  await writer.getByRole('button', { name: 'Longer' }).click()
  await button(writer, 'Done').click()
  for (const name of ['Looks right', 'Next', 'Use this tempo']) await button(writer, name).click()
  await expect(writer.getByText("You've changed this song")).toBeVisible()
  await button(writer, 'Publish your changes').click()
  await expect(writer.getByText('Waiting for approval')).toBeVisible()
  await approve()

  // On the copy everyone sees, the writer is shown the way to their own.
  await writer.goto('/')
  await writer.reload()
  await writer.getByRole('searchbox').fill(title)
  await writer.getByRole('link', { name: title }).last().click()
  await expect(writer.getByText('This is your song')).toBeVisible()
  await link(writer, 'Open your copy').click()
  await expect(writer.getByText('Your song is out there')).toBeVisible()
  await expect(button(writer, 'Publish your changes')).toHaveCount(0)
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
  await expect(phone.getByRole('heading', { name: 'Does this look right?' })).toBeVisible()
  await phone.locator('.check-line').first().click({ position: { x: 5, y: 5 } })
  await phone.getByRole('button', { name: 'Longer' }).click()
  await button(phone, 'Done').click()
  for (const name of ['Looks right', 'Next', 'Use this tempo']) await button(phone, name).click()
  await button(phone, 'Publish your changes').click()
  await expect(phone.getByText('Waiting for approval')).toBeVisible()
  // It is a new version of the same song, not a second one.
  await expect(await review(owner, title)).toContainText('A new version of a song that is already up.')
  for (const p of [writer, owner, phone]) await p.context().close()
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
  await link(page, 'Play together').click()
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
  await page.getByRole('link', { name: title }).click()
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
  await writer.goto('/')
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
  await expect(button(page, 'Play')).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r))
  })
  await context.setOffline(true)
  await page.reload()
  await button(page, 'Play').click()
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
      await page.getByRole('radio', { name: theme }).check()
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
    await owner.goto('/#/players')
    await expect(owner.getByRole('link', { name: title })).toBeVisible()
    await check(owner, 'players')
    await owner.getByRole('link', { name: title }).click()
    await button(owner, 'Report this song').click()
    await check(owner, 'song by a player')
    for (const p of [writer, owner]) await p.context().close()
  })
}
