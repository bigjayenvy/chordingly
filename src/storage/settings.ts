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
