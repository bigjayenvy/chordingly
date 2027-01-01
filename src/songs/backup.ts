import { cleanSong } from '../published/protocol'
import type { SetList, SetSong } from './sets'
import type { Song } from './types'

// A copy of everything the player made, in a file they keep themselves. It is
// also how songs get to another address of the app, or to someone's new phone.
// Unlike synced copies it isn't locked, so the player can always read it.

const APP = 'chordingly'
const VERSION = 1
/** Which of the synced records go in. Devices belong to an account, not a file. */
const GOES_IN = /^(songs\/.|sets\/.|settings\/(tempo:.|key:.|star:.|profile$))/

type Records = Record<string, unknown>
type Backup = { app: typeof APP; version: number; records: Records }

export function writeBackup(records: Records): string {
  const own = Object.fromEntries(Object.entries(records).filter(([name]) => GOES_IN.test(name)))
  return JSON.stringify({ app: APP, version: VERSION, records: own } satisfies Backup, null, 1)
}

const isId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,64}$/.test(id)

/** Any song of the player's own, with nothing in it but a song. */
function readSong(raw: unknown, id: string): Song | undefined {
  const { composer, lookedUp, noTempo } = (raw ?? {}) as Record<string, unknown>
  // A published song needs someone who wrote it. The player's own doesn't.
  const song = cleanSong({ ...(raw as object), composer: composer || '-' }, id)
  return song && { ...song, ...(typeof lookedUp === 'string' && { lookedUp: lookedUp.slice(0, 300) }), ...(noTempo === true && { noTempo }), composer: composer ? song.composer : undefined, rights: 'private' }
}

function readSet(raw: unknown, id: string): SetList | undefined {
  const { name, songs } = (raw ?? {}) as Record<string, unknown>
  if (typeof name !== 'string' || !Array.isArray(songs)) return undefined
  const kept = (songs as unknown[]).flatMap((entry): SetSong[] => {
    const { songId, key, capo, bpm, note } = (entry ?? {}) as Record<string, unknown>
    if (!isId(songId)) return []
    return [{
      songId,
      ...(typeof key === 'string' && { key: key.slice(0, 10) }),
      ...(typeof capo === 'number' && { capo }),
      ...(typeof bpm === 'number' && bpm > 0 && { bpm }),
      ...(typeof note === 'string' && { note: note.slice(0, 2000) }),
    }]
  })
  return { id, name: name.slice(0, 200), songs: kept }
}

export type Restored = {
  /** What to add. Nothing that is here already is ever changed. */
  add: Records
  songs: number
  sets: number
  /** Already here, exactly the same. */
  same: number
  /** Songs and sets that made no sense. */
  unread: number
}

const same = (a: unknown, b: unknown) => {
  const plain = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(plain)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, plain(v)]))
        : value
  return JSON.stringify(plain(a)) === JSON.stringify(plain(b))
}

/**
 * Works out what a file adds to what is here. A song that was changed on both
 * sides comes in as a second one, so neither is lost. Undefined when the file
 * isn't one of ours.
 */
export function readBackup(text: string, here: Records, newId: () => string = () => crypto.randomUUID()): Restored | undefined {
  let file: Partial<Backup>
  try {
    file = JSON.parse(text) as Partial<Backup>
  } catch {
    return undefined
  }
  if (!file || file.app !== APP || !file.records || typeof file.records !== 'object') return undefined
  const result: Restored = { add: {}, songs: 0, sets: 0, same: 0, unread: 0 }
  const entries = Object.entries(file.records).filter(([name]) => GOES_IN.test(name))
  /** Songs that came in under another id, so sets can follow them. */
  const moved = new Map<string, string>()

  for (const [name, raw] of entries.filter(([name]) => name.startsWith('songs/'))) {
    const id = name.slice('songs/'.length)
    const song = isId(id) ? readSong(raw, id) : undefined
    if (!song) result.unread++
    else if (!(name in here)) {
      result.add[name] = song
      result.songs++
    } else if (same({ ...readSong(here[name], id), lookedUp: '' }, { ...song, lookedUp: '' })) result.same++
    else {
      const other = `my-${newId()}`
      moved.set(id, other)
      result.add[`songs/${other}`] = { ...song, id: other, title: `${song.title} (from file)` }
      result.songs++
    }
  }
  for (const [name, raw] of entries.filter(([name]) => name.startsWith('sets/'))) {
    const id = name.slice('sets/'.length)
    const read = isId(id) ? readSet(raw, id) : undefined
    if (!read) {
      result.unread++
      continue
    }
    const set = { ...read, songs: read.songs.map((s) => ({ ...s, songId: moved.get(s.songId) ?? s.songId })) }
    if (!(name in here)) result.add[name] = set
    else if (same(here[name], set)) {
      result.same++
      continue
    } else {
      const other = `set-${newId()}`
      result.add[`sets/${other}`] = { ...set, id: other, name: `${set.name} (from file)` }
    }
    result.sets++
  }
  for (const [name, value] of entries.filter(([name]) => name.startsWith('settings/'))) {
    // Speeds, keys and stars of songs, and the profile. What is here stays.
    const [, kind, id] = /^settings\/(\w+):?(.*)$/.exec(name)!
    const fits = { tempo: typeof value === 'number' && value > 0, key: typeof value === 'string', star: value === true, profile: typeof value === 'object' && value !== null }
    if (!fits[kind as keyof typeof fits]) continue
    const target = moved.has(id!) ? `settings/${kind}:${moved.get(id!)}` : name
    if (!(target in here)) result.add[target] = value
  }
  return result
}
