import { EMPTY_DRAFT, hasContent, type Draft } from '../songs/draft'
import type { EditStep } from '../ui/useRoute'
import { readSetting } from './settings'
import { withStores } from './db'

// The song that is being added, kept on this device until it is saved as a
// song. It never syncs, and isn't in the copy of the player's songs.

export type Unfinished = { draft: Draft; step: EditStep }

const KEY = 'unfinished'

export async function loadUnfinished(): Promise<Unfinished> {
  const none: Unfinished = { draft: EMPTY_DRAFT, step: 'check' }
  // Only there when the app closed before the newest could be kept.
  const stashed = readStash()
  const saved = (stashed === undefined ? await readSetting(KEY) : stashed) as Partial<Unfinished> | null | undefined
  const draft = saved?.draft
  if (typeof draft?.text !== 'string' || !Array.isArray(draft.rows) || !draft.details) return none
  // A newer version may have added details that an old one doesn't have.
  const whole = { ...EMPTY_DRAFT, ...draft, details: { ...EMPTY_DRAFT.details, ...draft.details } }
  if (!hasContent(whole)) return none
  const unfinished = { draft: whole, step: saved?.step ?? 'check' }
  if (stashed) void keepUnfinished(unfinished)
  return unfinished
}

const STASH = 'chordingly-unfinished'

function readStash(): unknown {
  try {
    const text = localStorage.getItem(STASH)
    return text === null ? undefined : JSON.parse(text)
  } catch {
    return undefined
  }
}

function dropStash() {
  try {
    localStorage.removeItem(STASH)
  } catch {
    // Then there is none.
  }
}

/** For when the app closes. The database takes a moment that there isn't, and this is done at once. */
export function stashUnfinished(unfinished?: Unfinished) {
  try {
    localStorage.setItem(STASH, JSON.stringify(unfinished ?? null))
  } catch {
    // What was kept before stays.
  }
}

// One after the other, so an older one never lands on top of a newer one.
let last: Promise<void> = Promise.resolve()
let newest = 0

/** Never throws. Without room to keep it, the song still counts until the app is closed. */
export function keepUnfinished(unfinished?: Unfinished): Promise<void> {
  const mine = ++newest
  // Not with writeSetting, as that would have the other devices asked each time.
  last = last
    .then(() =>
      withStores(['settings'], 'readwrite', (store) => {
        if (unfinished) store('settings').put(unfinished, KEY)
        else store('settings').delete(KEY)
      }),
    )
    .then(() => {
      // An older one says nothing about what was put aside since.
      if (mine === newest) dropStash()
    })
    .catch(() => {})
  return last
}
