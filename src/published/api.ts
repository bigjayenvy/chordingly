import { GROUP_URL } from '../group/connection'
import { withoutChordWords } from '../songs/paste'
import { isPublicSlug } from '../songs/slug'
import type { Song } from '../songs/types'
import { cleanSong, cleanText, PUBLISHED_ID, type Listed } from './protocol'

const SONGS = `${GROUP_URL.replace(/^ws/, 'http')}/songs`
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
  const answer = (await response.json()) as { id?: unknown; slug?: unknown }
  if (typeof answer.id !== 'string' || !PUBLISHED_ID.test(answer.id)) return 'gone'
  const song = cleanSong(answer, answer.id)
  if (!song) return 'gone'
  const slug = typeof answer.slug === 'string' && isPublicSlug(answer.slug) ? answer.slug : undefined
  return { ...song, ...(slug && { slug }), sections: withoutChordWords(song.sections) }
}

export async function report(id: string, reason: string) {
  const response = await fetch(`${SONGS}/${id}/report`, { ...plain, method: 'POST', body: JSON.stringify({ reason }) })
  if (!response.ok) throw new Error(`The report answered ${response.status}`)
}
