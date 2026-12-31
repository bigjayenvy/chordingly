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

type KnownArtist = { name: string; about: string; songs: { title: string }[] }
export const artistTitle = ({ name }: Pick<KnownArtist, 'name'>) => `${name}: chords and lyrics to play along | Chordingly`
export const artistDescription = ({ name, about, songs }: KnownArtist) => {
  const titles = songs.slice(0, 3).map((song) => song.title)
  const play = `Play ${titles.length ? `${titles.join(', ')}${songs.length > 3 ? ' and more' : ''} by ${name}` : `along with ${name}`} on guitar, with chords and lyrics that scroll at your speed.`
  return about ? `${play} ${about}`.slice(0, 300) : play
}
