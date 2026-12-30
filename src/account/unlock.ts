import type { Asked } from './protocol'

// A new device gets the recovery code from one that has it. The server only
// passes notes between them, so it must not be able to read the code, or to slip
// in a key of its own. Both screens show a number made from the two keys. The new
// device promises its key before it sees the other's, so that nobody can look for
// keys that happen to give the same number.

const DH = { name: 'ECDH', namedCurve: 'P-256' }
const text = new TextEncoder()

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
const fromBase64 = (data: string) => Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const digest = async (words: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(words)))

export type Pair = { mine: CryptoKey; key: string }
export async function makePair(): Promise<Pair> {
  // The secret half can't be taken out, not even by this app.
  const { privateKey, publicKey } = await crypto.subtle.generateKey(DH, false, ['deriveBits'])
  return { mine: privateKey, key: toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))) }
}

export const makeNonce = () => toBase64(crypto.getRandomValues(new Uint8Array(32)))
export const makePromise = async (key: string, nonce: string) => toBase64(await digest(`promise ${key} ${nonce}`))

/** What both devices know once the new one has shown its key. */
export type Shared = { number: string; seal: (what: string, value: unknown) => Promise<string>; open: (what: string, data: string) => Promise<unknown> }

/** `asker` and `nonce` are the new device's, `helper` the other's. */
export async function share(pair: Pair, asker: string, nonce: string, helper: string): Promise<Shared> {
  const all = `${asker} ${nonce} ${helper}`
  const theirs = await crypto.subtle.importKey('raw', fromBase64(pair.key === asker ? helper : asker), DH, false, [])
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, pair.mine, 256)
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  const lock = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: await digest(all), info: text.encode('chordingly unlock') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  const from = new DataView((await digest(`number ${all}`)).buffer)
  return {
    number: String(from.getUint32(0) % 10_000).padStart(4, '0'),
    async seal(what, value) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(what) }, lock, text.encode(JSON.stringify(value)))
      return toBase64(new Uint8Array([...iv, ...new Uint8Array(locked)]))
    },
    async open(what, data) {
      const both = fromBase64(data)
      const how = { name: 'AES-GCM', iv: both.subarray(0, 12), additionalData: text.encode(what) }
      return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(how, lock, both.subarray(12))))
    },
  }
}

/** For the device that helps. Undefined when the new one broke its promise. */
export async function shareWith(pair: Pair, { promise, key, nonce }: Asked): Promise<Shared | undefined> {
  if (!key || !nonce || (await makePromise(key, nonce)) !== promise) return undefined
  return share(pair, key, nonce, pair.key)
}
