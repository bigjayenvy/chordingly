import { PRICE } from '../../src/premium/plan'

// Premium is paid through PayPal, one month at a time. People pay on PayPal's
// own page, by card or with an account there, and this server never sees a
// card. It believes only what PayPal answers when it asks, never what a browser
// says.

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

type Capture = { status?: string; create_time?: string; amount?: { value?: string; currency_code?: string } }
type Order = {
  id?: string
  status?: string
  links?: { rel: string; href: string }[]
  purchase_units?: { custom_id?: string; payments?: { captures?: Capture[] } }[]
}

/** `once` makes sure that sending the same thing again does nothing more. */
async function ask(env: PayPalEnv, method: string, path: string, body?: object, once?: string): Promise<Order> {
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
  return (await response.json()) as Order
}

/** Returns the order, and PayPal's page where the person pays for it. */
export async function startOrder(env: PayPalEnv, number: string, site: string) {
  const made = await ask(
    env,
    'POST',
    '/v2/checkout/orders',
    {
      intent: 'CAPTURE',
      purchase_units: [
        { custom_id: number, description: 'Chordingly Premium, one month', amount: { currency_code: 'USD', value: PRICE.month.toFixed(2) } },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: 'Chordingly',
            // The form for a card comes first. PayPal decides whether someone may use it without an account.
            landing_page: 'GUEST_CHECKOUT',
            user_action: 'PAY_NOW',
            shipping_preference: 'NO_SHIPPING',
            payment_method_preference: 'IMMEDIATE_PAYMENT_REQUIRED',
            return_url: `${site}/?premium=back`,
            cancel_url: `${site}/?premium=left`,
          },
        },
      },
    },
    crypto.randomUUID(),
  )
  const page = made.links?.find(({ rel }) => rel === 'payer-action' || rel === 'approve')?.href
  if (!made.id || !page) throw new Error('PayPal sent no page to pay on')
  return { id: made.id, page }
}

/**
 * How an order stands. One that was agreed to is paid out first. paid: the money
 * is in, at `time`. held: PayPal has it, but hasn't let it go yet. back: it was
 * paid back. Undefined when it wasn't agreed to, or isn't this person's.
 */
export async function settleOrder(env: PayPalEnv, id: string, number: string): Promise<{ state: 'paid' | 'held' | 'back'; time: number } | undefined> {
  const path = `/v2/checkout/orders/${encodeURIComponent(id)}`
  let order = await ask(env, 'GET', path)
  if (order.purchase_units?.[0]?.custom_id !== number) return undefined
  if (order.status === 'APPROVED') order = await ask(env, 'POST', `${path}/capture`, {}, `capture-${id}`)
  const capture = order.purchase_units?.[0]?.payments?.captures?.[0]
  const time = Date.parse(capture?.create_time ?? '') || Date.now()
  switch (capture?.status) {
    case 'COMPLETED':
    case 'PARTIALLY_REFUNDED':
      return { state: 'paid', time }
    case 'PENDING':
      return { state: 'held', time }
    case 'REFUNDED':
      return { state: 'back', time }
  }
  return undefined
}
