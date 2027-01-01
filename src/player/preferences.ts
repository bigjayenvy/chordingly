import { clearSetting, readSetting, readSettings, writeSetting } from '../storage/settings'

export type View = 'campfire' | 'sheet'
/** Songs with tab can also be shown as moving tab. */
export type Shown = View | 'tabs'

/** The player's own choice, or Sheet View until they made one. */
export async function loadView(): Promise<View> {
  const saved = await readSetting('view')
  return saved === 'campfire' ? saved : 'sheet'
}

export const saveView = (view: View) => writeSetting('view', view)

/**
 * Only who added a song can change its key and tempo. Any other song plays as
 * it was made, also where someone changed it before that was so.
 */
const isOwn = (songId: string) => songId.startsWith('my-')

/** The tempo last used for this song, if it was changed. */
export async function loadTempo(songId: string): Promise<number | undefined> {
  if (!isOwn(songId)) return undefined
  const saved = await readSetting(`tempo:${songId}`)
  return typeof saved === 'number' && saved > 0 ? saved : undefined
}

/** The key this song was last moved to, if it was changed. */
export async function loadKey(songId: string): Promise<string | undefined> {
  if (!isOwn(songId)) return undefined
  const saved = await readSetting(`key:${songId}`)
  return typeof saved === 'string' ? saved : undefined
}

export const clearTempo = (songId: string) => clearSetting(`tempo:${songId}`)
export const clearKey = (songId: string) => clearSetting(`key:${songId}`)

/** Whether songs with tab open as Tabs. That is why they were added, so yes until changed. */
export const loadTabs = async () => (await readSetting('tabs')) !== false
export const saveTabs = (on: boolean) => writeSetting('tabs', on)

/** Whether to pause by itself when the player stops. Off until asked for. */
export const loadListening = async () => (await readSetting('listen')) === true
export const saveListening = (on: boolean) => writeSetting('listen', on)

/** Whether the line that is played has a box around it. On until turned off. */
export const loadHighlight = async () => (await readSetting('highlight')) !== false
export const saveHighlight = (on: boolean) => writeSetting('highlight', on)

export type SongPreferences = { view: View; highlight?: boolean; bpm?: number; key?: string; listen?: boolean; tabs?: boolean }

export async function loadPreferences(songId: string): Promise<SongPreferences> {
  const [view, bpm, key, listen, tabs, highlight] = await Promise.all([loadView(), loadTempo(songId), loadKey(songId), loadListening(), loadTabs(), loadHighlight()])
  return { view, bpm, key, listen, tabs, highlight }
}

/** The keys of every song that was moved, by the song's id. */
export async function loadKeys(): Promise<Record<string, string>> {
  const saved = Object.entries(await readSettings('key:'))
  return Object.fromEntries(saved.filter((entry): entry is [string, string] => isOwn(entry[0]) && typeof entry[1] === 'string'))
}

/** How often each song was started on this device, by the song's id. */
export async function loadPlays(): Promise<Record<string, number>> {
  const saved = Object.entries(await readSettings('plays:'))
  return Object.fromEntries(saved.filter((entry): entry is [string, number] => typeof entry[1] === 'number'))
}

export async function addPlay(songId: string) {
  const saved = await readSetting(`plays:${songId}`)
  await writeSetting(`plays:${songId}`, (typeof saved === 'number' ? saved : 0) + 1)
}

export const clearPlays = (songId: string) => clearSetting(`plays:${songId}`)

const RECENT_LIMIT = 30

/** `at` is missing for songs played before it was kept. */
export type Played = { id: string; at?: number }

/** The songs played last, newest first. */
export async function loadRecent(): Promise<Played[]> {
  const saved = await readSetting('recent')
  if (!Array.isArray(saved)) return []
  return (saved as unknown[]).flatMap((entry) => {
    if (typeof entry === 'string') return [{ id: entry }]
    const { id, at } = (entry ?? {}) as Record<string, unknown>
    return typeof id === 'string' ? [{ id, ...(typeof at === 'number' && { at }) }] : []
  })
}

export async function addRecent(id: string) {
  const others = (await loadRecent()).filter((played) => played.id !== id)
  await writeSetting('recent', [{ id, at: Date.now() }, ...others].slice(0, RECENT_LIMIT))
}

export async function removeRecent(id: string) {
  await writeSetting('recent', (await loadRecent()).filter((played) => played.id !== id))
}
