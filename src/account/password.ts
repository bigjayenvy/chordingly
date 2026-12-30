// A password never leaves the player's device. It is stretched here first, so
// the server only gets something that opens this one account, and scrambles that
// again before it keeps it.

export const SHORTEST = 8
const LONGEST = 200
const ROUNDS = 600_000

/** The first ones anybody tries. */
const COMMON = /^(password|passw0rd|qwerty|qwertyuiop|abc|iloveyou|letmein|welcome|chordingly|guitar)\W*\d{0,4}\W*$|^(\d)\2+$|^(0?123456789?0?|87654321)$/i

/** What is wrong with it, or nothing. */
export function whyNot(password: string, email: string): string | undefined {
  if (password.length < SHORTEST) return `Use at least ${SHORTEST} characters.`
  if (password.length > LONGEST) return `Use no more than ${LONGEST} characters.`
  const [name = ''] = email.trim().toLowerCase().split('@')
  if (COMMON.test(password) || (name && password.toLowerCase().startsWith(name) && password.length < name.length + 4)) {
    return 'That one is too easy to guess. Try a few words together.'
  }
  return undefined
}

/** The same for the same person on every device. */
export async function stretch(password: string, email: string): Promise<string> {
  const text = new TextEncoder()
  const base = await crypto.subtle.importKey('raw', text.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
  const salt = text.encode(`chordingly sign-in ${email.trim().toLowerCase()}`)
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, 256))
  return btoa(String.fromCharCode(...bits)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}
