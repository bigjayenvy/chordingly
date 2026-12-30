import type { Typed } from './types'

/**
 * Finds a song's composer and tempo from its title and artist, which are the
 * only things sent. The chords and words never leave the device.
 *
 * MusicBrainz knows who wrote a song and how long recordings of it last.
 * AcousticBrainz holds tempos that were measured from those recordings.
 * GetSongBPM has the time signature, and needs a key and a link to its site.
 */
const MUSICBRAINZ = 'https://musicbrainz.org/ws/2/recording'
const ARTISTS = 'https://musicbrainz.org/ws/2/artist'
const ACOUSTICBRAINZ = 'https://acousticbrainz.org/api/v1/low-level'
const GETSONGBPM = 'https://api.getsong.co/search/'
/**
 * Set when the app is built, and left out it only turns this source off. It is
 * no secret: anyone can read it in the app, as there is no server to hide it on.
 */
export const GETSONGBPM_KEY: string = import.meta.env.VITE_GETSONGBPM_KEY ?? ''

export type Time = { beats: number; name: string }

export type Found = {
  /** Who played it, as they spell it. Only when MusicBrainz has this very song. */
  artist?: string
  composer?: string
  bpm?: number
  time?: Time
  /** How long the song lasts. */
  seconds?: number
  /** MusicBrainz was too busy to say who composed it, so it's worth asking again. */
  busy?: boolean
  /** The song and artist as they are really spelled, when that isn't what was typed. */
  as?: string
}

export type Recording = {
  id: string
  title: string
  length?: number | null
  disambiguation?: string
  /** The albums it is on. */
  releases?: unknown[]
  'artist-credit'?: { name: string; artist?: { name: string } }[]
}
type Credit = { type: string; artist?: { name: string } }
type Artist = { id: string; name: string; aliases?: { name: string }[] }
type RecordingDetails = { relations?: { work?: { relations?: Credit[] } }[] }
type Entry = { title?: string; tempo?: string | number; time_sig?: string; artist?: { name?: string } }
type Entries = { search?: Entry[] | { error: string } }
type Tempos = Record<string, Record<string, { rhythm?: { bpm?: number } }>>

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** The same song and artist always give the same text, however they are typed. */
export const lookupKey = (title: string, artist: string) =>
  plain(title) && plain(artist) ? `${plain(title)} ${plain(artist)}` : ''

/** How many letters have to change to turn one into the other. */
function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1]))
    }
    row = next
  }
  return row[b.length]!
}

/** The one spelled most like it. One slip in five letters is let through, so short names have to be right. */
export function closest<T>(typed: string, from: T[], names: (one: T) => string[]): T | undefined {
  const best = from
    .map((one) => ({ one, off: Math.min(...names(one).map((name) => slips(plain(typed), plain(name)))) }))
    .sort((a, b) => a.off - b.off)[0]
  return best && best.off <= Math.floor(plain(typed).length / 5) ? best.one : undefined
}

const isLive = (recording: Recording) => /\blive\b/i.test(recording.disambiguation ?? '')

/**
 * Recordings of this very song, with live ones last as their timing varies. The
 * one on the most albums is the one everybody knows, and is best described. A hit
 * can have hundreds from concerts.
 */
export function sameSong(recordings: Recording[], title: string): Recording[] {
  return recordings.filter((r) => plain(r.title) === plain(title)).sort(
    (a, b) => Number(isLive(a)) - Number(isLive(b)) || (b.releases?.length ?? 0) - (a.releases?.length ?? 0),
  )
}

/** Prefers whoever wrote the music, and adds the words if someone else did. */
export function composerFrom(details: RecordingDetails): string | undefined {
  const credits = details.relations?.flatMap((relation) => relation.work?.relations ?? []) ?? []
  const names = credits
    .filter((credit) => ['composer', 'writer', 'lyricist'].includes(credit.type))
    .flatMap((credit) => credit.artist?.name ?? [])
  return [...new Set(names)].join(', ') || undefined
}

/** The real name of the artist, when one of those credited is the one that was typed. */
function creditedAs(recording: Recording, artist: string): string | undefined {
  for (const { name, artist: real } of recording['artist-credit'] ?? []) {
    if ([name, real?.name ?? ''].some((n) => plain(n) === plain(artist))) return real?.name ?? name
  }
  return undefined
}

/** Whether everyone who was typed is among those who were found, however they are joined. */
export function samePeople(typed: string, found: string): boolean {
  const names = (text: string) => text.split(/[,;/&]|\band\b/i).map(plain).filter(Boolean)
  const known = names(found)
  // Naming only some of them isn't wrong.
  return names(typed).length > 0 && names(typed).every((name) => known.includes(name))
}

const middle = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor((numbers.length - 1) / 2)]

export type TempoFound = {
  bpm: number
  /** Listed by people, or most of several measurements agree. */
  sure: boolean
  /** Measurements that say so, of how many. None when it was listed. */
  agree: number
  of: number
}

export const tempoFrom = (measured: number[]): number | undefined => measuredTempo(measured)?.bpm

/** Measured tempos are often double or half, so bring them all into one range. */
export function measuredTempo(measured: number[]): TempoFound | undefined {
  const usual = measured
    .filter((bpm) => Number.isFinite(bpm) && bpm > 20 && bpm < 400)
    .map((bpm) => {
      while (bpm >= 140) bpm /= 2
      while (bpm < 70) bpm *= 2
      return bpm
    })
  // Some measurements are plain wrong, so take the tempo that most agree on.
  const near = (bpm: number) => usual.filter((other) => Math.abs(other - bpm) <= bpm * 0.03)
  const most = Math.max(...usual.map((bpm) => near(bpm).length))
  const bpm = middle(usual.filter((bpm) => near(bpm).length === most))
  if (!bpm) return undefined
  return { bpm: Math.round(bpm), agree: most, of: usual.length, sure: most >= 3 && most > usual.length / 2 }
}

/** "3/4" is three beats a bar. Anything we can't count in is left alone. */
export function timeFrom(name: unknown): Time | undefined {
  const [, top, bottom] = /^(\d+)\/([48])$/.exec(String(name).trim()) ?? []
  const beats = Number(top)
  return bottom && beats >= 2 && beats <= 12 ? { beats, name: `${beats}/${bottom}` } : undefined
}

/** The time signature and tempo of this very song by this very artist. */
export function entryFrom({ search }: Entries, title: string, artist: string): Pick<Found, 'time' | 'bpm'> {
  if (!Array.isArray(search)) return {}
  const same = search.filter((e) => plain(e.title ?? '') === plain(title) && plain(e.artist?.name ?? '') === plain(artist))
  const entry = same.find((e) => timeFrom(e.time_sig)) ?? same[0]
  const bpm = Math.round(Number(entry?.tempo))
  return { time: timeFrom(entry?.time_sig), bpm: bpm >= 30 && bpm <= 300 ? bpm : undefined }
}

/**
 * Bars per line, guessed by sharing the song's length between its lines.
 * `lines` counts a line that lasts twice as long as two.
 */
export function guessBarsPerLine(seconds: number, bpm: number, beatsPerBar: number, lines: number) {
  const bars = (seconds * bpm) / 60 / beatsPerBar / lines
  // Pasted songs often leave out repeats, so a very long line means nothing.
  if (!lines || bars < 0.75 || bars > 11) return undefined
  return 2 ** Math.round(Math.log2(bars))
}

/** It often answers only on the sixth or seventh. Nobody has to wait for it. */
const TRIES = 12
/** Busy or having trouble, which often passes. MusicBrainz says 503 a lot. */
const PASSING = [429, 500, 502, 503, 504]
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    })
  })

async function get<T>(address: string, query: Record<string, string>, signal: AbortSignal): Promise<T> {
  for (let tried = 1; ; tried++) {
    const response = await fetch(`${address}?${new URLSearchParams(query)}`, {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (response.ok) return (await response.json()) as T
    // MusicBrainz asks for no more than one request a second.
    if (!PASSING.includes(response.status) || tried === TRIES) throw new Error(`The lookup answered ${response.status}`)
    await wait(1500, signal)
  }
}

/** What a lookup changes in the names a player typed. Nothing when they were right. */
export function corrected(typed: Typed, { artist, composer }: Found): { names: Typed; typed?: Typed } {
  const right = !composer || samePeople(typed.composer, composer)
  const names = { originalArtist: artist ?? typed.originalArtist, composer: right ? typed.composer : composer }
  // Capitals, accents and a missing "The" are not worth telling, nor is filling in what was empty.
  const told = plain(names.originalArtist) !== plain(typed.originalArtist) || (names.composer !== typed.composer && typed.composer.trim() !== '')
  return { names, ...(told && { typed: { originalArtist: typed.originalArtist, composer: typed.composer } }) }
}

export async function lookUp(
  title: string,
  artist: string,
  signal: AbortSignal,
  key = GETSONGBPM_KEY,
): Promise<Found> {
  // One source failing is no reason to lose the others.
  const [music, listed] = await Promise.allSettled([
    askMusicBrainz(title, artist, signal),
    findEntry(title, artist, key, signal),
  ])
  signal.throwIfAborted()
  const entry: Found = listed.status === 'fulfilled' ? listed.value : {}
  if (music.status === 'rejected') {
    if (!entry.time && !entry.bpm) throw music.reason
    return withTempo({ ...entry, busy: true })
  }
  return withTempo({ ...music.value, time: entry.time, bpm: entry.bpm ?? music.value.bpm })
}

/**
 * In 6/8 and the like, a tempo may count every beat or every third one. We
 * can't tell which, so the player taps it instead.
 */
const withTempo = (found: Found): Found => (found.time?.name.endsWith('/8') ? { ...found, bpm: undefined } : found)

async function findEntry(title: string, artist: string, key: string, signal: AbortSignal): Promise<Found> {
  if (!key) return {}
  const lookup = `song:${title.trim()} artist:${artist.trim()}`
  // In the address, as their server refuses a browser that puts it in a header.
  return entryFrom(await get<Entries>(GETSONGBPM, { api_key: key, type: 'both', lookup }, signal), title, artist)
}

/** Only the tempo, for someone who wants to check theirs. Throws when nobody answers. */
export async function lookUpTempo(title: string, artist: string, signal: AbortSignal, key = GETSONGBPM_KEY): Promise<TempoFound | undefined> {
  const [measured, listed] = await Promise.allSettled([
    findRecordings(title, artist, signal).then(({ same }) => (same.length ? measure(same, signal) : undefined)),
    findEntry(title, artist, key, signal).then(withTempo),
  ])
  signal.throwIfAborted()
  if (listed.status === 'fulfilled' && listed.value.bpm) return { bpm: listed.value.bpm, sure: true, agree: 0, of: 0 }
  if (measured.status === 'rejected') throw measured.reason
  return measured.value
}

/** Recordings of this song by this artist, also when either was misspelled. */
async function findRecordings(title: string, artist: string, signal: AbortSignal): Promise<{ same: Recording[]; by?: string; as?: string }> {
  const words = (text: string) => text.replace(/["\\]/g, ' ').trim()
  const query = `recording:"${words(title).replace(/\s+/g, ' ')}" AND artist:"${words(artist).replace(/^the\s+/i, '')}"`
  const { recordings = [] } = await get<{ recordings?: Recording[] }>(
    MUSICBRAINZ,
    { query, fmt: 'json', limit: '100' },
    signal,
  )
  // The search also finds Queen Latifah when asked for Queen.
  const exact = sameSong(recordings, title).filter((recording) => creditedAs(recording, artist))
  return exact.length ? { same: exact, by: creditedAs(exact[0]!, artist) } : findNearly(title, artist, signal)
}

async function askMusicBrainz(title: string, artist: string, signal: AbortSignal): Promise<Found> {
  const { same, by, as } = await findRecordings(title, artist, signal)
  if (!same.length) return {}
  const [{ composer, busy }, bpm] = await Promise.all([
    findComposer(same.slice(0, 3), signal),
    // One of the two failing is no reason to lose the other.
    findTempo(same, signal).catch(() => undefined),
  ])
  const length = middle(same.flatMap((recording) => recording.length ?? []))
  return { artist: by, composer, busy, bpm, seconds: length && length / 1000, ...(as && { as }) }
}

/**
 * For "Greenday" and other slips. MusicBrainz knows the other names of artists,
 * so ask who is meant, and then for a song of theirs with nearly this title.
 */
async function findNearly(title: string, artist: string, signal: AbortSignal): Promise<{ same: Recording[]; by?: string; as?: string }> {
  // Only letters and digits, as the rest has a meaning in a search.
  const words = (text: string) => text.match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
  const alike = (text: string) => words(text).map((word) => `${word}~`).join(' ')
  await wait(1100, signal)
  const { artists = [] } = await get<{ artists?: Artist[] }>(
    ARTISTS,
    { query: `"${words(artist).join(' ')}" OR artist:(${alike(artist)}) OR alias:(${alike(artist)})`, fmt: 'json', limit: '10' },
    signal,
  )
  const meant = closest(artist, artists, (a) => [a.name, ...(a.aliases ?? []).map((alias) => alias.name)])
  if (!meant) return { same: [] }
  await wait(1100, signal)
  const { recordings = [] } = await get<{ recordings?: Recording[] }>(
    MUSICBRAINZ,
    { query: `arid:${meant.id} AND recording:(${alike(title)})`, fmt: 'json', limit: '100' },
    signal,
  )
  const song = closest(title, recordings, (r) => [r.title])
  if (!song) return { same: [] }
  return { same: sameSong(recordings, song.title), by: meant.name, as: `${song.title} by ${meant.name}` }
}

async function findComposer(recordings: Recording[], signal: AbortSignal): Promise<Pick<Found, 'composer' | 'busy'>> {
  try {
    for (const { id } of recordings) {
      await wait(1100, signal)
      const inc = 'work-rels work-level-rels artist-rels'
      const composer = composerFrom(await get<RecordingDetails>(`${MUSICBRAINZ}/${id}`, { inc, fmt: 'json' }, signal))
      if (composer) return { composer }
    }
  } catch {
    return { busy: true }
  }
  return {}
}

const findTempo = async (recordings: Recording[], signal: AbortSignal) => (await measure(recordings, signal))?.bpm

async function measure(recordings: Recording[], signal: AbortSignal) {
  const studio = recordings.filter((recording) => !isLive(recording))
  // It takes no more than 25 at once.
  const ids = (studio.length ? studio : recordings).slice(0, 25).map((recording) => recording.id).join(';')
  const answer = await get<Tempos>(ACOUSTICBRAINZ, { recording_ids: ids, features: 'rhythm.bpm' }, signal)
  return measuredTempo(Object.values(answer).flatMap((copies) => Object.values(copies).flatMap((c) => c?.rhythm?.bpm ?? [])))
}
