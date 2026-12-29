import { MAX_BPM, MIN_BPM } from '../player/transport'
import type { Song } from './types'

const within = (bpm: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, bpm))

/** The song at another tempo. Sections with their own keep the difference. */
export function withTempo(song: Song, wanted: number): Song {
  const bpm = within(wanted)
  return {
    ...song,
    bpm,
    sections: song.sections.map((section) =>
      section.bpm ? { ...section, bpm: within((section.bpm * bpm) / song.bpm) } : section,
    ),
  }
}
