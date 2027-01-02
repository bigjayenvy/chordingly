import { expect, it } from 'vitest'
import { draftOf, EMPTY_DRAFT, readDraft, toSong } from '../src/songs/draft'
import { cleanSong } from '../src/published/protocol'
import { ALL_TUNINGS, readTuning, tuningName, tuningNotes } from '../src/songs/tuning'

it('reads how people write a tuning', () => {
  for (const [said, is] of [
    ['Standard', 'standard'], ['E A D G B E', 'standard'], ['EADGBe', 'standard'],
    ['Half step down', 'half-down'], ['1/2 step down', 'half-down'], ['Down ½ step', 'half-down'], ['Eb Ab Db Gb Bb Eb', 'half-down'], ['D# G# C# F# A# D#', 'half-down'], ['Eb', 'half-down'],
    ['Whole-step down', 'whole-down'], ['half-step up', 'half-up'], ['Drop D', 'drop-d'], ['drop d tuning', 'drop-d'], ['DADGBE', 'drop-d'], ['DADGAD', 'dadgad'], ['Open G (D G D G B D)', 'open-g'],
    ['my own', undefined], ['E A D G B ECapo:', undefined], ['', undefined],
  ] as const) expect(readTuning(said), said).toBe(is)
  // Each is found by its own name and its own strings.
  for (const tuning of ALL_TUNINGS) expect([readTuning(tuningName(tuning)), readTuning(tuningNotes(tuning))]).toEqual([tuning, tuning])
})

it('keeps the tuning with the song, also when it is published', () => {
  const read = (text: string) => toSong(readDraft({ ...EMPTY_DRAFT, text }), 90, 'my-1')
  for (const text of ['Title: One\nComposer: Us\nTuning: Drop D\n\nG\nLa la', '{title: One}\n{composer: Us}\n{tuning: drop d}\n[G]La la']) {
    const song = read(text)
    expect(song.tuning).toBe('drop-d')
    expect(song.sections.flatMap(({ lines }) => lines)).toHaveLength(1)
    expect(toSong(draftOf(song, 90), 90, 'my-1').tuning).toBe('drop-d')
    expect(cleanSong(song, 'pub-1')!.tuning).toBe('drop-d')
  }
  expect('tuning' in read('Title: One\nTuning: standard\n\nG\nLa la')).toBe(false)
  expect(cleanSong({ ...read('{title: One}\n{composer: Us}\n[G]La'), tuning: 'toString' }, 'pub-1')).not.toHaveProperty('tuning')
})
