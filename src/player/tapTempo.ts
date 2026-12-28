import { MAX_BPM, MIN_BPM } from './transport'

export const TAPS_NEEDED = 4
const TAPS_USED = 12
// The slowest beat we allow. A longer wait means starting again.
const LONGEST_GAP = 60_000 / MIN_BPM

/** Adds a tap, in milliseconds. Starts again after a long pause. */
export function addTap(taps: number[], time: number): number[] {
  const last = taps.at(-1)
  return last === undefined || time - last > LONGEST_GAP ? [time] : [...taps, time].slice(-TAPS_USED)
}

export function tappedBpm(taps: number[]): number | undefined {
  if (taps.length < TAPS_NEEDED) return undefined
  const beat = (taps.at(-1)! - taps[0]!) / (taps.length - 1)
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(60_000 / beat)))
}
