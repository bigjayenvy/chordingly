import { useEffect, useRef } from 'react'
import { MOST_BARS } from '../songs/bars'
import { Icon } from './Icon'

/** Taps this soon after the song moved on were meant for the line before. */
const TOO_SOON = 400

const inWords = (bars: number) => (bars === 1 ? '1 bar' : `${bars} bars`)

/** How many bars the line that is playing lasts, changed while it plays. Only to read without `onChange`. */
export function BarsStepper({ line, bars, waiting, onChange }: {
  line: number
  bars: number
  /** It counts in, so nothing can be changed yet. */
  waiting: boolean
  onChange?: (line: number, bars: number) => void
}) {
  const movedOn = useRef(-TOO_SOON)
  const last = useRef(line)
  useEffect(() => {
    if (last.current !== line) movedOn.current = performance.now()
    last.current = line
  }, [line])
  if (!onChange) return <p className="bars-only label muted">{inWords(bars)}</p>
  const to = (next: number) => {
    if (next >= 1 && next <= MOST_BARS && !waiting && performance.now() - movedOn.current > TOO_SOON) onChange(line, next)
  }
  return (
    <div className="bars-stepper" role="group" aria-label="Bars for this line">
      <button type="button" aria-label="One bar less" aria-disabled={waiting || bars <= 1} onClick={() => to(bars - 1)}>
        <Icon name="minus" />
      </button>
      <span className="label">{inWords(bars)}</span>
      <button type="button" aria-label="One bar more" aria-disabled={waiting || bars >= MOST_BARS} onClick={() => to(bars + 1)}>
        <Icon name="plus" />
      </button>
    </div>
  )
}
