import { comeBack, type Records, type SyncState } from '../account/sync'
import { withStore, withStores, type StoreName } from './db'

// Everything that is synced: the player's songs, their sets, the tempo and key
// last used for each song, their stars, their profile, and a list of their devices. Other settings belong to one device.

const STORES: StoreName[] = ['songs', 'sets', 'settings']
const isSynced = (store: string, key: string) =>
  store === 'songs' || store === 'sets' || (store === 'settings' && /^(tempo:.|key:.|star:.|device:.|profile$)/.test(key))

function split(name: string): { store: StoreName; key: string } | undefined {
  const at = name.indexOf('/')
  const store = name.slice(0, at)
  const key = name.slice(at + 1)
  return key && isSynced(store, key) ? { store: store as StoreName, key } : undefined
}

export const records: Records = {
  async read() {
    const all: Record<string, unknown> = {}
    await withStores(STORES, 'readonly', (store) => {
      for (const name of STORES) {
        store(name).openCursor().onsuccess = (event) => {
          const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result
          if (!cursor) return
          const key = String(cursor.key)
          if (isSynced(name, key)) all[`${name}/${key}`] = cursor.value
          cursor.continue()
        }
      }
    })
    return all
  },

  async write(changes) {
    const written: string[] = []
    if (!changes.length) return written
    await withStores(STORES, 'readwrite', (store) => {
      for (const { name, was, json } of changes) {
        const place = split(name)
        if (!place) {
          // Not something this version knows. There is nothing to write.
          written.push(name)
          continue
        }
        const home = store(place.store)
        const read = home.get(place.key)
        read.onsuccess = () => {
          const now = read.result === undefined ? '' : JSON.stringify(read.result)
          if (now !== was) return
          if (json) home.put(JSON.parse(json), place.key)
          else home.delete(place.key)
          written.push(name)
        }
      }
    })
    return written
  },

  loadState: () => withStore<SyncState | undefined>('sync', 'readonly', (store) => store.get('state')),
  saveState: async (state) => void (await withStore('sync', 'readwrite', (store) => store.put(state, 'state'))),
}

const put = (key: string, value: unknown) => withStore('sync', 'readwrite', (store) => store.put(value, key))

/** Goes on where this device left off with this account, or starts afresh. */
export async function startSync(check: string) {
  const [last, left, state] = await Promise.all([
    withStore<unknown>('sync', 'readonly', (store) => store.get('check')),
    withStore<unknown>('sync', 'readonly', (store) => store.get('left')),
    records.loadState(),
  ])
  if (last !== check) {
    await withStore('sync', 'readwrite', (store) => store.clear())
    await put('check', check)
  } else if (left) {
    if (state) await records.saveState(comeBack(state, await records.read()))
    await put('left', false)
  }
}

export const leaveSync = () => put('left', true)
