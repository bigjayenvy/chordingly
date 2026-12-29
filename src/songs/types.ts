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
  /** Its own tempo, when the song is played at its `bpm`. */
  bpm?: number
}

export type Song = {
  id: string
  title: string
  originalArtist?: string
  composer?: string
  rights: Rights
  key?: string
  capo: number
  bpm: number
  beatsPerBar: number
  barsPerLine: number
  pickupBeats: number
  sections: Section[]
}
