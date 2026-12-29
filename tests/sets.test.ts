import { describe, expect, it } from 'vitest'
import { librarySongs } from '../src/songs/library'
import { clockTime, describe as details, moveSong, readySong, setLength } from '../src/songs/sets'

const grace = librarySongs.find((s) => s.id === 'amazing-grace')!
const place = { songId: grace.id }

describe('a song in a set', () => {
  it('follows the song until the set changes something', () => {
    expect(details(readySong(place, grace, {}))).toBe('Key of G, 80 BPM')
    expect(details(readySong(place, grace, { key: 'A', bpm: 84 }))).toBe('Key of A, 84 BPM')
    const own = readySong({ ...place, key: 'D', capo: 2, bpm: 104 }, grace, { key: 'A', bpm: 84 })
    expect(details(own)).toBe('Key of D, capo 2, 104 BPM')
    expect(grace.capo).toBe(0)
  })
  it('ignores a key the song no longer has', () => {
    expect(readySong({ ...place, key: 'Em' }, grace, {}).key).toBe('G')
  })
  it('copes with a song that has no key', () => {
    expect(details(readySong(place, { ...grace, key: undefined }, {}))).toBe('80 BPM')
  })
  it('knows how long it lasts, by its tempo in this set', () => {
    // 12 lines of 4 bars of 3 beats at 80 BPM.
    const usual = readySong(place, grace, {})
    expect(clockTime(usual.seconds)).toBe('1:48')
    expect(readySong({ ...place, bpm: 160 }, grace, {}).seconds).toBeCloseTo(usual.seconds / 2)
    expect(setLength([usual])).toBe('1 song, 2 minutes')
    expect(setLength([usual, usual, usual])).toBe('3 songs, 5 minutes')
  })
})

it('moves a song up or down, and never out of the set', () => {
  const songs = ['a', 'b', 'c'].map((songId) => ({ songId }))
  const order = (from: number, to: number) => moveSong(songs, from, to).map((s) => s.songId).join('')
  expect([order(0, 2), order(2, 0), order(1, 0)]).toEqual(['bca', 'cab', 'bac'])
  expect(moveSong(songs, 0, -1)).toBe(songs)
  expect(moveSong(songs, 0, 3)).toBe(songs)
})
