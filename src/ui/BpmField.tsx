import { useRef, useState } from 'react'
import { MAX_BPM, MIN_BPM } from '../player/transport'

type Props = {
  bpm: number
  onChange: (bpm: number) => void
  /** Whether someone is typing here now. */
  onTyping: (typing: boolean) => void
}

/** The speed, which can be typed over. It counts once the player is done. */
export function BpmField({ bpm, onChange, onTyping }: Props) {
  // Missing while nobody is typing.
  const [typed, setTyped] = useState<string>()
  const cancelled = useRef(false)
  return (
    <label className="bpm">
      <input
        className="body"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        maxLength={3}
        aria-label={`Speed in BPM, from ${MIN_BPM} to ${MAX_BPM}`}
        value={typed ?? Math.round(bpm)}
        onFocus={(event) => {
          cancelled.current = false
          setTyped(String(Math.round(bpm)))
          onTyping(true)
          event.target.select()
        }}
        onChange={(event) => setTyped(event.target.value.replace(/\D/g, ''))}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== 'Escape') return
          cancelled.current = event.key === 'Escape'
          event.currentTarget.blur()
        }}
        onBlur={() => {
          const next = Number(typed)
          if (!cancelled.current && next && next !== Math.round(bpm)) onChange(next)
          setTyped(undefined)
          onTyping(false)
        }}
      />
      BPM
    </label>
  )
}
