import { guessKey } from '../chords/guessKey'
import { keyChoices } from '../chords/names'
import { lookupKey } from './lookup'
import { movedRows } from './moveKey'
import { readPasted, toRows, toSections, type Row } from './paste'
import type { Tuning } from './tuning'
import type { Song, Typed } from './types'

export type Details = {
  title: string
  originalArtist: string
  composer: string
  /** Empty when the key isn't known. */
  key: string
  capo: number
  /** Missing in standard tuning. */
  tuning?: Tuning
  beatsPerBar: number
  barsPerLine: number
}

/** A part while it is typed: one from nothing, or the chords of another with new words. */
export type Typing = {
  /** The part of the song it comes after, or -1 for the end. */
  card: number
} & ({ name: string; lyrics: string; chords: string[] } | { chordsOf: string; name: string; text: string })

export type Draft = {
  /** Made part by part, and not read from a text. */
  built?: boolean
  /** A new part that isn't added yet. */
  typing?: Typing
  /** As in the song. */
  picture?: string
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
  /** As in the song. */
  lookedUp?: string
  typed?: Typed
}

export const EMPTY_DRAFT: Draft = {
  text: '',
  playWith: 'chords',
  rows: [],
  skippedTabs: false,
  details: { title: '', originalArtist: '', composer: '', key: '', capo: 0, beatsPerBar: 4, barsPerLine: 4 },
}

/** Whether there is anything in it that would be a pity to lose. */
export const hasContent = ({ text, rows, typing }: Draft) =>
  Boolean(text.trim() || rows.length || (typing && ('text' in typing ? typing.text : typing.lyrics + typing.chords.join('')).trim()))

/** The text was changed since it was read. */
export const isNewText = ({ built, readFrom, text }: Draft) => !built && readFrom !== text

/** What to call it, if it has a title already. */
export const draftTitle = (draft: Draft) => (isNewText(draft) ? (readPasted(draft.text).details.title ?? '') : draft.details.title).trim()

export function readDraft(draft: Draft): Draft {
  const { playWith } = draft
  if (draft.readFrom === draft.text && draft.readFor === playWith) return draft
  const { rows: all, details, skippedTabs } = readPasted(draft.text)
  const rows = playWith === 'tabs' ? all : all.filter((row) => row.kind !== 'tab')
  const { title = '', originalArtist = '', composer = '', capo = 0, tuning, beatsPerBar = 4, barsPerLine = 4 } = details
  const names = rows.flatMap((row) => row.chords.map((chord) => chord.name))
  // A key we can't read would leave the song without a choice of keys.
  const key = details.key && keyChoices(details.key).length ? details.key : (guessKey(names) ?? '')
  return {
    text: draft.text,
    picture: draft.picture,
    playWith,
    readFrom: draft.text,
    readFor: playWith,
    leftOutTab: rows.length < all.length,
    rows,
    skippedTabs,
    details: { title, originalArtist, composer, key, capo, tuning, beatsPerBar, barsPerLine },
    bpm: details.bpm,
    barsKnown: details.barsPerLine !== undefined,
    timeKnown: details.beatsPerBar !== undefined,
  }
}

/** A song that starts with its first part, in place of a text. What is known about it stays. */
export const startedWith = (draft: Draft, rows: Row[]): Draft => ({
  ...EMPTY_DRAFT,
  text: draft.text,
  picture: draft.picture,
  details: draft.built ? draft.details : EMPTY_DRAFT.details,
  built: true,
  rows,
})

/** The key its chords are in, for a song that came without one. */
export function withKey(draft: Draft): Draft {
  if (!draft.built || draft.details.key) return draft
  const key = guessKey(draft.rows.flatMap((row) => row.chords.map((chord) => chord.name)))
  return key ? { ...draft, details: { ...draft.details, key } } : draft
}

/** A saved song, ready to change. */
export function draftOf(song: Song, bpm: number): Draft {
  const { title, originalArtist = '', composer = '', key = '', capo, tuning, beatsPerBar, barsPerLine } = song
  return {
    ...EMPTY_DRAFT,
    rows: toRows(song.sections),
    details: { title, originalArtist, composer, key, capo, tuning, beatsPerBar, barsPerLine },
    bpm,
    chordsKey: key || undefined,
    barsKnown: true,
    timeKnown: true,
    picture: song.picture,
    lookedUp: song.lookedUp,
    typed: song.typed,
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

export function toSong({ rows, details, lookedUp, typed, picture }: Draft, bpm: number, id: string): Song {
  // With another title or artist it has to be looked up again.
  const same = lookedUp !== undefined && lookedUp === lookupKey(details.title, details.originalArtist)
  return {
    id,
    title: details.title.trim(),
    originalArtist: details.originalArtist.trim() || undefined,
    composer: details.composer.trim() || undefined,
    rights: 'private',
    key: details.key || undefined,
    capo: details.capo,
    ...(details.tuning && { tuning: details.tuning }),
    bpm,
    beatsPerBar: details.beatsPerBar,
    barsPerLine: details.barsPerLine,
    pickupBeats: 0,
    sections: toSections(rows),
    ...(picture && { picture }),
    ...(same && { lookedUp }),
    ...(same && typed && { typed }),
  }
}
