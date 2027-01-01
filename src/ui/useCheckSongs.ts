import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { corrected, lookUp, lookupKey } from '../songs/lookup'
import type { Song } from '../songs/types'

/** Long enough not to get in the way of a screen that is opening. */
const FIRST = 3000
/** The databases are often busy for a while. */
const AGAIN = 60_000

/**
 * Looks up the player's own songs that weren't yet, one after the other, and
 * puts a wrong artist or composer right. When that fails, the song gets another
 * try after the others, and not before a minute has passed.
 */
export function useCheckSongs(songs: Song[], active: boolean, onChecked: (song: Song) => Promise<void>) {
  const missed = useRef(new Set<string>())
  const [turn, setTurn] = useState(0)
  const keyOf = (song: Song) => lookupKey(song.title, song.originalArtist ?? '')
  const next = active
    ? songs.find((song) => keyOf(song) && song.lookedUp !== keyOf(song) && !missed.current.has(`${song.id} ${keyOf(song)}`))
    : undefined
  const wanted = next && `${next.id} ${keyOf(next)}`

  const check = useEffectEvent(async (signal: AbortSignal) => {
    if (!next || !wanted) return
    try {
      const found = await lookUp(next.title, next.originalArtist ?? '', signal)
      signal.throwIfAborted()
      if (found.busy) throw new Error('Busy')
      const { names, typed } = corrected({ originalArtist: next.originalArtist ?? '', composer: next.composer ?? '' }, found)
      const song: Song = { ...next, originalArtist: names.originalArtist, composer: names.composer || undefined, ...(typed && { typed }) }
      // It came without a tempo, and the databases know one.
      if (song.noTempo && found.bpm) Object.assign(song, { bpm: Math.round(found.bpm), noTempo: undefined })
      await onChecked({ ...song, lookedUp: keyOf(song) })
    } catch {
      if (signal.aborted) return
      missed.current.add(wanted)
      setTurn((n) => n + 1)
    }
  })
  useEffect(() => {
    if (!wanted || !navigator.onLine) return
    const stop = new AbortController()
    const timer = setTimeout(() => void check(stop.signal), FIRST)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [wanted])
  // Nothing left but those that failed.
  useEffect(() => {
    if (!active || wanted || !missed.current.size) return
    const timer = setTimeout(() => {
      missed.current.clear()
      setTurn((n) => n + 1)
    }, AGAIN)
    return () => clearTimeout(timer)
  }, [active, wanted, turn])
}
