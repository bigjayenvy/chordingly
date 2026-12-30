import { countBars } from '../songs/tab'
import type { Line, Section, Song } from '../songs/types'

// The song laid out in beats. Beat 0 is the first full bar of the first line.
// Beats never change with the tempo, so a position survives a tempo change.

export type TimedLine = {
  line: Line
  /** Index into the timeline's sections. */
  section: number
  start: number
  beats: number
}

export type Timeline = {
  lines: TimedLine[]
  sections: { name: string; firstLine: number }[]
  beatsPerBar: number
  pickupBeats: number
  totalBeats: number
}

/**
 * How many bars a line lasts when nobody has said. A row of only chords, such
 * as an intro, often holds the chords of two or four sung lines. Giving it the
 * time of one would rush it.
 */
export function usualBars(sections: Section[], barsPerLine: number): (line: Line) => number {
  const sung = sections
    .flatMap((section) => section.lines)
    .filter((line) => line.lyric.trim() && line.chords.length)
    .map((line) => line.chords.length)
    .sort((a, b) => a - b)
  const usual = sung[Math.floor((sung.length - 1) / 2)]
  return ({ lyric, chords, tab }) => {
    if (tab) return countBars(tab)
    if (lyric.trim() || !usual) return barsPerLine
    const times = chords.length / usual
    return barsPerLine * (times >= 4 ? 4 : times >= 2 ? 2 : 1)
  }
}

export function buildTimeline(song: Song): Timeline {
  const usual = usualBars(song.sections, song.barsPerLine)
  const lines: TimedLine[] = []
  const sections: Timeline['sections'] = []
  let start = 0
  for (const { name, lines: sectionLines } of song.sections) {
    if (!sectionLines.length) continue
    sections.push({ name, firstLine: lines.length })
    for (const line of sectionLines) {
      const beats = (line.bars ?? usual(line)) * song.beatsPerBar
      lines.push({ line, section: sections.length - 1, start, beats })
      start += beats
    }
  }
  return {
    lines,
    sections,
    beatsPerBar: song.beatsPerBar,
    pickupBeats: song.pickupBeats,
    totalBeats: start,
  }
}

/** How long the song lasts at this tempo, without the count-in. */
export const lengthInSeconds = ({ totalBeats }: Timeline, bpm: number) => (totalBeats * 60) / bpm

/** The line whose bars contain this beat. */
export function lineAt({ lines }: Timeline, beat: number): number {
  let index = 0
  while (index + 1 < lines.length && lines[index + 1]!.start <= beat) index++
  return index
}

/** The line to highlight. It moves early, so pickup words are lit when sung. */
export function highlightAt(timeline: Timeline, beat: number): number {
  return lineAt(timeline, beat + timeline.pickupBeats)
}
