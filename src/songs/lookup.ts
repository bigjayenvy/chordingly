/**
 * Finds a song's composer and tempo from its title and artist, which are the
 * only things sent. The chords and words never leave the device.
 *
 * MusicBrainz knows who wrote a song and how long recordings of it last.
 * AcousticBrainz holds tempos that were measured from those recordings.
 * GetSongBPM has the time signature, and needs a key and a link to its site.
 */
const MUSICBRAINZ = 'https://musicbrainz.org/ws/2/recording'
const ACOUSTICBRAINZ = 'https://acousticbrainz.org/api/v1/low-level'
const GETSONGBPM = 'https://api.getsong.co/search/'
/**
 * Set when the app is built, and left out it only turns this source off. It is
 * no secret: anyone can read it in the app, as there is no server to hide it on.
 */
const GETSONGBPM_KEY: string = import.meta.env.VITE_GETSONGBPM_KEY ?? ''

export type Time = { beats: number; name: string }

export type Found = {
  composer?: string
  bpm?: number
  time?: Time
  /** How long the song lasts. */
  seconds?: number
  /** MusicBrainz was too busy to say who composed it, so it's worth asking again. */
  busy?: boolean
}

export type Recording = {
  id: string
  title: string
  length?: number | null
  disambiguation?: string
}
type Credit = { type: string; artist?: { name: string } }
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

const isLive = (recording: Recording) => /\blive\b/i.test(recording.disambiguation ?? '')

/** Recordings of this very song, with live ones last as their timing varies. */
export function sameSong(recordings: Recording[], title: string): Recording[] {
  return recordings.filter((r) => plain(r.title) === plain(title)).sort((a, b) => Number(isLive(a)) - Number(isLive(b)))
}

/** Prefers whoever wrote the music, and adds the words if someone else did. */
export function composerFrom(details: RecordingDetails): string | undefined {
  const credits = details.relations?.flatMap((relation) => relation.work?.relations ?? []) ?? []
  const names = credits
    .filter((credit) => ['composer', 'writer', 'lyricist'].includes(credit.type))
    .flatMap((credit) => credit.artist?.name ?? [])
  return [...new Set(names)].join(', ') || undefined
}

const middle = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor((numbers.length - 1) / 2)]

/** Measured tempos are often double or half, so bring them all into one range. */
export function tempoFrom(measured: number[]): number | undefined {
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
  return bpm && Math.round(bpm)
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

const TRIES = 5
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

async function askMusicBrainz(title: string, artist: string, signal: AbortSignal): Promise<Found> {
  const words = (text: string) => text.replace(/["\\]/g, ' ').trim()
  const query = `recording:"${words(title).replace(/\s+/g, ' ')}" AND artist:"${words(artist).replace(/^the\s+/i, '')}"`
  const { recordings = [] } = await get<{ recordings?: Recording[] }>(
    MUSICBRAINZ,
    { query, fmt: 'json', limit: '25' },
    signal,
  )
  const same = sameSong(recordings, title)
  if (!same.length) return {}
  const [{ composer, busy }, bpm] = await Promise.all([
    findComposer(same.slice(0, 3), signal),
    // One of the two failing is no reason to lose the other.
    findTempo(same, signal).catch(() => undefined),
  ])
  const length = middle(same.flatMap((recording) => recording.length ?? []))
  return { composer, busy, bpm, seconds: length && length / 1000 }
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

async function findTempo(recordings: Recording[], signal: AbortSignal) {
  const studio = recordings.filter((recording) => !isLive(recording))
  const ids = (studio.length ? studio : recordings).map((recording) => recording.id).join(';')
  const answer = await get<Tempos>(ACOUSTICBRAINZ, { recording_ids: ids, features: 'rhythm.bpm' }, signal)
  return tempoFrom(Object.values(answer).flatMap((copies) => Object.values(copies).flatMap((c) => c?.rhythm?.bpm ?? [])))
}
