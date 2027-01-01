import { chordText, toBlocks, type Row } from './paste'
import type { Chord } from './types'

// Changes to the rows of a song while it is being checked or edited.

/** The rows that make up the line at `index`, or a whole section for its heading. */
export function rowsOfLine(rows: Row[], index: number): { from: number; to: number } {
  if (rows[index]?.kind === 'section') {
    const next = rows.findIndex((row, i) => i > index && row.kind === 'section')
    return { from: index, to: next < 0 ? rows.length : next }
  }
  for (const block of toBlocks(rows)) {
    if (block.kind === 'section') continue
    const own = [block.chords, block.tab, block.lyrics].filter((i) => i !== undefined)
    if (own.includes(index)) return { from: Math.min(...own), to: Math.max(...own) + 1 }
  }
  return { from: index, to: index + 1 }
}

/** What stands below must not join up with what is now above it. */
const apart = (rows: Row[], at: number) => rows.map((row, i) => (i === at ? { ...row, gap: true } : row))

export function insert(rows: Row[], at: number, added: Row[]): Row[] {
  return [...rows.slice(0, at), ...apart(added, 0), ...apart(rows.slice(at), 0)]
}

/** Returns the rows, and which one to edit now. */
export function duplicate(rows: Row[], index: number): { rows: Row[]; row: number } {
  const { from, to } = rowsOfLine(rows, index)
  return { rows: insert(rows, to, structuredClone(rows.slice(from, to))), row: to + index - from }
}

/** An empty line below this one, for words and chords. */
export function addLine(rows: Row[], index: number): { rows: Row[]; row: number } {
  const heading = rows[index]!.kind === 'section'
  const at = heading ? index + 1 : rowsOfLine(rows, index).to
  return { rows: insert(rows, at, [{ kind: 'lyrics', text: '', chords: [], gap: true }]), row: at }
}

export const removeRows = (rows: Row[], from: number, to: number): Row[] => [...rows.slice(0, from), ...apart(rows.slice(to), 0)]

/** Where each place in a line goes when its words change, so that a chord stays above its letters. */
export function shift(old: string, text: string): (at: number) => number {
  let start = 0
  while (start < Math.min(old.length, text.length) && old[start] === text[start]) start++
  let end = 0
  while (end < Math.min(old.length, text.length) - start && old[old.length - 1 - end] === text[text.length - 1 - end]) end++
  return (at) => {
    if (end && at >= old.length - end) return at + text.length - old.length
    if (at <= start || at >= old.length) return at
    return Math.min(at, Math.max(start, text.length - end))
  }
}

/** Changes the words, and keeps each chord above the letters it was above. */
export function setWords(rows: Row[], index: number, text: string): Row[] {
  const { from } = rowsOfLine(rows, index)
  const move = shift(rows[index]!.text, text)
  return rows.map((row, i) => {
    if (i === index) return { ...row, text }
    if (i !== from || row.kind !== 'chords') return row
    const chords = row.chords.map((chord) => ({ ...chord, at: move(chord.at) }))
    return { ...row, chords, text: chordText(chords) }
  })
}

/** An unnamed chord above the words, for the player to name. */
export function addChord(rows: Row[], words: number, at: number, name = ''): { rows: Row[]; row: number; chord: number } {
  const { from } = rowsOfLine(rows, words)
  const added = { name, at }
  if (rows[from]!.kind === 'chords') {
    const chords = [...rows[from]!.chords, added].sort((a, b) => a.at - b.at)
    return { rows: rows.map((row, i) => (i === from ? { ...row, chords, text: chordText(chords) } : row)), row: from, chord: chords.indexOf(added) }
  }
  const { gap, bars } = rows[words]!
  const above: Row = { kind: 'chords', text: chordText([added]), chords: [added], gap, ...(bars && { bars }) }
  const below = { ...rows[words]!, gap: false }
  return { rows: [...rows.slice(0, words), above, below, ...rows.slice(words + 1)], row: words, chord: 0 }
}

/** The rows of a line without tab: its chords, its words, or both. */
export function pairOf(rows: Row[], index: number): { chords?: number; lyrics?: number } | undefined {
  for (const block of toBlocks(rows)) {
    if (block.kind !== 'line' || block.tab !== undefined) continue
    if (block.chords === index || block.lyrics === index) return { chords: block.chords, lyrics: block.lyrics }
  }
  return undefined
}

/** The first letter of the word at this place. Between words, the place itself. */
export function startOfWord(words: string, at: number): number {
  if (at >= words.length || !words[at]!.trim()) return at
  let start = at
  while (start > 0 && words[start - 1]!.trim()) start--
  return start
}

/** Where the next chord goes when nobody says where: above the first word after the last one. */
export function nextPlace(words: string, chords: { name: string; at: number }[]): number {
  const last = chords.at(-1)
  if (!last) return Math.max(0, words.search(/\S/))
  const next = [...words.matchAll(/\S+/g)].find((word) => word.index > last.at)
  return next?.index ?? Math.max(words.trimEnd().length, last.at + last.name.length) + 1
}

/** The chords of a line with one above another letter, in order of position again. */
export function movedTo(chords: Chord[], chord: number, at: number): Chord[] {
  return chords.map((c, i) => (i === chord ? { ...c, at: Math.max(0, at) } : c)).sort((a, b) => a.at - b.at)
}

/** Puts a chord above another letter, by dragging it there. */
export function placeChord(rows: Row[], row: number, chord: number, at: number): { rows: Row[]; chord: number } {
  const old = rows[row]!.chords
  const chords = movedTo(old, chord, at)
  // The others are still the same ones.
  return { rows: rows.map((r, i) => (i === row ? { ...r, chords, text: chordText(chords) } : r)), chord: chords.findIndex((c) => !old.includes(c)) }
}

/** A chord in a row that has no words. */
export function besides(rows: Row[], row: number, name: string, at: number): { rows: Row[]; row: number; chord: number } {
  const added = { name, at }
  const chords = [...rows[row]!.chords, added].sort((a, b) => a.at - b.at)
  return { rows: rows.map((r, i) => (i === row ? { ...r, chords, text: chordText(chords) } : r)), row, chord: chords.indexOf(added) }
}

/** Words below a row of only chords, which stay above them. */
export function addWords(rows: Row[], chords: number, text: string): Row[] {
  return [...rows.slice(0, chords + 1), { kind: 'lyrics', text, chords: [], gap: false }, ...rows.slice(chords + 1)]
}

/** The chords a player is most likely to want: those of this song, the most used first. */
export function likelyChords(rows: Row[], most = 6): string[] {
  const count = new Map<string, number>()
  for (const { name } of rows.flatMap((row) => row.chords)) if (name) count.set(name, (count.get(name) ?? 0) + 1)
  const used = [...count].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  return [...new Set([...used, ...(used.length < 3 ? ['G', 'C', 'D', 'Em', 'Am'] : [])])].slice(0, most)
}
