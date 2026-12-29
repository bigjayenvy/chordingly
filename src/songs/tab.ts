import type { Song, Tab } from './types'

// Reads guitar tab. The bar lines say where each bar starts, and the spacing
// between them says when each note falls. That is all the timing a tab has.

/** One string of a tab, such as e|---0---3---| or just |--3--2--|. */
const NAMED = /^\s*[A-Ga-g][#b]?\s*[|:][^\s]*-{2,}.*$/
const BARE = /^(?=.*--)(?=.*[\d|])[\s|\-\dhpbrxXtsvPM~/\\().=<>*^]+$/
export const isTabLine = (line: string) => NAMED.test(line) || BARE.test(line)

export const FEWEST_STRINGS = 4
export const MOST_STRINGS = 8
export const isStave = (lines: string[]) => lines.length >= FEWEST_STRINGS && lines.length <= MOST_STRINGS

/** `at` runs from 0 to 1 along the line. `string` counts from the top. */
export type TabNote = { string: number; at: number; fret: string; mark?: string }
type Placed = { text: string; at: number }
export type ReadTab = {
  strings: string[]
  notes: TabNote[]
  chords: Placed[]
  words: Placed[]
  /** Where the bars start. */
  bars: number[]
}

const USUAL_NAMES: Record<number, string[]> = {
  4: ['G', 'D', 'A', 'E'],
  5: ['G', 'D', 'A', 'E', 'B'],
  6: ['e', 'B', 'G', 'D', 'A', 'E'],
  7: ['e', 'B', 'G', 'D', 'A', 'E', 'B'],
}
/** How wide people usually write one bar. */
const USUAL_BAR = 16

type Stave = { names: string[]; rows: string[]; offset: number; bars: { from: number; to: number }[] }

function readStave(text: string): Stave {
  const lines = text.split('\n').map((line) => line.replace(/\s*\(?x\s*\d+\)?\s*$/i, ''))
  const heads = lines.map((line) => line.match(/^\s*([A-Ga-g][#b]?)?\s*[|:]*/)![0]!)
  // Every string starts at the same column, whatever the length of its name.
  const offset = Math.max(...heads.map((head) => head.length))
  const names = lines.map((line, i) => {
    const name = line.match(/^\s*([A-Ga-g][#b]?)\s*[|:]/)?.[1]
    return name ?? USUAL_NAMES[lines.length]?.[i] ?? ''
  })
  const rows = lines.map((line, i) => line.slice(heads[i]!.length))
  const width = Math.max(...rows.map((row) => row.length))
  // A bar line crosses most of the strings.
  const cuts: number[] = []
  for (let col = 0; col < width; col++) {
    if (rows.filter((row) => row[col] === '|').length * 2 > rows.length) cuts.push(col)
  }
  const bars: Stave['bars'] = []
  let from = 0
  for (const to of [...cuts, width]) {
    if (to - from >= 3) bars.push({ from, to })
    from = to + 1
  }
  return { names, rows, offset, bars: bars.length ? bars : [{ from: 0, to: width }] }
}

/** How many bars the tab says it has. A long stretch without bar lines is counted by its width. */
export function countBars({ stave }: Tab): number {
  const { bars } = readStave(stave)
  if (bars.length > 1) return bars.length
  const width = bars[0]!.to - bars[0]!.from
  return width > USUAL_BAR * 2 ? Math.round(width / USUAL_BAR) : 1
}

const FRETS = /\d+|[xX]/g

export function readTab({ stave, above = '', below = '' }: Tab): ReadTab {
  const { names, rows, offset, bars } = readStave(stave)
  const found = rows.flatMap((row, string) =>
    [...row.matchAll(FRETS)].flatMap(({ 0: text, index }) => {
      // "12" is one note and "35" is two, as no guitar has 35 frets.
      const frets = text.length === 1 || Number(text) <= 24 ? [text] : [...text]
      return frets.map((fret, i) => {
        const col = index + (frets.length > 1 ? i : 0)
        return { string, col, fret: fret.toLowerCase(), mark: row.slice(col + fret.length).match(/^[hpbrts~/\\]/)?.[0] }
      })
    }),
  )
  // Most people leave a dash or two before the first note of a bar.
  const firsts = bars.map(({ from, to }) => Math.min(...found.filter((n) => n.col >= from && n.col < to).map((n) => n.col - from)))
  const lead = Math.min(2, ...firsts)
  const place = (col: number) => {
    const next = bars.findIndex((bar) => col < bar.to)
    const i = next < 0 ? bars.length - 1 : next
    const { from, to } = bars[i]!
    const part = (col - from - lead) / Math.max(1, to - from - lead)
    return (i + Math.min(0.999, Math.max(0, part))) / bars.length
  }
  // Chords and words are lined up by eye, so one just before a bar line means that bar.
  const toBar = (col: number) => bars.find(({ from }) => from > col && from - col <= 3)?.from ?? col
  const across = (line: string) =>
    [...line.matchAll(/\S+/g)].map(({ 0: text, index }) => ({ text, at: place(toBar(index - offset)) }))
  return {
    strings: names,
    notes: found
      .map(({ string, col, fret, mark }) => ({ string, at: place(col), fret, ...(mark && { mark }) }))
      .sort((a, b) => a.at - b.at || a.string - b.string),
    chords: across(above),
    words: across(below),
    bars: bars.map((_, i) => i / bars.length),
  }
}

export const hasTab = (song: Pick<Song, 'sections'>) => song.sections.some((s) => s.lines.some((line) => line.tab))
