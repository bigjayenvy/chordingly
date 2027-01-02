import { readTuning } from './tuning'
import { isStave, isTabLine } from './tab'
import type { Chord, Line, Rights, Section, Song } from './types'

/**
 * What a ChordPro file told us. The tempo and rights may be missing, and the
 * caller decides what to do about that. A song the user adds is always
 * 'private', whatever its file claims.
 */
export type ParsedSong = Omit<Song, 'id' | 'rights' | 'bpm'> & { rights?: Rights; bpm?: number }

export type ParseResult = {
  song: ParsedSong
  /** True when tab staves were left out, so the user can be told. */
  skippedTabs: boolean
}

const SHORT_NAMES: Record<string, string> = {
  t: 'title',
  c: 'comment',
  ci: 'comment',
  cb: 'comment',
  comment_italic: 'comment',
  comment_box: 'comment',
  ns: 'new_song',
  sov: 'start_of_verse',
  eov: 'end_of_verse',
  soc: 'start_of_chorus',
  eoc: 'end_of_chorus',
  sob: 'start_of_bridge',
  eob: 'end_of_bridge',
  sot: 'start_of_tab',
  eot: 'end_of_tab',
  sog: 'start_of_grid',
  eog: 'end_of_grid',
}

const RIGHTS: readonly string[] = ['public-domain', 'original', 'licensed', 'private'] satisfies Rights[]

// Blocks that hold something other than lyrics and chords.
const NOT_LYRICS = new Set(['tab', 'grid', 'abc', 'ly', 'svg', 'textblock'])

export const SECTION_WORDS =
  /^(?:intro|verse|pre-?\s?chorus|chorus|refrain|bridge|solo|instrumental|interlude|ad[-\s]?libs?|break|outro|ending|coda|tag)(?:\s+(?:\d+|[ivx]+))?$/i

/** Reads a heading such as [Verse 1], [Intro] or Chorus: and returns its name. */
export function sectionHeading(line: string): string | undefined {
  const text = line.trim()
  const name = text.match(/^\[([^\]]+)\]:?$/)?.[1] ?? text.match(/^([^:]+):$/)?.[1]
  return name && SECTION_WORDS.test(name.trim()) ? name.trim() : undefined
}

export function parseChordPro(text: string): ParseResult {
  const song: ParsedSong = {
    title: '',
    capo: 0,
    beatsPerBar: 4,
    barsPerLine: 4,
    pickupBeats: 0,
    sections: [],
  }
  let artist: string | undefined
  let section: Section | undefined
  let lastChorus: Section | undefined
  let skipping: string | undefined
  let skippedTabs = false
  let stave: string[] = []

  function startSection(name: string, isChorus = /^chorus\b/i.test(name)) {
    section = { name, lines: [] }
    song.sections.push(section)
    if (isChorus) lastChorus = section
  }

  /** Strings that follow each other make one line of tab. */
  function endStave() {
    if (!stave.length) return
    if (isStave(stave)) {
      if (!section) startSection('Song')
      section!.lines.push({ lyric: '', chords: [], tab: { stave: stave.join('\n') } })
    } else skippedTabs = true
    stave = []
  }

  function readMeta(name: string, value: string) {
    if (!value) return
    switch (name) {
      case 'title':
        song.title = value
        break
      case 'artist':
        artist = value
        break
      case 'x_original_artist':
        song.originalArtist = value
        break
      case 'composer':
        song.composer = value
        break
      case 'key':
        song.key = value
        break
      case 'tuning': {
        const tuning = readTuning(value)
        if (tuning && tuning !== 'standard') song.tuning = tuning
        break
      }
      case 'capo':
        song.capo = wholeNumber(value, 0) ?? song.capo
        break
      case 'tempo': {
        const bpm = Number(value)
        if (!Number.isFinite(bpm) || bpm <= 0) break
        // A song has one speed, so any later one doesn't count.
        song.bpm ??= bpm
        break
      }
      case 'time':
        song.beatsPerBar = wholeNumber(value.split('/')[0]!, 1) ?? song.beatsPerBar
        break
      case 'x_bars_per_line':
        song.barsPerLine = wholeNumber(value, 1) ?? song.barsPerLine
        break
      case 'x_pickup_beats':
        song.pickupBeats = wholeNumber(value, 0) ?? song.pickupBeats
        break
      case 'x_rights':
        if (RIGHTS.includes(value)) song.rights = value as Rights
        break
    }
  }

  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const directive = readDirective(raw)
    if (!directive && isTabLine(raw) && (!skipping || skipping === 'tab')) {
      stave.push(raw.trimEnd())
      continue
    }
    endStave()

    if (skipping) {
      if (directive?.name === `end_of_${skipping}`) skipping = undefined
      continue
    }

    if (directive) {
      const { name, value } = directive
      if (name === 'new_song') {
        // We read one song at a time.
        if (song.title || song.sections.length) break
      } else if (name.startsWith('start_of_')) {
        const kind = name.slice('start_of_'.length)
        if (NOT_LYRICS.has(kind)) {
          skipping = kind
        } else {
          startSection(sectionLabel(value) || capitalise(kind), kind === 'chorus')
        }
      } else if (name.startsWith('end_of_')) {
        section = undefined
      } else if (name === 'chorus') {
        // Play the last chorus again. The player needs it written out.
        if (lastChorus?.lines.length) {
          song.sections.push({
            name: sectionLabel(value) || lastChorus.name,
            lines: structuredClone(lastChorus.lines),
          })
        }
        section = undefined
      } else if (name === 'comment') {
        const heading = sectionHeading(`[${value}]`)
        if (heading) startSection(heading)
      } else if (name === 'meta') {
        const [, key = '', rest = ''] = value.match(/^(\S+)\s+(.*)$/) ?? []
        readMeta(key.toLowerCase(), rest)
      } else {
        readMeta(name, value)
      }
      continue
    }

    if (!raw.trim() || raw.startsWith('#')) continue

    const heading = sectionHeading(raw)
    if (heading) {
      startSection(heading)
      continue
    }

    const line = readLine(raw)
    if (!line) continue
    if (!section) startSection('Song')
    section!.lines.push(line)
  }

  endStave()
  song.originalArtist ??= artist
  song.sections = song.sections.filter((s) => s.lines.length > 0)
  return { song, skippedTabs }
}

export function readDirective(line: string): { name: string; value: string } | undefined {
  const match = line.match(/^\s*\{\s*([\w-]+)\s*(?:[:\s]\s*(.*?))?\s*\}\s*$/)
  if (!match) return undefined
  const name = match[1]!.toLowerCase()
  return { name: SHORT_NAMES[name] ?? name, value: match[2] ?? '' }
}

/** Accepts both {start_of_verse: Verse 1} and {start_of_verse: label="Verse 1"}. */
function sectionLabel(value: string) {
  return value.match(/\blabel\s*=\s*(["'])(.*?)\1/)?.[2] ?? value
}

function capitalise(kind: string) {
  const words = kind.replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function wholeNumber(value: string, min: number): number | undefined {
  const n = Number(value)
  return value.trim() && Number.isInteger(n) && n >= min ? n : undefined
}

/** Splits "A[G]mazing grace" into its lyric and the chords above it. */
function readLine(raw: string): Line | undefined {
  let lyric = ''
  const chords: Chord[] = []
  for (const part of raw.replaceAll('\t', ' ').split(/(\[[^[\]]*\])/)) {
    if (part.startsWith('[') && part.endsWith(']')) {
      const name = part.slice(1, -1).trim()
      // [*text] is a note to the player, not a chord.
      if (name && !name.startsWith('*')) chords.push({ name, at: lyric.length })
    } else {
      lyric += part
    }
  }

  // Trim the spaces around the words, but never a space a chord depends on.
  const first = chords[0]?.at ?? Infinity
  const last = chords.at(-1)?.at ?? 0
  const start = Math.min(lyric.length - lyric.trimStart().length, first)
  const end = Math.max(lyric.trimEnd().length, last, start)
  lyric = lyric.slice(start, end)
  if (!lyric.trim() && !chords.length) return undefined
  return { lyric, chords: chords.map((c) => ({ ...c, at: c.at - start })) }
}
