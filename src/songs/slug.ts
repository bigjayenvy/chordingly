import type { Song } from './types'

// The address of a song's page says what the song is, such as
// /song/chords-lyrics-bahay-kubo-by-traditional-philippines-pub. The end tells
// a song that everyone can open (pub) from one of the player's own (per).
// The app, the server and the site share this file.

type Named = Pick<Song, 'title' | 'originalArtist' | 'composer'>

const LONGEST = 60
function words(text: string): string {
  const all = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
  if (all.length <= LONGEST) return all
  // Not in the middle of a word.
  return all.slice(0, LONGEST + 1).replace(/-[^-]*$/, '').slice(0, LONGEST)
}

/** The date and time to the millisecond, for a song with the same name as another. */
export const stamp = (time: number) => new Date(time).toISOString().replace(/\D/g, '')

export function songSlug(song: Named, end: 'pub' | 'per', time?: number): string {
  const by = words(song.originalArtist || song.composer || '')
  return ['chords-lyrics', words(song.title) || 'song', by && `by-${by}`, time !== undefined && stamp(time), end].filter(Boolean).join('-')
}

/** The name in the address of an artist's page. The second with one name gets a number. */
export const artistSlug = (name: string, count = 1) => `${words(name) || 'artist'}${count > 1 ? `-${count}` : ''}`
export const ARTIST_SLUG = /^[\p{L}\p{N}][\p{L}\p{N}-]{0,79}$/u

export const SLUG = /^chords-lyrics-[\p{L}\p{N}-]{1,180}-(pub|per)$/u
export const isPublicSlug = (text: string) => SLUG.test(text) && text.endsWith('-pub')

/**
 * The songs that come with the app, for the server and the site, which don't
 * have them. A test checks that it is the same list.
 */
export const INCLUDED: Named[] = [
  { title: 'Amazing Grace', originalArtist: 'Traditional' },
  { title: 'Atin Cu Pung Singsing', originalArtist: 'Traditional, Philippines' },
  { title: 'Auld Lang Syne', originalArtist: 'Traditional' },
  { title: 'Bahay Kubo', originalArtist: 'Traditional, Philippines' },
  { title: 'De Colores', originalArtist: 'Traditional, Mexico and Spain' },
  { title: 'Home on the Range', composer: 'Brewster Higley, Daniel Kelley' },
  { title: 'Leron, Leron Sinta', originalArtist: 'Traditional, Philippines' },
  { title: 'Oh My Darling, Clementine', composer: 'Percy Montrose' },
  { title: 'Oh! Susanna', composer: 'Stephen Foster' },
  { title: 'Red River Valley', originalArtist: 'Traditional' },
  { title: "She'll Be Coming 'Round the Mountain", originalArtist: 'Traditional, United States' },
  { title: 'Sitsiritsit', originalArtist: 'Traditional, Philippines' },
  { title: 'Swing Low, Sweet Chariot', originalArtist: 'Traditional, United States' },
  { title: 'When the Saints Go Marching In', originalArtist: 'Traditional, United States' },
  { title: 'Tiny Sun', originalArtist: 'Chordingly' },
]

/** Addresses for the player's own songs. The first of two with one name keeps the plain one. */
export function ownSlugs(songs: Song[]): Map<string, string> {
  const slugs = new Map<string, string>()
  const taken = new Set<string>()
  for (const song of [...songs].sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0) || a.id.localeCompare(b.id))) {
    const plain = songSlug(song, 'per')
    if (!taken.has(plain)) slugs.set(song.id, plain)
    // One from before we wrote down when it was added goes by its number until we do.
    else if (song.addedAt) slugs.set(song.id, songSlug(song, 'per', song.addedAt))
    taken.add(plain)
  }
  return slugs
}
