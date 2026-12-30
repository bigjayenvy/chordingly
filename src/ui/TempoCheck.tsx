import { useEffect, useRef, useState } from 'react'
import { lookUpTempo, type TempoFound } from '../songs/lookup'
import { tempoSearchUrl } from '../songs/search'
import { Icon } from './Icon'

type Props = { title: string; artist: string; bpm?: number; onUse: (bpm: number) => void }

/** Asks the song databases for the tempo, and says how sure they are. */
export function TempoCheck({ title, artist, bpm, onUse }: Props) {
  const [state, setState] = useState<'' | 'looking' | 'failed' | 'none' | (TempoFound & { was?: number })>('')
  const stop = useRef<AbortController>(undefined)
  useEffect(() => () => stop.current?.abort(), [])
  if (!title.trim() || !artist.trim()) {
    return <p className="small muted">Add the title and artist under Song details, and we can look up the tempo.</p>
  }
  async function check() {
    if (state === 'looking') return
    const asked = (stop.current = new AbortController())
    setState('looking')
    try {
      const found = await lookUpTempo(title, artist, asked.signal)
      if (!found) return setState('none')
      const was = bpm && Math.round(bpm)
      setState({ ...found, was })
      if (found.sure && found.bpm !== was) onUse(found.bpm)
    } catch {
      if (!asked.signal.aborted) setState('failed')
    }
  }
  const found = typeof state === 'object' ? state : undefined
  const now = bpm && Math.round(bpm)
  const using = found && now === found.bpm
  return (
    <div className="step tempo-check">
      <button type="button" className="button label" aria-disabled={state === 'looking'} onClick={() => void check()}>
        <Icon name="search" /> {state === 'looking' ? 'Checking…' : 'Check the tempo online'}
      </button>
      <p role="status" className="body muted">
        {state === 'failed' && "We couldn't reach the song databases. Try again in a moment."}
        {state === 'none' && "The song databases don't have this tempo."}
        {found && tempoText(found, found.was)}
      </p>
      {found && !using && (
        <button type="button" className="button label" onClick={() => onUse(found.bpm)}>
          Use {found.bpm} BPM
        </button>
      )}
      {found && using && found.was !== undefined && found.was !== found.bpm && (
        <button type="button" className="button label" onClick={() => onUse(found.was!)}>
          Back to {found.was} BPM
        </button>
      )}
      {(state === 'none' || state === 'failed' || (found && !found.sure)) && (
        <a className="link label back" href={tempoSearchUrl(title, artist)} target="_blank" rel="noopener noreferrer">
          Search the web for it
        </a>
      )}
    </div>
  )
}

/** What was found, and whether to trust it. */
export function tempoText({ bpm, sure, agree, of }: TempoFound, was?: number): string {
  if (sure) {
    const source = of ? `${agree} of ${of} measurements agree on ${bpm} BPM` : `This song is listed at ${bpm} BPM`
    return was === bpm ? `${source}, which is what you have.` : `${source}, so we changed it. Play along to check.`
  }
  return `We found ${bpm} BPM, but we aren't sure: ${of === 1 ? 'only one recording was measured' : `only ${agree} of ${of} measurements agree`}.`
}
