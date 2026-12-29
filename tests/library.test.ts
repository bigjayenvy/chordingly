import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildTimeline, lengthInSeconds } from '../src/player/timeline'
import { demoSong, librarySongs } from '../src/songs/library'

const all = [...librarySongs, demoSong]

it('includes every file in songs/', () => {
  const files = readdirSync('songs').filter((f) => f.endsWith('.cho')).map((f) => f.replace('.cho', ''))
  expect(all.map((s) => s.id).sort()).toEqual(files.sort())
})

it('only ships songs we may share', () => {
  expect(new Set(librarySongs.map((s) => s.rights))).toEqual(new Set(['public-domain']))
  // Each one has its reason written down.
  const reasons = readFileSync('songs/README.md', 'utf8')
  for (const { title } of librarySongs) expect(reasons).toContain(`| ${title} |`)
  expect(demoSong.rights).toBe('original')
})

it.each([
  ['Amazing Grace', 80, 3, 4, 1, [4, 4, 4]],
  ['Auld Lang Syne', 88, 4, 2, 1, [4, 4, 4]],
  ['Red River Valley', 120, 4, 4, 2, [4, 4]],
  ['Tiny Sun', 92, 4, 4, 0, [4, 4]],
])('reads the timing and lines of %s', (title, bpm, beatsPerBar, barsPerLine, pickupBeats, lines) => {
  const song = all.find((s) => s.title === title)!
  expect(song).toMatchObject({ key: 'G', capo: 0, bpm, beatsPerBar, barsPerLine, pickupBeats })
  expect(song.sections.map((s) => s.lines.length)).toEqual(lines)
})

it.each(librarySongs.map((s) => [s.title, s] as const))('%s has a sensible length, in order of title', (title, song) => {
  const seconds = lengthInSeconds(buildTimeline(song), song.bpm)
  expect(seconds).toBeGreaterThan(25)
  expect(seconds).toBeLessThan(180)
  expect(librarySongs.map((s) => s.title)).toContain(title)
  expect([...librarySongs].sort((a, b) => a.title.localeCompare(b.title))).toEqual(librarySongs)
})

it.each(all.map((s) => [s.title, s] as const))('%s keeps every chord and word', (_, song) => {
  const lines = song.sections.flatMap((s) => s.lines)
  const rebuilt = lines.map(({ lyric, chords }) =>
    chords.reduceRight((text, c) => `${text.slice(0, c.at)}[${c.name}]${text.slice(c.at)}`, lyric),
  )
  const source = readFileSync(`songs/${song.id}.cho`, 'utf8').split('\n')
  expect(rebuilt).toEqual(source.filter((l) => l && !l.startsWith('{')))
})
