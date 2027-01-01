import { MOST_BARS } from '../songs/bars'
import { Icon } from './Icon'

/** In the box of the line that is playing: how many bars it lasts, changed while it plays. */
export function BarsStepper({ bars, onChange }: { bars: number; onChange: (bars: number) => void }) {
  const to = (next: number) => {
    if (next >= 1 && next <= MOST_BARS) onChange(next)
  }
  return (
    <div className="line-bars">
      <span className="bar-marks" aria-hidden="true">
        {Array.from({ length: bars }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className="label">{bars === 1 ? '1 bar' : `${bars} bars`}</span>
    <div className="bars-stepper" role="group" aria-label="Bars for this line">
      <button type="button" aria-label="One bar less" aria-disabled={bars <= 1} onClick={() => to(bars - 1)}>
        <Icon name="minus" />
      </button>
      <span className="label">{bars}</span>
      <button type="button" aria-label="One bar more" aria-disabled={bars >= MOST_BARS} onClick={() => to(bars + 1)}>
        <Icon name="plus" />
      </button>
    </div>
    </div>
  )
}
