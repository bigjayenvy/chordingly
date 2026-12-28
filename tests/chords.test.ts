import { describe, expect, it } from 'vitest'
import { keyChoices, mod12, parseChordName, transposeSong } from '../src/chords/names'
import { chordShape } from '../src/chords/shapes'
import { demoSong, librarySongs } from '../src/songs/library'
import type { Song } from '../src/songs/types'

const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B']
const NOTES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  M7: [0, 4, 7, 11],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 2, 4, 7],
  dim: [0, 3, 6],
}
const OPEN_STRINGS = [4, 9, 2, 7, 11, 4]

/** Checks a shape against music theory and what a hand can do. */
function check(name: string) {
  const shape = chordShape(name)
  expect(shape, name).toBeDefined()
  const { frets, fingers } = shape!
  const { root, bass, quality } = parseChordName(name)!
  const wanted = NOTES[quality]!.map((n) => mod12(root + n))
  const sounded = frets.flatMap((f, i) => (f === null ? [] : [mod12(OPEN_STRINGS[i]! + f)]))

  const lowest = sounded[0]

  // Every note of the chord is there, and no other. The usual open C7 leaves
  // out the fifth, as guitarists do.
  if (quality === '7') sounded.push(mod12(root + 7))
  expect(new Set(sounded), name).toEqual(new Set([...wanted, bass ?? root]))
  expect(lowest, `${name} lowest note`).toBe(bass ?? root)

  // A finger on every fretted string and on no other.
  frets.forEach((f, i) => expect(fingers[i] !== null, `${name} string ${i}`).toBe(!!f))
  // It fits the four frets we draw, and one hand.
  const held = frets.filter((f): f is number => !!f)
  if (held.length) expect(Math.max(...held) - Math.min(...held), name).toBeLessThan(4)
  expect(Math.max(...held, 0), name).toBeLessThanOrEqual(14)
  for (const a of fingers.keys()) {
    for (const b of fingers.keys()) {
      if (!fingers[a] || !fingers[b]) continue
      // One finger can hold several strings only at one fret, and nothing below it is cut off.
      if (fingers[a] === fingers[b]) expect(frets[a], name).toBe(frets[b])
      // A higher finger never reaches behind a lower one.
      if (fingers[a]! > fingers[b]!) expect(frets[a]!, `${name} fingers`).toBeGreaterThanOrEqual(frets[b]!)
    }
  }
  // A barre must not press a string that should ring open inside it.
  for (const finger of [1, 2, 3, 4]) {
    const strings = [...fingers.keys()].filter((i) => fingers[i] === finger)
    for (let i = strings[0]!; i <= strings.at(-1)!; i++) expect(frets[i], `${name} barre`).not.toBe(0)
  }
}

describe('shapes', () => {
  it('matches the reference GM7 in the spec', () => {
    expect(chordShape('GM7')).toEqual({ frets: [3, 2, 0, 0, 0, 2], fingers: [3, 1, null, null, null, 2] })
    expect(chordShape('Gmaj7')).toEqual(chordShape('GM7'))
  })

  it.each(Object.keys(NOTES))('has a correct "%s" shape for every root', (quality) => {
    for (const root of ROOTS) check(root + quality)
  })

  it('has correct common slash chords', () => {
    for (const name of [
      'C/B C/D C/E C/G D/A D/C D/F# Dm/A Dm/C E/B E/G# Em/B Em/D Em/G F/A F/C F/G G/B G/D G/F#',
      'A/C# A/E A/G Am/C Am/E Am/G Bm/A D7/F#',
    ].flatMap((s) => s.split(' '))) {
      check(name)
    }
  })

  it('has the third and fifth in the bass for every major and minor chord', () => {
    const name = (n: number) => ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][mod12(n)]!
    for (let root = 0; root < 12; root++) {
      for (const bass of [4, 7]) check(`${name(root)}/${name(root + bass)}`)
      for (const bass of [3, 7]) check(`${name(root)}m/${name(root + bass)}`)
    }
  })

  it('says so when it has no shape', () => {
    for (const name of ['G13', 'Caug', 'Bm7b5', 'N.C.', 'hello', 'C7/F#']) expect(chordShape(name)).toBeUndefined()
  })
})

describe('chord names', () => {
  it.each(['Am', 'F#m7', 'Bb', 'C/E', 'Gsus', 'A7sus4', 'Cadd9', 'Dmaj7', 'E7#9', 'Bm7b5', 'C6/9', 'Asus2/C#', 'B♭'])(
    'reads %s',
    (name) => expect(parseChordName(name)).toBeDefined(),
  )
  it.each(['', 'H', 'Dmm', 'Every', 'Amen', 'Add', 'N.C.', 'am', 'G/'])('does not read "%s" as a chord', (name) =>
    expect(parseChordName(name)).toBeUndefined(),
  )
})

describe('changing key', () => {
  const song = (key: string, names: string): Song => ({
    ...demoSong,
    key,
    sections: [{ name: 'V', lines: [{ lyric: 'la', chords: names.split(' ').map((name) => ({ name, at: 0 })) }] }],
  })
  const moved = (from: string, names: string, to: string) =>
    transposeSong(song(from, names), to)
      .sections[0]!.lines[0]!.chords.map((c) => c.name)
      .join(' ')

  it.each([
    ['G', 'G GM7 D Em C', 'A', 'A AM7 E F#m D'],
    ['G', 'G C D F', 'Bb', 'Bb Eb F Ab'],
    ['G', 'G C D Em', 'F#', 'F# B C# D#m'],
    ['C', 'C Am7 Fsus2 G7', 'Eb', 'Eb Cm7 Absus2 Bb7'],
    ['Am', 'Am F G E7 G#dim', 'C#m', 'C#m A B G#7 Cdim'],
    ['D', 'D/F# A/C# G/B', 'E', 'E/G# B/D# A/C#'],
  ])('from %s: %s to %s', (from, names, to, expected) => {
    expect(moved(from, names, to)).toBe(expected)
  })

  it('leaves text that is not a chord alone', () => {
    expect(moved('G', 'N.C. G', 'A')).toBe('N.C. A')
  })

  it('changes nothing for the same key, no key, or a different mode', () => {
    const s = song('G', 'G')
    expect(transposeSong(s, 'G')).toBe(s)
    expect(transposeSong(s, 'Em')).toBe(s)
    expect(transposeSong({ ...s, key: undefined }, 'A').key).toBeUndefined()
  })

  it('offers twelve keys of the same kind, with the song’s own spelling', () => {
    expect(keyChoices('G')).toHaveLength(12)
    expect(keyChoices('Gb')).toContain('Gb')
    expect(keyChoices('Am').every((k) => k.endsWith('m'))).toBe(true)
    expect(keyChoices(undefined)).toEqual([])
  })

  it('has a shape for every chord of the included songs in all twelve keys', () => {
    for (const s of [demoSong, ...librarySongs]) {
      for (const key of keyChoices(s.key)) {
        const all = transposeSong(s, key).sections.flatMap((x) => x.lines).flatMap((l) => l.chords)
        for (const { name } of all) check(name)
      }
    }
  })
})
