import { parseChordName } from '../chords/names'
import { parseChordPro, readDirective, SECTION_WORDS, sectionHeading, type ParsedSong } from './chordpro'
import { isStave, isTabLine } from './tab'
import { readTuning } from './tuning'
import type { Chord, Line, Section } from './types'

// Reads a song pasted from anywhere: chords over lyrics, or ChordPro. The
// result is a list of rows, so a row we read wrongly can be changed by hand.

export type RowKind = 'chords' | 'lyrics' | 'section' | 'tab'

export type Row = {
  kind: RowKind
  /** The row as it was pasted. For tab, all its strings. */
  text: string
  /** For a chords row, always in order of position. */
  chords: Chord[]
  /** There was a blank line above, so this isn't sung to the chords above it. */
  gap: boolean
  /** Bars this line lasts, when it isn't the usual number. */
  bars?: number
}

export type Pasted = {
  rows: Row[]
  /** Whatever the sheet said about itself. */
  details: Partial<Omit<ParsedSong, 'sections'>>
  skippedTabs: boolean
}

export function readPasted(pasted: string): Pasted {
  const plain = pasted
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
    .replace(/\r\n?/g, '\n')
  const lines = withoutMarks(plain.split('\n').map(expandTabs))
  const text = lines.join('\n')
  return lines.some(hasInlineChords) ? readChordPro(text) : readSheet(lines, text)
}

/** Chords we can name, and "no chord", which sheets use as an instruction. */
export const isClear = (name: string) => /^n\.?c\.?$/i.test(name) || parseChordName(name) !== undefined

/** Tabs jump to the next eighth column, for chords and lyrics alike. */
function expandTabs(line: string) {
  let out = ''
  for (const ch of line) out += ch === '\t' ? ' '.repeat(8 - (out.length % 8)) : ch
  return out
}

// Text copied from a chat or a note often keeps the marks for bold and italic:
// "***E G#m7***", "**[Chorus]**", "## Verse". They are no part of the song.
const MARKED = /(?<![\p{L}\p{N}*_])(\*{1,3}|_{1,3})(?=[^\s*_])(.*?[^\s*_])\1(?![\p{L}\p{N}*_])/gu

function withoutMark(line: string) {
  const plain = line.replace(/^\s*#{2,6}\s+/, '').replace(MARKED, '$2')
  // A mark that was opened on one line and closed on another.
  const inside = plain.replace(/^\s*[*_]+/, '').replace(/[*_]+\s*$/, '')
  return inside !== plain && isChordLine(inside) ? inside : plain
}

function withoutMarks(lines: string[]): string[] {
  const plain = lines.map(withoutMark)
  return plain.map((line, i) => {
    if (line === lines[i] || !isChordLine(line)) return line
    // Blank lines between every two lines are common in such text.
    const below = plain.slice(i + 1, i + 3).find((l) => l.trim())
    return below && !isChordLine(below) && !looseHeading(below) ? spreadOut(line, below) : line
  })
}

/**
 * Marked text also loses its double spaces, which leaves every chord above the
 * first word. Then nobody knows where they belong, so share the words between
 * them. The player can move each one while checking.
 */
function spreadOut(chordLine: string, lyric: string): string {
  const chords = readChords(chordLine)
  if (chords.length < 2 || /\s{2}/.test(chordLine.trim()) || lyric.trimEnd().length < chordLine.trim().length * 1.5) return chordLine
  return chordText(spread(chords, lyric))
}

/** Chords shared out over the words below them, each at the start of one. */
export function spread(chords: Chord[], lyric: string): Chord[] {
  const starts = [...lyric.matchAll(/\S+/g)].map((word) => word.index)
  const [first = 0] = starts
  const length = lyric.trimEnd().length - first
  let last = -1
  return chords.map((chord, i) => {
    const wanted = first + (length * i) / chords.length
    const free = starts.filter((at) => at > last)
    const at = free.length ? free.reduce((best, s) => (Math.abs(s - wanted) < Math.abs(best - wanted) ? s : best)) : last + 1
    last = at
    return { ...chord, at }
  })
}

/** Repairs songs saved before marks were understood, when chords became words. */
export function withoutChordWords(sections: Section[]): Section[] {
  const isMistake = ({ lyric, chords }: Line) => !chords.length && withoutMark(lyric) !== lyric && isChordLine(withoutMark(lyric))
  if (!sections.some((section) => section.lines.some(isMistake))) return sections
  return sections.map((section) => {
    const lines: Line[] = []
    for (let i = 0; i < section.lines.length; i++) {
      const line = section.lines[i]!
      const next = section.lines[i + 1]
      if (!isMistake(line)) {
        lines.push(line)
        continue
      }
      const chordLine = withoutMark(line.lyric)
      if (next && !next.chords.length && next.lyric.trim() && !isMistake(next)) {
        const lyric = withoutMark(next.lyric)
        lines.push({ ...next, ...joined(readChords(spreadOut(chordLine, lyric)), lyric) })
        i++
      } else lines.push({ ...line, lyric: '', chords: readChords(chordLine) })
    }
    return { ...section, lines }
  })
}

/** True for "A[G]mazing grace", but not for "[Verse 1]" or a row of "[G] [D]". */
function hasInlineChords(line: string) {
  const inBrackets = [...line.matchAll(/\[([^[\]]+)\]/g)].map((m) => m[1]!.trim())
  return inBrackets.some((name) => parseChordName(name)) && /\p{L}/u.test(line.replace(/\[[^[\]]*\]/g, ''))
}

function readChordPro(text: string): Pasted {
  const { song, skippedTabs } = parseChordPro(text)
  const { sections, ...details } = song
  // An intro is often a plain row of chords, also where the rest has them in the words.
  const whole = sections.map((section) => ({
    ...section,
    lines: section.lines.map((line) => (!line.chords.length && !line.tab && isChordLine(line.lyric) ? { ...line, lyric: '', chords: readChords(line.lyric) } : line)),
  }))
  return { rows: toRows(whole), details, skippedTabs }
}

/** The rows a song is made of, so a saved song can be changed too. */
export function toRows(sections: Section[]): Row[] {
  const rows: Row[] = []
  for (const { name, lines } of sections) {
    rows.push(sectionRow(name))
    for (const { lyric, chords, bars, tab } of lines) {
      if (tab) {
        const { above, below, stave } = tab
        if (above) rows.push({ kind: 'chords', text: above, chords: readChords(above), gap: true })
        rows.push({ kind: 'tab', text: stave, chords: [], gap: !above, ...(bars && { bars }) })
        if (below) rows.push(lyricsRow(below, false))
        continue
      }
      if (chords.length) rows.push({ kind: 'chords', text: chordText(chords), chords, gap: true, ...(bars && { bars }) })
      if (lyric.trim()) rows.push({ ...lyricsRow(lyric, !chords.length), ...(bars && !chords.length && { bars }) })
    }
  }
  return rows
}

const sectionRow = (text: string): Row => ({ kind: 'section', text, chords: [], gap: true })
const lyricsRow = (text: string, gap: boolean): Row => ({ kind: 'lyrics', text, chords: [], gap })

/** Writes chords out in columns, never letting two run together. */
export function chordText(chords: Chord[]) {
  let out = ''
  for (const { name, at } of chords) out = (out && `${out} `).padEnd(at) + name
  return out
}

// Written between chords, and not chords themselves.
const DIVIDER = /^(?:[|:/%.\-–—,]+)$/
const REPEAT = /^\(?(?:x\d+|\d+x)\)?$/i
const RULE = /^[\s\-=_*~]+$/

/** Reads every word of a row as a chord, clear or not. */
export function readChords(text: string): Chord[] {
  const chords: Chord[] = []
  for (const { 0: word, index: at } of text.matchAll(/\S+/g)) {
    if (DIVIDER.test(word)) continue
    const name = isClear(word) ? word : word.replace(/^[[(|]+/, '').replace(/[\])|,;*.]+$/, '')
    if (name) chords.push({ name: isClear(name) ? name : capitalised(name), at })
  }
  return chords
}

function capitalised(name: string) {
  const upper = name.charAt(0).toUpperCase() + name.slice(1)
  return isClear(upper) ? upper : name
}

// A misspelt chord, such as Dmm or Gsu4. Never an ordinary word.
const NEARLY_CHORD = /^[A-G][#b♯♭]?(?:maj|min|dim|aug|sus|add|[mM\d#b♯♭+°ø()/-]|[A-G])*$|^[A-G]\S{0,4}\d$/
// Good chord names, but also how a lyric line starts: "Go", "Do".
const ALSO_A_WORD = /^[A-G]o$/

/** Nearly every word is a chord. "Am I" and "A long time" are lyrics. */
function isChordLine(text: string) {
  // "Tuning: E A D G B E" names the strings.
  if (/\btuning\b/i.test(text)) return false
  const words = [...text.matchAll(/\S+/g)].map((m) => m[0]).filter((w) => !DIVIDER.test(w) && !REPEAT.test(w))
  // Read as written: a lower-case "a" or "am" is a word.
  const names = words.map((w) => (isClear(w) ? w : w.replace(/^[[(|]+/, '').replace(/[\])|,;*.]+$/, '')))
  const certain = names.filter((n) => isClear(n) && !ALSO_A_WORD.test(n)).length
  const likely = names.filter((n) => isClear(n) || NEARLY_CHORD.test(n)).length
  return certain > 0 && likely / names.length >= 0.75
}

/** Headings as people type them: [Verse 1], (Chorus), CHORUS x2, [Riff]. */
function looseHeading(line: string): string | undefined {
  const text = line.trim()
  const strict = sectionHeading(text)
  if (strict) return strict
  const inside = text.match(/^\[([^[\]]+)\]:?$/)?.[1] ?? text.match(/^\(([^()]+)\):?$/)?.[1]
  const name = (inside ?? text).replace(/:$/, '').trim()
  if (SECTION_WORDS.test(name.replace(/\s*\(?(?:x\s?\d+|\d+\s?x)\)?$/i, ''))) return name
  return text.startsWith('[') && inside && !isChordLine(inside) ? name : undefined
}

function readSheet(lines: string[], text: string): Pasted {
  // Directives can still give the title and key when the chords sit above.
  const { sections: _, ...details } = parseChordPro(text).song
  const given: Pasted['details'] = lines.some((l) => readDirective(l)) ? { ...details } : {}
  const rows: Row[] = []
  let skippedTabs = false
  let gap = false
  let inHeader = true

  // Some sites put a blank line between every two lines. Then it means nothing.
  const doubleSpaced = lines.length > 3 && !lines.some((l, i) => l.trim() && lines[i + 1]?.trim())

  let stave: string[] = []
  const endStave = () => {
    if (isStave(stave)) {
      rows.push({ kind: 'tab', text: stave.join('\n'), chords: [], gap })
      gap = false
      inHeader = false
    } else if (stave.length) {
      skippedTabs = true
      gap = !doubleSpaced
    }
    stave = []
  }

  for (const line of lines) {
    if (isTabLine(line)) {
      stave.push(line.trimEnd())
      continue
    }
    // In double-spaced text, a blank line between two strings means nothing.
    if (doubleSpaced && !line.trim()) continue
    endStave()
    const directive = readDirective(line)
    if (directive) {
      if (directive.name.startsWith('start_of_') && !/_(tab|grid)$/.test(directive.name)) {
        const kind = directive.name.slice('start_of_'.length)
        rows.push(sectionRow(directive.value || kind.charAt(0).toUpperCase() + kind.slice(1)))
      }
      continue
    }
    if (!line.trim() || RULE.test(line)) {
      gap = !doubleSpaced
      continue
    }
    if (inHeader && readFact(line, given)) continue

    const heading = looseHeading(line)
    const [, start = '', rest = ''] = line.match(/^\s*(\[[^[\]]+\]|\([^()]+\)|[^:]+:)\s*(\S.*)$/) ?? []
    const opening = heading ?? (isChordLine(rest) ? looseHeading(start) : undefined)
    if (opening) {
      inHeader = false
      rows.push(sectionRow(opening))
      if (heading) {
        gap = false
        continue
      }
    }
    const body = opening ? rest : line
    if (isChordLine(body)) {
      inHeader = false
      rows.push({ kind: 'chords', text: body, chords: readChords(body), gap })
    } else {
      rows.push(lyricsRow(body.trimEnd(), gap))
    }
    gap = false
  }

  endStave()

  if (!given.title) takeTitle(rows, given)
  return { rows, details: given, skippedTabs }
}

/** Lines above the song, such as "Capo: 2nd fret" or "Key: G". */
function readFact(line: string, details: Pasted['details']): boolean {
  const tuning = readTuning(line.match(/^\s*tuning\s*:\s*(.+)$/i)?.[1] ?? '')
  if (tuning) {
    if (tuning !== 'standard') details.tuning = tuning
    return true
  }
  const capo = line.match(/^\s*capo\b\D*(\d{1,2})\D*$/i)
  if (capo) {
    details.capo = Number(capo[1])
    return true
  }
  const [, name, value] =
    line.match(/^\s*(title|song|artist|composer|written by|key|tempo|bpm|time|time signature)\s*:\s*(.+?)\s*$/i) ?? []
  if (!name || !value) return false
  switch (name.toLowerCase()) {
    case 'title':
    case 'song':
      details.title = value
      break
    case 'artist':
      details.originalArtist = value
      break
    case 'composer':
    case 'written by':
      details.composer = value
      break
    case 'key':
      details.key = value
      break
    case 'tempo':
    case 'bpm':
      details.bpm = Number(value.match(/\d+/)?.[0]) || undefined
      break
    default:
      details.beatsPerBar = Number(value.match(/^\d+/)?.[0]) || undefined
  }
  return true
}

/** One or two lines standing alone above the song are its title and artist. */
function takeTitle(rows: Row[], details: Pasted['details']) {
  const first = rows.findIndex((row) => row.kind !== 'lyrics')
  if (first < 1 || first > 2 || !rows[first]!.gap) return
  // "Tuning: standard" is a detail, not a title.
  const names = rows.slice(0, first).filter((row) => !/^[^:]{1,24}:/.test(row.text.trim()))
  if (!names.length) return
  rows.splice(0, first, ...rows.slice(0, first).filter((row) => !names.includes(row)))
  const [title, artist] = names.map((row) => row.text.trim())
  const [, name, by] = title!.match(/^(.+?)\s+chords(?:\s+by\s+(.+))?$/i) ?? []
  details.title = name ?? title
  details.originalArtist ??= by ?? artist?.replace(/^by\s+/i, '')
}

/** Changes what a row is, starting again from its pasted text. */
export function changeKind(row: Row, kind: RowKind): Row {
  return { ...row, kind, chords: kind === 'chords' ? readChords(row.text) : [] }
}

/** What the rows make when read together. Numbers point into the rows. */
export type Block =
  | { kind: 'section'; row: number; name: string }
  | { kind: 'line'; chords?: number; lyrics?: number; tab?: number; line: Line }

export function toBlocks(rows: Row[]): Block[] {
  const blocks: Block[] = []
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!
    const next = rows[i + 1]
    const tabAt = row.kind === 'tab' ? i : row.kind === 'chords' && next?.kind === 'tab' && !next.gap ? i + 1 : undefined
    if (row.kind === 'section') {
      blocks.push({ kind: 'section', row: i, name: row.text.trim() })
    } else if (tabAt !== undefined) {
      const below = rows[tabAt + 1]
      const hasWords = below?.kind === 'lyrics' && !below.gap
      blocks.push({
        kind: 'line',
        ...(tabAt > i && { chords: i }),
        tab: tabAt,
        ...(hasWords && { lyrics: tabAt + 1 }),
        line: withTab(rows[tabAt]!, tabAt > i ? row : undefined, hasWords ? below : undefined),
      })
      i = tabAt + (hasWords ? 1 : 0)
    } else if (row.kind === 'lyrics') {
      blocks.push({ kind: 'line', lyrics: i, line: { lyric: row.text.trim(), chords: [], ...withBars(row) } })
    } else if (next?.kind === 'lyrics' && !next.gap) {
      blocks.push({ kind: 'line', chords: i, lyrics: i + 1, line: { ...joined(row.chords, next.text), ...withBars(row, next) } })
      i++
    } else {
      blocks.push({ kind: 'line', chords: i, line: { lyric: '', chords: row.chords, ...withBars(row) } })
    }
  }
  return blocks
}

/** Chords and words around a tab are kept in their columns, which hold their timing. */
function withTab(tab: Row, chords?: Row, words?: Row): Line {
  const above = chords && chordText(chords.chords)
  const line = words ? joined(chords?.chords ?? [], words.text) : { lyric: '', chords: chords?.chords ?? [] }
  return {
    ...line,
    ...withBars(...[tab, chords, words].filter((row) => row !== undefined)),
    tab: { stave: tab.text, ...(above && { above }), ...(words && { below: words.text }) },
  }
}

function withBars(...rows: Row[]) {
  const bars = rows.find((row) => row.bars)?.bars
  return bars ? { bars } : {}
}

/** Drops an indent the chords and lyric share, so they stay lined up. */
function joined(chords: Chord[], text: string): Line {
  const indent = Math.min(text.length - text.trimStart().length, chords[0]?.at ?? 0)
  return { lyric: text.slice(indent).trimEnd(), chords: chords.map((c) => ({ ...c, at: c.at - indent })) }
}

/** What we call lines that come before any heading. */
export const NO_HEADING = 'Song'

/**
 * Lines above the first heading, with no chords, are notes about the song:
 * the tuning, who wrote the chords. They aren't sung, so they aren't played.
 */
export const startsWithNotes = ([first, ...rest]: Section[]) =>
  first !== undefined && first.name === NO_HEADING && first.lines.length > 0 && !hasChords(first) && rest.some(hasChords)

const hasChords = ({ lines }: Section) => lines.some((line) => line.chords.length > 0 || line.tab)

export const withoutNotes = (sections: Section[]) => (startsWithNotes(sections) ? sections.slice(1) : sections)

export function toSections(rows: Row[]): Section[] {
  const sections: Section[] = []
  for (const block of toBlocks(rows)) {
    if (block.kind === 'section') {
      sections.push({ name: block.name || NO_HEADING, lines: [] })
    } else if (block.line.lyric || block.line.chords.length || block.line.tab) {
      if (!sections.length) sections.push({ name: NO_HEADING, lines: [] })
      // A chord that has no name yet isn't one.
      sections.at(-1)!.lines.push({ ...block.line, chords: block.line.chords.filter((chord) => chord.name) })
    }
  }
  return withoutNotes(sections)
    .map((section, i, sections) =>
      section.lines.length ? section : { ...section, lines: structuredClone(repeated(sections, i)?.lines ?? []) },
    )
    .filter((section) => section.lines.length > 0)
}

/** "[Chorus]" with nothing under it means the last chorus again. */
export function repeated(sections: Section[], index: number): Section | undefined {
  const plain = (name: string) => name.toLowerCase().replace(/\s*\(?(?:x\s?\d+|\d+\s?x)\)?$/, '')
  const name = plain(sections[index]!.name)
  return sections.slice(0, index).reverse().find((s) => s.lines.length > 0 && plain(s.name) === name)
}

/** Moves a chord one letter, or past its neighbour when there are no words. */
export function moveChord(rows: Row[], rowIndex: number, chord: number, by: -1 | 1): { rows: Row[]; chord: number } {
  const row = rows[rowIndex]!
  const next = rows[rowIndex + 1]
  const lyric = next?.kind === 'lyrics' && !next.gap ? next.text.trimEnd() : undefined
  const chords = row.chords.map((c) => ({ ...c }))
  const moving = chords[chord]!
  if (next?.kind === 'tab' && !next.gap) {
    // Above a tab, any column is a place in time.
    moving.at = Math.max(0, moving.at + by)
  } else if (lyric === undefined) {
    const other = chords[chord + by]
    if (!other) return { rows, chord }
    ;[moving.at, other.at] = [other.at, moving.at]
  } else {
    const at = moving.at + by
    if (at < 0 || (by > 0 && at > lyric.length)) return { rows, chord }
    moving.at = at
  }
  chords.sort((a, b) => a.at - b.at)
  return { rows: rows.map((r, i) => (i === rowIndex ? { ...row, chords } : r)), chord: chords.indexOf(moving) }
}
