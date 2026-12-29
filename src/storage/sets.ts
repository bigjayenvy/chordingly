import type { SetList } from '../songs/sets'
import { withStore } from './db'

// Set-lists, kept on this device like the songs in them.

export async function loadSets(): Promise<SetList[]> {
  try {
    return await withStore<SetList[]>('sets', 'readonly', (store) => store.getAll())
  } catch {
    return []
  }
}

/** Throws when the set could not be stored, so the user can be told. */
export async function saveSet(set: SetList): Promise<void> {
  await withStore('sets', 'readwrite', (store) => store.put(set, set.id))
}

/** Throws when the set could not be deleted. */
export async function deleteSet(id: string): Promise<void> {
  await withStore('sets', 'readwrite', (store) => store.delete(id))
}
