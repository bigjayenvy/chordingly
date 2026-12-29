import type { TimedLine } from '../player/timeline'
import { readTab } from '../songs/tab'
import { segmentSpans, splitWords } from '../songs/words'

// Lays the song out along one long strip, in beats.

type Item = { text: string; beat: number }
export type Strip = {
  strings: string[]
  /** Everything struck together, so it lights up together. */
  notes: { beat: number; string: number; fret: string; mark?: string }[]
  chords: Item[]
  /** `beat` is where the word is sung, `left` where there is room for it. */
  words: (Item & { left: number })[]
  bars: number[]
}

/** Beats a word takes up on the strip, as a word may be sung faster than it can be read. */
export type WordWidth = (text: string) => number

export function layOut({ line, start, beats }: TimedLine, beatsPerBar: number, width: WordWidth): Strip {
  const on = (at: number) => start + at * beats
  const bars = Array.from({ length: Math.ceil(beats / beatsPerBar) }, (_, i) => start + i * beatsPerBar)
  let strip: Omit<Strip, 'words'> & { words: Item[] }
  if (line.tab) {
    const { strings, notes, chords, words } = readTab(line.tab)
    strip = {
      strings,
      notes: notes.map(({ at, ...note }) => ({ ...note, beat: on(at) })),
      chords: chords.map(({ text, at }) => ({ text, beat: on(at) })),
      words: words.map(({ text, at }) => ({ text, beat: on(at) })),
      bars,
    }
  } else {
    const parts = splitWords(line)
    const spans = segmentSpans(parts)
    strip = {
      strings: [],
      notes: [],
      chords: parts.flatMap((word, i) => word.flatMap((s, j) => (s.chord ? [{ text: s.chord, beat: on(spans[i]![j]!.from) }] : []))),
      words: parts.flatMap((word, i) => {
        const text = word.map((s) => s.text).join('')
        return text.trim() ? [{ text, beat: on(spans[i]![0]!.from) }] : []
      }),
      bars,
    }
  }
  let free = -Infinity
  return {
    ...strip,
    words: strip.words.map((word) => {
      const left = Math.max(word.beat, free)
      free = left + width(word.text)
      return { ...word, left }
    }),
  }
}
