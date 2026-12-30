import { expect, it } from 'vitest'
import { demoSong, librarySongs } from '../src/songs/library'
import { chordNamesOf, searchSongs, webSearchUrl } from '../src/songs/search'

const songs = [...librarySongs, demoSong]
const titles = (query: string, list = songs) => searchSongs(list, query).map((s) => s.title)

it('finds songs by part of the title, in any case and word order', () => {
  expect(titles('amaz')).toEqual(['Amazing Grace'])
  expect(titles('  VALLEY red ')).toEqual(['Red River Valley'])
})

it('finds songs by who wrote or played them', () => {
  expect(titles('burns')).toEqual(['Auld Lang Syne'])
  expect(titles('newton grace')).toEqual(['Amazing Grace'])
})

it('ignores accents, apostrophes and punctuation', () => {
  const own = [{ ...demoSong, title: "Don't Go, Señora" }]
  for (const query of ['dont go', 'don’t', 'go senora', 'SEÑORA']) expect(titles(query, own)).toHaveLength(1)
})

it('finds a title of one or two letters first, and nothing in the middle of words', () => {
  const oo = { ...demoSong, title: 'Oo', composer: 'Sam' }
  const u = { ...demoSong, title: 'U', composer: 'Kit' }
  const list = [...songs, oo, u]
  expect(titles('o', list)).toEqual(['Oh My Darling, Clementine', 'Oh! Susanna', 'Oo', 'Home on the Range'])
  expect(titles('oo', list)[0]).toBe('Oo')
  expect(titles('u', list)[0]).toBe('U')
  expect(titles('u', songs).every((title) => !title.includes('Susanna'))).toBe(true)
})

it('puts titles before credits', () => {
  const byGrace = { ...demoSong, title: 'Another', composer: 'Grace Lee' }
  expect(titles('grace', [byGrace, ...songs])).toEqual(['Amazing Grace', 'Another'])
})

it('finds nothing for an empty or unknown search', () => {
  expect(titles('  ')).toEqual([])
  expect(titles('?!')).toEqual([])
  expect(titles('Goat on the Ferry')).toEqual([])
})

it('does not search lyrics', () => {
  expect(titles('wretch')).toEqual([])
})

it('builds a safe web address', () => {
  expect(webSearchUrl(' You & Me? ')).toBe('https://www.google.com/search?q=You+%26+Me%3F+chords')
})

it('finds songs by their chords, after titles and names', () => {
  const known = songs.map((s) => ({ ...s, chordNames: chordNamesOf(s) }))
  expect(searchSongs(known, 'g, c d').map((s) => s.title)).toContain('Amazing Grace')
  expect(searchSongs(known, 'G F#m7b5')).toEqual([])
})
