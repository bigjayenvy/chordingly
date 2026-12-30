import { useRef, useState } from 'react'
import { MOST_BARS } from '../songs/bars'

type Props = {
  /** The line that is lit now, and its bars. */
  line: number
  bars: number
  onChange: (line: number, bars: number) => void
  /** Whether someone is typing here now. */
  onTyping: (typing: boolean) => void
}

/** How long this line lasts, which can be typed over. It counts once the player is done. */
export function BarsField({ line, bars, onChange, onTyping }: Props) {
  // Missing while nobody is typing. The song may go on meanwhile, so it keeps
  // the line it was started on.
  const [typed, setTyped] = useState<{ line: number; was: number; text: string }>()
  const cancelled = useRef(false)
  const shown = typed ? Number(typed.text) : bars
  return (
    <label className="bars">
      <input
        className="body"
        inputMode="numeric"
        enterKeyHint="done"
        autoComplete="off"
        maxLength={1}
        aria-label={`Bars for this line, from 1 to ${MOST_BARS}`}
        value={typed?.text ?? String(bars)}
        onFocus={(event) => {
          cancelled.current = false
          setTyped({ line, was: bars, text: String(bars) })
          onTyping(true)
          event.target.select()
        }}
        onChange={(event) => typed && setTyped({ ...typed, text: event.target.value.replace(/\D/g, '') })}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== 'Escape') return
          cancelled.current = event.key === 'Escape'
          event.currentTarget.blur()
        }}
        onBlur={() => {
          const next = Number(typed?.text)
          if (typed && !cancelled.current && next && next !== typed.was) onChange(typed.line, Math.min(MOST_BARS, next))
          setTyped(undefined)
          onTyping(false)
        }}
      />
      {shown === 1 ? 'bar' : 'bars'}
    </label>
  )
}
