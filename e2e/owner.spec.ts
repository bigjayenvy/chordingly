import { AxeBuilder } from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import { googleSignsIn } from './google'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const check = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
}
/** As it is for everyone outside the tests. */
const forReal = (page: Page) => page.addInitScript(() => localStorage.setItem('no-account', 'off'))

async function toTempo(page: Page, artist = 'The Embers') {
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: Mine}\n{tempo: 61}\n[Verse]\n[G]Sparks are [D]climbing\n[C]Nobody hurries to[G]night\n[G]Somebody hums a [D]tune')
  await button(page, 'Next').click()
  await button(page, 'Looks right').click()
  await page.getByLabel('Originally played by').fill(artist)
  await button(page, 'Next').click()
  await expect(page.getByRole('heading', { name: 'Tap along' })).toBeVisible()
}

test('adding songs and set-lists needs an account, and goes on after signing in', async ({ page, context }) => {
  await forReal(page)
  await page.goto('/')
  await link(page, 'Add a Song').click()
  await expect(page.getByText("It's free, and you need it to add songs.")).toBeVisible()
  await expect(page.locator('textarea')).toHaveCount(0)
  await button(page, 'Back').click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  for (const hash of ['#/new-set', '#/add-to-set/amazing-grace']) {
    await page.goto(`/${hash}`)
    await expect(page.getByText("It's free, and you need it to make set-lists.")).toBeVisible()
  }
  await check(page)
  // Playing needs none.
  await page.goto('/#/song/amazing-grace')
  await expect(button(page, 'Play')).toBeVisible()

  await googleSignsIn(context, randomUUID())
  await page.goto('/#/add')
  await button(page, 'Continue with Google').click()
  await expect(page.getByRole('heading', { name: 'Add a song' })).toBeVisible()
  expect(page.url()).toMatch(/#\/add$/)
  // A new account has nothing to unlock.
  await page.goto('/#/account')
  await expect(button(page, 'Turn on sync')).toBeVisible()
  await expect(page.getByText('Unlock your songs')).toHaveCount(0)
})

test('an account without songs is never locked, and one with a song is', async ({ page, browser }) => {
  test.slow()
  const person = randomUUID()
  await googleSignsIn(page.context(), person)
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await button(page, 'Turn on sync').click()
  const told = page.waitForResponse((r) => r.url().endsWith('/account/empty') && r.request().method() === 'PUT')
  await expect(page.getByText(/^Connected · Synced at/)).toBeVisible()
  await told
  const newDevice = async () => {
    const context = await browser.newContext()
    await googleSignsIn(context, person)
    const other = await context.newPage()
    await other.goto('/#/account')
    await button(other, 'Continue with Google').click()
    return other
  }
  const second = await newDevice()
  await expect(button(second, 'Turn on sync')).toBeVisible()
  await expect(second.getByText('Unlock your songs')).toHaveCount(0)
  await button(second, 'Turn on sync').click()
  await expect(second.getByText(/^Connected · Synced at/)).toBeVisible()
  await second.goto('/#/new-set')
  await second.getByLabel('Name of the set').fill('Friday')
  await button(second, 'Make the set').click()
  await expect(second.getByRole('heading', { name: 'Friday' })).toBeVisible()
  await second.goto('/#/account')
  await button(second, 'Sync Now').click()
  // Now there is something to lose.
  await expect(async () => {
    const third = await newDevice()
    await expect(third.getByText('Unlock your songs')).toBeVisible({ timeout: 2000 })
    await third.context().close()
  }).toPass()
  await second.context().close()
})

test('the bars stand in the box of the lit line, for whoever made the song', async ({ page }) => {
  test.slow()
  await toTempo(page)
  await button(page, 'Use this tempo').click()
  await button(page, 'Play').click()
  const bars = page.getByRole('group', { name: 'Bars for this line' })
  await expect(bars).toBeVisible()
  await expect(bars).toContainText('4')
  const line = page.getByTestId('line-now')
  await expect(line).toContainText('Sparks')
  await bars.getByRole('button', { name: 'One bar more' }).click()
  await expect(bars).toContainText('5')
  // It goes on playing, and the controls stay out of the way.
  await expect(page.locator('main.player')).toHaveAttribute('data-status', 'playing')
  await expect(page.getByTestId('controls')).toHaveAttribute('inert')
  const [box, lit] = [(await bars.boundingBox())!, (await line.boundingBox())!]
  expect(box.y).toBeGreaterThan(60)
  // Below the words, at the end of the box.
  const words = (await line.locator('.segment-text').last().boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(words.y + words.height)
  expect(box.y + box.height).toBeLessThanOrEqual(lit.y + lit.height)
  expect(lit.x + lit.width - box.x - box.width).toBeLessThan(16)
  await expect(line).toContainText('5 bars')
  await check(page)
  // Tapping on until the line is over leaves the next one alone.
  const less = bars.getByRole('button', { name: 'One bar less' })
  for (let i = 0; i < 30 && (await line.textContent())!.includes('Sparks'); i++) await less.click()
  await expect(line).toContainText('Nobody')
  for (let i = 0; i < 2; i++) await less.click()
  await expect(bars).toContainText('4')
  // Kept in the song.
  await page.reload()
  await expect(line).toContainText('Sparks')
  await expect(bars).not.toContainText('4')

  // A song someone else made has none.
  await page.goto('/#/play/amazing-grace')
  await expect(line).toBeVisible()
  await expect(bars).toHaveCount(0)
})

test('the song page and the tempo page fit on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile)
  for (const [width, height] of [[375, 553], [390, 664], [430, 743]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/song/bahay-kubo')
    const play = (await button(page, 'Play').boundingBox())!
    expect(play.y + play.height, `Play at ${width}`).toBeLessThanOrEqual(height)
    // On one line, crown and all.
    expect((await link(page, 'Share and Play').boundingBox())!.height, `at ${width}`).toBeLessThan(52)
  }
})

/** Answers as the databases do. `tempos` are the measurements. */
async function databases(page: Page, tempos: number[] | 'down') {
  await page.unrouteAll()
  await page.route(/(music|acoustic)brainz\.org/, (route) => {
    const url = route.request().url()
    if (tempos === 'down') return route.fulfill({ status: 404, json: {} })
    if (url.includes('acousticbrainz')) {
      return route.fulfill({ json: { r1: Object.fromEntries(tempos.map((bpm, i) => [i, { rhythm: { bpm } }])) } })
    }
    const recordings = [{ id: 'r1', title: 'Mine', releases: [{}], 'artist-credit': [{ name: 'The Embers', artist: { name: 'The Embers' } }] }]
    return route.fulfill({ json: url.includes('query=') ? { recordings } : {} })
  })
}

test('the tempo is checked online, and only changed when that is sure', async ({ page }) => {
  test.slow()
  await databases(page, 'down')
  await toTempo(page)
  const circle = page.locator('.tap-circle')
  const look = button(page, 'Check the tempo online')
  await look.click()
  await expect(page.getByText("We couldn't reach the song databases.")).toBeVisible()

  // One measurement is only a hint.
  await databases(page, [129])
  await look.click()
  await expect(page.getByText("We found 129 BPM, but we aren't sure: only one recording was measured.")).toBeVisible()
  await expect(circle).toContainText('61')
  await expect(link(page, 'Search the web for it')).toHaveAttribute('href', 'https://www.google.com/search?q=Mine+The+Embers+BPM')
  await check(page)

  await databases(page, [120, 120.2, 60, 97])
  await look.click()
  await expect(page.getByText('3 of 4 measurements agree on 120 BPM, so we changed it.')).toBeVisible()
  await expect(circle).toContainText('120')
  await button(page, 'Back to 61 BPM').click()
  await expect(circle).toContainText('61')
  await button(page, 'Use 120 BPM').click()
  await expect(circle).toContainText('120')
})

test('the web can be asked who composed a song', async ({ page }) => {
  await page.goto('/#/add')
  await page.locator('textarea').fill('{title: Mine}\n[G]Sparks are [D]climbing')
  await button(page, 'Next').click()
  await button(page, 'Looks right').click()
  const search = link(page, 'Search the web for the composer')
  await expect(page.getByLabel('Composed by')).toBeVisible()
  await expect(search).toHaveCount(0)
  await page.getByLabel('Originally played by').fill('The Embers')
  await expect(search).toHaveAttribute('href', 'https://www.google.com/search?q=who+composed+Mine+by+The+Embers')
  await expect(search).toHaveAttribute('target', '_blank')
  // Beside the name of the field, and not over it.
  const [name, there, field] = await Promise.all([page.getByText('Composed by', { exact: true }), search, page.getByLabel('Composed by')].map(async (one) => (await one.boundingBox())!))
  expect(there!.x).toBeGreaterThan(name!.x + name!.width)
  expect(Math.abs(there!.y + there!.height / 2 - name!.y - name!.height / 2)).toBeLessThan(4)
  expect(there!.y + there!.height).toBeLessThan(field!.y + 14)
})

test('leading a group is part of premium, and the server says so too', async ({ page, context }, { project }) => {
  await page.goto('/#/song/amazing-grace')
  await expect(link(page, 'Share and Play')).toHaveAttribute('aria-description', 'Part of premium')
  await googleSignsIn(context, `free-lead-${project.name}`)
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await expect(link(page, 'Plan Free')).toBeVisible()
  await page.goto('/#/together/amazing-grace')
  await expect(page.getByRole('heading', { name: 'This is part of premium' })).toBeVisible()
  await expect(button(page, 'Make a link')).toHaveCount(0)
  await check(page)
  const answer = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open('chordingly')
      open.onsuccess = () => resolve(open.result)
    })
    const { token } = await new Promise<{ token: string }>((resolve) => {
      const get = db.transaction('settings').objectStore('settings').get('account')
      get.onsuccess = () => resolve(get.result as { token: string })
    })
    const socket = new WebSocket('ws://localhost:8787/room/abcdef')
    await new Promise((resolve) => (socket.onopen = resolve))
    socket.send(JSON.stringify({ type: 'lead', secret: 'long enough to be a secret', name: 'Sam', token }))
    return new Promise((resolve) => (socket.onmessage = (event) => resolve(JSON.parse(String(event.data)))))
  })
  expect(answer).toEqual({ type: 'premium' })
})
