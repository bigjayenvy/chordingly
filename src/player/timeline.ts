import type { Line, Song } from '../songs/types'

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

export function buildTimeline(song: Song): Timeline {
  const lines: TimedLine[] = []
  const sections: Timeline['sections'] = []
  let start = 0
  for (const { name, lines: sectionLines } of song.sections) {
    if (!sectionLines.length) continue
    sections.push({ name, firstLine: lines.length })
    for (const line of sectionLines) {
      const beats = (line.bars ?? song.barsPerLine) * song.beatsPerBar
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
