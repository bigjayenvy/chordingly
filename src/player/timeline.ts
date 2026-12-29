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
  /**
   * Where the speed changes. 1 is the song's own tempo, so a song played
   * faster keeps the difference between its sections. The first is at beat 0.
   */
  speeds: { beat: number; speed: number }[]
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
  const speeds: Timeline['speeds'] = [{ beat: 0, speed: 1 }]
  let start = 0
  for (const { name, lines: sectionLines, bpm = song.bpm } of song.sections) {
    if (!sectionLines.length) continue
    const speed = bpm / song.bpm
    if (!start) speeds[0]!.speed = speed
    else if (speeds.at(-1)!.speed !== speed) speeds.push({ beat: start, speed })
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
    speeds,
  }
}

/** Index into `speeds` for this beat. */
export function speedAt({ speeds }: Timeline, beat: number): number {
  let index = 0
  while (index + 1 < speeds.length && speeds[index + 1]!.beat <= beat) index++
  return index
}

/** How long the song lasts at this tempo, without the count-in. */
export const lengthInSeconds = ({ speeds, totalBeats }: Timeline, bpm: number) =>
  speeds.reduce((sum, { beat, speed }, i) => sum + (((speeds[i + 1]?.beat ?? totalBeats) - beat) * 60) / (bpm * speed), 0)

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
