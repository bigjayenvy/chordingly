import { tuningName } from './tuning'
import { songKeys } from '../chords/names'
import { buildTimeline, lengthInSeconds } from '../player/timeline'
import type { Song } from './types'

/** A song's place in a set. Anything left out follows the song itself. */
export type SetSong = { songId: string; key?: string; capo?: number; bpm?: number; note?: string }

/** Each song is in a set once. The order is the order they are played in. */
export type SetList = { id: string; name: string; songs: SetSong[] }

/** A song as this set plays it. */
export type ReadySong = { song: Song; key?: string; bpm: number; note: string; seconds: number }

/** `own` is the key and tempo last used for the song outside of any set. */
export function readySong(place: SetSong, song: Song, own: { key?: string; bpm?: number }): ReadySong {
  const keys = songKeys(song)
  // The song may have been edited since, and no longer have this key.
  const key = [place.key, own.key].find((k) => k && keys.includes(k)) ?? song.key
  const bpm = place.bpm ?? own.bpm ?? song.bpm
  return {
    song: { ...song, capo: place.capo ?? song.capo },
    key,
    bpm,
    note: place.note ?? '',
    seconds: lengthInSeconds(buildTimeline(song), bpm),
  }
}

export function moveSong(songs: SetSong[], from: number, to: number): SetSong[] {
  const moved = songs[from]
  if (!moved || to < 0 || to >= songs.length || from === to) return songs
  const rest = songs.filter((_, i) => i !== from)
  return [...rest.slice(0, to), moved, ...rest.slice(to)]
}

/** "Key of D, capo 2, 104 BPM" */
export function describe({ song, key, bpm }: ReadySong) {
  const parts = [key && `key of ${key}`, song.capo > 0 && `capo ${song.capo}`, song.tuning && tuningName(song.tuning), `${Math.round(bpm)} BPM`]
  const text = parts.filter(Boolean).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function clockTime(seconds: number) {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`

export const songCount = (n: number) => (n ? count(n, 'song') : 'No songs yet')

/** "3 songs, 11 minutes" */
export function setLength(songs: ReadySong[]) {
  const seconds = songs.reduce((sum, song) => sum + song.seconds, 0)
  return `${count(songs.length, 'song')}, ${count(Math.max(1, Math.round(seconds / 60)), 'minute')}`
}
