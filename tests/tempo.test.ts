import { expect, it } from 'vitest'
import { demoSong } from '../src/songs/library'
import { withTempo } from '../src/songs/tempo'

it('moves a song to another tempo, with its sections in proportion and in reach', () => {
  const [first, ...rest] = demoSong.sections
  const song = { ...demoSong, bpm: 120, sections: [{ ...first!, bpm: 60 }, ...rest] }
  const slower = withTempo(song, 60)
  expect([slower.bpm, slower.sections[0]!.bpm, slower.sections[1]?.bpm]).toEqual([60, 30, undefined])
  expect(withTempo(song, 20).sections[0]!.bpm).toBe(20)
  expect(withTempo(song, 600).bpm).toBe(300)
})
