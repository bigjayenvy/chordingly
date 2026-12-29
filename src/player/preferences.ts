import { clearSetting, readSetting, writeSetting } from '../storage/settings'

export type View = 'campfire' | 'sheet'
/** Songs with tab can also be shown as moving tab. */
export type Shown = View | 'tabs'

/** The player's own choice, or the default for this width. */
export async function loadView(): Promise<View> {
  const saved = await readSetting('view')
  if (saved === 'campfire' || saved === 'sheet') return saved
  return matchMedia('(min-width: 768px)').matches ? 'sheet' : 'campfire'
}

export const saveView = (view: View) => writeSetting('view', view)

/** The tempo last used for this song, if it was changed. */
export async function loadTempo(songId: string): Promise<number | undefined> {
  const saved = await readSetting(`tempo:${songId}`)
  return typeof saved === 'number' && saved > 0 ? saved : undefined
}

export const saveTempo = (songId: string, bpm: number) => writeSetting(`tempo:${songId}`, bpm)

/** The key this song was last moved to, if it was changed. */
export async function loadKey(songId: string): Promise<string | undefined> {
  const saved = await readSetting(`key:${songId}`)
  return typeof saved === 'string' ? saved : undefined
}

export const saveKey = (songId: string, key: string) => writeSetting(`key:${songId}`, key)

export const clearTempo = (songId: string) => clearSetting(`tempo:${songId}`)
export const clearKey = (songId: string) => clearSetting(`key:${songId}`)

/** Whether songs with tab open as Tabs. That is why they were added, so yes until changed. */
export const loadTabs = async () => (await readSetting('tabs')) !== false
export const saveTabs = (on: boolean) => writeSetting('tabs', on)

/** Whether to pause by itself when the player stops. Off until asked for. */
export const loadListening = async () => (await readSetting('listen')) === true
export const saveListening = (on: boolean) => writeSetting('listen', on)

export type SongPreferences = { view: View; bpm?: number; key?: string; listen?: boolean; tabs?: boolean }

export async function loadPreferences(songId: string): Promise<SongPreferences> {
  const [view, bpm, key, listen, tabs] = await Promise.all([loadView(), loadTempo(songId), loadKey(songId), loadListening(), loadTabs()])
  return { view, bpm, key, listen, tabs }
}

const RECENT_LIMIT = 5

/** Ids of the songs played last, newest first. */
export async function loadRecent(): Promise<string[]> {
  const saved = await readSetting('recent')
  return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
}

export async function addRecent(songId: string) {
  const others = (await loadRecent()).filter((id) => id !== songId)
  await writeSetting('recent', [songId, ...others].slice(0, RECENT_LIMIT))
}

export async function removeRecent(songId: string) {
  await writeSetting('recent', (await loadRecent()).filter((id) => id !== songId))
}
