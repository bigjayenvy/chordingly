import { useCallback, useEffect, useState } from 'react'
import { clearSetting, readSetting, writeSetting } from '../storage/settings'

/**
 * How the player looks to themselves. It is kept on their devices and synced
 * locked, like songs. Nobody else sees it.
 */
export type Profile = { name: string; photo?: string; accent?: Accent }

/** Colours for the account page, by their names in tokens.css. The first is what everyone starts with. */
export const ACCENTS = ['pine', 'amber', 'coral', 'blue', 'violet'] as const
export type Accent = (typeof ACCENTS)[number]

export const LONGEST_NAME = 40
const SIZE = 256

const isPhoto = (photo: unknown): photo is string => typeof photo === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(photo)

const isAccent = (accent: unknown): accent is Accent => ACCENTS.includes(accent as Accent)

export async function loadProfile(): Promise<Profile> {
  const { name, photo, accent } = ((await readSetting('profile')) ?? {}) as Record<string, unknown>
  return { name: typeof name === 'string' ? name.slice(0, LONGEST_NAME) : '', ...(isPhoto(photo) && { photo }), ...(isAccent(accent) && { accent }) }
}

/**
 * A name and photo belong to an account, and not to whoever holds the phone. When
 * someone else signs in here, the last one's are put aside until they come back.
 * Says whether anything changed.
 */
export async function profileOf(number: string): Promise<boolean> {
  const owner = await readSetting('profile-owner')
  if (owner === number) return false
  await writeSetting('profile-owner', number)
  // From before accounts had one of their own.
  if (typeof owner !== 'string') return false
  const [last, own] = await Promise.all([readSetting('profile'), readSetting(`profile-of:${number}`)])
  if (last === undefined) await clearSetting(`profile-of:${owner}`)
  else await writeSetting(`profile-of:${owner}`, last)
  if (own === undefined) await clearSetting('profile')
  else await writeSetting('profile', own)
  await clearSetting(`profile-of:${number}`)
  return true
}

/** `synced` counts the syncs that changed something on this device. */
export function useProfile(synced: number) {
  const [profile, setProfile] = useState<Profile>({ name: '' })
  useEffect(() => {
    let current = true
    void loadProfile().then((next) => current && setProfile(next))
    return () => {
      current = false
    }
  }, [synced])
  const save = useCallback(async (next: Profile) => {
    setProfile(next)
    if (next.name || next.photo || next.accent) await writeSetting('profile', next)
    else await clearSetting('profile')
  }, [])
  return { profile, save }
}

/**
 * A small square from the middle of a picture. Drawing it anew also leaves out
 * whatever the camera wrote in it, such as where it was taken. Throws when the
 * file is no picture this browser can read.
 */
export async function readPhoto(file: File, size = SIZE): Promise<string> {
  const picture = await createImageBitmap(file)
  const side = Math.min(picture.width, picture.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas
    .getContext('2d')!
    .drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, size, size)
  picture.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
