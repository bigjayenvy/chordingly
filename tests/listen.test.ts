import { describe, expect, it } from 'vitest'
import { StopDetector } from '../src/listen/stopDetector'
import { buildTimeline } from '../src/player/timeline'
import { Transport } from '../src/player/transport'
import { librarySongs } from '../src/songs/library'

const BAR = 2000
const STEP = 50
type Sound = (ms: number) => number

/** Repeatable, so a failure can be looked at again. */
function noise(seed = 3) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 4
}
/** Background of `floor`, with a strum every `gap` that rings out. */
function strums(floor: number, loud: number, gap: number, ring = 12): Sound {
  const jitter = noise()
  return (ms) => Math.max(floor, loud - ((ms % gap) / 1000) * ring) + jitter()
}
const quiet = (floor: number): Sound => {
  const jitter = noise(5)
  return () => floor + jitter()
}

/** Plays the parts one after another, and says when it paused and since when. */
function run(parts: [seconds: number, sound: Sound][], countIn: Sound = quiet(-55), bar = BAR) {
  const detector = new StopDetector(bar)
  let time = 0
  for (; time < 2400; time += STEP) detector.hear(countIn(time), time, true)
  const begin = time
  for (const [seconds, sound] of parts) {
    const from = time
    for (; time < from + seconds * 1000; time += STEP) {
      const since = detector.hear(sound(time - from), time, false)
      if (since !== undefined) return { at: (time - begin) / 1000, since: (since - begin) / 1000 }
    }
  }
  return undefined
}

describe('hearing the player stop', () => {
  it('pauses soon after, and knows when it was', () => {
    const { at, since } = run([[20, strums(-55, -25, 500)], [30, quiet(-55)]])!
    expect(since).toBeGreaterThanOrEqual(20)
    expect(since).toBeLessThan(22)
    expect(at).toBeGreaterThan(23.5)
    expect(at).toBeLessThan(27)
  })
  it.each([
    ['steady strumming', strums(-55, -25, 500)],
    ['one slow strum a bar', strums(-55, -25, 2000)],
    ['quiet picking', strums(-55, -40, 300)],
    ['short, choppy strums', strums(-55, -25, 500, 120)],
    ['a noisy place', strums(-38, -22, 500)],
  ])('never pauses during %s', (_, sound) => expect(run([[180, sound]])).toBeUndefined())
  it('lets a rest of one bar pass', () => {
    const play = strums(-55, -25, 500)
    expect(run([[10, play], [3, quiet(-55)], [10, play], [3, quiet(-55)], [10, play]])).toBeUndefined()
  })
  it('waits two bars in a slow song', () => {
    const { at, since } = run([[20, strums(-55, -25, 1000)], [30, quiet(-55)]], quiet(-55), 4000)!
    expect(at - since).toBeGreaterThanOrEqual(8)
  })
  it('isn\'t fooled by a knock, but takes singing for playing on', () => {
    const knock: Sound = (ms) => (ms % 4000 < 100 ? -20 : -55)
    expect(run([[20, strums(-55, -25, 500)], [30, knock]])).toBeDefined()
    expect(run([[20, strums(-55, -25, 500)], [30, strums(-55, -30, 700, 20)]])).toBeUndefined()
  })
  it('never pauses when it heard nobody play', () => {
    expect(run([[120, quiet(-55)]])).toBeUndefined()
    // Too far away to stand out.
    expect(run([[60, strums(-45, -42, 500)], [60, quiet(-45)]], quiet(-45))).toBeUndefined()
  })
  it('still works when the player strums through the countdown', () => {
    const play = strums(-55, -25, 500)
    expect(run([[30, play], [30, quiet(-55)]], play)).toBeDefined()
  })
})

it('goes back to where the player stopped, but never before the start', () => {
  let now = 0
  const song = librarySongs[0]!
  const transport = new Transport(buildTimeline(song), 60, () => now)
  transport.play()
  now = 4000 + 20_000
  transport.pauseBack(5000)
  expect(transport.playback()).toMatchObject({ status: 'paused', beat: 15 })
  transport.play()
  now += 4000 + 1000
  transport.pauseBack(60_000)
  expect(transport.playback().beat).toBe(transport.playback().entry)
})
