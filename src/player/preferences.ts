import { readSetting, writeSetting } from '../storage/settings'

export type View = 'campfire' | 'sheet'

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
