import { beforeEach, describe, expect, it } from 'vitest'
import { buildTimeline, lengthInSeconds, usualBars } from '../src/player/timeline'
import { MAX_BPM, MIN_BPM, Transport } from '../src/player/transport'
import { withBars } from '../src/songs/bars'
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
// Four seconds, whatever the tempo.
const COUNT_IN = 4000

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

describe('bars for a line', () => {
  const chords = (n: number) => Array.from({ length: n }, (_, at) => ({ name: 'G', at }))
  const sung = (n: number) => ({ lyric: 'words', chords: chords(n) })
  const only = (n: number) => ({ lyric: '', chords: chords(n) })
  const verse = { name: 'Verse', lines: [sung(2), sung(3), sung(2), sung(2)] }

  it('gives a long row of chords the time of several sung lines', () => {
    const bars = usualBars([{ name: 'Intro', lines: [only(6)] }, verse], 2)
    expect([1, 2, 3, 4, 6, 8, 20].map((n) => bars(only(n)))).toEqual([2, 2, 2, 4, 4, 8, 8])
    expect(bars(sung(6))).toBe(2)
  })

  it('changes nothing when there are no sung lines to compare with', () => {
    expect(usualBars([{ name: 'Intro', lines: [only(8)] }], 4)(only(8))).toBe(4)
  })
})

describe('the fill along a line', () => {
  it('moves evenly with the tempo, and holds while paused', () => {
    const t = start(song()) // Each line lasts 4 seconds.
    t.play()
    clock += COUNT_IN
    expect(t.lineProgress()).toBe(0)
    clock += 1000
    expect(t.lineProgress()).toBeCloseTo(0.25)
    t.pause()
    clock += 9000
    expect(t.lineProgress()).toBeCloseTo(0.25)
  })

  it('starts each line again, early for pickup words, and ends full', () => {
    const t = start(song({ pickupBeats: 1 }))
    t.play()
    clock += COUNT_IN + 3500
    expect(t.lineProgress()).toBe(0)
    clock += 2000
    expect(t.lineProgress()).toBeCloseTo(0.5)
    clock += 60_000
    expect(t.lineProgress()).toBe(1)
  })
})

describe('playing', () => {
  it('counts in, then moves line by line to the end', () => {
    const t = start(song())
    expect(t.snapshot()).toEqual({ status: 'ready', line: 0, beat: 0, count: 0, bpm: 120 })
    t.play()
    const beats = [0, 1000, 2000, 3000].map((ms) => {
      clock = 5000 + ms
      return t.snapshot()
    })
    expect(beats.map((b) => b.count)).toEqual([4, 3, 2, 1])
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

  it.each([[2, 60], [3, 120], [4, 97.3], [6, 240]])('counts 4, 3, 2, 1 a second each, with %i beats in a bar at %f', (beatsPerBar, bpm) => {
    const t = start(song({ beatsPerBar, bpm }))
    t.play()
    const counts = [0, 999, 1001, 2001, 3001, 3999].map((ms) => {
      clock = 5000 + ms
      return t.snapshot().count
    })
    expect(counts).toEqual([4, 4, 3, 2, 1, 1])
    clock = 5001 + COUNT_IN
    expect(t.snapshot()).toMatchObject({ status: 'playing', beat: 0, count: 0 })
  })

  it('counts three beats a bar in 3/4', () => {
    const t = start(song({ beatsPerBar: 3 }))
    t.play()
    clock += COUNT_IN - 1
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
  it('stays within limits', () => {
    for (const [bpm, kept] of [[1, MIN_BPM], [120, 120], [9999, MAX_BPM]] as const) {
      expect(new Transport(buildTimeline(song()), bpm, () => clock).snapshot().bpm).toBe(kept)
    }
  })
})

describe('a line made longer or shorter while playing', () => {
  // Each line has two bars of four beats, and lasts 4 seconds.
  const change = (t: Transport, s: Song, line: number, bars: number) => {
    const next = withBars(s, line, bars)
    t.setTimeline(buildTimeline(next))
    return next
  }

  it('changes that line only, whichever section it is in', () => {
    const bars = (s: Song) => s.sections.flatMap((section) => section.lines.map((line) => line.bars))
    expect(bars(withBars(song(), 1, 3))).toEqual([undefined, 3, undefined, undefined, undefined, undefined])
    expect(bars(withBars(song(), 5, 1))).toEqual([undefined, undefined, undefined, undefined, undefined, 1])
  })

  it('keeps the place in the line, and the next one comes later or sooner', () => {
    const t = start(song())
    t.play()
    clock += COUNT_IN + 5000 // Two beats into line 1.
    const longer = change(t, song(), 1, 3)
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 1, beat: 2 })
    clock += 4999
    expect(t.snapshot().line).toBe(1)
    clock += 1
    expect(t.snapshot()).toMatchObject({ line: 2, beat: 0 })
    // A line that is over already leaves this one alone.
    clock += 1000
    change(t, longer, 0, 8)
    expect(t.snapshot()).toMatchObject({ line: 2, beat: 2 })
  })

  it('goes on to the next line when this one is now over', () => {
    const t = start(song())
    t.play()
    clock += COUNT_IN + 3000 // Into the second bar of line 0.
    change(t, song(), 0, 1)
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 1, beat: 0 })
  })

  it('leaves a count-in and a paused song as they are', () => {
    const t = start(song())
    t.goToLine(2)
    const s = change(t, song(), 1, 5)
    expect(t.snapshot()).toMatchObject({ status: 'paused', line: 2 })
    t.play()
    clock += 1500
    change(t, s, 0, 4)
    expect(t.snapshot()).toMatchObject({ status: 'count-in', line: 2, count: 3 })
    clock += 2500
    expect(t.snapshot()).toMatchObject({ status: 'playing', line: 2, beat: 0 })
    // Paused past the new end, so it starts that line again.
    clock += 3000
    t.pause()
    change(t, s, 2, 1)
    expect(t.snapshot()).toMatchObject({ status: 'paused', line: 2, beat: 0 })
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
    const begin = clock + COUNT_IN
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

it('plays every section at one speed, also in a song from before that', () => {
  const line = { lyric: 'x', chords: [] }
  const old = song({ bpm: 120, barsPerLine: 2, sections: [{ name: 'Intro', lines: [line], bpm: 60 }, { name: 'Verse', lines: [{ ...line, bars: 1 }] }] as Song['sections'] })
  const t = start(old)
  t.play()
  clock += COUNT_IN + 4001
  expect(t.snapshot()).toMatchObject({ line: 1, bpm: 120 })
  // Only its bars make a line longer or shorter: two and one, of two seconds.
  expect(lengthInSeconds(buildTimeline(old), 120)).toBe(6)
})
