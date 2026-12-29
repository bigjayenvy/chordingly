// Locks and unlocks what is synced. The key is made on the player's device and
// never sent. The recovery code is that key, so whoever has it can read it all.

// No I, L, O or U, which are easy to misread.
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CODE_LENGTH = 26

/** 128 random bits, as text a person can write down: "K7QM-2XVA-..." */
export function makeCode(): string {
  let bits = 0n
  for (const byte of crypto.getRandomValues(new Uint8Array(16))) bits = (bits << 8n) | BigInt(byte)
  let code = ''
  for (let i = 0; i < CODE_LENGTH; i++) {
    code = LETTERS[Number(bits & 31n)] + code
    bits >>= 5n
  }
  return code.match(/.{1,4}/g)!.join('-')
}

/** Forgives small letters, spaces and look-alikes. Undefined when it can't be a code. */
export function readCode(text: string): string | undefined {
  const plain = text.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[\s-]/g, '')
  if (plain.length !== CODE_LENGTH || [...plain].some((letter) => !LETTERS.includes(letter))) return undefined
  return plain.match(/.{1,4}/g)!.join('-')
}

const text = new TextEncoder()
const toBase64 = (bytes: Uint8Array) => {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}
const fromBase64 = (data: string) =>
  Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export type Vault = {
  /** The same for the same name, and meaningless without the key. */
  id: (name: string) => Promise<string>
  lock: (id: string, value: unknown) => Promise<string>
  /** Throws when the key is wrong, or the data was changed or moved to another id. */
  unlock: (id: string, data: string) => Promise<unknown>
}

export async function openVault(code: string): Promise<Vault> {
  const secret = await crypto.subtle.importKey('raw', text.encode(readCode(code)!), 'HKDF', false, ['deriveKey'])
  const derive = (use: string, type: AesKeyGenParams | HmacKeyGenParams, uses: KeyUsage[]) =>
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: text.encode(`chordingly ${use}`) },
      secret,
      type,
      false,
      uses,
    )
  const locks = await derive('lock', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt'])
  const names = await derive('name', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign'])
  return {
    id: async (name) => toBase64(new Uint8Array(await crypto.subtle.sign('HMAC', names, text.encode(name)))),
    async lock(id, value) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const how = { name: 'AES-GCM', iv, additionalData: text.encode(id) }
      const locked = new Uint8Array(await crypto.subtle.encrypt(how, locks, text.encode(JSON.stringify(value))))
      const both = new Uint8Array(iv.length + locked.length)
      both.set(iv)
      both.set(locked, iv.length)
      return toBase64(both)
    },
    async unlock(id, data) {
      const both = fromBase64(data)
      const how = { name: 'AES-GCM', iv: both.subarray(0, 12), additionalData: text.encode(id) }
      return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(how, locks, both.subarray(12))))
    },
  }
}

const CHECK = 'check'
export const makeCheck = (vault: Vault) => vault.lock(CHECK, 'chordingly')
/** Whether this is the key that locked the account. */
export const opens = async (vault: Vault, check: string) => {
  try {
    return (await vault.unlock(CHECK, check)) === 'chordingly'
  } catch {
    return false
  }
}
