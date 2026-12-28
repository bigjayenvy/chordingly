// Small key-value store for settings, kept on this device in IndexedDB.
// Reads and writes never throw: private browsing can block storage, and the
// app must still work without it.

const DB_NAME = 'chordingly'
const STORE = 'settings'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function readSetting(key: string): Promise<unknown> {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(key)
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    }).finally(() => db.close())
  } catch {
    return undefined
  }
}

export async function writeSetting(key: string, value: unknown): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(value, key)
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    }).finally(() => db.close())
  } catch {
    // The choice still applies until the page is closed.
  }
}
