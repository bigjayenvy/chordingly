import type { Wrap } from './protocol'

// Locks the recovery code with a password, so that typing the password on a new
// device is enough. The server keeps the locked code, and gets neither the
// password nor anything that opens it.

const ROUNDS = 600_000
const text = new TextEncoder()
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
const fromBase64 = (data: string) => Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function lockFrom(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', text.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
}

export async function wrapCode(password: string, code: string): Promise<Wrap> {
  // Of its own, so this says nothing about the password that signs in.
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await lockFrom(password, salt), text.encode(code))
  return { salt: toBase64(salt), data: toBase64(new Uint8Array([...iv, ...new Uint8Array(locked)])) }
}

/** Undefined when it is another password. */
export async function unwrapCode(password: string, { salt, data }: Wrap): Promise<string | undefined> {
  try {
    const both = fromBase64(data)
    const open = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: both.subarray(0, 12) }, await lockFrom(password, fromBase64(salt)), both.subarray(12))
    return new TextDecoder().decode(open)
  } catch {
    return undefined
  }
}
