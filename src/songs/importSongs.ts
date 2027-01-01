import { EMPTY_DRAFT, readDraft, toSong } from './draft'
import { chordNamesOf } from './search'
import { isClear, readPasted } from './paste'
import type { Song } from './types'
import { isZip, unzip } from './unzip'

// Many songs at once, from text files or one long text, such as a document
// with a whole songbook. Everything is read on this device.

/** For a song that came without a tempo, until the player sets it. */
export const USUAL_BPM = 90
const LONGEST = 2_000_000
const MOST_SONGS = 500

export type Source = { name: string; text: string }

export type Imported = {
  song: Song
  /** Different chords. */
  chords: number
  unclear: number
  /** Here already, with this title and artist. */
  known: boolean
}

// "Title: Paper Boats", also in bold, and {title: Paper Boats}.
const TITLE = /^\s*(?:[*_]{1,3}\s*)?(?:song\s+)?title\s*(?:[*_]{1,3})?\s*:\s*\S/i
const DIRECTIVE = /^\s*\{\s*(?:title|t)\s*:/i
const NEW_SONG = /^\s*\{\s*(?:new_song|ns)\s*\}\s*$/i
const HEADING = /^#\s+\S/
const LINE = /^\s*(?:-{3,}|={3,}|_{3,}|\*{3,}|\* \* \*)\s*$/

const hasChords = (text: string) => readPasted(text).rows.some((row) => row.chords.length || row.kind === 'tab')

/** One text for each song in a longer one. */
export function splitSongs(text: string): string[] {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\f/g, '\n').split('\n')
  const cut = (starts: (line: string) => boolean, keep = true) => {
    const songs: string[][] = [[]]
    for (const line of lines) {
      if (starts(line)) songs.push(keep ? [line] : [])
      else songs.at(-1)!.push(line)
    }
    return songs.map((song) => song.join('\n').trim()).filter(Boolean)
  }
  // Each song says where it starts. What stands above the first one, such as the name of the document, is no song.
  for (const mark of [NEW_SONG, TITLE, DIRECTIVE, HEADING]) {
    if (!lines.some((line) => mark.test(line))) continue
    const [first, ...rest] = cut((line) => mark.test(line), mark !== NEW_SONG)
    const opens = mark === NEW_SONG || mark.test(first!)
    return opens || hasChords(first!) ? [first!, ...rest] : rest
  }
  // A line across the page only divides songs when there is one on each side.
  const divided = cut((line) => LINE.test(line), false)
  return divided.length > 1 && divided.every(hasChords) ? divided : [lines.join('\n').trim()].filter(Boolean)
}

/** Markdown writes "F\#m" and keeps a song between ``` to save its spaces. */
const withoutMarkdown = (text: string) =>
  text
    .replace(/^\s*```.*$/gm, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, '$1')
    .replace(/^\s*>\s?/gm, '')

/** "Paper Boats 1a2b….md" from Notion, and "The Lanterns - Paper Boats.txt". */
function nameOf(file: string) {
  return file
    .replace(/^.*\//, '')
    .replace(/\.\w{1,8}$/, '')
    .replace(/\s+[0-9a-f]{32}$/i, '')
    .replace(/_/g, ' ')
    .trim()
}

const FACT = /^\s*[*_]{0,3}\s*(song title|title|artist|composer|written by|key|tempo|bpm|capo|time signature|time)\s*[*_]{0,3}\s*:\s*[*_]{0,3}\s*(.*?)\s*[*_]{0,3}\s*$/i
const AS: Record<string, string> = { 'song title': 'title', 'written by': 'composer', bpm: 'tempo', 'time signature': 'time' }

/** A heading and lines such as "Artist: The Lanterns", written the one way that is always understood. */
function withFacts(text: string): string {
  const lines = text.split('\n')
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue
    if (HEADING.test(line)) {
      lines[i] = `{title: ${line.replace(/^#\s+/, '').replace(/[*_]{2,}/g, '').trim()}}`
      continue
    }
    const [, name, value = ''] = line.match(FACT) ?? []
    if (!name) {
      if (/^\s*\{.*\}\s*$/.test(line)) continue
      break
    }
    const known = AS[name.toLowerCase()] ?? name.toLowerCase()
    const said = known === 'tempo' || known === 'capo' ? (value.match(/\d+/)?.[0] ?? '') : value
    lines[i] = said ? `{${known}: ${said}}` : ''
  }
  return lines.join('\n')
}

const simple = (text = '') => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
const sameSong = (a: Song, b: Song) =>
  simple(a.title) === simple(b.title) && (!a.originalArtist || !b.originalArtist || simple(a.originalArtist) === simple(b.originalArtist))

export type Read = { songs: Imported[]; /** Texts without anything to play. */ empty: string[] }

/** What is in the texts, and what of it is here already. */
export function readSongs(sources: Source[], here: Song[], newId: () => string = () => crypto.randomUUID()): Read {
  const songs: Imported[] = []
  const empty: string[] = []
  for (const source of sources) {
    const markdown = /\.(md|markdown)$/i.test(source.name)
    const texts = splitSongs(markdown ? withoutMarkdown(source.text) : source.text)
    for (const text of texts) {
      if (songs.length >= MOST_SONGS) break
      const body = withFacts(text)
      const read = (playWith: 'chords' | 'tabs') => readDraft({ ...EMPTY_DRAFT, text: body, playWith })
      const chords = read('chords')
      // A song with nothing but tab is still a song.
      const draft = chords.rows.some((row) => row.chords.length) || !chords.leftOutTab ? chords : read('tabs')
      const name = (draft.details.title || (texts.length === 1 ? nameOf(source.name) : '') || 'Untitled').slice(0, 120)
      const bpm = draft.bpm && draft.bpm >= 30 && draft.bpm <= 300 ? Math.round(draft.bpm) : undefined
      const song: Song = {
        ...toSong({ ...draft, details: { ...draft.details, title: name } }, bpm ?? USUAL_BPM, `my-${newId()}`),
        ...(!bpm && { noTempo: true }),
      }
      const lines = song.sections.flatMap((section) => section.lines)
      if (!lines.some((line) => line.chords.length || line.tab)) {
        empty.push(name)
        continue
      }
      const names = chordNamesOf(song)
      songs.push({
        song,
        chords: names.length,
        unclear: names.filter((chord) => !isClear(chord)).length,
        known: [...here, ...songs.map((other) => other.song)].some((other) => sameSong(other, song)),
      })
    }
  }
  return { songs, empty }
}

const TEXT = /\.(txt|text|md|markdown|cho|crd|chopro|chordpro|pro|tab)$/i

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Older programs on Windows.
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** The texts in the chosen files, also in a zip, and the names of those we can't read. */
export async function readFiles(files: File[]): Promise<{ sources: Source[]; unread: string[] }> {
  const sources: Source[] = []
  const unread: string[] = []
  const read = async (name: string, bytes: Uint8Array<ArrayBuffer>, deep: number): Promise<void> => {
    // Word files are zips too.
    if (isZip(bytes) && !/\.(docx|odt|pages|xlsx)$/i.test(name)) {
      // Notion sometimes puts a zip in a zip.
      const inside = await unzip(bytes, (inner) => TEXT.test(inner) || (deep < 1 && /\.zip$/i.test(inner)))
      for (const entry of inside) await read(entry.name, entry.bytes, deep + 1)
      return
    }
    if (!TEXT.test(name) || bytes.length > LONGEST || isZip(bytes)) return void unread.push(name)
    const text = decode(bytes)
    if (text.includes('\u0000')) return void unread.push(name)
    sources.push({ name, text })
  }
  for (const file of files) {
    try {
      if (file.size > 10 * LONGEST) unread.push(file.name)
      else await read(file.name, new Uint8Array(await file.arrayBuffer()), 0)
    } catch {
      unread.push(file.name)
    }
  }
  return { sources, unread }
}
