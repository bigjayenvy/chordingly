import { describe, expect, it } from 'vitest'
import { songKeys, transposeSong } from '../src/chords/names'
import { buildTimeline } from '../src/player/timeline'
import { cleanSong } from '../src/published/protocol'
import { parseChordPro } from '../src/songs/chordpro'
import { draftOf, EMPTY_DRAFT, readDraft, toSong } from '../src/songs/draft'
import { readPasted, toRows, toSections } from '../src/songs/paste'
import { countBars, isTabLine, readTab } from '../src/songs/tab'

const TWO_BARS = `e|---------0-------|---------0-------|
B|-------1---3-----|-------1---1-----|
G|-----2-------0---|-----0-------0---|
D|-----------------|-----------------|
A|-0---------------|-3---------------|
E|-----------------|-----------------|`
const SONG = `[Intro]
${TWO_BARS}

[Verse]
  Am                C
${TWO_BARS}
  Sparks  climbing  to the sky
`
const round = (n: number) => Math.round(n * 1000) / 1000

describe('reading a tab', () => {
  it('knows its lines from words and headings', () => {
    for (const line of ['e|--0--3--|', 'G:--2--', '|--3--2--|', '--0h2--3p0--', 'E|--x--x--|', 'Bb|-----1--|', 'e|--7b9r7~~--|']) expect([line, isTabLine(line)]).toEqual([line, true])
    for (const line of ['A gude-willie waught -- oh', '[Verse 1]', '--------', 'G  D  Em', 'Well -- I 2 go', '']) expect([line, isTabLine(line)]).toEqual([line, false])
  })
  it('gives every bar the same time, whatever its width', () => {
    const { strings, notes, bars } = readTab({ stave: TWO_BARS })
    expect(strings).toEqual(['e', 'B', 'G', 'D', 'A', 'E'])
    expect(bars).toEqual([0, 0.5])
    expect(notes.slice(0, 6).map((n) => [n.string, n.fret, round(n.at)])).toEqual([
      [4, '0', 0], [2, '2', 0.125], [1, '1', 0.188], [0, '0', 0.25], [1, '3', 0.313], [2, '0', 0.375],
    ])
    const uneven = TWO_BARS.split('\n').map((l) => l.replace(/\|([^|]*)\|$/, '|$1--------------|')).join('\n')
    expect(readTab({ stave: uneven }).notes.filter((n) => n.at >= 0.5)[0]!.at).toBe(0.5)
  })
  it('reads double frets, slides and muted strings', () => {
    const stave = 'e|--12--5h7--x--35--|\nB|-----------------|\nG|-----------------|\nD|-----------------|'
    expect(readTab({ stave }).notes.map((n) => n.fret + (n.mark ?? ''))).toEqual(['12', '5h', '7', 'x', '3', '5'])
  })
  it('counts bars, also when nobody drew them', () => {
    const stave = (row: string) => Array(6).fill(row).join('\n')
    expect(countBars({ stave: TWO_BARS })).toBe(2)
    expect(countBars({ stave: stave('e|--0--------3----|') })).toBe(1)
    expect(countBars({ stave: stave('-'.repeat(30) + '0' + '-'.repeat(33)) })).toBe(4)
    // "x2" after a tab is no fret.
    expect(readTab({ stave: stave('|--0--| x2') }).notes).toHaveLength(6)
  })
  it('puts chords and words at the column they stand over', () => {
    const { chords, words } = readTab({ stave: TWO_BARS, above: '   A              C', below: '   Sparks  climbing' })
    expect(chords.map((c) => [c.text, round(c.at)])).toEqual([['A', 0], ['C', 0.5]])
    expect(words.map((w) => w.text)).toEqual(['Sparks', 'climbing'])
    expect(words[1]!.at).toBeGreaterThan(0.2)
  })
})

describe('a pasted song with tab', () => {
  const sections = toSections(readPasted(SONG).rows)
  it('keeps tab, chords and words together as one line', () => {
    expect(sections.map((s) => [s.name, s.lines.length])).toEqual([['Intro', 1], ['Verse', 1]])
    const verse = sections[1]!.lines[0]!
    expect(verse.lyric).toBe('Sparks  climbing  to the sky')
    expect(verse.chords.map((c) => c.name)).toEqual(['Am', 'C'])
    expect(verse.tab!.stave).toBe(TWO_BARS)
    expect(readPasted(SONG).skippedTabs).toBe(false)
  })
  it('lasts as long as its bars say', () => {
    const song = toSong({ ...EMPTY_DRAFT, rows: readPasted(SONG).rows }, 90, 'my-1')
    expect(buildTimeline(song).lines.map((l) => l.beats)).toEqual([8, 8])
  })
  it('comes back the same after saving and editing', () => {
    expect(toSections(toRows(sections))).toEqual(sections)
    const song = toSong(readDraft({ ...EMPTY_DRAFT, playWith: 'tabs', text: SONG }), 90, 'my-1')
    expect(toSong(draftOf(song, 90), 90, 'my-1')).toEqual(song)
    expect(cleanSong({ ...song, title: 'T', composer: 'C' }, 'x')!.sections).toEqual(song.sections)
  })
  it('leaves tab out when only chords are wanted, and can bring it back', () => {
    const draft = readDraft({ ...EMPTY_DRAFT, text: SONG })
    expect(draft.leftOutTab).toBe(true)
    const lines = toSections(draft.rows).flatMap((s) => s.lines)
    expect(lines).toEqual([
      { lyric: 'Sparks  climbing  to the sky', chords: [{ name: 'Am', at: 0 }, { name: 'C', at: 18 }] },
    ])
    const again = readDraft({ ...draft, playWith: 'tabs' })
    expect(again.leftOutTab).toBe(false)
    expect(toSections(again.rows)).toEqual(sections)
    expect(readDraft({ ...EMPTY_DRAFT, text: 'G\nla la' }).leftOutTab).toBe(false)
  })
  it('reads double-spaced tab, and tab in ChordPro', () => {
    expect(toSections(readPasted(SONG.replaceAll('\n', '\n\n')).rows)[0]!.lines[0]!.tab!.stave).toBe(TWO_BARS)
    const { song, skippedTabs } = parseChordPro(`{sov: Solo}\n{sot}\n${TWO_BARS}\n{eot}\n[G]Hello\n{eov}`)
    expect(skippedTabs).toBe(false)
    expect(song.sections[0]!.lines.map((l) => Boolean(l.tab))).toEqual([true, false])
  })
  it('stays in its key, as frets can\'t follow', () => {
    const song = { ...toSong({ ...EMPTY_DRAFT, rows: readPasted(SONG).rows }, 90, 'my-1'), key: 'Am' }
    expect(songKeys(song)).toEqual([])
    expect(transposeSong(song, 'Cm')).toBe(song)
  })
})
