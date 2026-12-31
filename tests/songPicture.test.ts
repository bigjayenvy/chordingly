import { expect, it } from 'vitest'
import { alike } from '../src/songs/bars'
import { artworkOf, isPicture, markOf } from '../src/songs/picture'
import { cleanLink } from '../src/songs/listen'

it('takes only a JPEG that is small enough', () => {
  expect(isPicture('/9j/4AAQSkZJRg==')).toBe(true)
  for (const bad of ['iVBORw0KGgo=', 'data:image/jpeg;base64,/9j/4AAQ', '/9j/<svg>', '', 5, undefined, `/9j/${'A'.repeat(200_000)}`]) expect(isPicture(bad), String(bad).slice(0, 20)).toBe(false)
  expect(markOf('/9j/a')).toMatch(/^[0-9a-f]{8}$/)
  expect(markOf('/9j/a')).not.toBe(markOf('/9j/b'))
})

it('finds sections with the same chords on the same lines', () => {
  const line = (lyric: string, ...names: string[]) => ({ lyric, chords: names.map((name, at) => ({ name, at })) })
  const sections = [
    { name: 'Verse 1', lines: [line('a', 'G', 'D'), line('b', 'C')] },
    { name: 'Chorus', lines: [line('c', 'C')] },
    { name: 'Verse 2', lines: [line('other words', 'G', 'D'), line('d', 'C')] },
    { name: 'Verse 3', lines: [line('e', 'G', 'D')] },
    { name: 'Spoken', lines: [line('f')] },
    { name: 'Spoken 2', lines: [line('g')] },
    { name: 'Empty', lines: [] },
  ]
  expect(sections.map((_, i) => alike(sections, i))).toEqual([[2], [], [0], [], [], [], []])
})

it('knows TikTok and X, also by its old name', () => {
  expect(cleanLink('tiktok', 'https://www.tiktok.com/@us?lang=en')).toBe('https://www.tiktok.com/@us')
  expect(cleanLink('x', 'https://twitter.com/us?s=20')).toBe('https://twitter.com/us')
  expect(cleanLink('x', 'https://netflix.com/us')).toBeUndefined()
})

it('spreads the artwork evenly, also over songs by one artist', () => {
  const counts = new Map<string, number>()
  for (let i = 0; i < 2500; i++) {
    const { ground, drawing } = artworkOf(`Song number ${i}`, 'The Lanterns')
    counts.set(`${ground} ${drawing}`, (counts.get(`${ground} ${drawing}`) ?? 0) + 1)
  }
  expect(counts.size).toBe(25)
  // Each would get 100 of them.
  expect(Math.min(...counts.values())).toBeGreaterThan(65)
  expect(Math.max(...counts.values())).toBeLessThan(135)
  expect(artworkOf(' Paper Boats', 'the lanterns')).toEqual(artworkOf('paper boats', 'The Lanterns'))
})
