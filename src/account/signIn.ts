import { GOOGLE_CLIENT_ID } from './google'

// Signing in happens on Google's own page, which then comes back to the app
// with proof. Nothing of Google's runs inside the app.

export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? GOOGLE_CLIENT_ID

const KEPT = 'sign-in'
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')

export function goToGoogle() {
  const kept = { state: random(), nonce: random() }
  // Some pages ask for an account first. Google's answer leads back to the same one.
  sessionStorage.setItem(KEPT, JSON.stringify({ ...kept, back: location.hash }))
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${location.origin}/`,
    response_type: 'id_token',
    scope: 'openid email',
    prompt: 'select_account',
    ...kept,
  })
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${query}`)
}

export type Proof = { idToken: string; nonce: string; email: string }

/**
 * Picks up Google's answer from the address, and takes it out of there before
 * anything is drawn. `false` means that signing in did not work.
 */
export function takeAnswer(): Proof | false | undefined {
  const answer = new URLSearchParams(location.hash.slice(1))
  if (!answer.has('id_token') && !(answer.has('error') && answer.has('state'))) return undefined
  history.replaceState(null, '', '#/account')
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as { state: string; nonce: string; back?: string } | null
    sessionStorage.removeItem(KEPT)
    const idToken = answer.get('id_token')
    // An answer we didn't ask for could sign someone in to a stranger's account.
    if (!kept || !idToken || answer.get('state') !== kept.state) return false
    if (kept.back?.startsWith('#/')) history.replaceState(null, '', kept.back)
    const body = idToken.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')
    const said = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))) as Record<string, unknown>
    if (said.nonce !== kept.nonce) return false
    return { idToken, nonce: kept.nonce, email: typeof said.email === 'string' ? said.email : '' }
  } catch {
    return false
  }
}
