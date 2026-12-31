import { AxeBuilder } from '@axe-core/playwright'
import type { APIRequestContext, Browser } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { googleSignsIn, idToken } from './google'
import { expect, test, type Page } from './test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const synced = (page: Page) => expect(page.getByText(/^Connected · Synced at/)).toBeVisible()
const check = async (page: Page, screen: string) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)}`)), screen).toEqual([])
}
const codeFor = async (request: APIRequestContext, to: string, use: string) => {
  const mail = async () => (await (await request.get(`http://localhost:8790/test/mail?to=${to}&has=${encodeURIComponent(use)}`)).json()).text as string | undefined
  await expect.poll(mail).toBeTruthy()
  return /\d{6}/.exec((await mail())!)![0]
}

async function device(browser: Browser, person: string) {
  const context = await browser.newContext()
  await googleSignsIn(context, person)
  const page = await context.newPage()
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await expect(page.locator('.email')).toBeVisible()
  return page
}
/** Syncs, with a set-list so that there is something to unlock. */
async function first(browser: Browser, person: string) {
  const page = await device(browser, person)
  await button(page, 'Turn on sync').click()
  await synced(page)
  await page.goto('/#/new-set')
  await page.getByLabel('Name of the set').fill('Friday')
  await button(page, 'Make the set').click()
  await expect(page.getByRole('heading', { name: 'Friday' })).toBeVisible()
  await page.goto('/#/account')
  const sent = page.waitForResponse((r) => r.url().endsWith('/account/sync') && r.ok())
  await button(page, 'Sync Now').click()
  await sent
  return page
}
const hasFriday = async (page: Page) => {
  await synced(page)
  await page.goto('/#/sets')
  await expect(page.getByRole('link', { name: /Friday/ })).toBeVisible()
}

test('a password opens the songs on a new device, and never leaves the page', async ({ browser }) => {
  test.slow()
  const person = randomUUID()
  const one = await first(browser, person)
  const out: string[] = []
  one.on('request', (r) => out.push(r.postData() ?? ''))
  await button(one, 'Set up a password for your songs').click()
  const field = one.getByLabel('Password for your songs', { exact: true })
  await field.fill('short')
  await button(one, 'Use this password').click()
  await expect(one.getByText('Use at least 8 characters.')).toBeVisible()
  await check(one, 'choosing a password')
  await field.fill('three warm coals')
  await button(one, 'Use this password').click()
  await expect(button(one, 'Change the password for your songs')).toBeVisible()

  const two = await device(browser, person)
  two.on('request', (r) => out.push(r.postData() ?? ''))
  await expect(two.getByText('Unlock your songs')).toBeVisible()
  await check(two, 'unlocking')
  await two.getByLabel('Password for your songs', { exact: true }).fill('three cold coals')
  await button(two, 'Unlock').click()
  await expect(two.getByText("That password doesn't open your songs.")).toBeVisible()
  await two.getByLabel('Password for your songs', { exact: true }).fill('three warm coals')
  await button(two, 'Unlock').click()
  await hasFriday(two)
  expect(out.join()).not.toMatch(/coals/)
  for (const p of [one, two]) await p.context().close()
})

test('whoever signs in with a password needs nothing else, also after a new one', async ({ browser, request }) => {
  test.slow()
  const email = `sam-${randomUUID()}@example.com`
  const open = async () => {
    const page = await (await browser.newContext()).newPage()
    await page.goto('/#/account')
    return page
  }
  const fill = async (page: Page, password: string) => {
    await page.getByLabel('Email', { exact: true }).fill(email)
    await page.getByLabel(/^(New p|P)assword$/).fill(password)
  }
  const one = await open()
  await one.getByRole('radio', { name: 'Sign up' }).check()
  await fill(one, 'three warm coals')
  await button(one, 'Sign up').click()
  await one.getByLabel('Code').fill(await codeFor(request, email, 'your password'))
  await button(one, 'Confirm').click()
  await button(one, 'Turn on sync').click()
  await synced(one)
  await expect(button(one, 'Change the password for your songs')).toBeVisible()
  await one.goto('/#/new-set')
  await one.getByLabel('Name of the set').fill('Friday')
  await button(one, 'Make the set').click()
  await expect(one.getByRole('heading', { name: 'Friday' })).toBeVisible()
  await one.goto('/#/account')
  const sent = one.waitForResponse((r) => r.url().endsWith('/account/sync') && r.ok())
  await button(one, 'Sync Now').click()
  await sent

  const two = await open()
  await two.getByRole('radio', { name: 'Sign in' }).check()
  await fill(two, 'three warm coals')
  await button(two, 'Sign in').click()
  await hasFriday(two)

  // Forgotten, and set again where the songs are open already.
  await one.goto('/#/account')
  await button(one, 'Sign out').click()
  await button(one, 'Sign out').click()
  await expect(button(one, 'Forgot password?')).toBeVisible()
  await two.context().close()
  await button(one, 'Forgot password?').click()
  await fill(one, 'four warm coals')
  await button(one, 'Email me the numbers').click()
  await expect(one.getByLabel('Code')).toBeVisible()
  await one.getByLabel('Code').fill(await codeFor(request, email, 'your password'))
  await button(one, 'Confirm').click()
  // The new password can't open what the old one locked, and says what else does.
  await expect(one.getByText('Unlock your songs')).toBeVisible()
  await one.getByLabel('Password for your songs', { exact: true }).fill('three warm coals')
  await button(one, 'Unlock').click()
  await synced(one)
  await one.context().close()
})

test('a code by email opens the songs, only for those who turned it on', async ({ browser, request }) => {
  test.slow()
  const person = randomUUID()
  const one = await first(browser, person)
  const email = (await one.locator('.email').first().textContent())!
  const locked = await device(browser, person)
  await expect(locked.getByText('Unlock your songs')).toBeVisible()
  await expect(button(locked, 'Email me a code')).toHaveCount(0)
  await locked.context().close()

  await button(one, 'Turn on unlocking by email').click()
  await expect(one.getByText('we could open them')).toBeVisible()
  await check(one, 'turning on email')
  await button(one, 'Agree and email me a code').click()
  await one.getByLabel('Code', { exact: true }).fill(await codeFor(request, email, 'turn on unlocking'))
  await button(one, 'Confirm').click()
  await expect(button(one, 'Turn off unlocking by email')).toBeVisible()

  const two = await device(browser, person)
  await button(two, 'Email me a code').click()
  const code = await codeFor(request, email, 'open your songs')
  await two.getByLabel('Code', { exact: true }).fill(code === '000000' ? '000001' : '000000')
  await button(two, 'Confirm').click()
  await expect(two.getByText("That code isn't right")).toBeVisible()
  await two.getByLabel('Code', { exact: true }).fill(code)
  await button(two, 'Confirm').click()
  await hasFriday(two)

  await button(one, 'Turn off unlocking by email').click()
  await expect(button(one, 'Turn on unlocking by email')).toBeVisible()
  const three = await device(browser, person)
  await expect(three.getByText('Unlock your songs')).toBeVisible()
  await expect(button(three, 'Email me a code')).toHaveCount(0)
  for (const p of [one, two, three]) await p.context().close()
})

test('the server gives a kept key to nobody without the right code and address', async ({ request }) => {
  const at = 'http://localhost:8787/account'
  const person = randomUUID()
  const site = { Origin: 'http://localhost:4173' }
  const { token } = await (await request.post(`${at}/sign-in`, { headers: site, data: { idToken: idToken(person, 'n'), nonce: 'n' } })).json()
  const headers = { ...site, Authorization: `Bearer ${token}` }
  const mine = `${person}@example.com`
  const key = 'K7QM-2XVA-0000-1111-2222-3333-44'
  const post = (path: string, data: object) => request.post(`${at}${path}`, { headers, data })
  expect((await post('/unlocks/email', { email: mine, use: 'unlock' })).status()).toBe(404)
  expect((await post('/unlocks/email', { email: mine, use: 'keep' })).status()).toBe(200)
  const code = await codeFor(request, mine, 'turn on unlocking')
  const keep = (data: object) => request.put(`${at}/unlocks/email`, { headers, data })
  expect((await keep({ email: 'eve@example.com', code, key })).status()).toBe(401)
  expect((await keep({ email: mine, code, key })).status()).toBe(200)
  // A code for turning it on opens nothing, nor does one that was used.
  expect((await post('/unlocks/email/code', { email: mine, code })).status()).toBe(401)
  // Another address of whoever got into the account.
  expect((await post('/unlocks/email', { email: 'eve@example.com', use: 'unlock' })).status()).toBe(404)
  expect((await post('/unlocks/email', { email: mine, use: 'unlock' })).status()).toBe(200)
  const right = await codeFor(request, mine, 'open your songs')
  expect(await (await post('/unlocks/email/code', { email: mine, code: right })).json()).toEqual({ key })
  expect((await post('/unlocks/email/code', { email: mine, code: right })).status()).toBe(401)
  // It is never told without asking.
  expect(JSON.stringify(await (await request.get(at, { headers })).json())).not.toContain('K7QM')
})

test('another device can be signed out, and keeps its songs', async ({ browser }) => {
  test.slow()
  const person = randomUUID()
  const one = await first(browser, person)
  await button(one, 'Set up a password for your songs').click()
  await one.getByLabel('Password for your songs', { exact: true }).fill('three warm coals')
  await button(one, 'Use this password').click()
  const two = await device(browser, person)
  await two.getByLabel('Password for your songs', { exact: true }).fill('three warm coals')
  await button(two, 'Unlock').click()
  await synced(two)

  const other = one.getByRole('button', { name: /^Sign out (?!of)\w+/ })
  await expect(async () => {
    await button(one, 'Sync Now').click()
    await expect(other).toHaveCount(1, { timeout: 1500 })
  }).toPass()
  await other.click()
  await expect(one.getByText(/It stops syncing and needs to be unlocked again/)).toBeVisible()
  await check(one, 'signing out a device')
  await button(one, 'Sign it out').click()
  await expect(one.getByText(/is signed out\.$/)).toBeVisible()
  await expect(other).toHaveCount(0)

  await two.reload()
  await expect(two.getByText('Another of your devices signed this one out.')).toBeVisible()
  await two.goto('/#/sets')
  await expect(two.getByRole('link', { name: /Friday/ })).toBeVisible()
  // The key is gone too, so signing in again isn't enough.
  await two.goto('/#/account')
  await button(two, 'Continue with Google').click()
  await expect(two.getByText('Unlock your songs')).toBeVisible()
  // This one stays as it was.
  await one.reload()
  await synced(one)
  for (const p of [one, two]) await p.context().close()
})
