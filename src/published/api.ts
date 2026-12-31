import { GROUP_URL } from '../group/connection'
import { withoutChordWords } from '../songs/paste'
import { ARTIST_SLUG, isPublicSlug } from '../songs/slug'
import type { Song } from '../songs/types'
import { CODE } from '../group/protocol'
import { cleanArtist, type ArtistPage } from './artist'
import { cleanSong, cleanText, PUBLISHED_ID, type Listed } from './protocol'

export const SONGS = `${GROUP_URL.replace(/^ws/, 'http')}/songs`
const plain = { credentials: 'omit', referrerPolicy: 'no-referrer' } as const

/** By its id, or by the name in its address. */
export const isPublished = (id: string) => PUBLISHED_ID.test(id) || isPublicSlug(id)

/** Every published song, newest first. Throws without a signal. */
export async function fetchList(): Promise<Listed[]> {
  const response = await fetch(SONGS, plain)
  if (!response.ok) throw new Error(`The songs answered ${response.status}`)
  const { songs } = (await response.json()) as { songs: Listed[] }
  return songs.filter((song) => isPublished(song.id) && cleanText(song.title, 120))
}

/** 'gone' when it was taken back or taken down. Throws without a signal. */
export async function fetchSong(id: string): Promise<Song | 'gone'> {
  const response = await fetch(`${SONGS}/${encodeURIComponent(id)}`, plain)
  if (response.status === 404) return 'gone'
  if (!response.ok) throw new Error(`The song answered ${response.status}`)
  const answer = (await response.json()) as { id?: unknown; slug?: unknown; artist?: unknown }
  if (typeof answer.id !== 'string' || !PUBLISHED_ID.test(answer.id)) return 'gone'
  const song = cleanSong(answer, answer.id)
  if (!song) return 'gone'
  const slug = typeof answer.slug === 'string' && isPublicSlug(answer.slug) ? answer.slug : undefined
  const artist = typeof answer.artist === 'string' && ARTIST_SLUG.test(answer.artist) ? answer.artist : undefined
  return { ...song, ...(slug && { slug }), ...(artist && { artist }), sections: withoutChordWords(song.sections) }
}

export async function report(id: string, reason: string) {
  const response = await fetch(`${SONGS}/${id}/report`, { ...plain, method: 'POST', body: JSON.stringify({ reason }) })
  if (!response.ok) throw new Error(`The report answered ${response.status}`)
}

export const ARTISTS = `${GROUP_URL.replace(/^ws/, 'http')}/artists`

/** 'gone' when there is no such page. Throws without a signal. */
export async function fetchArtist(slug: string): Promise<ArtistPage | 'gone'> {
  const response = await fetch(`${ARTISTS}/${encodeURIComponent(slug)}`, plain)
  if (response.status === 404) return 'gone'
  if (!response.ok) throw new Error(`The artist answered ${response.status}`)
  const answer = (await response.json()) as Partial<ArtistPage>
  const page = cleanArtist(answer)
  if (!page) return 'gone'
  const songs = (Array.isArray(answer.songs) ? answer.songs : []).filter((song) => isPublished(song.id) && cleanText(song.title, 120))
  const live = typeof answer.live === 'string' && CODE.test(answer.live) ? answer.live : undefined
  return { name: page.name, about: page.about, links: page.links, slug, hasPhoto: answer.hasPhoto === true, songs, ...(live && { live }) }
}
export const artistPhoto = (slug: string) => `${ARTISTS}/${encodeURIComponent(slug)}/photo`

/** The photo to draw with. A song or a poster can do without. */
export const fetchPhoto = (slug: string) =>
  fetch(artistPhoto(slug), plain).then(
    async (response) => (response.ok ? URL.createObjectURL(await response.blob()) : undefined),
    () => undefined,
  )
