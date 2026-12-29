import { chordText, readChords, toBlocks, type Row } from './paste'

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

function insert(rows: Row[], at: number, added: Row[]): Row[] {
  return [...rows.slice(0, at), ...apart(added, 0), ...apart(rows.slice(at), 0)]
}

/** Returns the rows, and which one to edit now. */
export function duplicate(rows: Row[], index: number): { rows: Row[]; row: number } {
  const { from, to } = rowsOfLine(rows, index)
  return { rows: insert(rows, to, structuredClone(rows.slice(from, to))), row: to + index - from }
}

/** An empty line below this one, of the same kind. Below a heading it is for words. */
export function addLine(rows: Row[], index: number): { rows: Row[]; row: number } {
  const heading = rows[index]!.kind === 'section'
  const at = heading ? index + 1 : rowsOfLine(rows, index).to
  const kind = !heading && rows[index]!.kind === 'chords' ? 'chords' : 'lyrics'
  return { rows: insert(rows, at, [{ kind, text: '', chords: [], gap: true }]), row: at }
}

export const removeRows = (rows: Row[], from: number, to: number): Row[] => [...rows.slice(0, from), ...apart(rows.slice(to), 0)]

/** A row of only chords, typed as text. */
export const setChords = (rows: Row[], index: number, text: string): Row[] =>
  rows.map((row, i) => (i === index ? { ...row, text, chords: readChords(text) } : row))

/** Changes the words, and keeps each chord above the letters it was above. */
export function setWords(rows: Row[], index: number, text: string): Row[] {
  const old = rows[index]!.text
  const { from } = rowsOfLine(rows, index)
  let start = 0
  while (start < Math.min(old.length, text.length) && old[start] === text[start]) start++
  let end = 0
  while (end < Math.min(old.length, text.length) - start && old[old.length - 1 - end] === text[text.length - 1 - end]) end++
  const move = (at: number) => {
    if (end && at >= old.length - end) return at + text.length - old.length
    if (at <= start || at >= old.length) return at
    return Math.min(at, Math.max(start, text.length - end))
  }
  return rows.map((row, i) => {
    if (i === index) return { ...row, text }
    if (i !== from || row.kind !== 'chords') return row
    const chords = row.chords.map((chord) => ({ ...chord, at: move(chord.at) }))
    return { ...row, chords, text: chordText(chords) }
  })
}

/** An unnamed chord above the words, for the player to name. */
export function addChord(rows: Row[], words: number, at: number): { rows: Row[]; row: number; chord: number } {
  const { from } = rowsOfLine(rows, words)
  const added = { name: '', at }
  if (rows[from]!.kind === 'chords') {
    const chords = [...rows[from]!.chords, added].sort((a, b) => a.at - b.at)
    return { rows: rows.map((row, i) => (i === from ? { ...row, chords } : row)), row: from, chord: chords.indexOf(added) }
  }
  const { gap, bars } = rows[words]!
  const above: Row = { kind: 'chords', text: '', chords: [added], gap, ...(bars && { bars }) }
  const below = { ...rows[words]!, gap: false }
  return { rows: [...rows.slice(0, words), above, below, ...rows.slice(words + 1)], row: words, chord: 0 }
}
