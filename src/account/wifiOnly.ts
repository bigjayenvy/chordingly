import { readSetting, writeSetting } from '../storage/settings'

// Only some browsers, such as Chrome on Android, say what they are connected
// with. Safari never does, so there the choice isn't offered.

const connection = () => (navigator as { connection?: { type?: string } }).connection
export const canTellWifi = () => typeof connection()?.type === 'string'

let only = false
export const loadWifiOnly = async () => (only = canTellWifi() && (await readSetting('wifi-only')) === true)
export async function saveWifiOnly(on: boolean) {
  only = on
  await writeSetting('wifi-only', on)
}

/** Whether to wait with syncing until there is Wi-Fi. */
export const waitForWifi = () => only && connection()?.type === 'cellular'
