import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DRAFT, readDraft } from '../src/songs/draft'
import { composerFrom, guessBarsPerLine, lookUp, lookupKey, sameSong, tempoFrom } from '../src/songs/lookup'
import { withFound } from '../src/ui/useLookup'

describe('reading the answers', () => {
  it('treats spellings of a name as one song, and needs both names', () => {
    expect(lookupKey('Déjà Vu', 'The Sparks')).toBe(lookupKey('deja vu!', 'sparks'))
    expect(lookupKey('Tiny Sun', ' ')).toBe('')
  })
  it('keeps only the same title, with live recordings last', () => {
    const list = [
      { id: 'a', title: 'Tiny Sun', disambiguation: 'live, 1999' },
      { id: 'b', title: 'Tiny Sun (remix)' },
      { id: 'c', title: 'tiny sun' },
    ]
    expect(sameSong(list, 'Tiny Sun').map((r) => r.id)).toEqual(['c', 'a'])
  })
  it('names everyone who wrote it once', () => {
    const by = (type: string, name: string) => ({ type, artist: { name } })
    const relations = [by('composer', 'Sam'), by('lyricist', 'Sam'), by('lyricist', 'Kit'), by('publisher', 'Co')]
    expect(composerFrom({ relations: [{ work: { relations } }] })).toBe('Sam, Kit')
    expect(composerFrom({})).toBeUndefined()
  })
  it('settles double and half tempos', () => {
    expect(tempoFrom([184.57, 96.98, 92.1])).toBe(92)
    expect(tempoFrom([172.3])).toBe(86)
    expect(tempoFrom([87, 174.4, 118, 125, 131])).toBe(87)
    expect(tempoFrom([0, NaN])).toBeUndefined()
  })
  it('guesses bars per line only when the length makes sense', () => {
    expect(guessBarsPerLine(260, 86, 4, 40)).toBe(2)
    expect(guessBarsPerLine(180, 92, 4, 16)).toBe(4)
    expect(guessBarsPerLine(300, 120, 4, 4)).toBeUndefined()
    expect(guessBarsPerLine(300, 120, 4, 0)).toBeUndefined()
  })
})

describe('filling in a draft', () => {
  const draft = readDraft({ ...EMPTY_DRAFT, text: 'My Song\n\n[Verse]\nG   D\none two\nG   C\nthree four' })
  const found = { composer: 'Sam', bpm: 90, seconds: 24 }
  it('fills what is empty', () => {
    const filled = withFound(draft, 'k', found)
    expect(filled).toMatchObject({ bpm: 90, details: { composer: 'Sam', barsPerLine: 4 } })
  })
  it('never replaces what the player chose', () => {
    const own = { ...draft, bpm: 70, barsKnown: true, details: { ...draft.details, composer: 'Me', barsPerLine: 3 } }
    expect(withFound(own, 'k', found)).toMatchObject({ bpm: 70, details: { composer: 'Me', barsPerLine: 3 } })
  })
  it('replaces its own answer when the artist is corrected', () => {
    const second = withFound(withFound(draft, 'k', found), 'k2', { composer: 'Kit' })
    expect(second.details.composer).toBe('Kit')
    expect(second.bpm).toBeUndefined()
  })
})

it('says when the composer is missing only because the database was busy', () => {
  const draft = readDraft({ ...EMPTY_DRAFT, text: '[Verse]\nG   D\none two' })
  expect(withFound(draft, 'k', { bpm: 90, busy: true }).found).toMatchObject({ bpm: 90, busy: true })
})

describe('asking', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it('tries again when busy, and sends only the title and artist', async () => {
    vi.useFakeTimers()
    const asked: string[] = []
    const json = (body: unknown) => new Response(JSON.stringify(body))
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(decodeURIComponent(url))
      if (asked.length === 1) return new Response('', { status: 503 })
      if (url.includes('acousticbrainz')) return json({ a: { 0: { rhythm: { bpm: 180 } } }, mbid_mapping: {} })
      if (url.includes('/recording/a')) {
        return json({ relations: [{ work: { relations: [{ type: 'writer', artist: { name: 'Sam' } }] } }] })
      }
      return json({ recordings: [{ id: 'a', title: 'Tiny Sun', length: 200_000 }] })
    })
    const result = lookUp('Tiny "Sun', 'The Sparks', new AbortController().signal)
    await vi.runAllTimersAsync()
    // The stray quote mark is taken out, so the search still works.
    expect(await result).toEqual({ composer: 'Sam', bpm: 90, seconds: 200 })
    expect(asked[1]).toContain('artist:"Sparks"')
    expect(asked).toHaveLength(4)
  })
})
