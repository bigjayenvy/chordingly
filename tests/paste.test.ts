import { describe, expect, it } from 'vitest'
import { guessKey } from '../src/chords/guessKey'
import { addTap, tappedBpm } from '../src/player/tapTempo'
import { changeKind, isClear, moveChord, readPasted, toSections, withoutChordWords } from '../src/songs/paste'
import { draftOf, toSong } from '../src/songs/draft'
import { demoSong, librarySongs } from '../src/songs/library'
import tinySun from '../songs/tiny-sun.cho?raw'

const kinds = (text: string) => readPasted(text).rows.map((r) => r.kind[0]).join('')
const sections = (text: string) => toSections(readPasted(text).rows)
/** "[G]Sparks are", so a wrong position is easy to see. */
const inline = (text: string) =>
  sections(text).flatMap((s) =>
    s.lines.map(({ lyric, chords }) =>
      chords.reduceRight((out, c) => out.padEnd(c.at).slice(0, c.at) + `[${c.name}]` + out.slice(c.at), lyric),
    ),
  )

const SHEET = `[Verse 1]
G          GM7      D
Sparks are climbing to the sky
Em           C
Every coal a tiny sun

Chorus:
C            G
Sing it low, sing it high
`

describe('chords over lyrics', () => {
  it('reads sections, and chords on the right letters', () => {
    expect(sections(SHEET).map((s) => s.name)).toEqual(['Verse 1', 'Chorus'])
    expect(inline(SHEET)).toEqual([
      '[G]Sparks are [GM7]climbing [D]to the sky',
      '[Em]Every coal a [C]tiny sun',
      '[C]Sing it low, [G]sing it high',
    ])
  })

  it('tells chord lines from lyrics that start with A or Am', () => {
    for (const line of ['A', 'Am', 'A  D  A', 'Am G/B C', '| G  D | Em  C |', 'G D x2', '[G]  [D]', 'N.C.  G', 'C G Dmm', 'C(add9)  G'])
      expect([line, kinds(line)]).toEqual([line, 'c'])
    for (const line of ['Am I the one', 'A long time ago', 'Am I', 'Go', 'Do', 'A fire', 'Bad Dad', 'Go Go Go', 'I am', 'Be'])
      expect([line, kinds(line)]).toEqual([line, 'l'])
  })

  describe('text with marks for bold and italic', () => {
    const MARKED = '**[Chorus]**\n***E G#m7***\nLanterns drifting over the quiet water\n***C#m7 Bsus4 A***\nNobody hurries tonight'
    it('puts the chords over the words, shared between them', () => {
      expect(sections(MARKED)[0]!.name).toBe('Chorus')
      expect(inline(MARKED)).toEqual([
        '[E]Lanterns drifting [G#m7]over the quiet water',
        '[C#m7]Nobody [Bsus4]hurries [A]tonight',
      ])
    })
    it('does the same with a blank line between every two lines', () => {
      expect(inline(MARKED.replaceAll('\n', '\n\n'))).toEqual(inline(MARKED))
    })
    it.each(['*G*      *D*', '__G      D__', '**G      D', 'G      D**'])('keeps the columns of %s', (chords) =>
      expect(inline(`${chords}\nSparks are`)).toEqual(['[G]Sparks [D]are']),
    )
    it('leaves words and plain sheets alone', () => {
      expect(inline('G D\nSparks are climbing to the sky')).toEqual(['[G]Sp[D]arks are climbing to the sky'])
      expect(inline('G\nSparks* are 2 * 3 snake_case_word')).toEqual(['[G]Sparks* are 2 * 3 snake_case_word'])
      expect(inline('G\n*Sparks* are')).toEqual(['[G]Sparks are'])
      expect(kinds('## Chorus\nG\nSparks')).toBe('scl')
    })
    it('repairs a song that was saved wrongly, and leaves others as they are', () => {
      const words = (lyric: string) => ({ lyric, chords: [] })
      const wrong = [
        { name: 'Intro', lines: [words('***E A***')] },
        { name: 'Chorus', lines: [words('***E G#m7***'), words('Lanterns drifting over the quiet water'), words('Nobody hurries')] },
      ]
      const [intro, chorus] = withoutChordWords(wrong)
      expect(intro!.lines).toEqual([{ lyric: '', chords: [{ name: 'E', at: 0 }, { name: 'A', at: 2 }] }])
      expect(chorus!.lines).toEqual([
        { lyric: 'Lanterns drifting over the quiet water', chords: [{ name: 'E', at: 0 }, { name: 'G#m7', at: 18 }] },
        words('Nobody hurries'),
      ])
      expect(withoutChordWords(chorus ? [intro!, chorus] : [])).toEqual([intro, chorus])
      expect(withoutChordWords(demoSong.sections)).toBe(demoSong.sections)
    })
  })

  it('keeps an unclear chord and marks it', () => {
    const { chords } = readPasted('C     G   Dmm\nSing it low').rows[0]!
    expect(chords.map((c) => [c.name, isClear(c.name)])).toEqual([['C', true], ['G', true], ['Dmm', false]])
  })

  it('keeps positions through tabs, odd spaces and a shared indent', () => {
    expect(inline('G\tD\nSparks  are here')).toEqual(['[G]Sparks  [D]are here'])
    expect(inline('G\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0D\nSparks are')).toEqual(['[G]Sparks [D]are'])
    expect(inline('    G      D\n    Sparks are')).toEqual(['[G]Sparks [D]are'])
    expect(inline('G      D\r\nSparks are\r\n')).toEqual(['[G]Sparks [D]are'])
  })

  it('reads headings in the ways people type them', () => {
    for (const heading of ['[Verse 1]', 'Chorus:', '[Intro]', 'CHORUS', '(Bridge)', 'Verse 2', '[Chorus x2]', '[Riff]'])
      expect([heading, kinds(heading)]).toEqual([heading, 's'])
    expect(kinds('Intro: G D Em C')).toBe('sc')
    expect(kinds('[Intro] G D')).toBe('sc')
  })

  it('repeats the chorus when only its name is there', () => {
    const song = sections(`${SHEET}\n[Verse 2]\nG\nMore\n\n[Chorus]\n`)
    expect(song.map((s) => s.name)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus'])
    expect(song[3]!.lines).toEqual(song[1]!.lines)
  })

  it('does not sing words to chords from before a blank line', () => {
    expect(inline('G D\n\nSparks are')).toEqual(['[G]  [D]', 'Sparks are'])
    // Unless every line is followed by a blank one.
    expect(inline('G\n\nSparks are\n\nD\n\nclimbing')).toEqual(['[G]Sparks are', '[D]climbing'])
  })

  it('skips tab staves and says so', () => {
    const tab = 'e|---0---3---|\nB|---1---0---|\n|--3--2-----|\n'
    expect(readPasted(tab + SHEET).skippedTabs).toBe(true)
    expect(inline(tab + SHEET)).toEqual(inline(SHEET))
    expect(readPasted(SHEET).skippedTabs).toBe(false)
    expect(readPasted(tab).rows).toEqual([])
  })

  it('picks up the title and other facts above the song', () => {
    const { details, rows } = readPasted(`Tiny Sun\nby Chordingly\n\nCapo: 2nd fret\nKey: G\nTempo: 92 bpm\n\n${SHEET}`)
    expect(details).toMatchObject({ title: 'Tiny Sun', originalArtist: 'Chordingly', capo: 2, key: 'G', bpm: 92 })
    expect(rows[0]!.text).toBe('Verse 1')
    expect(readPasted(`Tiny Sun Chords by Chordingly\n\n${SHEET}`).details).toMatchObject({
      title: 'Tiny Sun',
      originalArtist: 'Chordingly',
    })
  })

  it('does not take a first lyric line for the title', () => {
    expect(readPasted('Sparks are\nG\nclimbing').details.title).toBeUndefined()
    expect(kinds('Sparks are climbing\n\nto the sky')).toBe('ll')
  })

  it('leaves out notes above the first heading', () => {
    const notes = 'Title: Tiny Sun\nTuning: E A D G B ECapo:\nAcoustic Ballad Interpretation\n\n'
    expect(sections(notes + SHEET)).toEqual(sections(SHEET))
    expect(sections(`Tuning: E A D G B E\n${SHEET}`)).toEqual(sections(SHEET))
    // They stay in the rows, so they can be put back.
    expect(readPasted(notes + SHEET).rows[0]!.text).toContain('Tuning')
    expect(readPasted(`Tuning: E A D G B E\n${SHEET}`).details.title).toBeUndefined()
  })

  it('keeps an opening without a heading when it has chords, or nothing else does', () => {
    expect(sections(`G\nSparks\n${SHEET}`)[0]!.name).toBe('Song')
    expect(sections('Sparks are\nclimbing\nto the sky\n\n[Chorus]\nEvery coal').length).toBe(2)
  })

  it('treats markup as plain text', () => {
    expect(inline('G\n<img src=x onerror=alert(1)>')).toEqual(['[G]<img src=x onerror=alert(1)>'])
  })

  it('copes with nothing, and with a very long paste', () => {
    expect(readPasted('  \n\n').rows).toEqual([])
    const started = performance.now()
    readPasted(SHEET.repeat(500) + '-'.repeat(20_000) + 'x\n' + 'A'.repeat(20_000) + '\n' + 'a: '.repeat(5000))
    expect(performance.now() - started).toBeLessThan(1500)
  })
})

describe('ChordPro', () => {
  it('reads the same song the library does', () => {
    const { details } = readPasted(tinySun)
    expect(details).toMatchObject({ title: 'Tiny Sun', key: 'G', bpm: 92, beatsPerBar: 4 })
    expect(sections(tinySun).map((s) => [s.name, s.lines.length])).toEqual([['Verse 1', 4], ['Chorus', 4]])
    expect(inline(tinySun)[5]).toBe('[D]Home when the wood is [G]done')
  })

  it('keeps a line without chords apart from an instrumental line', () => {
    expect(inline('[G]Sparks [D]are\n[G] [D]\nclimbing')).toEqual(['[G]Sparks [D]are', '[G] [D]', 'climbing'])
  })

  it('accepts ChordPro directives with chords above the words', () => {
    const text = '{title: Tiny Sun}\n{sov: Verse 1}\nG      D\nSparks are\n{eov}'
    expect(readPasted(text).details.title).toBe('Tiny Sun')
    expect(sections(text)[0]!.name).toBe('Verse 1')
    expect(inline(text)).toEqual(['[G]Sparks [D]are'])
  })
})

describe('fixing what we read', () => {
  it('changes a row and back without losing anything', () => {
    const lyric = readPasted('a little am').rows[0]!
    const asChords = changeKind(lyric, 'chords')
    expect(asChords.chords.map((c) => c.name)).toEqual(['A', 'little', 'Am'])
    expect(changeKind(asChords, 'lyrics')).toEqual(lyric)
  })

  it('moves a chord by a letter, past others, and never off the line', () => {
    let state = { rows: readPasted('G D\nSky').rows, chord: 0 }
    for (let i = 0; i < 9; i++) state = moveChord(state.rows, 0, state.chord, 1)
    expect(state.chord).toBe(1)
    expect(state.rows[0]!.chords).toEqual([{ name: 'D', at: 2 }, { name: 'G', at: 3 }])
    for (let i = 0; i < 9; i++) state = moveChord(state.rows, 0, state.chord, -1)
    expect(state.rows[0]!.chords[0]).toEqual({ name: 'G', at: 0 })
  })

  it('swaps chords on a line without words', () => {
    const { rows, chord } = moveChord(readPasted('G   D   C').rows, 0, 0, 1)
    expect(rows[0]!.chords.map((c) => c.name)).toEqual(['D', 'G', 'C'])
    expect(chord).toBe(1)
  })
})

it('opens a saved song for changes and gives the same song back', () => {
  for (const song of [...librarySongs, demoSong]) {
    const again = toSong(draftOf(song, song.bpm), song.bpm, song.id)
    expect(again).toEqual({ ...song, rights: 'private', pickupBeats: 0 })
  }
})

it('guesses the key', () => {
  expect(guessKey(['G', 'GM7', 'D', 'Em', 'C'])).toBe('G')
  expect(guessKey(['Am', 'G', 'F', 'E7', 'Am'])).toBe('Am')
  expect(guessKey(['C', 'Am', 'F', 'G'])).toBe('C')
  expect(guessKey(['D', 'A7', 'Bm7', 'G'])).toBe('D')
  expect(guessKey(['Dmm'])).toBeUndefined()
})

describe('tap tempo', () => {
  const tap = (times: number[]) => tappedBpm(times.reduce(addTap, [] as number[]))
  it('needs four taps and evens them out', () => {
    expect(tap([0, 600, 1200])).toBeUndefined()
    expect(tap([0, 620, 1190, 1800])).toBe(100)
  })
  it('starts again after a pause and stays within limits', () => {
    expect(tap([0, 600, 1200, 9000])).toBeUndefined()
    expect(tap([0, 600, 1200, 9000, 9500, 10_000, 10_500])).toBe(120)
    expect(tap([0, 10, 20, 30])).toBe(300)
  })
})

it('reads a plain row of chords as chords, also beside chords in the words', () => {
  const [intro, verse] = toSections(readPasted('[Intro]\nG  D  Em  C\n\n[Verse 1]\n[G]Lanterns on the [D]water\nA long time ago').rows)
  expect(intro!.lines).toMatchObject([{ lyric: '', chords: [{ name: 'G' }, { name: 'D' }, { name: 'Em' }, { name: 'C' }] }])
  expect(verse!.lines.map((line) => line.lyric)).toEqual(['Lanterns on the water', 'A long time ago'])
})
