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

type Titled = Pick<Song, 'title' | 'originalArtist' | 'composer'>

/**
 * Songs whose title or credits hold every word of the search. Titles come
 * first, so a song called "Newton" beats one written by a Newton.
 */
export function searchSongs<T extends Titled>(songs: T[], query: string): T[] {
  const wanted = simplify(query)
  if (!wanted) return []
  const words = wanted.split(' ')
  const rank = (song: T) => {
    const title = simplify(song.title)
    if (title.startsWith(wanted)) return 0
    if (words.every((w) => title.includes(w))) return 1
    const all = simplify([song.title, song.originalArtist, song.composer].join(' '))
    return words.every((w) => all.includes(w)) ? 2 : 3
  }
  return songs
    .map((song) => ({ song, rank: rank(song) }))
    .filter((found) => found.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((found) => found.song)
}

/** An ordinary web search. It opens only when the user asks for it. */
export function webSearchUrl(query: string) {
  return `https://www.google.com/search?${new URLSearchParams({ q: `${query.trim()} chords` })}`
}
