import { withoutChordWords, withoutNotes } from '../songs/paste'
import type { Song } from '../songs/types'
import { withStore } from './db'

// Songs the user added. They stay on this device. If the player turns sync on,
// they are locked here before a copy is sent. See src/account.

export async function loadOwnSongs(): Promise<Song[]> {
  try {
    const songs = await withStore<Song[]>('songs', 'readonly', (store) => store.getAll())
    // Songs saved before we could tell notes from words still hold their notes,
    // and some hold chords that were taken for words.
    return songs.map((song) => ({ ...song, sections: withoutNotes(withoutChordWords(song.sections)) }))
  } catch {
    return []
  }
}

/** Throws when the song could not be stored, so the user can be told. */
export async function saveOwnSong(song: Song): Promise<void> {
  await withStore('songs', 'readwrite', (store) => store.put({ ...song, rights: 'private' }, song.id))
  // Ask the browser not to clear our storage when space runs low.
  void navigator.storage?.persist?.().catch(() => false)
}

/** Throws when the song could not be deleted. */
export async function deleteOwnSong(id: string): Promise<void> {
  await withStore('songs', 'readwrite', (store) => store.delete(id))
}
