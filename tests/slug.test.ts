import { expect, it } from 'vitest'
import { songTitle } from '../src/songs/about'
import { demoSong, librarySongs } from '../src/songs/library'
import { INCLUDED, isPublicSlug, ownSlugs, SLUG, songSlug } from '../src/songs/slug'
import type { Song } from '../src/songs/types'

const own = (id: string, title: string, addedAt?: number) => ({ ...demoSong, id, title, originalArtist: 'Imago', addedAt }) as Song

it('names a song by its title and artist', () => {
  expect(songSlug({ title: 'Ewan', originalArtist: 'Imago' }, 'pub')).toBe('chords-lyrics-ewan-by-imago-pub')
  expect(songSlug({ title: "She'll Be Coming 'Round", originalArtist: 'Traditional, United States' }, 'per')).toBe('chords-lyrics-shell-be-coming-round-by-traditional-united-states-per')
  expect(songSlug({ title: 'Mañana é tarde!', composer: 'Ñoño' }, 'pub')).toBe('chords-lyrics-manana-e-tarde-by-nono-pub')
  expect(songSlug({ title: '???' }, 'per')).toBe('chords-lyrics-song-per')
  expect(songSlug({ title: '上を向いて', originalArtist: '坂本 九' }, 'pub')).toMatch(SLUG)
  expect(songSlug({ title: 'word '.repeat(40), originalArtist: 'x'.repeat(100) }, 'pub')).toMatch(SLUG)
})

it('adds the date and time to the millisecond when a name is taken', () => {
  const time = Date.parse('2026-12-31T10:05:07.089Z')
  expect(songSlug({ title: 'Ewan', originalArtist: 'Imago' }, 'per', time)).toBe('chords-lyrics-ewan-by-imago-20261231100507089-per')
  const slugs = ownSlugs([own('my-3', 'Ewan', time), own('my-1', 'Ewan'), own('my-2', 'Other')])
  expect(Object.fromEntries(slugs)).toEqual({
    'my-1': 'chords-lyrics-ewan-by-imago-per',
    'my-2': 'chords-lyrics-other-by-imago-per',
    'my-3': 'chords-lyrics-ewan-by-imago-20261231100507089-per',
  })
  // Without a date it waits for one.
  expect(ownSlugs([own('my-1', 'Ewan'), own('my-2', 'Ewan')]).has('my-2')).toBe(false)
})

it('knows the songs that come with the app, and only public names', () => {
  expect(INCLUDED).toEqual([...librarySongs, demoSong].map(({ title, originalArtist, composer }) => (originalArtist ? { title, originalArtist } : { title, composer })))
  expect(new Set(INCLUDED.map((song) => songSlug(song, 'pub'))).size).toBe(INCLUDED.length)
  expect(['chords-lyrics-ewan-pub', 'chords-lyrics-ewan-per', '../x-pub'].map(isPublicSlug)).toEqual([true, false, false])
  expect(songTitle({ title: 'Ewan', originalArtist: 'Imago' })).toBe('Ewan chords and lyrics by Imago | Chordingly')
})
