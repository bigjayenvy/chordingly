import { createHash, createPrivateKey, createSign, generateKeyPairSync } from 'node:crypto'
import type { BrowserContext } from '@playwright/test'

// Stands in for Google. The key is made anew for each run, and the server is
// told to trust it only while testing.

export const CLIENT_ID = 'test-client'
/** The person who approves songs in the tests. */
export const REVIEWER = 'the-owner'
/** People the limits hold for already, one for each test and kind of device. */
export const FREE_PLAYERS = ['phone', 'desktop'].flatMap((on) => ['publish', 'server', 'pay', 'again', 'held', 'lead', 'delete'].map((test) => `free-${test}-${on}`))
export const accountNumber = (person: string) => createHash('sha256').update(`google:${person}`).digest('hex')

/** Called by the Playwright config, before the server starts. */
export function makeTestKey() {
  if (process.env.TEST_PRIVATE_KEY) return
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  process.env.TEST_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  process.env.TEST_KEYS = JSON.stringify([{ ...publicKey.export({ format: 'jwk' }), kid: 'test' }])
}

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** What Google sends back for a person. `change` makes a bad one. */
export function idToken(person: string, nonce: string, change: Record<string, unknown> = {}, alg = 'RS256') {
  const now = Math.floor(Date.now() / 1000)
  const said = {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    sub: person,
    email: `${person}@example.com`,
    nonce,
    iat: now,
    exp: now + 3600,
    ...change,
  }
  const signed = `${part({ alg, kid: 'test' })}.${part(said)}`
  const key = createPrivateKey(process.env.TEST_PRIVATE_KEY!)
  return `${signed}.${createSign('RSA-SHA256').update(signed).sign(key, 'base64url')}`
}

/** Google's page signs this person in at once. */
export async function googleSignsIn(context: BrowserContext, person: string, answer: 'yes' | 'cancel' | 'wrong state' = 'yes') {
  await context.route('https://accounts.google.com/**', (route) => {
    const asked = new URL(route.request().url()).searchParams
    const back = new URLSearchParams({ state: answer === 'wrong state' ? 'x' : asked.get('state')! })
    if (answer === 'cancel') back.set('error', 'access_denied')
    else back.set('id_token', idToken(person, asked.get('nonce')!))
    const to = JSON.stringify(`${asked.get('redirect_uri')}#${back}`)
    return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${to})</script>` })
  })
}
