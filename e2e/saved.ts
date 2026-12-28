import type { Page } from '@playwright/test'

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
