import { expect, it } from 'vitest'
import { demoSong, librarySongs } from '../src/songs/library'
import type { Line } from '../src/songs/types'
import { segmentSpans, splitWords } from '../src/songs/words'

const line = (lyric: string, ...chords: [string, number][]): Line => ({
  lyric,
  chords: chords.map(([name, at]) => ({ name, at })),
})

it('splits a word where its chord falls', () => {
  expect(splitWords(line('Amazing grace', ['G', 1], ['C', 8]))).toEqual([
    [{ text: 'A' }, { chord: 'G', text: 'mazing' }],
    [{ chord: 'C', text: 'grace' }],
  ])
})

it('keeps chords in gaps, after the end, and with no words', () => {
  expect(splitWords(line('home   ', ['G', 5], ['C', 7]))).toEqual([
    [{ text: 'home' }],
    [{ chord: 'G', text: '' }],
    [{ chord: 'C', text: '' }],
  ])
  expect(splitWords(line('', ['G', 0], ['D', 0]))).toEqual([[{ chord: 'G', text: '' }], [{ chord: 'D', text: '' }]])
  expect(splitWords(line('a  b', ['F', 1]))).toEqual([[{ text: 'a' }], [{ chord: 'F', text: '' }], [{ text: 'b' }]])
})

it('keeps two chords on the same letter', () => {
  expect(splitWords(line('Oh', ['G', 0], ['D', 0]))).toEqual([
    [{ chord: 'G', text: '' }, { chord: 'D', text: 'Oh' }],
  ])
})

it('keeps every word and chord of the included songs in order', () => {
  for (const { lyric, chords } of [demoSong, ...librarySongs].flatMap((s) => s.sections).flatMap((s) => s.lines)) {
    const words = splitWords({ lyric, chords })
    expect(words.map((w) => w.map((s) => s.text).join('')).join(' ')).toBe(lyric)
    expect(words.flat().flatMap((s) => s.chord ?? [])).toEqual(chords.map((c) => c.name))
  }
})

it('shares a line between its segments, by length or by chord', () => {
  const ends = (lyric: string, chords: { name: string; at: number }[]) =>
    segmentSpans(splitWords({ lyric, chords })).flat().map((s) => s.to)
  expect(ends('aaa b', [])).toEqual([0.75, 1])
  expect(ends('', [{ name: 'G', at: 0 }, { name: 'Dsus4', at: 2 }])).toEqual([0.5, 1])
})
