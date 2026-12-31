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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your songs')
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
  await button(other, 'Use my recovery code instead').click()
  await other.getByLabel('Recovery code').fill('0000-0000-0000-0000-0000-0000-00')
  await button(other, 'Unlock').click()
  await expect(other.getByText("That code doesn't open your songs.")).toBeVisible()
  await other.getByLabel('Recovery code').fill(key.toLowerCase())
  await button(other, 'Unlock').click()
  await synced(other)
  // Shown without a reload.
  await toOwnSongs(other)
  await expect(own(other, 'Mine')).toBeVisible()
  await other.goto('/#/sets')
  await other.getByRole('link', { name: 'Friday' }).click()
  await expect(other.locator('.set-songs a .label')).toHaveText(['Mine'])

  await syncNow(page)
  await toOwnSongs(page)
  await expect(own(page, 'From the other')).toBeVisible()

  // Deleting reaches the other device too.
  await other.goto('/#/songs/own')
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
  await button(page, 'Edit profile').click()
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
  await button(other, 'Use my recovery code instead').click()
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

test('two accounts on one phone each have their own name and photo', async ({ page, context }) => {
  const [ann, ben] = [randomUUID(), randomUUID()]
  const name = page.locator('.profile-name')
  const leave = async () => {
    await button(page, 'Sign out').click()
    await button(page, 'Sign out').click()
    await expect(button(page, 'Continue with Google')).toBeVisible()
  }
  const enter = async (person: string) => {
    await context.unroute('https://accounts.google.com/**')
    await googleSignsIn(context, person)
    await signIn(page)
    await expect(page.locator('.email')).toHaveText(`${person}@example.com`)
  }
  const rename = async (to: string) => {
    await button(page, 'Edit profile').click()
    await page.getByLabel('Your name').fill(to)
    await button(page, 'Save profile').click()
    await expect(name).toHaveText(to)
  }
  await enter(ann)
  await rename('Ann')
  await button(page, 'Turn on sync').click()
  await synced(page)
  await leave()
  await enter(ben)
  await expect(page.getByRole('heading', { name: 'Turn on sync' })).toBeVisible()
  await expect(name).toHaveText('Your name')
  await rename('Ben')
  await leave()
  await enter(ann)
  await expect(name).toHaveText('Ann')
  await leave()
  await enter(ben)
  await expect(name).toHaveText('Ben')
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

const asks = (page: Page) => page.getByRole('region', { name: 'New device' })
/** As when the player comes back to a screen that was left open. */
const lookBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))

test('another device unlocks a new one with a tap', async ({ page, context, browser }) => {
  test.slow()
  const person = randomUUID()
  const sent: string[] = []
  await googleSignsIn(context, person)
  await addSong(page, 'Mine')
  await signIn(page)
  await button(page, 'Turn on sync').click()
  await synced(page)
  const key = await code(page)
  await page.goto('/')
  page.on('request', (r) => r.url().includes('/account/unlock') && sent.push(r.postData() ?? ''))

  const other = await device(browser, person)
  other.on('request', (r) => r.url().includes('/account/unlock') && sent.push(r.postData() ?? ''))
  await signIn(other)
  await expect(other.getByText('Open Chordingly on a device that already syncs.')).toBeVisible()
  await lookBack(page)
  await expect(asks(page).getByRole('heading')).toHaveText(/^\s*Unlock this .+\?$/)
  await expect(other.locator('.match')).toHaveText(/^\d{4}$/)
  await expect(asks(page).locator('.match')).toHaveText((await other.locator('.match').textContent())!)

  // A no keeps it locked, and it may ask again.
  await button(page, 'Not me').click()
  await expect(asks(page).getByText('Your songs stay locked there.')).toBeVisible()
  await expect(other.getByText('Your other device said no')).toBeVisible()
  await button(other, 'Ask again').click()
  await expect(other.getByText('Open Chordingly on a device that already syncs.')).toBeVisible()
  // Never over a song.
  await page.goto('/#/play/tiny-sun')
  await lookBack(page)
  await expect(asks(page)).toHaveCount(0)
  await page.goto('/')
  await expect(async () => {
    await lookBack(page)
    await expect(button(page, 'Approve')).toBeVisible({ timeout: 1000 })
  }).toPass()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  await button(page, 'Approve').click()
  await synced(other)
  await toOwnSongs(other)
  await expect(own(other, 'Mine')).toBeVisible()
  await expect(asks(page).getByText(/ is unlocked\.$/)).toBeVisible()
  // The server passed it on without being able to read it.
  expect(sent.join()).toContain('"code"')
  expect(sent.join()).not.toContain(key)
  expect(sent.join()).not.toMatch(/iPhone|Android|Computer|Windows/)
  await other.context().close()
})

test('the server takes each step of an unlock once and in turn', async ({ request }) => {
  const at = 'http://localhost:8787/account'
  const Origin = 'http://localhost:4173'
  const signedIn = await request.post(`${at}/sign-in`, { headers: { Origin }, data: { idToken: idToken(randomUUID(), 'n'), nonce: 'n' } })
  const { token } = (await signedIn.json()) as { token: string }
  const headers = { Origin, Authorization: `Bearer ${token}` }
  const put = async (data: object) => (await request.put(`${at}/unlock`, { headers, data })).status()
  expect((await request.get(`${at}/unlock`, { headers: { Origin } })).status()).toBe(401)
  const { id } = (await (await request.post(`${at}/unlock`, { headers, data: { promise: 'p' } })).json()) as { id: string }
  expect(await put({ id, code: 'c' })).toBe(409)
  expect(await put({ id, key: 'k', nonce: 'n', about: 'a' })).toBe(409)
  expect(await put({ id: 'other', helper: 'h' })).toBe(409)
  expect(await put({ id, helper: 'h' })).toBe(200)
  expect(await put({ id, helper: 'h2' })).toBe(409)
  expect(await put({ id, key: 'k', nonce: 'n', about: 'a' })).toBe(200)
  expect(await put({ id, key: 'k2', nonce: 'n', about: 'a' })).toBe(409)
  expect(await put({ id, code: 'not base64!' })).toBe(400)
  expect(await put({ id, code: 'c' })).toBe(200)
  expect(await put({ id, code: 'c2' })).toBe(409)
  await request.delete(`${at}/unlock`, { headers })
  expect(await (await request.get(`${at}/unlock`, { headers })).json()).toEqual({})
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
  await page.goto('/#/songs/own')
  await expect(page.getByRole('link', { name: 'Mine' }).first()).toBeVisible()

  await signIn(page)
  await expect(page.getByText('Unlock your songs')).toBeVisible()
  await button(page, 'Use my recovery code instead').click()
  await button(page, 'I lost my code').click()
  await button(page, 'Start again').click()
  await button(page, 'Turn on sync').click()
  await synced(page)
  expect(await code(page)).not.toBe(old)

  await button(page, 'Delete account').click()
  await button(page, 'Delete account').click()
  await expect(button(page, 'Continue with Google')).toBeVisible()
  await page.goto('/#/songs/own')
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
    await expect(button(page, 'Sign in')).toBeVisible()
    await check('sign in')
    await page.getByRole('radio', { name: 'Sign up' }).check()
    await check('sign up')
    await page.getByRole('radio', { name: 'Sign in' }).check()
    await button(page, 'Forgot password?').click()
    await check('forgot password')
    await button(page, 'Back').click()
    await googleSignsIn(context, randomUUID())
    await signIn(page)
    await expect(button(page, 'Turn on sync')).toBeVisible()
    await button(page, 'Edit profile').click()
    await page.locator('.photo-change input').setInputFiles('public/icon-192.png')
    await expect(page.getByRole('img', { name: 'Your photo' })).toBeVisible()
    await check('new')
    await button(page, 'Turn on sync').click()
    await synced(page)
    await button(page, 'Pair Device').click()
    await check('on')
    await button(page, 'Sign out').click()
    await button(page, 'Sign out').click()
    await signIn(page)
    await button(page, 'Use my recovery code instead').click()
  await button(page, 'I lost my code').click()
    await check('locked')
  })
}

test.describe('signing in with a password', () => {
  const at = 'http://localhost:8787/account'
  const site = { Origin: 'http://localhost:4173' }
  const codeFor = async (page: Page, to: string) =>
    ((await (await page.request.get(`http://localhost:8790/test/mail?to=${encodeURIComponent(to)}`)).json()) as { text: string }).text.match(/\d{6}/)![0]
  /** What a device sends for a password, which is never the password. */
  const sent = (password: string) => password.padEnd(43, '_')
  const fill = async (page: Page, email: string, password: string, name = 'Password') => {
    await page.getByRole('textbox', { name: 'Email' }).fill(email)
    await page.getByLabel(name, { exact: true }).fill(password)
  }

  test('signing up asks for a code, and the password opens it from then on', async ({ page, browser }) => {
    test.slow()
    const email = `sam-${randomUUID()}@example.com`
    const out: string[] = []
    page.on('request', (r) => r.url().startsWith(at) && out.push(r.postData() ?? ''))
    await page.goto('/')
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Account' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in')
    await page.getByRole('radio', { name: 'Sign up' }).check()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign up')
    await expect(page.getByText('Personalize Accent')).toHaveCount(0)
    // Google is there too, but second.
    await expect(button(page, 'Continue with Google')).not.toHaveClass(/main/)
    await button(page, 'Sign up').click()
    await expect(page.getByText('Type your email address first.')).toBeVisible()
    await fill(page, ` ${email.toUpperCase()} `, 'password1')
    await button(page, 'Sign up').click()
    await expect(page.getByText('That one is too easy to guess.')).toBeVisible()
    await page.getByLabel('Password', { exact: true }).fill('three warm coals')
    await button(page, 'Show password').click()
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
    await button(page, 'Sign up').click()
    await expect(page.getByLabel('Code')).toBeFocused()

    // Nothing opens before the address is confirmed.
    const other = await (await browser.newContext()).newPage()
    await other.goto('/#/account')
    await other.getByRole('radio', { name: 'Sign in' }).check()
    await fill(other, email, 'three warm coals')
    await button(other, 'Sign in').click()
    await expect(other.getByText("That email and password don't go together.")).toBeVisible()

    const code = await codeFor(page, email)
    await page.getByLabel('Code').fill(code === '000000' ? '000001' : '000000')
    await button(page, 'Confirm').click()
    await expect(page.getByText("That code isn't right")).toBeVisible()
    await page.getByLabel('Code').fill(code)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account')
    await expect(page.locator('.email')).toHaveText(email)
    await button(page, 'Turn on sync').click()
    await synced(page)
    await page.reload()
    await synced(page)

    await button(other, 'Sign in').click()
    await expect(other.locator('.email')).toHaveText(email)
    // Nothing is in this account yet, so there is nothing to unlock.
    await expect(button(other, 'Turn on sync')).toBeVisible()
    // The password itself never left.
    expect(out.join()).not.toMatch(/three|coals|password1/)

    // Forgotten: a new one, with a code, which signs the others out.
    await button(page, 'Sign out').click()
    await button(page, 'Sign out').click()
    await page.getByRole('radio', { name: 'Sign in' }).check()
    await button(page, 'Forgot password?').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set a new password')
    await fill(page, email, 'four cold stones', 'New password')
    await button(page, 'Email me the numbers').click()
    await expect(page.getByLabel('Code')).toBeFocused()
    await page.getByLabel('Code').fill(await codeFor(page, email))
    await button(page, 'Confirm').click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account')
    await other.reload()
    await expect(other.getByText('You were signed out. Sign in again to keep syncing.')).toBeVisible()
    await expect(other.getByRole('heading', { level: 1 })).toHaveText('Sign in')
    await fill(other, email, 'three warm coals')
    await button(other, 'Sign in').click()
    await expect(other.getByText("That email and password don't go together.")).toBeVisible()
    await other.context().close()
  })

  test('on a phone, Google shows without scrolling', async ({ page, isMobile }) => {
    test.skip(!isMobile)
    // What Safari and Chrome leave on an iPhone SE, 14 and 14 Plus.
    for (const [width, height] of [[375, 553], [390, 664], [430, 743]] as const) {
      await page.setViewportSize({ width, height })
      await page.goto('/#/account')
      for (const way of ['Sign in', 'Sign up']) {
        await page.getByRole('radio', { name: way }).check()
        const box = (await button(page, 'Continue with Google').boundingBox())!
        // Signing up says how long a password is, so there an SE scrolls a little.
        if (way === 'Sign in' || height > 600) expect(box.y + box.height, `${way} at ${width}`).toBeLessThanOrEqual(height)
        expect(box.height).toBeGreaterThanOrEqual(48)
      }
    }
  })

  test('the same person has one account, with a password and with Google', async ({ request, page }) => {
    const number = async (answer: Awaited<ReturnType<typeof request.post>>) => ((await answer.json()) as { token: string }).token.split('.')[0]
    const byEmail = async (email: string) => {
      expect((await request.post(`${at}/email`, { headers: site, data: { email } })).status()).toBe(200)
      const first = await number(await request.post(`${at}/email/code`, { headers: site, data: { email, code: await codeFor(page, email), password: sent('mine') } }))
      expect(await number(await request.post(`${at}/log-in`, { headers: site, data: { email, password: sent('mine') } }))).toBe(first)
      return first
    }
    const byGoogle = async (person: string, email: string) => {
      const token = idToken(person, 'n', { email, email_verified: true })
      return number(await request.post(`${at}/sign-in`, { headers: site, data: { idToken: token, nonce: 'n' } }))
    }
    // Google first, and email first.
    const [ann, ben, cat] = [randomUUID(), randomUUID(), randomUUID()]
    const first = await byGoogle(ann, `${ann}@gmail.com`)
    expect(await byEmail(`${ann}@gmail.com`)).toBe(first)
    const second = await byEmail(`${ben}@gmail.com`)
    expect(await byGoogle(ben, `${ben}@gmail.com`)).toBe(second)
    expect(await byGoogle(ben, `${ben}@gmail.com`)).toBe(second)
    // An address that Google doesn't look after may be someone else's by now.
    expect(await byEmail(`${cat}@example.com`)).not.toBe(await byGoogle(cat, `${cat}@example.com`))
  })

  test('a code works once, not for others, and not after five guesses', async ({ request, page }) => {
    const email = `${randomUUID()}@example.com`
    const ask = (to = email) => request.post(`${at}/email`, { headers: site, data: { email: to } })
    const tryIt = async (code: string, by = email, password = sent('mine')) =>
      (await request.post(`${at}/email/code`, { headers: site, data: { email: by, code, password } })).status()
    expect((await ask('nonsense')).status()).toBe(400)
    expect((await ask(`broken-${email}`)).status()).toBe(502)
    await ask()
    const code = await codeFor(page, email)
    // A password that a device didn't stretch is refused.
    expect(await tryIt(code, email, 'mine')).toBe(400)
    expect(await tryIt(code, `x${email}`)).toBe(401)
    expect(await tryIt(code)).toBe(200)
    expect(await tryIt(code)).toBe(401)
    await ask()
    const next = await codeFor(page, email)
    for (let i = 0; i < 5; i++) expect(await tryIt(next === '111111' ? '222222' : '111111')).toBe(401)
    expect(await tryIt(next)).toBe(401)
    // Five an hour to one address.
    for (let i = 0; i < 3; i++) expect((await ask()).status()).toBe(200)
    expect((await ask()).status()).toBe(429)
  })

  test('five wrong passwords lock the login, until a code opens it', async ({ request, page }) => {
    const email = `${randomUUID()}@example.com`
    const set = async (password: string) => {
      await request.post(`${at}/email`, { headers: site, data: { email } })
      return (await request.post(`${at}/email/code`, { headers: site, data: { email, code: await codeFor(page, email), password: sent(password) } })).status()
    }
    const logIn = async (password: string, by = email) => (await request.post(`${at}/log-in`, { headers: site, data: { email: by, password: sent(password) } })).status()
    expect(await set('right')).toBe(200)
    // A good one starts the count again. Many at once don't get more guesses.
    for (let i = 0; i < 4; i++) expect(await logIn('wrong')).toBe(401)
    expect(await logIn('right')).toBe(200)
    const many = await Promise.all(Array.from({ length: 8 }, () => logIn('wrong')))
    expect(many.filter((status) => status === 401)).toHaveLength(5)
    expect(many.filter((status) => status === 429)).toHaveLength(3)
    expect(await logIn('right')).toBe(429)
    // The same answer for someone who has no account.
    expect(await logIn('wrong', `x${email}`)).toBe(401)
    expect(await set('new')).toBe(200)
    expect(await logIn('new')).toBe(200)
    expect(await logIn('right')).toBe(401)
  })
})
