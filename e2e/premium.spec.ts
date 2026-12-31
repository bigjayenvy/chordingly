import { AxeBuilder } from '@axe-core/playwright'
import { googleSignsIn, idToken, REVIEWER } from './google'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from './test'

// What the limits will look like. For now they hold only for these test people.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const blocked = (page: Page) => page.getByRole('heading', { name: 'This is part of premium' })

async function makeSet(page: Page, name: string) {
  await page.goto('/#/new-set')
  await page.getByLabel('Name of the set').fill(name)
  await button(page, 'Make the set').click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}
const limitsOn = (page: Page) => page.evaluate(() => localStorage.setItem('limits', 'on'))
async function check(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
}

test('while premium is free, nothing gets in the way', async ({ page }) => {
  await page.goto('/')
  // Without a day set, nothing on Home talks about paying.
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.getByText(/US\$|February/)).toHaveCount(0)
  await check(page, 'home')
  await makeSet(page, 'One')
  await page.goto('/#/new-set')
  await expect(page.getByText(/Free for everyone|Part of premium/)).toHaveCount(0)
  await makeSet(page, 'Two')
  await page.goto('/#/new-set')
  await page.goto('/#/premium')
  await expect(page.getByText(/free for everyone right now/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Always free' })).toBeVisible()
  await check(page, 'premium')
})

test('Home offers an account, and then premium, to whoever has neither', async ({ page, context }) => {
  await page.goto('/')
  await expect(link(page, 'Upgrade to Premium')).toHaveCount(0)
  await link(page, 'Sign Up for more').click()
  await expect(page.getByRole('radio', { name: 'Sign up' })).toBeChecked()
  await googleSignsIn(context, randomUUID())
  await button(page, 'Continue with Google').click()
  await expect(page.locator('.email')).toBeVisible()
  await page.goto('/#/')
  await expect(link(page, 'Sign Up for more')).toHaveCount(0)
  await link(page, 'Upgrade to Premium').click()
  await expect(page.getByText(/free for everyone right now/)).toBeVisible()
})

test('whoever approves songs has premium, and their account says so', async ({ page, context }) => {
  await googleSignsIn(context, REVIEWER)
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await link(page, 'Plan Premium').click()
  await expect(page.getByText('You have premium, as you approve songs.')).toBeVisible()
  // So there is nothing to buy, and nothing changes for them.
  await expect(page.getByRole('button', { name: /Pay/ })).toHaveCount(0)
  await page.goto('/#/')
  await expect(link(page, 'Upgrade to Premium')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('searchbox')).first()).toBeVisible()
  await expect(page.getByRole('note')).toHaveCount(0)
})

test('with the limits on, the first set is free and older ones are kept', async ({ page }) => {
  await page.goto('/')
  await limitsOn(page)
  await expect(page.getByRole('note')).toHaveCount(0)
  await makeSet(page, 'One')
  await page.goto('/#/new-set')
  await expect(blocked(page)).toBeVisible()
  await expect(page.getByLabel('Name of the set')).toHaveCount(0)
  await check(page, 'blocked')
  // Someone who made two before.
  await page.evaluate(() => localStorage.removeItem('limits'))
  await page.goto('/')
  await makeSet(page, 'Two')
  await limitsOn(page)
  await page.goto('/#/sets')
  await page.reload()
  for (const name of ['One', 'Two']) await expect(page.getByRole('link', { name })).toBeVisible()
  await page.goto('/#/add-to-set/amazing-grace')
  await expect(blocked(page)).toBeVisible()
  await page.getByRole('button', { name: 'Two' }).click()
  await expect(link(page, 'Add songs')).toBeVisible()
  await expect(button(page, 'Start set')).toBeVisible()
})

test('without premium, sync and publishing explain themselves', async ({ page, context }, { project }) => {
  await googleSignsIn(context, `free-publish-${project.name}`)
  await page.goto('/#/add')
  await page.getByRole('textbox').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await expect(blocked(page)).toBeVisible()
  await expect(button(page, 'Turn on sync')).toHaveCount(0)
  await page.goto('/#/songs/own')
  await page.getByRole('link', { name: 'Mine' }).first().click()
  // Ten songs can be published for free. The eleventh is part of premium.
  await page.getByRole('button', { name: 'Edit song' }).click()
  await page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: 'Song details' }).click()
  await page.getByLabel('Composed by').fill('Sam')
  await button(page, 'Done editing').click()
  const has = async (count: number) => {
    const songs = Array.from({ length: count }, (_, i) => ({ source: `my-${i}`, id: i ? `pub-${i}` : undefined, waiting: !i }))
    await page.route('**/account/published', (route) => route.fulfill({ json: { songs: [...songs, { source: 'my-refused', waiting: false }] }, headers: { 'access-control-allow-origin': '*' } }))
    await page.reload()
  }
  await link(page, 'Publish song').click()
  await has(9)
  await expect(page.getByText('9 of 10 free songs published')).toBeVisible()
  await expect(button(page, 'Send for approval')).toBeVisible()
  await has(10)
  await expect(page.getByText('10 of 10 free songs published')).toBeVisible()
  await expect(blocked(page)).toBeVisible()
  await expect(button(page, 'Send for approval')).toHaveCount(0)
})

test('when premium ends, sync pauses and nothing is lost', async ({ page, context }) => {
  await googleSignsIn(context, randomUUID())
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await button(page, 'Turn on sync').click()
  await expect(page.getByText(/^Connected · Synced at/)).toBeVisible()
  await page.route('http://localhost:8787/account', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    // The page may be left while we ask.
    const answer = await route.fetch().then((r) => r.json()).catch(() => undefined)
    if (!answer) return route.abort().catch(() => {})
    return route.fulfill({ json: { ...answer, premium: false }, headers: { 'access-control-allow-origin': '*' } })
  })
  const sent: number[] = []
  page.on('request', (r) => r.url().endsWith('/account/sync') && r.method() === 'POST' && sent.push(r.postDataJSON().changes.length))
  await page.goto('/#/add')
  await page.reload()
  await page.getByRole('textbox').fill('{title: Mine}\n{tempo: 100}\n[G]Sparks are [D]climbing')
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible()
  await page.goto('/#/account')
  await expect(page.getByRole('heading', { name: 'Sync is paused' })).toBeVisible()
  await check(page, 'paused')
  await button(page, 'Sync Now').click()
  await expect.poll(() => sent.length).toBeGreaterThan(1)
  expect(Math.max(...sent)).toBe(0)
  await page.goto('/#/songs/own')
  await expect(page.getByRole('link', { name: 'Mine' }).first()).toBeVisible()
})

test('the server holds the limits by itself', async ({ request }, { project }) => {
  const at = 'http://localhost:8787/account'
  const headers = { Origin: 'http://localhost:4173' }
  const data = { idToken: idToken(`free-server-${project.name}`, 'n'), nonce: 'n' }
  const { token } = await (await request.post(`${at}/sign-in`, { headers, data })).json()
  const mine = { ...headers, Authorization: `Bearer ${token}` }
  expect(await (await request.get(at, { headers: mine })).json()).toMatchObject({ premium: false })
  await request.delete(`${at}/songs`, { headers: mine })
  await request.put(`${at}/check`, { headers: mine, data: { check: 'c' } })
  const sync = async (changes: object[]) =>
    (await request.post(`${at}/sync`, { headers: mine, data: { check: 'c', cursor: 0, changes } })).status()
  expect(await sync([{ id: 'a'.repeat(43), data: 'AAAA', base: 0 }])).toBe(402)
  expect(await sync([])).toBe(200)
  const song = {
    title: 'T', composer: 'C', capo: 0, bpm: 90, beatsPerBar: 4, barsPerLine: 4, pickupBeats: 0,
    sections: [{ name: 'Verse', lines: [{ lyric: 'la', chords: [] }] }],
  }
  const publish = async (n: number) =>
    (await request.post(`${at}/published`, { headers: mine, data: { source: `my-${n}`, song: { ...song, listen: { spotify: 'https://evil.example/x' } }, agreed: true } })).status()
  const takeBack = (n: number) => request.delete(`${at}/published/my-${n}`, { headers: mine })
  for (let n = 0; n < 12; n++) await takeBack(n)
  for (let n = 0; n < 10; n++) expect(await publish(n), `song ${n}`).toBe(200)
  expect(await publish(10)).toBe(402)
  // One of the ten can still be corrected, and taking one back makes room.
  expect(await publish(3)).toBe(200)
  await takeBack(4)
  expect(await publish(10)).toBe(200)
  for (let n = 0; n < 12; n++) await takeBack(n)
})
