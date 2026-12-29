import { PRICE, type Paid } from '../../src/premium/plan'
import type { Shelf } from './shelf'

// Premium is paid through PayPal. People approve it on PayPal's own page, and
// this server never sees a card. It believes only what PayPal answers when it
// asks, never what a browser says.

export type PayPalEnv = {
  /** Both from PayPal's developer dashboard. The secret is a Cloudflare secret. */
  PAYPAL_CLIENT_ID?: string
  PAYPAL_SECRET?: string
  /** "yes" for real money. Anything else is PayPal's test mode. */
  PAYPAL_LIVE?: string
  /** For the tests, which play PayPal themselves. */
  TEST_PAYPAL_URL?: string
}

export const canSell = (env: PayPalEnv) => Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_SECRET)
export const isLive = (env: PayPalEnv) => env.PAYPAL_LIVE === 'yes'
const base = (env: PayPalEnv) => env.TEST_PAYPAL_URL ?? (isLive(env) ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com')

let pass: { for: string; token: string; until: number } | undefined

async function token(env: PayPalEnv): Promise<string> {
  const who = `${base(env)} ${env.PAYPAL_CLIENT_ID}`
  if (pass?.for === who && Date.now() < pass.until) return pass.token
  const response = await fetch(`${base(env)}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  })
  if (!response.ok) throw new Error(`PayPal sign-in answered ${response.status}`)
  const { access_token, expires_in } = (await response.json()) as { access_token: string; expires_in: number }
  pass = { for: who, token: access_token, until: Date.now() + (expires_in - 60) * 1000 }
  return access_token
}

/** `once` makes sure that sending the same thing again does nothing more. */
async function ask(env: PayPalEnv, method: string, path: string, body?: object, once?: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${base(env)}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await token(env)}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(once && { 'PayPal-Request-Id': once }),
    },
    body: body && JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`PayPal answered ${response.status} to ${method} ${path.split('/').slice(0, 4).join('/')}`)
  const text = await response.text()
  return text ? (JSON.parse(text) as Record<string, unknown>) : {}
}

type Plans = { first: string; again: string }

/** The price plans at PayPal. They are made there the first time they are needed. */
async function plans(env: PayPalEnv, shelf: DurableObjectStub<Shelf>): Promise<Plans> {
  // Another price or another PayPal account needs plans of its own.
  const name = ['paypal', isLive(env) ? 'live' : 'test', env.PAYPAL_CLIENT_ID!.slice(-12), ...Object.values(PRICE)].join('-')
  const kept = await shelf.note(name)
  if (kept) return JSON.parse(kept) as Plans
  const product = await ask(env, 'POST', '/v1/catalogs/products', { name: 'Chordingly Premium', type: 'SERVICE', category: 'SOFTWARE' }, `${name}-product`)
  const cycle = (tenure_type: 'TRIAL' | 'REGULAR', sequence: number, unit: 'DAY' | 'MONTH', count: number, times: number, price: number) => ({
    tenure_type,
    sequence,
    frequency: { interval_unit: unit, interval_count: count },
    total_cycles: times,
    // A free trial is one without a price.
    ...(price > 0 && { pricing_scheme: { fixed_price: { value: String(price), currency_code: 'USD' } } }),
  })
  const make = async (title: string, kind: string, billing_cycles: object[]) => {
    const plan = await ask(
      env,
      'POST',
      '/v1/billing/plans',
      { product_id: product.id, name: title, status: 'ACTIVE', billing_cycles, payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 2 } },
      `${name}-${kind}`,
    )
    return plan.id as string
  }
  const { trialDays, first, firstMonths, after } = PRICE
  const made: Plans = {
    first: await make('Chordingly Premium', 'first', [
      cycle('TRIAL', 1, 'DAY', trialDays, 1, 0),
      cycle('TRIAL', 2, 'MONTH', 1, firstMonths, first),
      cycle('REGULAR', 3, 'MONTH', 1, 0, after),
    ]),
    again: await make('Chordingly Premium, again', 'again', [cycle('REGULAR', 1, 'MONTH', 1, 0, after)]),
  }
  await shelf.keepNote(name, JSON.stringify(made))
  return made
}

/** Returns the subscription, and PayPal's page where the person agrees to it. */
export async function startSubscription(env: PayPalEnv, shelf: DurableObjectStub<Shelf>, number: string, site: string, again: boolean) {
  const { [again ? 'again' : 'first']: plan_id } = await plans(env, shelf)
  const made = await ask(env, 'POST', '/v1/billing/subscriptions', {
    plan_id,
    custom_id: number,
    application_context: {
      brand_name: 'Chordingly',
      user_action: 'SUBSCRIBE_NOW',
      shipping_preference: 'NO_SHIPPING',
      return_url: `${site}/?premium=back`,
      cancel_url: `${site}/?premium=left`,
    },
  })
  const page = (made.links as { rel: string; href: string }[] | undefined)?.find((link) => link.rel === 'approve')?.href
  if (typeof made.id !== 'string' || !page) throw new Error('PayPal sent no page to approve on')
  return { id: made.id, page }
}

/** What PayPal says now. Undefined when it was never agreed to, or isn't this person's. */
export async function readSubscription(env: PayPalEnv, id: string, number: string, again: boolean): Promise<Paid | undefined> {
  const said = await ask(env, 'GET', `/v1/billing/subscriptions/${encodeURIComponent(id)}`)
  if (said.custom_id !== number) return undefined
  const status = said.status as string
  if (!['ACTIVE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'].includes(status)) return undefined
  const { next_billing_time, last_payment } = (said.billing_info ?? {}) as {
    next_billing_time?: string
    last_payment?: { time?: string; amount?: { value?: string } }
  }
  const time = (text: unknown) => (typeof text === 'string' && Date.parse(text)) || undefined
  const start = time(said.start_time) ?? time(said.create_time) ?? Date.now()
  return {
    id,
    again,
    active: status === 'ACTIVE',
    start,
    ...(time(next_billing_time) && { next: time(next_billing_time) }),
    ...(Number(last_payment?.amount?.value) > 0 && time(last_payment?.time) && { paid: time(last_payment?.time) }),
  }
}

export const cancelSubscription = (env: PayPalEnv, id: string) =>
  ask(env, 'POST', `/v1/billing/subscriptions/${encodeURIComponent(id)}/cancel`, { reason: 'Cancelled in Chordingly' })
