import type { ReactNode } from 'react'
import { Icon } from './Icon'

/** The two speed buttons, with whatever stands between them. */
export function SlowerFaster({ onSlower, onFaster, children }: { onSlower: () => void; onFaster: () => void; children?: ReactNode }) {
  return (
    <div className="controls-main">
      <button type="button" className="button label" onClick={onSlower}>
        <Icon name="minus" /> Slower
      </button>
      {children}
      <button type="button" className="button label" onClick={onFaster}>
        <Icon name="plus" /> Faster
      </button>
    </div>
  )
}
