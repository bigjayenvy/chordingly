import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DRAFT, readDraft } from '../src/songs/draft'
import { closest, composerFrom, entryFrom, guessBarsPerLine, lookUp, lookupKey, measuredTempo, sameSong, tempoFrom, timeFrom } from '../src/songs/lookup'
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
      { id: 'c', title: 'tiny sun', releases: [{}] },
      { id: 'd', title: 'Tiny Sun', releases: [{}, {}] },
    ]
    // The one on the most albums comes first.
    expect(sameSong(list, 'Tiny Sun').map((r) => r.id)).toEqual(['d', 'c', 'a'])
  })
  it('forgives a slip in a name, but not another name', () => {
    const names = (name: string) => [name]
    expect(closest('Greenday', ['Green Day UK', 'Green Day'], names)).toBe('Green Day')
    expect(closest('Erasreheads', ['Eraserhead', 'Eraserheads'], names)).toBe('Eraserheads')
    expect(closest('ACDC', ['ABBC', 'ACD'], names)).toBeUndefined()
    expect(closest('Queen', ['Queens of the Stone Age'], names)).toBeUndefined()
    expect(closest('Queen', [], names)).toBeUndefined()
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
  it('is sure of a tempo only when most of several measurements agree', () => {
    expect(measuredTempo([129])).toEqual({ bpm: 129, agree: 1, of: 1, sure: false })
    expect(measuredTempo([120, 60.1, 119.8, 97])).toEqual({ bpm: 120, agree: 3, of: 4, sure: true })
    expect(measuredTempo([120, 120, 120, 97, 80, 88, 105])).toMatchObject({ agree: 3, sure: false })
    expect(measuredTempo([])).toBeUndefined()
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
    const own = { ...draft, bpm: 70, barsKnown: true, details: { ...draft.details, barsPerLine: 3 } }
    expect(withFound(own, 'k', found)).toMatchObject({ bpm: 70, details: { barsPerLine: 3 } })
  })
  it('puts a wrong composer and artist right, and remembers what was typed', () => {
    const own = { ...draft, details: { ...draft.details, title: 'A', originalArtist: 'Greenday', composer: 'Billy Joel' } }
    const right = withFound(own, 'k', { artist: 'Green Day', composer: 'Sam, Kit' })
    expect(right).toMatchObject({ details: { originalArtist: 'Green Day', composer: 'Sam, Kit' }, typed: { originalArtist: 'Greenday', composer: 'Billy Joel' }, lookedUp: 'a greenday' })
    // Someone who is among them was right.
    const some = { ...own, details: { ...own.details, originalArtist: 'green day', composer: 'kit' } }
    expect(withFound(some, 'k', { artist: 'Green Day', composer: 'Sam, Kit' })).toMatchObject({ details: { originalArtist: 'Green Day', composer: 'kit' }, typed: undefined })
    // Not knowing is no reason to change anything.
    expect(withFound(own, 'k', {})).toMatchObject({ details: own.details, typed: undefined })
    expect(withFound(own, 'k', { busy: true }).lookedUp).toBeUndefined()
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

describe('time signature', () => {
  const entry = (time_sig: string, artist = 'The Embers', tempo = '96') => ({
    title: 'Tiny Sun', tempo, time_sig, artist: { name: artist },
  })
  it('reads only times we can count in', () => {
    expect(['3/4', '6/8', '2/2', '1/4', '', undefined].map((t) => timeFrom(t)?.beats)).toEqual([3, 6, ...Array(4)])
  })
  it('takes the right artist, and copes with no result', () => {
    const search = [entry('4/4', 'Someone Else', '200'), entry('3/4')]
    expect(entryFrom({ search }, 'Tiny Sun', 'Embers')).toEqual({ time: { beats: 3, name: '3/4' }, bpm: 96 })
    expect(entryFrom({ search: { error: 'no result' } }, 'Tiny Sun', 'Embers')).toEqual({})
    expect(entryFrom({ search }, 'Other', 'Embers')).toEqual({})
  })
  it('fills the draft unless the time was chosen', () => {
    const draft = readDraft({ ...EMPTY_DRAFT, text: '[Verse]\nG   D\none two' })
    const time = { beats: 3, name: '3/4' }
    expect(withFound(draft, 'k', { time }).details.beatsPerBar).toBe(3)
    expect(withFound({ ...draft, timeKnown: true }, 'k', { time }).details.beatsPerBar).toBe(4)
    expect(withFound(withFound(draft, 'k', { time }), 'k2', {}).details.beatsPerBar).toBe(4)
  })
  it('still answers when MusicBrainz is down, without a tempo in 6/8', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      return url.includes('getsong') ? new Response(JSON.stringify({ search: [entry('6/8')] })) : new Response('', { status: 404 })
    })
    const signal = new AbortController().signal
    expect(await lookUp('Tiny Sun', 'The Embers', signal, 'test-key')).toMatchObject({ time: { beats: 6 }, bpm: undefined, busy: true })
    asked.length = 0
    await expect(lookUp('Tiny Sun', 'The Embers', signal, '')).rejects.toThrow()
    expect(asked.join()).not.toContain('getsong')
    vi.unstubAllGlobals()
  })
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
      return json({ recordings: [{ id: 'q', title: 'Tiny Sun', 'artist-credit': [{ name: 'Sparks Latifah' }] }, { id: 'a', title: 'Tiny Sun', length: 200_000, 'artist-credit': [{ name: 'Sparks' }] }] })
    })
    const result = lookUp('Tiny "Sun', 'The Sparks', new AbortController().signal, '')
    await vi.runAllTimersAsync()
    // The stray quote mark is taken out, so the search still works.
    expect(await result).toEqual({ artist: 'Sparks', composer: 'Sam', bpm: 90, seconds: 200 })
    expect(asked[1]).toContain('artist:"Sparks"')
    expect(asked).toHaveLength(4)
  })

  it('asks who is meant when a name is not spelled as the band does', async () => {
    vi.useFakeTimers()
    const asked: string[] = []
    const json = (body: unknown) => new Response(JSON.stringify(body))
    vi.stubGlobal('fetch', async (url: string) => {
      const query = new URL(url).searchParams.get('query') ?? url
      asked.push(query)
      if (url.includes('acousticbrainz')) return json({})
      if (url.includes('/recording/a')) return json({ relations: [{ work: { relations: [{ type: 'writer', artist: { name: 'Sam' } }] } }] })
      if (url.includes('/artist?')) return json({ artists: [{ id: 'other', name: 'Embers Cover Band' }, { id: 'band', name: 'Em Bers', aliases: [{ name: 'Embers' }] }] })
      return json({ recordings: query.startsWith('arid:band') ? [{ id: 'z', title: 'Tiny Son of a Gun' }, { id: 'a', title: 'Tiny Sun', length: 200_000 }] : [] })
    })
    const result = lookUp('Tinny Sun!', 'embers', new AbortController().signal, '')
    await vi.runAllTimersAsync()
    expect(await result).toMatchObject({ composer: 'Sam', seconds: 200, as: 'Tiny Sun by Em Bers' })
    expect(asked[2]).toBe('arid:band AND recording:(Tinny~ Sun~)')
  })
})

it('keeps asking a database that is busy for a while', async () => {
  vi.useFakeTimers()
  let asked = 0
  vi.stubGlobal('fetch', async () => (++asked < 9 ? new Response('', { status: 503 }) : Response.json({ recordings: [], artists: [] })))
  try {
    const answer = lookUp('Mine', 'The Embers', new AbortController().signal, '')
    await vi.runAllTimersAsync()
    expect(await answer).toMatchObject({})
    expect(asked).toBeGreaterThanOrEqual(9)
  } finally {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
