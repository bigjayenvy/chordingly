import { beforeEach, describe, expect, it } from 'vitest'
import { buildTimeline } from '../src/player/timeline'
import { MAX_BPM, MIN_BPM, Transport } from '../src/player/transport'
import { librarySongs } from '../src/songs/library'
import type { Song } from '../src/songs/types'

function song(changes: Partial<Song> = {}, lines = 4): Song {
  const line = (lyric: string) => ({ lyric, chords: [] })
  return {
    id: 'test',
    title: 'Test',
    rights: 'original',
    capo: 0,
    bpm: 120, // Half a second a beat, so a 2-bar line lasts 4 seconds.
    beatsPerBar: 4,
    barsPerLine: 2,
    pickupBeats: 0,
    sections: [
      { name: 'Verse', lines: Array.from({ length: lines }, (_, i) => line(`v${i}`)) },
      { name: 'Chorus', lines: [line('c0'), line('c1')] },
    ],
    ...changes,
  }
}

let clock = 0
beforeEach(() => {
  clock = 5000
})
const start = (s: Song) => new Transport(buildTimeline(s), s.bpm, () => clock)
const COUNT_IN = 2000

describe('timeline', () => {
  it('gives each line bars x beatsPerBar beats, and lets a line override its bars', () => {
    const s = song()
    s.sections[0]!.lines[1]!.bars = 1
    const timeline = buildTimeline(s)
    expect(timeline.lines.map((l) => [l.start, l.beats]).slice(0, 3)).toEqual([[0, 8], [8, 4], [12, 8]])
    expect(timeline.sections).toEqual([{ name: 'Verse', firstLine: 0 }, { name: 'Chorus', firstLine: 4 }])
    expect(timeline.totalBeats).toBe(44)
  })
})

describe('playing', () => {
  it('counts in one bar, then moves line by line to the end', () => {
    const t = start(song())
    expect(t.snapshot()).toEqual({ status: 'ready', line: 0, beat: 0, bpm: 120 })
    t.play()
    const beats = [0, 500, 1000, 1500].map((ms) => {
      clock = 5000 + ms
      return t.snapshot()
    })
    expect(beats.map((b) => b.beat)).toEqual([0, 1, 2, 3])
    expect(beats.every((b) => b.status === 'count-in' && b.line === 0)).toBe(true)

    clock = 5000 + COUNT_IN
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 0, beat: 0 })
    clock += 3999
    expect(t.snapshot()).toMatchObject({ line: 0, beat: 3 })
    clock += 1
    expect(t.snapshot()).toMatchObject({ line: 1, beat: 0 })
    clock += 5 * 4000 - 1
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 5 })
    clock += 1
    expect(t.snapshot()).toMatchObject({ status: 'ended', line: 5 })
  })

  it('plays again from the top after the end', () => {
    const t = start(song())
    t.play()
    clock += 60_000
    expect(t.snapshot().status).toBe('ended')
    t.play()
    expect(t.snapshot()).toMatchObject({ status: 'count-in', line: 0 })
  })

  it('moves the highlight early for pickup words, but not the beat', () => {
    const t = start(song({ pickupBeats: 1 }))
    t.play()
    clock += COUNT_IN + 3499
    expect(t.snapshot()).toMatchObject({ line: 0, beat: 2 })
    clock += 1
    expect(t.snapshot()).toMatchObject({ line: 1, beat: 3 })
  })

  it('counts three beats in 3/4', () => {
    const t = start(song({ beatsPerBar: 3 }))
    t.play()
    clock += 1499
    expect(t.snapshot()).toMatchObject({ status: 'count-in', beat: 2 })
    clock += 1
    expect(t.snapshot()).toMatchObject({ status: 'playing', beat: 0 })
  })

  it('does nothing for a song with no lines', () => {
    const t = start(song({ sections: [] }))
    t.play()
    expect(t.snapshot()).toMatchObject({ status: 'ready', line: 0 })
  })
})

describe('pausing', () => {
  it('holds its place, then counts in to the start of that bar', () => {
    const t = start(song())
    t.play()
    clock += COUNT_IN + 4000 + 3000 // Line 1, second bar, third beat.
    t.pause()
    clock += 60_000
    expect(t.snapshot()).toMatchObject({ status: 'paused', line: 1, beat: 2 })
    t.play()
    expect(t.snapshot()).toMatchObject({ status: 'count-in', line: 1, beat: 0 })
    clock += COUNT_IN + 1999 // One bar was left in the line.
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 1 })
    clock += 1
    expect(t.snapshot().line).toBe(2)
  })

  it('keeps the lit line when paused on its pickup words', () => {
    const t = start(song({ pickupBeats: 1 }))
    t.play()
    clock += COUNT_IN + 3700
    t.pause()
    expect(t.snapshot().line).toBe(1)
    t.play()
    expect(t.snapshot()).toMatchObject({ status: 'count-in', line: 1 })
    clock += COUNT_IN
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 1, beat: 0 })
  })

  it('does not lose its place when paused during the count-in', () => {
    const t = start(song())
    t.goToLine(2)
    t.play()
    clock += 700
    t.pause()
    expect(t.snapshot()).toMatchObject({ status: 'paused', line: 2, beat: 0 })
  })

  it('toggles', () => {
    const t = start(song())
    t.toggle()
    expect(t.snapshot().status).toBe('count-in')
    t.toggle()
    expect(t.snapshot().status).toBe('paused')
  })
})

describe('jumping', () => {
  it('moves while paused without starting', () => {
    const t = start(song())
    t.goToSection(1)
    clock += 10_000
    expect(t.snapshot()).toMatchObject({ status: 'paused', line: 4 })
  })

  it('counts in again when jumping during play', () => {
    const t = start(song())
    t.play()
    clock += COUNT_IN + 1000
    t.goToSection(1)
    expect(t.snapshot()).toMatchObject({ status: 'count-in', line: 4, beat: 0 })
    clock += COUNT_IN
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 4 })
  })

  it('ignores lines and sections that do not exist', () => {
    const t = start(song())
    t.goToLine(99)
    t.goToSection(-1)
    expect(t.snapshot()).toMatchObject({ status: 'ready', line: 0 })
  })
})

describe('tempo', () => {
  it('changes by 2 BPM and stays within limits', () => {
    const t = start(song())
    t.faster()
    t.faster()
    t.slower()
    expect(t.snapshot().bpm).toBe(122)
    t.setBpm(0)
    expect(t.snapshot().bpm).toBe(MIN_BPM)
    t.setBpm(9999)
    expect(t.snapshot().bpm).toBe(MAX_BPM)
    t.setBpm(NaN)
    expect(t.snapshot().bpm).toBe(MAX_BPM)
  })

  it('keeps the place in the line', () => {
    const t = start(song())
    t.play()
    clock += COUNT_IN + 2000 // Halfway through line 0.
    t.setBpm(60)
    expect(t.snapshot()).toMatchObject({ line: 0, beat: 0 })
    clock += 3999 // The other half now takes 4 seconds.
    expect(t.snapshot().line).toBe(0)
    clock += 1
    expect(t.snapshot().line).toBe(1)
  })
})

describe('staying in time', () => {
  // Frames 1 to 60 ms apart, from a fixed sequence so a failure can be repeated.
  function frames(seed = 7) {
    return () => {
      seed = (seed * 16807) % 2147483647
      return 1 + (seed % 60)
    }
  }

  function worstError(s: Song) {
    const t = start(s)
    const timeline = buildTimeline(s)
    const next = frames()
    const beatMs = 60_000 / s.bpm
    const begin = clock + s.beatsPerBar * beatMs
    t.play()
    let line = 0
    let worst = 0
    let now = t.snapshot()
    while (now.status !== 'ended') {
      clock += next()
      now = t.snapshot()
      if (now.line !== line) {
        expect(now.line).toBe(line + 1)
        line = now.line
        const due = begin + (timeline.lines[line]!.start - s.pickupBeats) * beatMs
        worst = Math.max(worst, Math.abs(clock - due))
      }
    }
    expect(line).toBe(timeline.lines.length - 1)
    return { worst, seconds: (clock - begin) / 1000 }
  }

  it('is within 100 ms on every line of a five-minute song at an awkward tempo', () => {
    const { worst, seconds } = worstError(song({ bpm: 97.3, pickupBeats: 1 }, 62))
    expect(seconds).toBeGreaterThan(300)
    expect(worst).toBeLessThan(100)
  })

  it.each(librarySongs.map((s) => [s.title, s] as const))('is within 100 ms through %s', (_, s) => {
    expect(worstError(s).worst).toBeLessThan(100)
  })

  it('is in the right place after the phone stops drawing for a while', () => {
    const t = start(song({}, 20))
    t.play()
    clock += COUNT_IN + 41_000
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 10, beat: 2 })
  })
})
