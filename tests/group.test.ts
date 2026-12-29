import { describe, expect, it } from 'vitest'
import { bestOffset } from '../src/group/connection'
import { cleanName, cleanShared } from '../src/group/protocol'
import { buildTimeline } from '../src/player/timeline'
import { Transport } from '../src/player/transport'
import { librarySongs } from '../src/songs/library'

const song = { stage: 'waiting', songId: 'amazing-grace', key: 'G', capo: 0, bpm: 80 }
const playback = { status: 'running', beat: 3.5, entry: 0, time: 1000 }

describe('what may be passed on', () => {
  it('drops everything that does not belong, such as words', () => {
    const shared = { ...song, stage: 'song', view: 'sheet', lyric: 'Sparks', playback: { ...playback, chords: 'G D' } }
    expect(cleanShared(shared)).toEqual({ stage: 'song', songId: 'amazing-grace', key: 'G', capo: 0, bpm: 80, view: 'sheet', playback })
    expect(cleanShared({ stage: 'private', songId: 'my-song', title: 'Mine' })).toEqual({ stage: 'private' })
  })
  it.each([
    ['nothing', null],
    ['text', 'song'],
    ['an unknown stage', { ...song, stage: 'x' }],
    ['words as an id', { ...song, songId: 'Sparks are climbing' }],
    ['words as a key', { ...song, key: 'G Sparks' }],
    ['a broken tempo', { ...song, bpm: NaN }],
    ['no place', { ...song, stage: 'song', view: 'sheet' }],
    ['a broken place', { ...song, stage: 'song', view: 'sheet', playback: { ...playback, beat: '3' } }],
  ])('refuses %s', (_, shared) => expect(cleanShared(shared)).toBeUndefined())
  it('keeps names short and on one line', () => {
    expect(cleanName('  Sam\n Rivera ')).toBe('Sam Rivera')
    expect(cleanName('x'.repeat(99))).toHaveLength(30)
    expect(cleanName({})).toBe('')
  })
})

it('trusts the quickest answer about the time', () => {
  expect(bestOffset([{ trip: 200, offset: 90 }, { trip: 20, offset: 11 }, { trip: 80, offset: 40 }])).toBe(11)
  expect(bestOffset([])).toBeUndefined()
})

it('shows the same moment on two devices whose clocks differ', () => {
  const timeline = buildTimeline(librarySongs[0]!)
  let now = 5000
  const ahead = 777_000
  const leader = new Transport(timeline, 80, () => now)
  const follower = new Transport(timeline, 100, () => now + ahead)
  leader.onChange(() => {
    const p = leader.playback()
    // The news takes a while to arrive.
    const at = now
    now += 180
    follower.follow({ ...p, time: at + ahead }, leader.snapshot().bpm)
  })
  const same = () => {
    expect(follower.snapshot()).toEqual(leader.snapshot())
    expect(follower.lineProgress()).toBeCloseTo(leader.lineProgress(), 6)
  }
  leader.play()
  same()
  for (const step of [
    () => (now += 1200),
    () => (now += 14_321),
    () => leader.faster(),
    () => (now += 9000),
    () => leader.pause(),
    () => (now += 60_000),
    () => leader.goToSection(1),
    () => leader.play(),
    () => (now += 20_000),
    () => (now += 900_000),
  ]) {
    step()
    same()
  }
  expect(follower.snapshot().status).toBe('ended')
})
