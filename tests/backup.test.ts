import { expect, it } from 'vitest'
import { readBackup, writeBackup } from '../src/songs/backup'
import { demoSong } from '../src/songs/library'

const song = { ...demoSong, id: 'my-1', title: 'Mine', composer: undefined, rights: 'private' as const, sections: [{ ...demoSong.sections[0]!, bpm: 60 }] }
const set = { id: 'set-1', name: 'Friday', songs: [{ songId: 'my-1', bpm: 90, note: 'Slow' }, { songId: 'amazing-grace' }] }
const all = {
  'songs/my-1': song,
  'sets/set-1': set,
  'settings/tempo:amazing-grace': 72,
  'settings/key:amazing-grace': 'A',
  'settings/star:my-1': true,
  'settings/profile': { name: 'Kahel' },
  'settings/device:x': { name: 'iPhone' },
}
const file = writeBackup(all)
const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown

it('brings everything back to an empty device, but not the list of devices', () => {
  const { 'settings/device:x': _, ...rest } = all
  expect(plain(readBackup(file, {}))).toEqual({ add: plain(rest), songs: 1, sets: 1, same: 0, unread: 0 })
})

it('adds nothing twice', () => {
  expect(readBackup(file, all)).toEqual({ add: {}, songs: 0, sets: 0, same: 2, unread: 0 })
})

it('keeps both when a song was changed here as well, and the set follows', () => {
  let n = 0
  const here = { ...all, 'songs/my-1': { ...song, title: 'Changed here' }, 'settings/tempo:amazing-grace': 100 }
  const found = readBackup(file, here, () => `new${++n}`)!
  expect(found).toMatchObject({ songs: 1, sets: 1 })
  expect(found.add['songs/my-new1']).toMatchObject({ id: 'my-new1', title: 'Mine (from file)' })
  expect(found.add['sets/set-new2']).toMatchObject({ name: 'Friday (from file)', songs: [{ songId: 'my-new1' }, { songId: 'amazing-grace' }] })
  expect(found.add['settings/star:my-new1']).toBe(true)
  // Nothing that is here is in the list.
  for (const name of Object.keys(found.add)) expect(here).not.toHaveProperty([name])
})

it('takes nothing from other files, and only what makes sense from ours', () => {
  for (const text of ['', 'x', '[]', 'null', '{"songs":[]}', '{"app":"other","records":{}}']) expect(readBackup(text, {})).toBeUndefined()
  const odd = JSON.stringify({
    app: 'chordingly',
    version: 1,
    records: { 'songs/my-2': { title: 'No lines' }, 'songs/<b>': song, 'sets/s': 5, 'settings/account': { token: 'x' }, 'settings/tempo:a': 'fast', 'sync/state': {} },
  })
  expect(readBackup(odd, {})).toEqual({ add: {}, songs: 0, sets: 0, same: 0, unread: 3 })
})
