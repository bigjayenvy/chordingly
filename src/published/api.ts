import { GROUP_URL } from '../group/connection'
import { withoutChordWords } from '../songs/paste'
import type { Song } from '../songs/types'
import { cleanSong, cleanText, PUBLISHED_ID, type Listed } from './protocol'

const SONGS = `${GROUP_URL.replace(/^ws/, 'http')}/songs`
const plain = { credentials: 'omit', referrerPolicy: 'no-referrer' } as const

export const isPublished = (id: string) => PUBLISHED_ID.test(id)

/** Every published song, newest first. Throws without a signal. */
export async function fetchList(): Promise<Listed[]> {
  const response = await fetch(SONGS, plain)
  if (!response.ok) throw new Error(`The songs answered ${response.status}`)
  const { songs } = (await response.json()) as { songs: Listed[] }
  return songs.filter((song) => isPublished(song.id) && cleanText(song.title, 120))
}

/** 'gone' when it was taken back or taken down. Throws without a signal. */
export async function fetchSong(id: string): Promise<Song | 'gone'> {
  const response = await fetch(`${SONGS}/${id}`, plain)
  if (response.status === 404) return 'gone'
  if (!response.ok) throw new Error(`The song answered ${response.status}`)
  const song = cleanSong(await response.json(), id)
  return song ? { ...song, sections: withoutChordWords(song.sections) } : 'gone'
}

export async function report(id: string, reason: string) {
  const response = await fetch(`${SONGS}/${id}/report`, { ...plain, method: 'POST', body: JSON.stringify({ reason }) })
  if (!response.ok) throw new Error(`The report answered ${response.status}`)
}
