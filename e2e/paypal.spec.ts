import { AxeBuilder } from '@axe-core/playwright'
import type { APIRequestContext } from '@playwright/test'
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

test('a trial is started on PayPal, becomes a paid month, and can be cancelled', async ({ page, request }, { project }) => {
  test.slow()
  const person = `free-pay-${project.name}`
  const mine = await begin(page, request, person)
  await page.getByRole('link', { name: 'Plan Free' }).click()
  await expect(page.getByText('Free for 7 days. Then US$5 a month for 6 months, and US$15 a month after that.')).toBeVisible()
  await expect(page.getByText('Test mode. No real money moves.')).toBeVisible()
  const check = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => v.id)).toEqual([])
  }
  await check()

  // Leaving PayPal starts nothing.
  await button(page, 'Start free trial with PayPal').click()
  await page.getByRole('link', { name: 'Leave' }).click()
  await expect(page.getByText('nothing was started and nothing is charged')).toBeVisible()
  expect(page.url()).toMatch(/\/#\/premium$/)
  expect(await info(request, mine)).toMatchObject({ premium: false })

  await button(page, 'Start free trial with PayPal').click()
  const id = new URL(page.url()).searchParams.get('id') ?? (await page.getByRole('link', { name: 'Agree' }).getAttribute('href'))!.split('=')[1]!
  await page.getByRole('link', { name: 'Agree' }).click()
  await expect(page.getByText(/^Your free trial ends on /)).toBeVisible()
  await expect(button(page, 'Start free trial with PayPal')).toHaveCount(0)
  expect(await info(request, mine)).toMatchObject({ premium: true, plan: { state: 'trial' }, sale: { again: true } })
  // The price plan at PayPal is just what we say it is.
  const plans = (await (await request.get('http://localhost:8790/test/plans')).json()) as { billing_cycles: object[] }[]
  expect(plans).toHaveLength(2)
  expect(plans[0]!.billing_cycles).toMatchObject([
    { tenure_type: 'TRIAL', total_cycles: 1, frequency: { interval_unit: 'DAY', interval_count: 7 } },
    { tenure_type: 'TRIAL', total_cycles: 6, frequency: { interval_unit: 'MONTH' }, pricing_scheme: { fixed_price: { value: '5', currency_code: 'USD' } } },
    { tenure_type: 'REGULAR', total_cycles: 0, pricing_scheme: { fixed_price: { value: '15' } } },
  ])
  expect(plans[0]!.billing_cycles[0]).not.toHaveProperty('pricing_scheme')
  // Premium does what it says.
  await page.goto('/#/account')
  await expect(page.getByRole('link', { name: 'Plan Free trial' })).toBeVisible()
  await button(page, 'Turn on sync').click()
  await expect(page.getByText(/^Connected · Synced at/)).toBeVisible()
  // Nobody pays twice.
  expect((await request.post(`${account}/premium`, { headers: mine })).status()).toBe(409)

  // Two days before the first payment.
  await request.put(`http://localhost:8790/test/${id}`, { data: { start_time: later(-5), billing_info: { next_billing_time: later(2) } } })
  await request.post(`${account}/premium`, { headers: mine })
  await page.goto('/#/')
  await page.reload()
  await expect(page.getByRole('note')).toContainText(/^Your free trial ends on .+\. Then it's US\$5 a month\. Change or cancel$/)
  await check()

  // Two months on, and then cancelled.
  const paidOn = later(-10)
  await request.put(`http://localhost:8790/test/${id}`, {
    data: { start_time: later(-47), billing_info: { next_billing_time: later(20), last_payment: { time: paidOn, amount: { value: '5.0' } } } },
  })
  await request.post(`${account}/premium`, { headers: mine })
  await page.goto('/#/premium')
  await page.reload()
  await expect(page.getByText(/^You pay US\$5 a month until /)).toBeVisible()
  await button(page, 'Cancel premium').click()
  await expect(button(page, 'Keep premium')).toBeFocused()
  await check()
  await button(page, 'Cancel it').click()
  await expect(page.getByText(/^You cancelled\. You have premium until /)).toBeVisible()
  expect(await info(request, mine)).toMatchObject({ premium: true, plan: { state: 'ending' } })
  // Coming back costs the usual price, without a second trial.
  await expect(button(page, 'Get premium with PayPal')).toBeVisible()
  await expect(page.getByText(/^US\$15 a month\./)).toBeVisible()
})

test('the browser cannot say that it paid, and deleting an account stops the payments', async ({ page, request }, { project }) => {
  const person = `free-delete-${project.name}`
  const mine = await begin(page, request, person)
  // An address that looks like PayPal's answer opens nothing.
  await page.goto('/?premium=back&subscription_id=I-FAKE')
  await expect(page.getByText('Waiting for PayPal…')).toBeVisible()
  expect(await info(request, mine)).toMatchObject({ premium: false })
  await page.goto('/#/')
  await page.goto('/#/premium')

  const { page: approve } = await (await request.post(`${account}/premium`, { headers: mine })).json()
  const id = new URL(approve).searchParams.get('id')!
  await request.get(approve.replace('/approve', '/agree'), { maxRedirects: 0 })
  expect(await info(request, mine)).toMatchObject({ premium: true })
  // Someone else's subscription is not mine.
  const read = async () => (await request.put(`http://localhost:8790/test/${id}`, { data: {} })).json()
  expect(await read()).toMatchObject({ status: 'ACTIVE', custom_id: accountNumber(person) })
  expect((await request.delete(account, { headers: mine })).ok()).toBe(true)
  expect(await read()).toMatchObject({ status: 'CANCELLED' })
})
