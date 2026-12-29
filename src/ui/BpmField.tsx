import { useRef, useState } from 'react'
import { MAX_BPM, MIN_BPM } from '../player/transport'

type Props = {
  /** Empty when there is none. */
  bpm?: number
  /** Read out before the numbers it can be. */
  label?: string
  /** Shown while it is empty, which is then allowed. */
  otherwise?: number
  onChange: (bpm: number | undefined) => void
  /** Whether someone is typing here now. */
  onTyping?: (typing: boolean) => void
}

/** A speed that can be typed over. It counts once the player is done. */
export function BpmField({ bpm, label = 'Speed in BPM', otherwise, onChange, onTyping }: Props) {
  // Missing while nobody is typing.
  const [typed, setTyped] = useState<string>()
  const cancelled = useRef(false)
  const shown = bpm ? String(Math.round(bpm)) : ''
  return (
    <label className="bpm">
      <input
        className="body"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        maxLength={3}
        aria-label={`${label}, from ${MIN_BPM} to ${MAX_BPM}`}
        placeholder={otherwise ? String(Math.round(otherwise)) : undefined}
        value={typed ?? shown}
        onFocus={(event) => {
          cancelled.current = false
          setTyped(shown)
          onTyping?.(true)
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
          if (!cancelled.current && typed !== shown) {
            if (next) onChange(Math.min(MAX_BPM, Math.max(MIN_BPM, next)))
            else if (otherwise) onChange(undefined)
          }
          setTyped(undefined)
          onTyping?.(false)
        }}
      />
      BPM
    </label>
  )
}
