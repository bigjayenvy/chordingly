import type { Page } from '@playwright/test'

/** The ids of the songs in the only set, as stored. */
export const savedSet = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('chordingly')
        open.onsuccess = () => {
          const read = open.result.transaction('sets').objectStore('sets').getAll()
          read.onsuccess = () => {
            open.result.close()
            resolve(read.result[0]?.songs.map((s: { songId: string }) => s.songId))
          }
        }
      }),
  )

/** Reads a stored setting. Saving takes a moment, and a reload would cut it off. */
export const saved = (page: Page, key: string) =>
  page.evaluate(
    (key) =>
      new Promise((resolve) => {
        const open = indexedDB.open('chordingly')
        open.onsuccess = () => {
          const read = open.result.transaction('settings').objectStore('settings').get(key)
          read.onsuccess = () => {
            open.result.close()
            resolve(read.result)
          }
        }
      }),
    key,
  )
