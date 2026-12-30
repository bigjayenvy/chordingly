import { guessKey } from '../chords/guessKey'
import { keyChoices } from '../chords/names'
import { movedRows } from './moveKey'
import { readPasted, toRows, toSections, type Row } from './paste'
import type { Song } from './types'

export type Details = {
  title: string
  originalArtist: string
  composer: string
  /** Empty when the key isn't known. */
  key: string
  capo: number
  beatsPerBar: number
  barsPerLine: number
}

export type Draft = {
  text: string
  /** How the player wants to play it. Tab is only used when they ask for it. */
  playWith: 'chords' | 'tabs'
  /** There was tab in it, and it wasn't asked for. */
  leftOutTab?: boolean
  /** What we made of `readFrom`. Kept while the text is the same, with any fixes. */
  readFrom?: string
  readFor?: 'chords' | 'tabs'
  rows: Row[]
  skippedTabs: boolean
  details: Details
  bpm?: number
  /** The key a saved song's chords are in, to move them when its key is changed. */
  chordsKey?: string
  /** The new key was a correction, so the chords stay as they are. */
  keepChords?: boolean
  /** The bars per line came with the song or were chosen, so leave them alone. */
  barsKnown?: boolean
  /** The same for the time signature. */
  timeKnown?: boolean
  /** What the last lookup filled in, and for which title and artist. */
  found?: { key: string; composer?: string; bpm?: number; time?: string; bars?: boolean; busy?: boolean; as?: string }
}

export const EMPTY_DRAFT: Draft = {
  text: '',
  playWith: 'chords',
  rows: [],
  skippedTabs: false,
  details: { title: '', originalArtist: '', composer: '', key: '', capo: 0, beatsPerBar: 4, barsPerLine: 4 },
}

export function readDraft(draft: Draft): Draft {
  const { playWith } = draft
  if (draft.readFrom === draft.text && draft.readFor === playWith) return draft
  const { rows: all, details, skippedTabs } = readPasted(draft.text)
  const rows = playWith === 'tabs' ? all : all.filter((row) => row.kind !== 'tab')
  const { title = '', originalArtist = '', composer = '', capo = 0, beatsPerBar = 4, barsPerLine = 4 } = details
  const names = rows.flatMap((row) => row.chords.map((chord) => chord.name))
  // A key we can't read would leave the song without a choice of keys.
  const key = details.key && keyChoices(details.key).length ? details.key : (guessKey(names) ?? '')
  return {
    text: draft.text,
    playWith,
    readFrom: draft.text,
    readFor: playWith,
    leftOutTab: rows.length < all.length,
    rows,
    skippedTabs,
    details: { title, originalArtist, composer, key, capo, beatsPerBar, barsPerLine },
    bpm: details.bpm,
    barsKnown: details.barsPerLine !== undefined,
    timeKnown: details.beatsPerBar !== undefined,
  }
}

/** A saved song, ready to change. */
export function draftOf(song: Song, bpm: number): Draft {
  const { title, originalArtist = '', composer = '', key = '', capo, beatsPerBar, barsPerLine } = song
  return {
    ...EMPTY_DRAFT,
    // The sections keep their difference when the song is now played faster.
    rows: toRows(song.sections).map((row) => (row.bpm ? { ...row, bpm: Math.round((row.bpm * bpm) / song.bpm) } : row)),
    details: { title, originalArtist, composer, key, capo, beatsPerBar, barsPerLine },
    bpm,
    chordsKey: key || undefined,
    barsKnown: true,
    timeKnown: true,
  }
}

/** The rows in the key that was chosen, when that is another one they can move to. */
export const rowsInNewKey = ({ rows, chordsKey, details }: Draft): Row[] | undefined =>
  chordsKey && details.key && chordsKey !== details.key ? movedRows(rows, chordsKey, details.key) : undefined

/** Moves the chords to a newly chosen key, unless they should stay. */
export function settled(draft: Draft): Draft {
  const { chordsKey, keepChords, details } = draft
  if (!chordsKey || chordsKey === details.key) return draft
  const rows = (!keepChords && rowsInNewKey(draft)) || draft.rows
  return { ...draft, rows, chordsKey: details.key || undefined, keepChords: undefined }
}

/** The song's sections by name, and how fast each is played if that was set. */
export function sectionTempos({ rows }: Draft): { name: string; times: number; bpm?: number }[] {
  const found = new Map<string, { name: string; times: number; bpm?: number }>()
  for (const { name, bpm } of toSections(rows)) {
    const same = found.get(name)
    if (same) same.times++
    else found.set(name, { name, times: 1, bpm })
  }
  return [...found.values()]
}

/** Every section with this name gets the tempo. Without one they follow the song. */
export const setSectionTempo = (draft: Draft, name: string, bpm?: number): Draft => ({
  ...draft,
  rows: draft.rows.map((row) => (row.kind === 'section' && row.text.trim() === name ? { ...row, bpm } : row)),
})

export function toSong({ rows, details }: Draft, bpm: number, id: string): Song {
  return {
    id,
    title: details.title.trim(),
    originalArtist: details.originalArtist.trim() || undefined,
    composer: details.composer.trim() || undefined,
    rights: 'private',
    key: details.key || undefined,
    capo: details.capo,
    bpm,
    beatsPerBar: details.beatsPerBar,
    barsPerLine: details.barsPerLine,
    pickupBeats: 0,
    sections: toSections(rows),
  }
}
