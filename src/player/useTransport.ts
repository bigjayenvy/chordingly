import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Song } from '../songs/types'
import { buildTimeline, type Timeline } from './timeline'
import { Transport, type Snapshot } from './transport'

/**
 * Runs a song and re-renders only when the line, beat or status changes. It
 * starts over with another `song`, but not when `change` makes lines longer.
 */
export function useTransport(song: Song, savedBpm?: number) {
  const first = useMemo(() => buildTimeline(song), [song])
  const transport = useMemo(() => new Transport(first, savedBpm ?? song.bpm), [first, song, savedBpm])
  const [changed, setChanged] = useState<{ from: Timeline; to: Timeline }>()
  const timeline = changed?.from === first ? changed.to : first
  const change = useCallback(
    (next: Song) => {
      const to = buildTimeline(next)
      transport.setTimeline(to)
      setChanged({ from: first, to })
    },
    [transport, first],
  )
  const [now, setNow] = useState<Snapshot>(() => transport.snapshot())

  useEffect(() => {
    let frame = 0
    const look = () => {
      const next = transport.snapshot()
      setNow((last) => (same(last, next) ? last : next))
      frame = requestAnimationFrame(look)
    }
    look()
    return () => cancelAnimationFrame(frame)
  }, [transport])

  return { timeline, transport, now, change }
}

function same(a: Snapshot, b: Snapshot) {
  return a.status === b.status && a.line === b.line && a.beat === b.beat && a.count === b.count && a.bpm === b.bpm
}
