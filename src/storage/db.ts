// The one database, kept on this device.

export type StoreName = 'settings' | 'songs' | 'sets' | 'sync' | 'published'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('chordingly', 5)
    request.onupgradeneeded = () => {
      for (const name of ['settings', 'songs', 'sets', 'sync', 'published'] satisfies StoreName[]) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

const watchers = new Set<(name: StoreName) => void>()

/** Calls back after anything is stored or deleted here, except by a sync. */
export function onStored(callback: (name: StoreName) => void) {
  watchers.add(callback)
  return () => void watchers.delete(callback)
}

/** For something written with withStores that wasn't a sync. */
export const tellStored = (name: StoreName) => watchers.forEach((tell) => tell(name))

/** Runs one request. Resolves only when it is safely stored. Can throw. */
export async function withStore<T>(
  name: StoreName,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode)
      const request = run(tx.objectStore(name))
      tx.oncomplete = () => {
        resolve(request.result)
        if (mode === 'readwrite' && name !== 'sync' && name !== 'published') for (const tell of watchers) tell(name)
      }
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Works on several stores at once, all or nothing. Can throw. */
export async function withStores(
  names: StoreName[],
  mode: IDBTransactionMode,
  run: (store: (name: StoreName) => IDBObjectStore) => void,
): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(names, mode)
      run((name) => tx.objectStore(name))
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
