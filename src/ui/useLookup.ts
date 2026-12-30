import { useEffect, useRef, useState } from 'react'
import { usualBars } from '../player/timeline'
import { EMPTY_DRAFT, type Draft } from '../songs/draft'
import { guessBarsPerLine, lookUp, lookupKey, type Found } from '../songs/lookup'
import { toSections } from '../songs/paste'

/** Long enough to finish typing a name. */
const TYPING = 1000

/** What a lookup may still fill in: anything empty, or that a lookup filled. */
const open = ({ details, bpm, barsKnown, timeKnown, found }: Draft) => ({
  composer: !details.composer.trim() || details.composer === found?.composer,
  bpm: !bpm || bpm === found?.bpm,
  bars: !barsKnown,
  time: !timeKnown,
})

export function withFound(draft: Draft, key: string, { composer, bpm, time, seconds, busy, as }: Found): Draft {
  const can = open(draft)
  const details = { ...draft.details }
  const found: Draft['found'] = { key, as }
  if (can.composer) {
    details.composer = found.composer = composer ?? ''
    found.busy = busy
  }
  if (can.bpm) found.bpm = bpm
  if (can.time) {
    details.beatsPerBar = time?.beats ?? EMPTY_DRAFT.details.beatsPerBar
    found.time = time?.name
  }
  if (can.bars) {
    const lines = toSections(draft.rows).flatMap((section) => section.lines)
    const usual = usualBars(toSections(draft.rows), 1)
    const count = lines.reduce((sum, line) => sum + (line.bars ? 0 : usual(line)), 0)
    const bars = seconds && bpm && guessBarsPerLine(seconds, bpm, details.beatsPerBar, count)
    found.bars = Boolean(bars)
    details.barsPerLine = bars || EMPTY_DRAFT.details.barsPerLine
  }
  return { ...draft, details, bpm: can.bpm ? bpm : draft.bpm, found }
}

export type Lookup = {
  message: string
  retry?: () => void
  /** Better to wait for the answer before going on. Never for long. */
  wait?: boolean
}

/** The databases can be busy for a while. Nobody has to wait for that. */
const LONGEST_WAIT = 10_000

/**
 * Looks a song up once it has a title and an artist. It runs above the steps,
 * so an answer still arrives after the player has moved on.
 */
export function useLookup(draft: Draft, onDraft: (draft: Draft) => void, onDetails: boolean): Lookup {
  const [state, setState] = useState<'' | 'looking' | 'failed'>('')
  const latest = useRef({ draft, onDraft })
  useEffect(() => {
    latest.current = { draft, onDraft }
  })
  const { title, originalArtist } = draft.details
  const key = lookupKey(title, originalArtist)
  // Starts on the details, where the name is typed, and keeps going after.
  const [begun, setBegun] = useState(false)
  const [wait, setWait] = useState(false)
  const [again, setAgain] = useState(0)
  useEffect(() => {
    if (onDetails) setBegun(true)
  }, [onDetails])

  useEffect(() => {
    setState('')
    setWait(false)
    const { draft } = latest.current
    if (!begun || !key || draft.found?.key === key || !navigator.onLine) return
    if (!Object.values(open(draft)).includes(true)) return
    const stop = new AbortController()
    setWait(true)
    const enough = setTimeout(() => setWait(false), TYPING + LONGEST_WAIT)
    const timer = setTimeout(async () => {
      setState('looking')
      try {
        const { title, originalArtist } = latest.current.draft.details
        const found = await lookUp(title, originalArtist, stop.signal)
        latest.current.onDraft(withFound(latest.current.draft, key, found))
        setState('')
      } catch {
        if (!stop.signal.aborted) setState('failed')
      } finally {
        if (!stop.signal.aborted) setWait(false)
      }
    }, TYPING)
    return () => {
      clearTimeout(timer)
      clearTimeout(enough)
      stop.abort()
    }
  }, [key, begun, again])

  if (state === 'looking') return { message: wait ? 'Looking this song up…' : 'Still looking. You can go on, and we\'ll add what we find.', wait }
  const { found } = draft
  const retry = () => {
    if (found) onDraft({ ...draft, found: { ...found, key: '' } })
    setAgain(again + 1)
  }
  if (state === 'failed') return { message: "We couldn't look this song up. Fill in the rest yourself, or try again.", retry }
  if (!found || found.key !== key) return { message: '', wait }
  const names = [
    found.composer && 'who composed it',
    found.bpm && `the tempo (${found.bpm} BPM)`,
    found.time && `the time signature (${found.time})`,
    found.bars && 'a guess at the bars per line',
  ].filter(Boolean) as string[]
  const busy = found.busy ? 'The song database was too busy to say who composed it.' : ''
  if (!names.length) {
    return busy
      ? { message: busy, retry }
      : { message: "We couldn't find anything more about this song. Fill in the rest yourself." }
  }
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]
  // It may be another song, so say which one this is about.
  const message = `We found ${list}${found.as ? `, for ${found.as}` : ''}. Check that it looks right.`
  return busy ? { message: `${message} ${busy}`, retry } : { message }
}
