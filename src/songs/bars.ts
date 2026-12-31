import type { Section, Song } from './types'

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

const chordsOf = ({ lines }: Section) => JSON.stringify(lines.map((line) => line.tab?.stave ?? line.chords.map((chord) => chord.name)))

/**
 * Other sections with the same chords on the same lines, such as the second
 * verse. How long the lines of one last then fits the others too.
 */
export function alike(sections: Section[], index: number): number[] {
  const one = sections[index]!
  if (!one.lines.some((line) => line.tab || line.chords.length)) return []
  const chords = chordsOf(one)
  return sections.flatMap((other, i) => (i !== index && other.lines.length && chordsOf(other) === chords ? [i] : []))
}
