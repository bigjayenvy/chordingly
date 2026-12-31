import { clearSetting, readSetting, readSettings, writeSetting } from '../storage/settings'

// The player's own devices, so they can see where their songs are. Each device
// keeps a record of itself, which syncs locked. The server can't read it.

export type Kind = 'phone' | 'tablet' | 'laptop'
export type Device = { id: string; name: string; kind: Kind; at: number; here: boolean }

/** Syncing alone should not cause something new to sync each time. */
const FRESH = 15 * 60 * 1000
/** A sign-in lasts this long, so a device not seen since is signed out. */
const GONE = 90 * 24 * 60 * 60 * 1000

/** Only as much as the browser tells every site. */
export function describeDevice(agent: string, touches: number): { name: string; kind: Kind } {
  if (/iPhone/.test(agent)) return { name: 'iPhone', kind: 'phone' }
  // An iPad says it is a Mac, but no Mac has a touch screen.
  if (/iPad/.test(agent) || (/Macintosh/.test(agent) && touches > 1)) return { name: 'iPad', kind: 'tablet' }
  if (/Android/.test(agent)) {
    return /Mobile/.test(agent) ? { name: 'Android phone', kind: 'phone' } : { name: 'Android tablet', kind: 'tablet' }
  }
  if (/Macintosh/.test(agent)) return { name: 'Mac', kind: 'laptop' }
  if (/Windows/.test(agent)) return { name: 'Windows PC', kind: 'laptop' }
  if (/CrOS/.test(agent)) return { name: 'Chromebook', kind: 'laptop' }
  return { name: 'Computer', kind: 'laptop' }
}

let id: Promise<string> | undefined
/** Asked for by several at once, but made only once. */
const thisId = () => (id ??= readId())

async function readId(): Promise<string> {
  const saved = await readSetting('device')
  if (typeof saved === 'string') return saved
  const id = crypto.randomUUID()
  await writeSetting('device', id)
  return id
}

/** Says that this device is still here. Called just before it syncs. */
export async function touchDevice(now = Date.now()) {
  const key = `device:${await thisId()}`
  const { at } = ((await readSetting(key)) ?? {}) as { at?: unknown }
  if (typeof at === 'number' && now - at < FRESH) return
  await writeSetting(key, { ...describeDevice(navigator.userAgent, navigator.maxTouchPoints), at: now })
}

/** What the server knows a device by. It can't tell that this is the one in the locked list. */
export async function tagOf(id: string): Promise<string> {
  const bits = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`chordingly device ${id}`))
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
export const thisTag = async () => tagOf(await thisId())

/** Takes another device off the list. */
export const dropOther = async (id: string) => clearSetting(`device:${id}`)

export const dropDevice = async () => clearSetting(`device:${await thisId()}`)

/** Once signed out, so nothing of one account ends up in another. */
export async function forgetDevices() {
  await Promise.all(Object.keys(await readSettings('device:')).map((id) => clearSetting(`device:${id}`)))
}

/** This device first, then the others, last seen first. */
export async function loadDevices(now = Date.now()): Promise<Device[]> {
  const here = await thisId()
  return Object.entries(await readSettings('device:'))
    .flatMap(([id, raw]) => {
      const { name, kind, at } = (raw ?? {}) as Record<string, unknown>
      if (typeof name !== 'string' || typeof at !== 'number') return []
      if (kind !== 'phone' && kind !== 'tablet' && kind !== 'laptop') return []
      return [{ id, name: name.slice(0, 40), kind: kind as Kind, at, here: id === here }]
    })
    .filter((d) => d.here || now - d.at < GONE)
    .sort((a, b) => Number(b.here) - Number(a.here) || b.at - a.at)
}
