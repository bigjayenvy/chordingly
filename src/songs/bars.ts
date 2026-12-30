import type { Song } from './types'

/** While playing, a line can have up to this many. */
export const MOST_BARS = 8

/** The song with one line longer or shorter. `index` counts lines as the player does. */
export function withBars(song: Song, index: number, bars: number): Song {
  let at = 0
  return {
    ...song,
    sections: song.sections.map((section) => {
      const first = at
      at += section.lines.length
      if (index < first || index >= at) return section
      return { ...section, lines: section.lines.map((line, i) => (first + i === index ? { ...line, bars } : line)) }
    }),
  }
}
