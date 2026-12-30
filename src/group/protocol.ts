// What the phones in a group tell each other. The app and the server both use
// this file. Words, chords, song titles and notes are never sent: every phone
// already has the songs that may be shared.

export type SongRef = { songId: string; key?: string; capo: number; bpm: number }

/** Where the song was at `time`. Everyone can work out the rest from that. */
export type Playback = {
  status: 'ready' | 'running' | 'paused' | 'ended'
  beat: number
  /** The beat where the count-in hands over to the song. */
  entry: number
  /** Milliseconds, on the server's clock when sent. */
  time: number
}

export type Shared =
  /** The leader is on a song that stays on their device, or at the end of a set. */
  | { stage: 'private' | 'end' }
  | ({ stage: 'waiting' | 'next' } & SongRef)
  | ({ stage: 'song'; view: 'campfire' | 'sheet' | 'tabs'; playback: Playback } & SongRef)

export type FromApp =
  /** `token` is the leader's sign-in, as leading is part of premium. It isn't kept. */
  | { type: 'lead'; secret: string; name: string; token?: string }
  | { type: 'follow' }
  | { type: 'share'; shared: Shared }
  | { type: 'ping'; sent: number }
  | { type: 'end' }

export type FromServer =
  | { type: 'pong'; sent: number; now: number }
  | { type: 'room'; name: string; here: boolean; shared?: Shared }
  | { type: 'followers'; count: number }
  /** There is no such group, or it has ended. */
  | { type: 'gone' }
  /** Someone else leads a group with this code. */
  | { type: 'taken' }
  | { type: 'full' }
  /** Leading is part of premium, and this person doesn't have it. */
  | { type: 'premium' }

export const CODE = /^[2-9a-hjkmnp-z]{6}$/
export const NAME_LENGTH = 30
export const cleanName = (name: unknown) =>
  typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH) : ''

const isNumber = (n: unknown, from: number, to: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= from && n <= to

/** Keeps only what belongs, so nothing else can be passed on. */
export function cleanShared(raw: unknown): Shared | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { stage, songId, key, capo, bpm, view, playback } = raw as Record<string, unknown>
  if (stage === 'private' || stage === 'end') return { stage }
  if (typeof songId !== 'string' || !/^[\w-]{1,64}$/.test(songId)) return undefined
  if (key !== undefined && (typeof key !== 'string' || !/^[A-G][b#]?m?$/.test(key))) return undefined
  if (!isNumber(capo, 0, 24) || !isNumber(bpm, 1, 1000)) return undefined
  const song: SongRef = { songId, ...(key && { key }), capo, bpm }
  if (stage === 'waiting' || stage === 'next') return { stage, ...song }
  if (stage !== 'song' || (view !== 'campfire' && view !== 'sheet' && view !== 'tabs')) return undefined
  if (!playback || typeof playback !== 'object') return undefined
  const { status, beat, entry, time } = playback as Record<string, unknown>
  if (status !== 'ready' && status !== 'running' && status !== 'paused' && status !== 'ended') return undefined
  if (!isNumber(beat, -100, 1e6) || !isNumber(entry, -100, 1e6) || !isNumber(time, 0, 1e15)) return undefined
  return { stage, ...song, view, playback: { status, beat, entry, time } }
}
