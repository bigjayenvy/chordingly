import { useEffect, useMemo, useState } from 'react'
import type { Song } from '../songs/types'
import { buildTimeline } from './timeline'
import { Transport, type Snapshot } from './transport'

/** Runs a song and re-renders only when the line, beat, tempo or status changes. */
export function useTransport(song: Song, savedBpm?: number) {
  const timeline = useMemo(() => buildTimeline(song), [song])
  const transport = useMemo(() => new Transport(timeline, savedBpm ?? song.bpm), [timeline, song, savedBpm])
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

  return { timeline, transport, now }
}

function same(a: Snapshot, b: Snapshot) {
  return a.status === b.status && a.line === b.line && a.beat === b.beat && a.count === b.count && a.bpm === b.bpm
}
