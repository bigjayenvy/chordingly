import { GOOGLE_CLIENT_ID } from '../../src/account/google'

// Checks that Google really signed someone in to this app just now.

const KEYS_AT = 'https://www.googleapis.com/oauth2/v3/certs'
const KEEP_KEYS = 60 * 60 * 1000

type Key = JsonWebKey & { kid?: string }
export type SignInEnv = {
  /** Only set by the tests, which can't sign in to Google. */
  TEST_CLIENT_ID?: string
  TEST_KEYS?: string
}

let kept: { keys: Key[]; at: number } | undefined

async function googleKey(kid: string, env: SignInEnv): Promise<Key | undefined> {
  if (env.TEST_KEYS) return (JSON.parse(env.TEST_KEYS) as Key[]).find((key) => key.kid === kid)
  const known = kept && Date.now() - kept.at < KEEP_KEYS ? kept.keys.find((key) => key.kid === kid) : undefined
  if (known) return known
  // Google changes its keys now and then, so an unknown one is worth asking for.
  if (kept && Date.now() - kept.at < 60_000) return undefined
  const response = await fetch(KEYS_AT)
  if (!response.ok) throw new Error(`Google's keys answered ${response.status}`)
  kept = { keys: ((await response.json()) as { keys: Key[] }).keys, at: Date.now() }
  return kept.keys.find((key) => key.kid === kid)
}

const bytes = (part: string) =>
  Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const json = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part))) as Record<string, unknown>

/**
 * The person's lasting number at Google, or undefined when anything is off.
 * `email` is there only when Google itself looks after that address. Anywhere
 * else someone new could have it by now.
 */
export async function whoSignedIn(token: string, nonce: string, env: SignInEnv): Promise<{ person: string; email?: string } | undefined> {
  const clientId = env.TEST_CLIENT_ID ?? GOOGLE_CLIENT_ID
  const [head, body, signature, extra] = token.split('.')
  if (!clientId || !nonce || !head || !body || !signature || extra !== undefined) return undefined
  try {
    const { alg, kid } = json(head)
    if (alg !== 'RS256' || typeof kid !== 'string') return undefined
    const jwk = await googleKey(kid, env)
    if (!jwk) return undefined
    const how = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e }, how, false, ['verify'])
    const signed = new TextEncoder().encode(`${head}.${body}`)
    if (!(await crypto.subtle.verify(how, key, bytes(signature), signed))) return undefined
    const said = json(body)
    const now = Date.now() / 1000
    const good =
      (said.iss === 'https://accounts.google.com' || said.iss === 'accounts.google.com') &&
      said.aud === clientId &&
      said.nonce === nonce &&
      typeof said.exp === 'number' &&
      said.exp > now &&
      typeof said.sub === 'string' &&
      said.sub !== ''
    if (!good) return undefined
    const googles = said.email_verified === true && typeof said.email === 'string' && (said.email.endsWith('@gmail.com') || Boolean(said.hd))
    return { person: said.sub as string, ...(googles && { email: said.email as string }) }
  } catch (error) {
    // Not being able to reach Google is our trouble, and not a bad sign-in.
    if (error instanceof Error && error.message.startsWith("Google's keys")) throw error
    return undefined
  }
}
