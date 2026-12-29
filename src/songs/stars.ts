import { clearSetting, readSettings, writeSetting } from '../storage/settings'

// Songs the player starred. One setting for each, so that two devices can star
// different songs without losing any.

export const loadStars = async () => new Set(Object.keys(await readSettings('star:')))
export const saveStar = (songId: string, on: boolean) => (on ? writeSetting(`star:${songId}`, true) : clearSetting(`star:${songId}`))
