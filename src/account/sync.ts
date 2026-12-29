import { LONGEST_ITEM, LONGEST_REQUEST, MOST_CHANGES, type Change, type SyncAnswer, type SyncRequest } from './protocol'
import type { Vault } from './vault'

// Keeps this device's songs, sets, and tempos and keys the same as on the
// player's other devices. When two devices changed the same thing, the later
// change wins.

/** What this device knows about one record. `json` is '' once it is deleted. */
type Known = { json: string; rev: number; at: number; dirty: boolean }
export type SyncState = { cursor: number; known: Record<string, Known> }
export const NEVER_SYNCED: SyncState = { cursor: 0, known: {} }

/** The records on this device, by a name such as "songs/my-1". */
export type Records = {
  read: () => Promise<Record<string, unknown>>
  /**
   * Writes the records that are still as they were read, and returns their
   * names. `was` and `json` are '' for a record that isn't there.
   */
  write: (changes: { name: string; was: string; json: string }[]) => Promise<string[]>
  loadState: () => Promise<SyncState | undefined>
  saveState: (state: SyncState) => Promise<void>
}

/** What is inside a locked item. No value means it was deleted. */
type Content = { name: string; at: number; value?: unknown }

/** Notices what the player changed since last time, however long ago that was. */
export function noticeChanges(state: SyncState, records: Record<string, unknown>, now: number): SyncState {
  // What was here before the first sync gives way to what the account holds.
  const at = state.cursor === 0 && !Object.keys(state.known).length ? 0 : now
  const known = { ...state.known }
  for (const [name, value] of Object.entries(records)) {
    const json = JSON.stringify(value)
    const old = known[name]
    if (old?.json !== json) known[name] = { json, rev: old?.rev ?? 0, at, dirty: true }
  }
  for (const [name, old] of Object.entries(known)) {
    if (!(name in records) && old.json) known[name] = { ...old, json: '', at, dirty: true }
  }
  return { ...state, known }
}

const isContent = (raw: unknown): raw is Content => {
  const { name, at } = (raw ?? {}) as Record<string, unknown>
  return typeof name === 'string' && typeof at === 'number'
}

/**
 * For signing in again on a device. Songs changed meanwhile still count as
 * changed. Songs deleted meanwhile come back, as clearing a device you signed
 * out of should not empty your account.
 */
export function comeBack(state: SyncState, records: Record<string, unknown>): SyncState {
  return { cursor: 0, known: Object.fromEntries(Object.entries(state.known).filter(([name]) => name in records)) }
}

type Options = {
  vault: Vault
  records: Records
  send: (request: SyncRequest) => Promise<SyncAnswer>
  now?: () => number
  /** Without premium, changes wait on this device. */
  receiveOnly?: boolean
}

/** Returns whether anything on this device changed. Throws when it can't reach the server. */
export async function sync({ vault, records, send, now = Date.now, receiveOnly = false }: Options): Promise<boolean> {
  let state = (await records.loadState()) ?? NEVER_SYNCED
  let changedHere = false
  // Always ends: each round sends or fetches something, unless nothing is left.
  for (;;) {
    state = noticeChanges(state, await records.read(), now())
    const sent = new Map<string, string>()
    const changes: Change[] = []
    let length = 0
    for (const [name, { json, at, dirty, rev }] of Object.entries(state.known)) {
      if (!dirty || receiveOnly) continue
      const id = await vault.id(name)
      const content: Content = { name, at, ...(json && { value: JSON.parse(json) as unknown }) }
      const data = await vault.lock(id, content)
      // Far longer than any song. It stays on this device.
      if (data.length > LONGEST_ITEM) continue
      if (changes.length === MOST_CHANGES || (changes.length && length + data.length > LONGEST_REQUEST)) break
      length += data.length
      sent.set(id, name)
      changes.push({ id, data, base: rev })
    }

    const answer = await send({ cursor: state.cursor, changes })
    const known = { ...state.known }
    for (const [id, rev] of Object.entries(answer.accepted)) {
      const name = sent.get(id)
      if (name) known[name] = { ...known[name]!, rev, dirty: false }
    }

    const wanted = new Map<string, { was: string; next: Known }>()
    for (const { id, rev, data } of answer.items) {
      const content = await vault.unlock(id, data).catch(() => undefined)
      // Not something we wrote. Better to skip it than to stop syncing.
      if (!isContent(content)) continue
      const { name, at, value } = content
      const here = wanted.get(name)?.next ?? known[name]
      if (here?.dirty && here.at > at) {
        // Ours is newer. Knowing the version, we can send it next time round.
        known[name] = { ...here, rev }
        continue
      }
      const json = value === undefined ? '' : JSON.stringify(value)
      wanted.set(name, { was: known[name]?.json ?? '', next: { json, rev, at, dirty: false } })
    }
    const written = new Set(
      await records.write(
        [...wanted].filter(([, { was, next }]) => was !== next.json).map(([name, { was, next }]) => ({ name, was, json: next.json })),
      ),
    )
    for (const [name, { was, next }] of wanted) {
      if (was === next.json || written.has(name)) known[name] = next
      // The player changed it just now. The next round notices and sends it.
      else known[name] = { ...(known[name] ?? { json: '', at: 0, dirty: false }), rev: next.rev }
    }
    if (written.size) changedHere = true

    state = { cursor: answer.cursor, known }
    await records.saveState(state)
    const left = changes.length > 0 && Object.values(known).some((k) => k.dirty)
    if (!answer.more && !left && written.size === [...wanted.values()].filter((w) => w.was !== w.next.json).length) {
      return changedHere
    }
  }
}
