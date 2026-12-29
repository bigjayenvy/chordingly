import { describe, expect, it } from 'vitest'
import { cleanSong, countChords, listed } from '../src/published/protocol'
import { demoSong, librarySongs } from '../src/songs/library'
import { isChanged } from '../src/ui/Publish'
import { searchSongs } from '../src/songs/search'

const good = { ...demoSong, composer: 'Sam' }
const change = (by: object) => cleanSong({ ...good, ...by }, 'pub-1')
const line = (by: object) => change({ sections: [{ name: 'Verse', lines: [{ lyric: 'la', chords: [], ...by }] }] })

describe('a song sent to everyone', () => {
  it.each([demoSong, ...librarySongs])('keeps every line of $title', (song) => {
    expect(cleanSong({ ...song, composer: song.composer }, song.id)).toMatchObject({ sections: song.sections, bpm: song.bpm })
  })
  it('keeps the tempo of a section', () => {
    const sections = [{ name: 'Intro', lines: [{ lyric: 'la', chords: [] }], bpm: 60 }]
    expect(change({ sections })!.sections).toEqual(sections)
  })
  it('gets our id and rights, and loses everything else', () => {
    const clean = change({ id: 'mine', rights: 'private', email: 'sam@example.com', note: 'x' })!
    expect(clean).toMatchObject({ id: 'pub-1', rights: 'original', composer: 'Sam' })
    expect(Object.keys(clean)).not.toContain('email')
    expect(Object.keys(clean)).not.toContain('note')
  })
  it.each([
    ['no title', { title: ' ' }],
    ['nobody who wrote it', { composer: '' }],
    ['no lines', { sections: [] }],
    ['empty sections', { sections: [{ name: 'Verse', lines: [] }] }],
    ['an odd tempo', { bpm: 1e9 }],
    ['an odd tempo for a section', { sections: [{ name: 'Intro', lines: [{ lyric: 'la', chords: [] }], bpm: 0 }] }],
    ['an odd key', { key: '<b>' }],
    ['no capo', { capo: undefined }],
    ['too many lines', { sections: [{ name: 'a', lines: Array(501).fill({ lyric: 'x', chords: [] }) }] }],
  ])('is refused with %s', (_, by) => expect(change(by)).toBeUndefined())
  it('is refused with a broken line', () => {
    expect(line({})).toBeDefined()
    for (const by of [{ lyric: 5 }, { lyric: 'x'.repeat(401) }, { chords: 'G' }, { chords: [{ name: 'G', at: -1 }] }, { chords: [{ name: 'G'.repeat(21), at: 0 }] }, { bars: 0.5 }]) {
      expect(line(by), JSON.stringify(by).slice(0, 60)).toBeUndefined()
    }
  })
  it('loses hidden characters without moving a chord', () => {
    const clean = line({ lyric: 'a\u202eb\u0000c', chords: [{ name: 'G', at: 4 }] })!
    expect(clean.sections[0]!.lines[0]).toEqual({ lyric: 'a b c', chords: [{ name: 'G', at: 4 }] })
  })
  it('counts as changed when anything but the credits is', () => {
    const mine = { ...good, id: 'my-1', rights: 'private' as const, originalArtist: 'My Band' }
    const shown = change({ composer: 'Someone' })!
    expect(isChanged(mine, shown)).toBe(false)
    expect(isChanged({ ...mine, bpm: mine.bpm + 2 }, shown)).toBe(true)
    const [first, ...rest] = structuredClone(mine.sections)
    first!.lines[0]!.chords[0]!.at += 1
    expect(isChanged({ ...mine, sections: [first!, ...rest] }, shown)).toBe(true)
  })
  it('can be found without its words', () => {
    const entry = listed(good)
    expect(JSON.stringify(entry)).not.toMatch(/climbing/)
    expect(entry.chords).toBe(countChords(good))
    expect(searchSongs([entry], 'sam')).toEqual([entry])
  })
})
