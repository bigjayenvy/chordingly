import { transposeSong } from '../chords/names'
import { chordText, type Row } from './paste'
import type { Song } from './types'

/** The rows with every chord in another key. Undefined when they can't be moved. */
export function movedRows(rows: Row[], from: string, to: string): Row[] | undefined {
  // Frets can't follow the chords.
  if (rows.some((row) => row.kind === 'tab')) return undefined
  const lines = rows.map((row) => ({ lyric: '', chords: row.chords }))
  const song = { key: from, sections: [{ name: '', lines }] } as unknown as Song
  const moved = transposeSong(song, to)
  if (moved === song) return undefined
  return rows.map((row, i) => {
    const chords = moved.sections[0]!.lines[i]!.chords
    return chords.length ? { ...row, chords, text: chordText(chords) } : row
  })
}
