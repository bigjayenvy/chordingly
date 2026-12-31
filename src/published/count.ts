import { useEffect } from 'react'
import { readSetting, writeSetting } from '../storage/settings'
import { ARTISTS, SONGS } from './api'
import { PUBLISHED_ID, type Kind } from './protocol'

// How often a published song or an artist's page is opened and played, for the
// artist to see. The server only hears "one more". It is never told who, and
// this device remembers by itself what it has counted today.

/** Someone who leaves at once hasn't looked. */
const LOOKED = 3000
const KEPT = 'counted'

/** The writer's own visits don't count. `ids` are the songs it is about. */
async function isMine(ids: string[]) {
  const mine = Object.values(((await readSetting('my-published')) ?? {}) as object)
  return ids.some((id) => mine.includes(id))
}

let last: Promise<void> = Promise.resolve()

/** Once a day for each song and kind, and one at a time, so none is forgotten. */
function count(where: string, ids: string[], kind: Kind) {
  // Someone who told their browser not to be followed isn't even counted.
  if ((navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl) return
  last = last.then(async () => {
    const day = new Date().toISOString().slice(0, 10)
    const kept = ((await readSetting(KEPT)) ?? {}) as { day?: string; done?: string[] }
    const done = kept.day === day && Array.isArray(kept.done) ? kept.done : []
    const what = `${kind} ${where}`
    if (done.includes(what) || (await isMine(ids))) return
    const response = await fetch(`${where}/count`, { method: 'POST', body: JSON.stringify({ kind }), credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true })
    if (response.ok) await writeSetting(KEPT, { day, done: [...done, what] })
  }).catch(() => {})
}

export const countSong = (id: string, kind: Kind) => {
  if (PUBLISHED_ID.test(id)) count(`${SONGS}/${id}`, [id], kind)
}
/** `songs` are the ones on the page, which tell whose it is. */
export const countArtist = (slug: string, songs: string[], kind: Kind) => count(`${ARTISTS}/${encodeURIComponent(slug)}`, songs, kind)

/** Counts something that stays on screen for a moment. Nothing while `opened` is undefined. */
export function useOpened(what: string | undefined, opened: () => void) {
  useEffect(() => {
    if (!what) return
    const timer = setTimeout(opened, LOOKED)
    return () => clearTimeout(timer)
    // Only for another song or page, and not each time it is drawn.
  }, [what])
}
