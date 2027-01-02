import { isTuning } from '../songs/tuning'
import { cleanListen } from '../songs/listen'
import { isPicture } from '../songs/picture'
import type { Artist } from './artist'
import { isStave, isTabLine } from '../songs/tab'
import type { Chord, Line, Section, Song, Tab } from '../songs/types'

// Songs that players wrote themselves and chose to show to everyone. This is
// the one place where words and chords are sent so that others can read them,
// and only after the player asks for it. The app and the server share this file.

/** Enough to list and search a song without its words. */
export type Listed = { id: string; slug?: string; title: string; originalArtist?: string; composer?: string; chords: number
  /** Tells its picture apart, when it has one. */
  pictureMark?: string
  /** How often everyone played it. Missing when nobody did. */
  plays?: number
}

export type Mine = {
  /** The song's id on the player's devices. */
  source: string
  /** Its id for everyone, once published. */
  id?: string
  /** A version is waiting for approval. */
  waiting: boolean
  /** Whoever approved it put something right first, so it isn't quite what was sent. */
  edited?: boolean
  /** Why the last version was not published. */
  refused?: string
}

/** Takes up one of the free places. One that was turned down doesn't. */
export const counts = ({ id, waiting }: Pick<Mine, 'id' | 'waiting'>) => id !== undefined || waiting

export type MySongs = {
  songs: Mine[]
  /** Why this player may not publish any more. */
  stopped?: string
}

export type ToReview = {
  waiting: { id: string; version: number; song: Song; update: boolean }[]
  /** Published songs that links show no picture of yet. */
  unpictured?: Song[]
  /** Artists' pages that wait. */
  artists?: { id: string; version: number; page: Artist; update: boolean }[]
  reported: { id: string; title: string; reasons: string[] }[]
  /** Players who may not publish, by account number. */
  stopped: { owner: string; reason: string; titles: string[] }[]
}

export const PUBLISHED_ID = /^pub-[0-9a-f-]{36}$/
export const LONGEST_REASON = 300

const MOST_SECTIONS = 60
const MOST_LINES = 500
const MOST_CHORDS_IN_LINE = 60

// Control characters and those that change the direction of text.
const ODD = /[\p{Cc}\u200b-\u200f\u2028-\u202e\u2066-\u2069]/gu
export const cleanText = (raw: unknown, most: number) =>
  typeof raw === 'string' ? raw.replace(ODD, ' ').trim().slice(0, most) : ''

// Tab keeps its line breaks, and its spaces, which hold the timing.
const isTabText = (raw: unknown): raw is string => typeof raw === 'string' && raw.length <= 6000 && !raw.replace(/\n/g, '').match(ODD)

function cleanTab(raw: unknown): Tab | undefined {
  const { stave, above, below } = (raw ?? {}) as Record<string, unknown>
  if (!isTabText(stave) || !isStave(stave.split('\n')) || !stave.split('\n').every(isTabLine)) return undefined
  if (above !== undefined && (!isTabText(above) || above.includes('\n'))) return undefined
  if (below !== undefined && (!isTabText(below) || below.includes('\n'))) return undefined
  return { stave, ...(above !== undefined && { above }), ...(below !== undefined && { below }) }
}

const isWhole = (n: unknown, from: number, to: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= from && n <= to

function cleanLine(raw: unknown): Line | undefined {
  const { lyric, chords, bars, tab: rawTab } = (raw ?? {}) as Record<string, unknown>
  if (typeof lyric !== 'string' || lyric.length > 400) return undefined
  if (!Array.isArray(chords) || chords.length > MOST_CHORDS_IN_LINE) return undefined
  if (bars !== undefined && !isWhole(bars, 1, 64)) return undefined
  const tab = rawTab === undefined ? undefined : cleanTab(rawTab)
  if (rawTab !== undefined && !tab) return undefined
  const clean: Chord[] = []
  for (const chord of chords as unknown[]) {
    const { name, at } = (chord ?? {}) as Record<string, unknown>
    if (typeof name !== 'string' || !name.trim() || name.length > 20 || !isWhole(at, 0, 1000)) return undefined
    clean.push({ name: name.replace(ODD, ' '), at })
  }
  // One for one, so the chords stay above their letters.
  return { lyric: lyric.replace(ODD, ' '), chords: clean, ...(bars !== undefined && { bars }), ...(tab && { tab }) }
}

/** Keeps only what a song is made of. Undefined when it isn't one. */
export function cleanSong(raw: unknown, id: string): Song | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { title, originalArtist, composer, key, capo, tuning, bpm, beatsPerBar, barsPerLine, pickupBeats, sections, listen, picture, pictureMark } = raw as Record<string, unknown>
  const song = { title: cleanText(title, 120), originalArtist: cleanText(originalArtist, 120), composer: cleanText(composer, 120) }
  if (!song.title || !song.composer) return undefined
  if (key !== undefined && (typeof key !== 'string' || !/^[A-G][#b]?m?$/.test(key))) return undefined
  if (!isWhole(capo, 0, 24) || !isWhole(beatsPerBar, 1, 16) || !isWhole(barsPerLine, 1, 64) || !isWhole(pickupBeats, 0, 32)) return undefined
  if (typeof bpm !== 'number' || !(bpm >= 20 && bpm <= 300)) return undefined
  if (!Array.isArray(sections) || !sections.length || sections.length > MOST_SECTIONS) return undefined
  let count = 0
  const clean: Section[] = []
  for (const section of sections as unknown[]) {
    const { name, lines } = (section ?? {}) as Record<string, unknown>
    if (!Array.isArray(lines) || (count += lines.length) > MOST_LINES) return undefined
    const good = lines.map(cleanLine)
    if (good.includes(undefined)) return undefined
    clean.push({ name: cleanText(name, 60) || 'Song', lines: good as Line[] })
  }
  if (!count) return undefined
  const links = cleanListen(listen)
  return {
    id,
    title: song.title,
    ...(song.originalArtist && { originalArtist: song.originalArtist }),
    composer: song.composer,
    rights: 'original',
    ...(key !== undefined && { key: key as string }),
    capo,
    ...(isTuning(tuning) && { tuning }),
    bpm,
    beatsPerBar,
    barsPerLine,
    pickupBeats,
    sections: clean,
    ...(links && { listen: links }),
    ...(isPicture(picture) && { picture }),
    ...(typeof pictureMark === 'string' && /^[0-9a-f]{8}$/.test(pictureMark) && { pictureMark }),
  }
}

export function countChords({ sections }: Pick<Song, 'sections'>) {
  return new Set(sections.flatMap((s) => s.lines).flatMap((l) => l.chords.map((c) => c.name))).size
}

export const listed = (song: Song): Listed => ({
  id: song.id,
  title: song.title,
  originalArtist: song.originalArtist,
  composer: song.composer,
  chords: countChords(song),
})

/** What an artist gets to know: looking at a page, playing a song, and going to where it can be heard. */
export const COUNTED = ['open', 'play', 'listen'] as const
export type Kind = (typeof COUNTED)[number]
export type Counts = Record<Kind, number>
export type Numbers = {
  songs: { id: string; title: string; month: Counts; all: Counts }[]
  /** Only for someone with an artist's page. */
  page?: { month: Counts; all: Counts }
}
