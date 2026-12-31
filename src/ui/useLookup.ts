import { useEffect, useRef, useState } from 'react'
import { usualBars } from '../player/timeline'
import { EMPTY_DRAFT, type Draft } from '../songs/draft'
import { corrected, guessBarsPerLine, lookUp, lookupKey, type Found } from '../songs/lookup'
import type { Typed } from '../songs/types'
import { toSections } from '../songs/paste'

/** Long enough to finish typing a name. */
const TYPING = 1000

/** What a lookup may still fill in: anything empty, or that a lookup filled. */
const open = ({ bpm, barsKnown, timeKnown, found }: Draft) => ({
  bpm: !bpm || bpm === found?.bpm,
  bars: !barsKnown,
  time: !timeKnown,
})

export function withFound(draft: Draft, key: string, answer: Found): Draft {
  const { composer, bpm, time, seconds, busy, as } = answer
  const can = open(draft)
  // What an earlier lookup filled in was for another song.
  const old = draft.details.composer === draft.found?.composer
  const { names, typed } = corrected({ originalArtist: draft.details.originalArtist, composer: old ? '' : draft.details.composer }, answer)
  const details = { ...draft.details, ...names }
  // With the artist put right it goes by another key, and needs no second look.
  const now = lookupKey(details.title, details.originalArtist) || key
  const found: Draft['found'] = { key: now, as, busy, ...(composer && details.composer === composer && { composer }) }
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
  return { ...draft, details, bpm: can.bpm ? bpm : draft.bpm, found, typed, lookedUp: busy ? undefined : now }
}

/** "We changed the artist to Green Day and the composer to Sam." */
export function whatChanged(typed: Typed, now: { originalArtist?: string; composer?: string }) {
  const changes = [
    now.originalArtist !== typed.originalArtist && `the artist to ${now.originalArtist}`,
    now.composer !== typed.composer && `the composer to ${now.composer}`,
  ].filter(Boolean)
  return `We looked this song up and changed ${changes.join(' and ')}.`
}

export type Lookup = {
  message: string
  retry?: () => void
  /** What the words to tap say, when they aren't a sentence of their own. */
  action?: string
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
    if (!begun || !key || draft.found?.key === key || draft.lookedUp === key || !navigator.onLine) return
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
  if (state === 'failed') return { message: "The song database didn't answer. Fill in the rest yourself, or", action: 'try again', retry }
  if (!found || found.key !== key) return { message: '', wait }
  const { typed } = draft
  if (typed) {
    return {
      message: whatChanged(typed, draft.details),
      action: 'Use what I typed',
      retry: () => {
        const details = { ...draft.details, ...typed }
        const mine = lookupKey(details.title, details.originalArtist)
        onDraft({ ...draft, details, typed: undefined, lookedUp: mine, found: { ...found, composer: undefined, key: mine } })
      },
    }
  }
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
