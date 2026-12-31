import { AxeBuilder } from '@axe-core/playwright'
import type { APIRequestContext } from '@playwright/test'
import { addMonths } from '../src/premium/plan'
import { accountNumber, googleSignsIn, idToken } from './google'
import { expect, test, type Page } from './test'

// The real app and server, with PayPal played by e2e/outside.mjs.

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const account = 'http://localhost:8787/account'
const DAY = 864e5
const later = (days: number) => new Date(Date.now() + days * DAY).toISOString()

/** Signed in as someone the limits hold for, with a new account. */
async function begin(page: Page, request: APIRequestContext, person: string) {
  const headers = { Origin: 'http://localhost:4173' }
  const signIn = async () => {
    const { token } = await (await request.post(`${account}/sign-in`, { headers, data: { idToken: idToken(person, 'n'), nonce: 'n' } })).json()
    return { ...headers, Authorization: `Bearer ${token}` }
  }
  expect((await request.delete(account, { headers: await signIn() })).ok()).toBe(true)
  await googleSignsIn(page.context(), person)
  await page.goto('/#/account')
  await button(page, 'Continue with Google').click()
  await expect(page.getByRole('link', { name: 'Plan Free' })).toBeVisible()
  return signIn()
}
const info = async (request: APIRequestContext, headers: Record<string, string>) => (await request.get(account, { headers })).json()
const change = (request: APIRequestContext, id: string, data: object) => request.put(`http://localhost:8790/test/${id}`, { data })
const orderOf = (page: Page) => new URL(page.url()).searchParams.get('id')!

test('a month is paid on PayPal, and ends by itself', async ({ page, request }, { project }) => {
  test.slow()
  const mine = await begin(page, request, `free-pay-${project.name}`)
  await page.getByRole('link', { name: 'Plan Free' }).click()
  await expect(page.getByText('US$9 a month', { exact: true })).toBeVisible()
  await expect(page.getByText('You pay for one month at a time.')).toBeVisible()
  await expect(page.getByText('Test mode. No real money moves.')).toBeVisible()
  await expect(page.getByText('Add songs by playing it Coming later')).toBeVisible()
  await expect(page.getByText(/trial/i)).toHaveCount(0)
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => v.id)).toEqual([])
  }
  await check()

  // Leaving PayPal charges nothing.
  await button(page, 'Pay US$9').click()
  await page.getByRole('link', { name: 'Leave' }).click()
  await expect(page.getByText('You left PayPal, so nothing is charged.')).toBeVisible()
  expect(page.url()).toMatch(/\/#\/premium$/)
  expect(await info(request, mine)).toMatchObject({ premium: false })

  await button(page, 'Pay US$9').click()
  await page.getByRole('link', { name: 'Pay', exact: true }).waitFor()
  const id = orderOf(page)
  // It asks for just what we say, and shows the form for a card first.
  expect(await (await change(request, id, {})).json()).toMatchObject({
    intent: 'CAPTURE',
    purchase_units: [{ custom_id: accountNumber(`free-pay-${project.name}`), amount: { currency_code: 'USD', value: '9.00' } }],
    payment_source: { paypal: { experience_context: { landing_page: 'GUEST_CHECKOUT', shipping_preference: 'NO_SHIPPING' } } },
  })
  await page.getByRole('link', { name: 'Pay', exact: true }).click()
  await expect(page.getByText(/^You have premium until /)).toBeVisible()
  await expect(button(page, 'Pay US$9')).toHaveCount(0)
  await check()
  const { premium, plan } = await info(request, mine)
  expect(premium).toBe(true)
  expect(plan.until - Date.now()).toBeGreaterThan(27.9 * DAY)
  // Whoever runs Chordingly hears of it, without a name.
  const { subject, text } = await (await request.get(`http://localhost:8790/test/mail?to=admin@bigcavestudios.com&has=${id}`)).json()
  expect(subject).toBe('Test: New premium payment, US$9')
  expect(text).toContain(accountNumber(`free-pay-${project.name}`))
  // Nobody pays twice.
  expect((await request.post(`${account}/premium`, { headers: mine })).status()).toBe(409)
  // Premium does what it says.
  await page.goto('/#/account')
  await expect(page.getByRole('link', { name: 'Plan Premium' })).toBeVisible()
  await button(page, 'Turn on sync').click()
  await expect(page.getByText(/^Connected · Synced at/)).toBeVisible()
})

test('near the end people hear it, and paying again adds a month', async ({ page, request }, { project }) => {
  test.slow()
  const mine = await begin(page, request, `free-again-${project.name}`)
  const buy = async (paidOn: string) => {
    await page.goto('/#/premium')
    await button(page, 'Pay US$9').click()
    await page.getByRole('link', { name: 'Pay', exact: true }).waitFor()
    await change(request, orderOf(page), { create_time: paidOn })
    await page.getByRole('link', { name: 'Pay', exact: true }).click()
    await expect(page.getByText(/^You have premium until /)).toBeVisible()
  }
  // Months differ in length. This one was paid so long ago that it ends within three days.
  const ago = [26, 27, 28, 29, 30, 31].map((days) => Date.now() - days * DAY).find((time) => addMonths(time, 1) - Date.now() < 2.9 * DAY)!
  await buy(new Date(ago).toISOString())
  const first = (await info(request, mine)).plan.until
  // As it will be once premium costs money.
  await page.evaluate(() => localStorage.setItem('limits', 'on'))
  await page.goto('/#/')
  await expect(page.getByRole('note')).toContainText(/^Your premium ends on .+\. Pay for another month$/)
  await page.getByRole('link', { name: 'Pay for another month' }).click()
  await buy(later(0))
  await expect.poll(async () => (await info(request, mine)).plan.until - first).toBeGreaterThan(27 * DAY)
  await page.goto('/#/')
  await expect(page.getByRole('note')).toHaveCount(0)
})

test('a payment PayPal holds back is waited for, and only once', async ({ page, request }, { project }) => {
  const mine = await begin(page, request, `free-held-${project.name}`)
  await page.goto('/#/premium')
  await button(page, 'Pay US$9').click()
  await page.getByRole('link', { name: 'Pay', exact: true }).waitFor()
  const id = orderOf(page)
  await change(request, id, { status: 'PENDING' })
  await page.getByRole('link', { name: 'Pay', exact: true }).click()
  await expect(page.getByText('PayPal is still checking your payment.')).toBeVisible()
  await expect(button(page, 'Pay US$9')).toHaveCount(0)
  expect(await info(request, mine)).toMatchObject({ premium: false, sale: { held: true } })
  expect((await request.post(`${account}/premium`, { headers: mine })).status()).toBe(409)
  await change(request, id, { status: 'COMPLETED' })
  expect(await info(request, mine)).toMatchObject({ premium: true, plan: { state: 'paid' } })
})

test('the browser cannot say that it paid, and another person’s payment is not mine', async ({ page, request }, { project }) => {
  const mine = await begin(page, request, `free-delete-${project.name}`)
  // An address that looks like PayPal's answer opens nothing.
  await page.goto('/?premium=back&token=ORDERFAKE')
  await expect(page.getByText('Waiting for PayPal…')).toBeVisible()
  expect(await info(request, mine)).toMatchObject({ premium: false })

  const { page: pay } = await (await request.post(`${account}/premium`, { headers: mine })).json()
  // Not paid yet, so nothing changes.
  expect(await info(request, mine)).toMatchObject({ premium: false })
  // Someone who closes PayPal's page after paying still gets what they paid for.
  await request.get(pay.replace('/pay', '/agree'), { maxRedirects: 0 })
  expect(await info(request, mine)).toMatchObject({ premium: true })
  expect((await request.delete(account, { headers: mine })).ok()).toBe(true)
})
