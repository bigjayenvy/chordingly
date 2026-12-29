import { AxeBuilder } from '@axe-core/playwright'
import { randomUUID } from 'node:crypto'
import type { Browser } from '@playwright/test'
import { googleSignsIn, idToken } from './google'
import { chooseTheme, expect, test, type Page } from './test'

// Real devices, the real server and real locking. Only Google is played by us.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const code = async (page: Page) => {
  await button(page, 'View').click()
  const text = (await page.locator('.recovery-code').textContent())!
  await button(page, 'Hide').click()
  return text
}
/** Opens the player's own songs, without a reload. */
async function toOwnSongs(page: Page) {
  await page.goto('/#/songs/own')
  await expect(page.getByRole('heading', { name: 'Your songs' })).toBeVisible()
}
const own = (page: Page, title: string) => page.locator('.song-card').getByText(title, { exact: true })
const synced = (page: Page) => expect(page.getByText(/^Connected · Synced at/)).toBeVisible()

async function device(browser: Browser, person: string) {
  const context = await browser.newContext()
  await googleSignsIn(context, person)
  return context.newPage()
}
async function signIn(page: Page) {
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await expect(page.locator('.email')).toBeVisible()
}
async function addSong(page: Page, title: string, words = 'Sparks are') {
  await page.goto('/#/add')
  await page.getByRole('textbox').fill(`{title: ${title}}\n{tempo: 100}\n[G]${words} [D]climbing`)
  for (const name of ['Next', 'Looks right', 'Next', 'Use this tempo']) await button(page, name).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
async function syncNow(page: Page) {
  await page.goto('/#/account')
  // Its time only shows minutes, so watch the request.
  const done = page.waitForResponse((r) => r.url().endsWith('/account/sync') && r.ok())
  await button(page, 'Sync Now').click()
  await done
  await synced(page)
}

test('songs and sets reach a second device, locked on the way', async ({ page, context, browser, baseURL }) => {
  test.slow()
  const person = randomUUID()
  const sent: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!)) sent.push(r.url() + JSON.stringify(r.headers()) + (r.postData() ?? ''))
  })
  await googleSignsIn(context, person)
  await addSong(page, 'Mine')
  await link(page, 'Add to set').click()
  await page.getByLabel('Name of the set').fill('Friday')
  await button(page, 'Make a new set').click()
  await expect(page.getByRole('heading', { name: 'Friday' })).toBeVisible()
  await signIn(page)
  await expect(page.getByText(`${person}@example.com`)).toBeVisible()
  // Google's proof must not stay in the address or the history.
  expect(page.url()).toBe(`${baseURL}/#/account`)
  await button(page, 'Turn on sync').click()
  await synced(page)
  const key = await code(page)
  expect(key).toMatch(/^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/)

  const other = await device(browser, person)
  await addSong(other, 'From the other')
  await signIn(other)
  await other.getByLabel('Recovery code').fill('0000-0000-0000-0000-0000-0000-00')
  await button(other, 'Unlock').click()
  await expect(other.getByText("That code doesn't open your songs.")).toBeVisible()
  await other.getByLabel('Recovery code').fill(key.toLowerCase())
  await button(other, 'Unlock').click()
  await synced(other)
  // Shown without a reload.
  await toOwnSongs(other)
  await expect(own(other, 'Mine')).toBeVisible()
  await link(other, 'Set-lists').click()
  await other.getByRole('link', { name: 'Friday' }).click()
  await expect(other.locator('.set-songs a .label')).toHaveText(['Mine'])

  await syncNow(page)
  await toOwnSongs(page)
  await expect(own(page, 'From the other')).toBeVisible()

  // Deleting reaches the other device too.
  await other.goto('/')
  await other.getByRole('link', { name: /^From the other/ }).click()
  await button(other, 'Delete song').click()
  await button(other, 'Delete').click()
  await expect(other.getByRole('searchbox')).toBeVisible()
  await expect(other.getByText('From the other')).toHaveCount(0)
  await syncNow(other)
  await syncNow(page)
  await toOwnSongs(page)
  await expect(page.getByText('From the other')).toHaveCount(0)

  // Nothing left this device that says what is in it, or how to open it.
  const all = sent.filter((r) => !r.startsWith('https://accounts.google.com')).join()
  expect(all).toContain('/account/sync')
  expect(all).not.toMatch(/Mine|Friday|Sparks|climbing|From the other|example\.com/)
  expect(all).not.toContain(key)
  expect(all).not.toContain(key.replaceAll('-', ''))
  await other.context().close()
})

test('a name and photo show on every device, and leave it only locked', async ({ page, context, browser }) => {
  const person = randomUUID()
  const sent: string[] = []
  page.on('request', (r) => r.url().includes('/account/') && sent.push(r.postData() ?? ''))
  await googleSignsIn(context, person)
  await signIn(page)
  await button(page, 'Edit Profile').click()
  await page.getByLabel('Your name').fill('Kahel')
  await page.locator('.photo-change input').setInputFiles({ name: 'me.txt', mimeType: 'text/plain', buffer: Buffer.from('no picture') })
  await expect(page.getByText("We can't read that picture.")).toBeVisible()
  await page.locator('.photo-change input').setInputFiles('public/icon-192.png')
  await expect(page.getByRole('img', { name: 'Your photo' })).toHaveAttribute('src', /^data:image\/jpeg/)
  await button(page, 'Save profile').click()
  await expect(page.locator('.profile-name')).toHaveText('Kahel')
  await button(page, 'Turn on sync').click()
  await synced(page)
  await expect(page.locator('.recovery-code')).toHaveText('•••• •••• ••••')
  const key = await code(page)

  const other = await device(browser, person)
  await signIn(other)
  await other.getByLabel('Recovery code').fill(key)
  await button(other, 'Unlock').click()
  await expect(other.locator('.profile-name')).toHaveText('Kahel')
  await expect(other.getByRole('img', { name: 'Your photo' })).toBeVisible()
  await expect(link(other, 'Plan Free')).toBeVisible()
  // Each device sees the other, until it signs out.
  await expect(other.locator('.device').getByText(/^Last synced/)).toHaveCount(1)
  await syncNow(page)
  await expect(page.getByRole('heading', { name: 'Your Devices (2)' })).toBeVisible()
  await button(other, 'Sign out').click()
  await button(other, 'Sign out').click()
  await expect(button(other, 'Continue with Google')).toBeVisible()
  await syncNow(page)
  await expect(page.getByRole('heading', { name: 'Your Devices (1)' })).toBeVisible()
  expect(sent.join()).toContain('changes')
  expect(sent.join()).not.toMatch(/Kahel|data:image|iPhone|Android|Windows|Computer/)
  await other.context().close()
})

test('syncing can wait for Wi-Fi, where the browser can tell', async ({ page, context }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { type: 'cellular' } }))
  await googleSignsIn(context, randomUUID())
  await signIn(page)
  await button(page, 'Turn on sync').click()
  await synced(page)
  await page.getByRole('switch', { name: 'Sync over Wi-Fi only' }).check()
  let sent = 0
  page.on('request', (r) => r.url().endsWith('/account/sync') && sent++)
  await addSong(page, 'Later')
  await page.waitForTimeout(2_500)
  expect(sent).toBe(0)
  // Asking for it still works.
  await syncNow(page)
  expect(sent).toBeGreaterThan(0)
})

test('a scanned code unlocks a device, also when signing in comes after', async ({ page, context, browser }) => {
  const person = randomUUID()
  await googleSignsIn(context, person)
  await addSong(page, 'Mine')
  await signIn(page)
  await button(page, 'Turn on sync').click()
  await synced(page)
  await button(page, 'Pair Device').click()
  await expect(page.getByRole('img', { name: 'QR code to pair a device' })).toBeVisible()

  const other = await device(browser, person)
  await other.goto(`/#/unlock/${await code(page)}`)
  await expect(button(other, 'Continue with Google')).toBeVisible()
  expect(other.url()).not.toContain('unlock')
  await button(other, 'Continue with Google').click()
  await synced(other)
  await toOwnSongs(other)
  await expect(own(other, 'Mine')).toBeVisible()
  await other.context().close()
})

test('changes made without a signal sync later', async ({ page, context }) => {
  await googleSignsIn(context, randomUUID())
  await signIn(page)
  await button(page, 'Turn on sync').click()
  await synced(page)
  await context.setOffline(true)
  await addSong(page, 'Written in the woods')
  const done = page.waitForRequest((r) => r.url().endsWith('/account/sync') && r.postDataJSON().changes.length === 1)
  await context.setOffline(false)
  await done
})

test('signing out keeps the songs, and starting again needs no old code', async ({ page, context }) => {
  await googleSignsIn(context, randomUUID())
  await addSong(page, 'Mine')
  await signIn(page)
  await button(page, 'Turn on sync').click()
  await synced(page)
  const old = await code(page)
  await button(page, 'Sign out').click()
  await button(page, 'Sign out').click()
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Mine' }).first()).toBeVisible()

  await signIn(page)
  await expect(page.getByText('Unlock your songs')).toBeVisible()
  await button(page, 'I lost my code').click()
  await button(page, 'Start again').click()
  await button(page, 'Turn on sync').click()
  await synced(page)
  expect(await code(page)).not.toBe(old)

  await button(page, 'Delete account').click()
  await button(page, 'Delete account').click()
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Mine' }).first()).toBeVisible()
})

for (const answer of ['cancel', 'wrong state'] as const) {
  test(`coming back from Google with "${answer}" signs nobody in`, async ({ page, context }) => {
    await googleSignsIn(context, randomUUID(), answer)
    await page.goto('/#/account')
    await button(page, 'Continue with Google').click()
    await expect(page.getByText("You weren't signed in. Try again.")).toBeVisible()
    await expect(button(page, 'Continue with Google')).toBeVisible()
  })
}

test('the server refuses forged sign-ins, strangers and other sites', async ({ request }) => {
  const site = { Origin: 'http://localhost:4173' }
  const at = 'http://localhost:8787/account'
  const tryToken = async (token: string, nonce = 'n') =>
    (await request.post(`${at}/sign-in`, { headers: site, data: { idToken: token, nonce } })).status()
  const person = randomUUID()
  expect(await tryToken(idToken(person, 'n'))).toBe(200)
  const [head, body, signature] = idToken(person, 'n').split('.')
  const other = idToken(randomUUID(), 'n').split('.')
  const forged = {
    'another app': idToken(person, 'n', { aud: 'someone-else' }),
    'another issuer': idToken(person, 'n', { iss: 'https://evil.example' }),
    'too old': idToken(person, 'n', { exp: 1000 }),
    'another nonce': idToken(person, 'm'),
    'no signature': `${head}.${body}.`,
    'swapped person': `${head}.${other[1]}.${signature}`,
    'no algorithm': idToken(person, 'n', {}, 'none'),
    nonsense: 'a.b.c',
  }
  for (const [name, token] of Object.entries(forged)) expect(await tryToken(token), name).toBe(401)

  const { token } = await (await request.post(`${at}/sign-in`, { headers: site, data: { idToken: idToken(person, 'n'), nonce: 'n' } })).json()
  const get = async (authorization: string, origin = site.Origin) =>
    (await request.get(at, { headers: { Origin: origin, Authorization: authorization } })).status()
  expect(await get(`Bearer ${token}`)).toBe(200)
  expect(await get(`Bearer ${token}`, 'https://evil.example')).toBe(403)
  expect(await get('')).toBe(401)
  // Right person, wrong secret.
  expect(await get(`Bearer ${token.split('.')[0]}.${'0'.repeat(64)}`)).toBe(401)
  // A key that is not this account's can't write to it.
  const sync = await request.post(`${at}/sync`, {
    headers: { ...site, Authorization: `Bearer ${token}` },
    data: { check: 'x', cursor: 0, changes: [] },
  })
  expect(sync.status()).toBe(409)
})

for (const theme of ['Campfire', 'Daylight']) {
  test(`account screens have no known accessibility problems in ${theme}`, async ({ page, context }) => {
    const check = async (screen: string) => {
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze()
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
    }
    await page.goto('/')
    await chooseTheme(page, theme)
    await page.goto('/#/account')
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await button(page, 'Edit Profile').click()
    await check('signed out')
    await page.locator('.photo-change input').setInputFiles('public/icon-192.png')
    await expect(page.getByRole('img', { name: 'Your photo' })).toBeVisible()
    await googleSignsIn(context, randomUUID())
    await signIn(page)
    await expect(button(page, 'Turn on sync')).toBeVisible()
    await check('new')
    await button(page, 'Turn on sync').click()
    await synced(page)
    await button(page, 'Pair Device').click()
    await check('on')
    await button(page, 'Sign out').click()
    await button(page, 'Sign out').click()
    await signIn(page)
    await button(page, 'I lost my code').click()
    await check('locked')
  })
}
