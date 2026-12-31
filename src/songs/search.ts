import type { Song } from './types'

/** Ignores case, accents and punctuation, so "dont" finds "Don't". */
function simplify(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\p{M}'’‘]/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

type Titled = Pick<Song, 'title' | 'originalArtist' | 'composer'> & {
  /** Only known for songs on this device. */
  chordNames?: string[]
}

/** Each chord of a song, once. */
export const chordNamesOf = (song: Song) => [
  ...new Set(song.sections.flatMap((section) => section.lines.flatMap((line) => line.chords.map((chord) => chord.name)))),
]

/**
 * Songs whose title or credits hold every word of the search. A song with just
 * that name comes first, then other titles, so a song called "Newton" beats one
 * written by a Newton. Songs that have every chord searched for, such as
 * "G C D", come last. A letter or two only count at the start of a word, as they
 * are somewhere in nearly every song.
 */
export function searchSongs<T extends Titled>(songs: T[], query: string): T[] {
  const wanted = simplify(query)
  if (!wanted) return []
  const words = wanted.split(' ')
  const has = (text: string) => words.every((w) => (w.length < 3 ? ` ${text}`.includes(` ${w}`) : text.includes(w)))
  const chords = query.trim().split(/[\s,]+/).map((w) => w[0]!.toUpperCase() + w.slice(1))
  const rank = (song: T) => {
    const title = simplify(song.title)
    if (title === wanted) return 0
    if (title.startsWith(wanted)) return 1
    if (has(title)) return 2
    const all = simplify([song.title, song.originalArtist, song.composer].join(' '))
    if (has(all)) return 3
    return chords.every((c) => song.chordNames?.includes(c)) ? 4 : 5
  }
  return songs
    .map((song) => ({ song, rank: rank(song) }))
    .filter((found) => found.rank < 5)
    .sort((a, b) => a.rank - b.rank)
    .map((found) => found.song)
}

/** An ordinary web search. It opens only when the user asks for it. */
export function webSearchUrl(query: string) {
  return `https://www.google.com/search?${new URLSearchParams({ q: `${query.trim()} chords` })}`
}

export const tempoSearchUrl = (title: string, artist: string) =>
  `https://www.google.com/search?${new URLSearchParams({ q: `${title.trim()} ${artist.trim()} BPM` })}`

export const composerSearchUrl = (title: string, artist: string) =>
  `https://www.google.com/search?${new URLSearchParams({ q: `who composed ${title.trim()} by ${artist.trim()}` })}`
