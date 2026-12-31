import type { Song } from './types'

type Known = Pick<Song, 'title' | 'originalArtist' | 'composer'> & Partial<Pick<Song, 'key'>>

/** What a search engine shows for a song that everyone can open. */
export const songTitle = ({ title, originalArtist, composer }: Known) => {
  const by = originalArtist || composer
  return `${title} chords and lyrics${by ? ` by ${by}` : ''} | Chordingly`
}
export const songDescription = ({ title, originalArtist, composer, key }: Known) => {
  const by = originalArtist || composer
  return `Play ${title}${by ? ` by ${by}` : ''} on guitar${key ? `, in the key of ${key}` : ''}. The chords and lyrics scroll at your speed, so your hands stay on the guitar.`
}
