import { insert, nextPlace, shift } from './editRows'
import { chordText, readChords, spread, toBlocks, type Row } from './paste'
import type { Chord } from './types'

// Building a song out of its parts: the refrain again as it is, or a second
// verse on the chords of the first.

const heading = (text: string): Row => ({ kind: 'section', text, chords: [], gap: true })

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

/** "Verse 2" after "Verse" or "Verse 1", "Verse III" after "Verse II", and always the first number that is free. */
export function nextName(name: string, taken: string[]): string {
  const split = (text: string) => {
    const [, base = '', number = ''] = /^(.*?)\s*(\d+|(?<=\s)[IVX]+)?$/.exec(text.trim())!
    return { base, roman: ROMAN.includes(number), number: ROMAN.indexOf(number) + 1 || Number(number || 1) }
  }
  const { base } = split(name)
  const same = taken.map(split).filter((other) => other.base.toLowerCase() === base.toLowerCase())
  const next = Math.max(1, ...same.map(({ number }) => number)) + 1
  return `${base} ${(same.some(({ roman }) => roman) && ROMAN[next - 1]) || next}`
}

/** What a part can be called, in the order they usually come. */
export const PART_NAMES = ['Intro', 'Verse', 'Refrain', 'Chorus', 'Interlude', 'Bridge', 'Adlib', 'Outro']

/** A song has one intro, which is never repeated. */
export const isIntro = (name: string) => /^intro\b/i.test(name.trim())

/** The names to choose from for a new part. Only verses are numbered, from the first. */
export const namesToAdd = (taken: string[]) =>
  PART_NAMES.filter((name) => name !== 'Intro' || !taken.some(isIntro)).map((name) =>
    name !== 'Verse' ? name : taken.some((other) => /^verse\b/i.test(other.trim())) ? nextName('Verse', taken) : 'Verse 1',
  )

/** Which kind of part it is, for its colour. */
export function kindOf(name: string): 'intro' | 'verse' | 'refrain' | 'chorus' | 'bridge' | 'other' {
  const plain = name.trim().toLowerCase()
  if (/^(intro|outro|ending|coda)/.test(plain)) return 'intro'
  if (/^verse/.test(plain)) return 'verse'
  if (/^(refrain|pre-?\s?chorus)/.test(plain)) return 'refrain'
  if (/^chorus/.test(plain)) return 'chorus'
  return /^bridge/.test(plain) ? 'bridge' : 'other'
}

/** The chords of each line of words that were dragged. The others are placed by themselves. */
export type Placed = (Chord[] | null)[]

export const withPlaced = (placed: Placed, line: number, chords: Chord[] | null): Placed =>
  Array.from({ length: Math.max(placed.length, line + 1) }, (_, i) => (i === line ? chords : (placed[i] ?? null)))

/** The lines of words in what was typed. */
export const linesOf = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

/** Chords that were dragged stay above their letters while the words change. */
export function keepPlaced(placed: Placed, old: string[], next: string[]): Placed {
  return placed.map((chords, i) => {
    if (!chords || old[i] === undefined || next[i] === undefined) return chords
    const move = shift(old[i], next[i])
    return chords.map((chord) => ({ ...chord, at: move(chord.at) }))
  })
}

/** Other chords for a line where some were dragged: those that are still there stay where they are. */
export function renamed(old: Chord[], names: string[], words: string): Chord[] {
  let start = 0
  while (start < Math.min(old.length, names.length) && old[start]!.name === names[start]) start++
  let end = 0
  while (end < Math.min(old.length, names.length) - start && old.at(-1 - end)!.name === names.at(-1 - end)) end++
  const after = old.slice(old.length - end)
  const chords = old.slice(0, start)
  for (const name of names.slice(start, names.length - end)) {
    const same = chords.length < old.length - end ? old[chords.length]!.at : nextPlace(words, chords)
    // Before what comes after it, where there is room.
    chords.push({ name, at: after[0] ? Math.max(chords.at(-1)?.at ?? 0, Math.min(same, after[0].at - 1)) : same })
  }
  return [...chords, ...after]
}

/** A part that was typed: its lines of words with the chords of each, or only rows of chords. */
export function typedPart(name: string, lyrics: string, chords: string[], placed: Placed = []): Row[] {
  const words = linesOf(lyrics)
  const rows: Row[] = [heading(name)]
  if (!words.length) {
    for (const line of chords) {
      const read = readChords(line)
      if (read.length) rows.push({ kind: 'chords', text: chordText(read), chords: read, gap: true })
    }
    return rows
  }
  words.forEach((text, i) => {
    const read = placed[i] ?? spread(readChords(chords[i] ?? ''), text)
    if (read.length) rows.push({ kind: 'chords', text: chordText(read), chords: read, gap: true })
    rows.push({ kind: 'lyrics', text, chords: [], gap: !read.length })
  })
  return rows
}

/** A copy of a part, under a heading of its own. */
export function copyOf(part: Row[], name: string): Row[] {
  const rows = structuredClone(part)
  return rows[0]?.kind === 'section' ? [{ ...rows[0], text: name }, ...rows.slice(1)] : [heading(name), ...rows]
}

type Syllable = { at: number; starts: boolean }

/**
 * Where the syllables of a line begin, more or less: each group of vowels is
 * one. Good enough for English and Filipino, as it is only used to compare lines.
 */
export function syllables(text: string): Syllable[] {
  return [...text.matchAll(/[\p{L}\p{N}'’-]+/gu)].flatMap(({ 0: word, index }) => {
    const plain = word.normalize('NFD').replace(/\p{M}/gu, '')
    // An e at the end of an English word is silent, unless it is the only vowel.
    const vowels = [...plain.matchAll(/[aeiouy]+/gi)].filter((v, i) => i === 0 || !(v[0].toLowerCase() === 'e' && v.index === plain.length - 1 && /[^aeiouyl]e$/i.test(plain)))
    return (vowels.length ? vowels : [{ index: 0 }]).map((v, i) => ({ at: index + (i ? Math.max(1, v.index! - 1) : 0), starts: i === 0 }))
  })
}

/** The chords of one line above other words, each on the syllable that is sung at the same moment. */
export function chordsOver(chords: Chord[], old: string, next: string): Chord[] {
  const [from, to] = [syllables(old), syllables(next)]
  let last = -1
  return chords.map(({ name, at }) => {
    let place: number
    if (at >= old.trimEnd().length || !from.length || !to.length) {
      // After the last word, such as a chord that rings on.
      place = from.length && to.length ? next.length + at - old.trimEnd().length : at
    } else {
      const near = from.reduce((best, { at: start }, i) => (Math.abs(start - at) < Math.abs(from[best]!.at - at) ? i : best), 0)
      let i = from.length === to.length ? near : Math.min(to.length - 1, Math.round((near * to.length) / from.length))
      // One that began a word begins a word again, when there is one next to it.
      if (from[near]!.starts && !to[i]!.starts) i = to[i - 1]?.starts ? i - 1 : to[i + 1]?.starts ? i + 1 : i
      place = to[i]!.at
    }
    // Never on top of the one before it.
    last = Math.max(place, last + 1)
    return { name, at: last }
  })
}

export type NewWords = {
  rows: Row[]
  /** Lines of the part that got no new words, and are left out. */
  left: number
  /** Lines of words the part has no chords for. */
  extra: number
}

/** A part with other words under its chords, one line for each. Lines without words, such as a riff, stay. */
export function withWords(part: Row[], text: string, placed: Placed = []): NewWords {
  const words = linesOf(text)
  const rows: Row[] = []
  let left = 0
  let count = 0
  for (const block of toBlocks(part)) {
    if (block.kind === 'section') {
      rows.push(part[block.row]!)
      continue
    }
    const { chords, tab, lyrics } = block
    const own = [chords, tab, lyrics].filter((i) => i !== undefined).map((i) => part[i]!)
    if (lyrics === undefined || !part[lyrics]!.text.trim()) {
      rows.push(...own)
      continue
    }
    const next = words.shift()
    if (next === undefined) {
      left++
      continue
    }
    const dragged = placed[count++]
    const old = part[lyrics]!.text
    const indent = old.length - old.trimStart().length
    rows.push(
      ...own.map((row) => {
        if (row === part[lyrics]) return { ...row, text: next }
        // Beside tab, the columns hold the timing.
        if (row.kind !== 'chords' || tab !== undefined) return row
        const moved = dragged ?? chordsOver(row.chords.map((chord) => ({ ...chord, at: Math.max(0, chord.at - indent) })), old.trimStart(), next)
        return { ...row, chords: moved, text: chordText(moved) }
      }),
    )
  }
  rows.push(...words.map((line): Row => ({ kind: 'lyrics', text: line, chords: [], gap: true })))
  return { rows: structuredClone(rows), left, extra: words.length }
}

export const addPart = (rows: Row[], at: number, part: Row[]): Row[] => insert(rows, at, part)

/** Two parts beside each other change places. They run from `a` to `b`, and from `b` to `end`. */
export function swapParts(rows: Row[], a: number, b: number, end: number): Row[] {
  return insert(insert(rows.slice(0, a), a, rows.slice(b, end)), a + end - b, rows.slice(a, b)).concat(rows.slice(end))
}
