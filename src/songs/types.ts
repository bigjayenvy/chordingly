import type { Listen } from './listen'
import type { Tuning } from './tuning'

export type Rights = 'public-domain' | 'original' | 'licensed' | 'private'

export type Chord = {
  name: string
  /** Position in the lyric, counted in characters. */
  at: number
}

/**
 * Guitar tab, just as it was written: its strings, and the chords above and
 * words below when it has them. Their columns hold the timing.
 */
export type Tab = { stave: string; above?: string; below?: string }

export type Line = {
  lyric: string
  chords: Chord[]
  /** Overrides the song's barsPerLine for this line. */
  bars?: number
  tab?: Tab
}

export type Section = {
  name: string
  lines: Line[]
}

export type Typed = { originalArtist: string; composer: string }

export type Song = {
  id: string
  title: string
  originalArtist?: string
  composer?: string
  rights: Rights
  key?: string
  capo: number
  /** Missing in standard tuning. */
  tuning?: Tuning
  bpm: number
  beatsPerBar: number
  barsPerLine: number
  pickupBeats: number
  sections: Section[]
  /** Its own picture: a small square JPEG, as text. */
  picture?: string
  /** Only on a song by a player: tells its picture apart, which the server keeps. */
  pictureMark?: string
  /** Where the song can be heard. */
  listen?: Listen
  /** Only on a song by a player: the name in its address, which the server gives it. */
  slug?: string
  /** Only on a song by a player who has a page: the name in its address. */
  artist?: string
  /** Only on this player's own songs: when it was added. */
  addedAt?: number
  /** Only on this player's own songs: the title and artist that were looked up, so it happens once. */
  lookedUp?: string
  /** Only on this player's own songs: it came without a tempo, so it has the usual one until it is set. */
  noTempo?: true
  /** What the player typed, when the lookup knew better. */
  typed?: Typed
}
