import { expect, it } from 'vitest'
import { addChord, addLine, duplicate, removeRows, rowsOfLine, setWords, addWords, besides, likelyChords, nextPlace, pairOf, placeChord, startOfWord } from '../src/songs/editRows'
import { readPasted, toBlocks, toSections, type Row } from '../src/songs/paste'

const { rows } = readPasted('[Intro]\nG  D\n[Verse]\nG          D\nSparks are climbing\nEm\nHome')
const shown = (rows: Row[]) =>
  toSections(rows).map((s) => [s.name, ...s.lines.map((l) => `${l.lyric}|${l.chords.map((c) => `${c.name}${c.at}`).join(' ')}`)])
const SONG = [['Intro', '|G0 D3'], ['Verse', 'Sparks are climbing|G0 D11', 'Home|Em0']]

it('starts from what was pasted', () => expect(shown(rows)).toEqual(SONG))

it('duplicates a whole line, from either of its rows', () => {
  for (const index of [3, 4]) {
    const copy = duplicate(rows, index)
    expect(shown(copy.rows)[1]).toEqual(['Verse', SONG[1]![1], SONG[1]![1], SONG[1]![2]])
    expect(copy.rows[copy.row]).toMatchObject({ kind: rows[index]!.kind })
  }
})

it('duplicates a section with its lines', () => {
  expect(shown(duplicate(rows, 2).rows)).toEqual([SONG[0], SONG[1], SONG[1]])
})

it('adds a line that joins nothing, and counts for nothing while it is empty', () => {
  for (const index of [0, 1, 3, 4, 5]) expect(shown(addLine(rows, index).rows), `${index}`).toEqual(SONG)
  const words = addLine(rows, 4)
  expect(shown(setWords(words.rows, words.row, 'Go on'))[1]).toEqual(['Verse', SONG[1]![1], 'Go on|', 'Home|Em0'])
})

it('removes a line without joining its neighbours', () => {
  const { from, to } = rowsOfLine(rows, 4)
  expect(shown(removeRows(rows, from, to))[1]).toEqual(['Verse', 'Home|Em0'])
})

it.each([
  ['Sparks are climbing', 0, 11],
  ['Red sparks are climbing', 4, 15],
  ['Sparks climbing', 0, 7],
  ['Sparks are climbing high', 0, 11],
  ['Sparks were climbing', 0, 12],
  ['', 0, 0],
])('keeps chords above their letters in "%s"', (text, g, d) => {
  // Red shares no letters with the start, so its chord moves along.
  const chords = setWords(rows, 4, text)[3]!.chords.map((c) => c.at)
  expect(chords).toEqual([text.startsWith('Red') ? expect.any(Number) : g, d])
})

it('puts a new chord above the words, with others or alone', () => {
  const beside = addChord(rows, 4, 7)
  expect(beside.rows[beside.row]!.chords.map((c) => c.at)).toEqual([0, 7, 11])
  expect(beside.chord).toBe(1)
  const line = addLine(rows, 4)
  const alone = addChord(setWords(line.rows, line.row, 'Go on'), line.row, 3)
  alone.rows[alone.row]!.chords[0]!.name = 'C'
  expect(shown(alone.rows)[1]).toEqual(['Verse', SONG[1]![1], 'Go on|C3', 'Home|Em0'])
})

it('finds the word under a finger, and the next one without a chord', () => {
  const words = 'Lanterns on the water'
  expect([0, 5, 8, 10, 20, 30].map((at) => startOfWord(words, at))).toEqual([0, 0, 8, 9, 16, 30])
  expect(nextPlace(words, [])).toBe(0)
  expect(nextPlace(words, [{ name: 'G', at: 0 }])).toBe(9)
  expect(nextPlace(words, [{ name: 'G', at: 16 }])).toBe(22)
  expect(nextPlace('', [{ name: 'Am7', at: 4 }])).toBe(8)
})

it('moves a chord anywhere, and keeps them in order', () => {
  const pair = readPasted('G        D\nLanterns on the water').rows
  const at = pairOf(pair, 1)!
  expect(at.lyrics).toBe(at.chords! + 1)
  const moved = placeChord(pair, at.chords!, 0, 16)
  expect(moved.chord).toBe(1)
  expect(moved.rows[at.chords!]!.chords).toEqual([{ name: 'D', at: 9 }, { name: 'G', at: 16 }])
})

it('puts words under chords that had none, and offers the chords of the song', () => {
  const only = readPasted('Em  C  Em').rows
  const row = only.findIndex((r) => r.kind === 'chords')
  const more = besides(only, row, 'G', 12)
  expect(more.chord).toBe(3)
  expect(toBlocks(addWords(more.rows, row, 'Go on')).at(-1)).toMatchObject({ line: { lyric: 'Go on' } })
  expect(likelyChords(more.rows)).toEqual(['Em', 'C', 'G'])
  expect(likelyChords([])).toEqual(['G', 'C', 'D', 'Em', 'Am'])
})
