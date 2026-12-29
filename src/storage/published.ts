import type { Song } from '../songs/types'
import { withStore } from './db'

// Songs by other players that were opened here, kept so they play offline.

export async function loadPublished(): Promise<Song[]> {
  try {
    return await withStore<Song[]>('published', 'readonly', (store) => store.getAll())
  } catch {
    return []
  }
}

export const keepPublished = (song: Song) =>
  withStore('published', 'readwrite', (store) => store.put(song, song.id)).catch(() => {})
export const dropPublished = (id: string) =>
  withStore('published', 'readwrite', (store) => store.delete(id)).catch(() => {})
