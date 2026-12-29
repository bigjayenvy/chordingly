import { withStore } from './db'

// Small key-value store for settings. Reads and writes never throw: private
// browsing can block storage, and the app must still work without it.

export async function readSetting(key: string): Promise<unknown> {
  try {
    return await withStore('settings', 'readonly', (store) => store.get(key))
  } catch {
    return undefined
  }
}

export async function clearSetting(key: string): Promise<void> {
  try {
    await withStore('settings', 'readwrite', (store) => store.delete(key))
  } catch {
    // Nothing was stored, or it can't be reached.
  }
}

export async function writeSetting(key: string, value: unknown): Promise<void> {
  try {
    await withStore('settings', 'readwrite', (store) => store.put(value, key))
  } catch {
    // The choice still applies until the page is closed.
  }
}

/** Every setting whose name starts like this, by the rest of its name. */
export async function readSettings(start: string): Promise<Record<string, unknown>> {
  const found: Record<string, unknown> = {}
  try {
    await withStore('settings', 'readonly', (store) => {
      const request = store.openCursor(IDBKeyRange.bound(start, `${start}\uffff`))
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return
        found[String(cursor.key).slice(start.length)] = cursor.value
        cursor.continue()
      }
      return request
    })
  } catch {
    // The same as having none.
  }
  return found
}
