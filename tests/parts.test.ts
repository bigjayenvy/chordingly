import { expect, it } from 'vitest'
import { addPart, chordsOver, copyOf, keepPlaced, kindOf, namesToAdd, renamed, typedPart, nextName, swapParts, syllables, withWords } from '../src/songs/parts'
import { readPasted, toSections } from '../src/songs/paste'

const rowsOf = (text: string) => readPasted(text).rows
/** "[G]Words", to read at a glance. */
const show = (rows: ReturnType<typeof rowsOf>) =>
  toSections(rows).map(({ name, lines }) => [name, ...lines.map(({ lyric, chords }) => [...chords].reverse().reduce((text, { name, at }) => `${text.padEnd(at).slice(0, at)}[${name}]${text.slice(at)}`, lyric))])

it('names the next verse', () => {
  expect(nextName('Verse', ['Verse', 'Chorus'])).toBe('Verse 2')
  expect(nextName('Verse 1', ['Intro', 'Verse 1', 'Chorus 4'])).toBe('Verse 2')
  expect(nextName('Verse 1', ['Verse 1', 'verse 2', 'Verse 3'])).toBe('Verse 4')
  expect(nextName('Verse I', ['Intro', 'Verse I', 'Verse II'])).toBe('Verse III')
  // Not every name that ends in such letters is a number.
  expect(nextName('Mix', ['Mix'])).toBe('Mix 2')
})

it('counts syllables well enough', () => {
  const count = (text: string) => syllables(text).length
  expect([count('Amazing grace'), count('water'), count('love'), count('the'), count('table'), count('Sinasamba kita'), count('Niño'), count('')]).toEqual([4, 2, 1, 1, 2, 6, 2, 0])
})

it('puts each chord on the syllable that is sung at the same moment', () => {
  const over = (old: string, chords: [string, number][], next: string) => chordsOver(chords.map(([name, at]) => ({ name, at })), old, next).map(({ name, at }) => `${name} ${next.slice(at, at + 5)}`)
  // As many syllables, other words.
  expect(over('Lanterns on the water', [['G', 0], ['D', 16]], 'Letters in a bottle')).toEqual(['G Lette', 'D bottl'])
  // More words, and fewer.
  expect(over('Drifting slow', [['Em', 0], ['C', 9]], 'Everything is moving slow')).toEqual(['Em Every', 'C movin'])
  expect(over('Mahal na mahal kita', [['A', 0], ['E', 14]], 'Ikaw lang ako')).toEqual(['A Ikaw ', 'E ako'])
})

it('keeps chords apart, in order, and after the words when they were', () => {
  const chords = [{ name: 'G', at: 0 }, { name: 'D', at: 5 }, { name: 'C', at: 10 }, { name: 'G', at: 18 }]
  const next = chordsOver(chords, 'over  the  hills', 'oh')
  expect(next.map(({ name }) => name)).toEqual(['G', 'D', 'C', 'G'])
  for (let i = 1; i < next.length; i++) expect(next[i]!.at).toBeGreaterThan(next[i - 1]!.at)
  expect(chordsOver([{ name: 'D7', at: 12 }], 'the long way', 'a road')).toEqual([{ name: 'D7', at: 6 }])
})

const VERSE = '[Verse 1]\n[G]Lanterns on the [D]water\n[Em]Drifting [C]slow\n'

it('writes a second verse on the chords of the first', () => {
  const part = rowsOf(VERSE)
  expect(show(copyOf(withWords(part, 'Letters in a bottle\n\n  Going home  ').rows, 'Verse 2'))).toEqual([['Verse 2', '[G]Letters in a [D]bottle', '[Em]Going [C]home']])
  // The first one is as it was.
  expect(show(part)[0]![1]).toBe('[G]Lanterns on the [D]water')
  expect(withWords(part, 'Letters in a bottle')).toMatchObject({ left: 1, extra: 0 })
  expect(withWords(part, 'a\nb\nc\nd')).toMatchObject({ left: 0, extra: 2 })
})

it('leaves lines without words alone, such as a riff between them', () => {
  const part = rowsOf('[Verse 1]\nG\nOne line\n\nEm  C  D\n\nG\nAnother')
  expect(show(withWords(part, 'New one\nNew two').rows)).toEqual([['Verse 1', '[G]New one', expect.stringMatching(/Em.*C.*D/), '[G]New two']])
})

it('builds a whole song from its parts', () => {
  const rows = rowsOf(`[Intro]\nG  D\n\n${VERSE}\n[Refrain]\n[C]Hold on\n\n[Chorus]\n[G]Shine`)
  const names = (r: typeof rows) => toSections(r).map(({ name }) => name)
  const starts = rows.flatMap((row, i) => (row.kind === 'section' ? [i] : []))
  const part = (i: number) => rows.slice(starts[i], starts[i + 1] ?? rows.length)
  let song = addPart(rows, rows.length, copyOf(withWords(part(1), 'Letters in a bottle\nGoing home').rows, 'Verse 2'))
  song = addPart(song, song.length, copyOf(part(2), 'Refrain'))
  song = addPart(song, song.length, copyOf(part(3), 'Chorus'))
  expect(names(song)).toEqual(['Intro', 'Verse 1', 'Refrain', 'Chorus', 'Verse 2', 'Refrain', 'Chorus'])
  const swapped = swapParts(rows, starts[1]!, starts[2]!, starts[3]!)
  expect(names(swapped)).toEqual(['Intro', 'Refrain', 'Verse 1', 'Chorus'])
  const sorted = (r: typeof rows) => show(r).map(String).sort()
  expect(sorted(swapped)).toEqual(sorted(rows))
})

it('offers one intro, and the next verse', () => {
  expect(namesToAdd([])).toEqual(['Intro', 'Verse 1', 'Refrain', 'Chorus', 'Interlude', 'Bridge', 'Adlib', 'Outro'])
  expect(namesToAdd(['INTRO', 'Verse 1'])).toEqual(['Verse 2', 'Refrain', 'Chorus', 'Interlude', 'Bridge', 'Adlib', 'Outro'])
  expect(['Intro', 'Verse II', 'Pre-Chorus', 'CHORUS x2', 'Bridge', 'Adlib'].map(kindOf)).toEqual(['intro', 'verse', 'refrain', 'chorus', 'bridge', 'other'])
})

it('makes a part of what is typed: words, then the chords of each line', () => {
  expect(show(typedPart('Verse 1', ' Lanterns on the water \n\nDrifting slow\nOn and on', ['G D', 'Em  C']))).toEqual([['Verse 1', '[G]Lanterns [D]on the water', '[Em]Drifting [C]slow', 'On and on']])
  // More chords than words still keep their order.
  const [line] = toSections(typedPart('Outro', 'Oh', ['G D C G']))[0]!.lines
  expect(line!.chords.map(({ name }) => name)).toEqual(['G', 'D', 'C', 'G'])
  expect(toSections(typedPart('Intro', '', ['G D', '', 'Em C']))[0]!.lines.map(({ lyric, chords }) => [lyric, ...chords.map(({ name }) => name)])).toEqual([['', 'G', 'D'], ['', 'Em', 'C']])
})

it('keeps chords where they were dragged', () => {
  const at = (...places: [string, number][]) => places.map(([name, at]) => ({ name, at }))
  const words = 'Lanterns on the water'
  expect(show(typedPart('Verse 1', `${words}\nDrifting slow`, ['G D', 'Em C'], [at(['G', 0], ['D', 16])]))).toEqual([['Verse 1', '[G]Lanterns on the [D]water', '[Em]Drifting [C]slow']])
  // Above the same letters when the words change, and only on that line.
  expect(keepPlaced([undefined, at(['G', 0], ['D', 16])], ['Oh', words], ['Oh no', 'Lanterns on the dark water'])).toEqual([undefined, at(['G', 0], ['D', 21])])
  // Another name stays there. A new chord goes above the next word, and one less moves nothing.
  expect(renamed(at(['G', 0], ['D', 9]), ['G', 'Dm'], words)).toEqual(at(['G', 0], ['Dm', 9]))
  expect(renamed(at(['G', 0], ['D', 9]), ['G', 'D', 'C'], words)).toEqual(at(['G', 0], ['D', 9], ['C', 12]))
  expect(renamed(at(['G', 0], ['D', 9], ['C', 16]), ['G', 'C'], words)).toEqual(at(['G', 0], ['C', 16]))
  expect(renamed(at(['G', 0], ['C', 16]), ['G', 'D', 'C'], words)).toEqual(at(['G', 0], ['D', 9], ['C', 16]))
  const verse = typedPart('Verse 1', words, ['G D'])
  expect(show(withWords(verse, 'Letters in a bottle', [at(['G', 0], ['D', 8])]).rows)).toEqual([['Verse 1', '[G]Letters [D]in a bottle']])
})

it('knows an adlib when it is pasted', () => {
  const names = (text: string) => toSections(rowsOf(text)).map(({ name }) => name)
  expect(names('[Verse]\nG\nla la\n\nAdlib:\nG D\n\n[Ad lib]\nC')).toEqual(['Verse', 'Adlib', 'Ad lib'])
})
