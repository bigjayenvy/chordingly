import { describe, expect, it } from 'vitest'
import { parseChordPro, sectionHeading } from '../src/songs/chordpro'

const parse = (text: string) => parseChordPro(text).song
const line = (text: string) => parse(text).sections[0]?.lines[0]

describe('song details', () => {
  it('reads every field', () => {
    const song = parse(
      [
        '{title: My Song}',
        '{composer: Sam}',
        '{x_original_artist: The Goats}',
        '{x_rights: original}',
        '{key: Am}',
        '{capo: 2}',
        '{time: 6/8}',
        '{tempo: 92.5}',
        '{x_bars_per_line: 2}',
        '{x_pickup_beats: 1}',
      ].join('\n'),
    )
    expect(song).toEqual({
      title: 'My Song',
      composer: 'Sam',
      originalArtist: 'The Goats',
      rights: 'original',
      key: 'Am',
      capo: 2,
      beatsPerBar: 6,
      bpm: 92.5,
      barsPerLine: 2,
      pickupBeats: 1,
      sections: [],
    })
  })

  it('reads short names, any letter case, {meta} and a colon in the value', () => {
    expect(parse('{T: Home: Again}').title).toBe('Home: Again')
    expect(parse('{meta: composer Sam Rivera}').composer).toBe('Sam Rivera')
  })

  it('uses {artist} only when there is no original artist', () => {
    expect(parse('{artist: Cover Band}').originalArtist).toBe('Cover Band')
    expect(parse('{x_original_artist: First}\n{artist: Cover Band}').originalArtist).toBe('First')
  })

  it('ignores values that make no sense', () => {
    const song = parse('{tempo: 0}\n{capo: -1}\n{time: fast}\n{x_bars_per_line: 0}\n{x_rights: mine}')
    expect(song).toMatchObject({ capo: 0, beatsPerBar: 4, barsPerLine: 4 })
    expect(song.bpm).toBeUndefined()
    expect(song.rights).toBeUndefined()
  })
})

describe('lines', () => {
  it('places chords by their position in the lyric', () => {
    expect(line('A[G]mazing grace, how [C]sweet')).toEqual({
      lyric: 'Amazing grace, how sweet',
      chords: [
        { name: 'G', at: 1 },
        { name: 'C', at: 19 },
      ],
    })
  })

  it('keeps chords after the last word and chords with no words', () => {
    expect(line('home [G]  [C]')).toEqual({
      lyric: 'home   ',
      chords: [
        { name: 'G', at: 5 },
        { name: 'C', at: 7 },
      ],
    })
    expect(line('[G][C]')!.chords.map((c) => c.name)).toEqual(['G', 'C'])
  })

  it('trims spaces around the words without moving chords', () => {
    expect(line('  to [D]day  ')).toEqual({ lyric: 'to day', chords: [{ name: 'D', at: 3 }] })
  })

  it('leaves out player notes, empty brackets and # comments', () => {
    expect(line('# a comment\n[*softly]Hello[] [G]you')).toEqual({
      lyric: 'Hello you',
      chords: [{ name: 'G', at: 6 }],
    })
  })

  it('keeps an unclosed bracket and HTML as plain text', () => {
    expect(line('Hey [G you')).toEqual({ lyric: 'Hey [G you', chords: [] })
    expect(line('<b>[G]Hi</b>')!.lyric).toBe('<b>Hi</b>')
  })

  it('reads Windows line endings', () => {
    expect(parse('\uFEFF{title: A}\r\n[G]One\r\n[C]Two').sections[0]!.lines).toHaveLength(2)
  })
})

describe('sections', () => {
  const names = (text: string) => parse(text).sections.map((s) => s.name)

  it('reads names from every way of writing them', () => {
    expect(names('{start_of_verse: Verse 1}\na\n{end_of_verse}')).toEqual(['Verse 1'])
    expect(names('{sov: label="Verse 2"}\na\n{eov}')).toEqual(['Verse 2'])
    expect(names('{soc}\na\n{eoc}\n{start_of_bridge}\nb')).toEqual(['Chorus', 'Bridge'])
    expect(names('[Verse 1]\na\nChorus:\nb\n{c: Verse 2}\nc')).toEqual(['Verse 1', 'Chorus', 'Verse 2'])
  })

  it('does not mistake chords or lyrics for a section', () => {
    expect(sectionHeading('[Am]')).toBeUndefined()
    expect(sectionHeading('She said:')).toBeUndefined()
    expect(sectionHeading('Bridge over the river')).toBeUndefined()
  })

  it('writes out a repeated chorus', () => {
    const { sections } = parse('{soc}\n[G]La\n{eoc}\n{sov}\nb\n{eov}\n{chorus}')
    expect(sections.map((s) => s.name)).toEqual(['Chorus', 'Verse', 'Chorus'])
    expect(sections[2]!.lines).toEqual(sections[0]!.lines)
    expect(sections[2]!.lines).not.toBe(sections[0]!.lines)
  })

  it('keeps lines that have no section and drops empty sections', () => {
    expect(names('[G]Hello')).toEqual(['Song'])
    expect(names('{sov}\n{eov}\n{chorus}')).toEqual([])
  })

  it('stops at a second song', () => {
    expect(names('{title: One}\n[Verse]\na\n{new_song}\n{title: Two}\n[Chorus]\nb')).toEqual(['Verse'])
  })
})

describe('tabs', () => {
  it('skips tab blocks and says so', () => {
    const { song, skippedTabs } = parseChordPro('{sot}\ne|--0--|\n{eot}\n[G]Hello')
    expect(skippedTabs).toBe(true)
    expect(song.sections[0]!.lines).toHaveLength(1)
  })

  it('skips loose tab staves', () => {
    const { song, skippedTabs } = parseChordPro('e|---0---3---|\nB|-----1-----|\n[G]Hello')
    expect(skippedTabs).toBe(true)
    expect(song.sections[0]!.lines).toHaveLength(1)
  })

  it('does not take lyrics with dashes for tabs', () => {
    expect(parseChordPro('A gude-[D]willie waught -- oh').skippedTabs).toBe(false)
  })
})

it('reads a tempo under a heading as that section\'s own', () => {
  const { song } = parseChordPro('{title: A}\n{tempo: 100}\n[Intro]\n{tempo: 70}\n[G]Oh\n[Verse]\n[G]Go on\n{tempo: 50}')
  expect(song.bpm).toBe(100)
  expect(song.sections.map((s) => s.bpm)).toEqual([70, undefined])
})
