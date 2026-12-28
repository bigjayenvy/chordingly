import type { Line } from './types'

/** Part of a word. A chord always sits over the start of its segment. */
export type Segment = { chord?: string; text: string }
/** Segments that must stay together when the line wraps. */
export type Word = Segment[]

/**
 * Splits a line into words, and words at their chords, so each chord can be
 * stacked on the exact letters it belongs to and stays there when text wraps.
 */
export function splitWords({ lyric, chords }: Line): Word[] {
  const words: Word[] = []
  const sorted = [...chords].sort((a, b) => a.at - b.at)
  let next = 0
  const chordsBefore = (end: number) => {
    const from = next
    while (next < sorted.length && sorted[next]!.at < end) next++
    return sorted.slice(from, next)
  }

  for (const match of lyric.matchAll(/\S+/g)) {
    const start = match.index
    const end = start + match[0].length
    // Chords over the gap before this word stand on their own.
    for (const { name } of chordsBefore(start)) words.push([{ chord: name, text: '' }])

    const inside = chordsBefore(end)
    const word: Word = []
    if (inside[0]?.at !== start) word.push({ text: lyric.slice(start, inside[0]?.at ?? end) })
    inside.forEach(({ name, at }, i) => {
      word.push({ chord: name, text: lyric.slice(at, inside[i + 1]?.at ?? end) })
    })
    words.push(word)
  }
  for (const { name } of sorted.slice(next)) words.push([{ chord: name, text: '' }])
  return words
}
