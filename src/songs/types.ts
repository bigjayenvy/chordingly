export type Rights = 'public-domain' | 'original' | 'licensed' | 'private'

export type Chord = {
  name: string
  /** Position in the lyric, counted in characters. */
  at: number
}

export type Line = {
  lyric: string
  chords: Chord[]
  /** Overrides the song's barsPerLine for this line. */
  bars?: number
}

export type Section = { name: string; lines: Line[] }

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
