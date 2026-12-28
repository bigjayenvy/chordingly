import type { Line } from './types'

/**
 * The row of chord names that sits above a lyric in a monospaced font.
 * A chord moves right when the one before it would run into it.
 */
export function chordRow({ chords }: Line): string {
  let row = ''
  for (const { name, at } of chords) {
    const column = row ? Math.max(at, row.length + 1) : at
    row = row.padEnd(column) + name
  }
  return row
}
