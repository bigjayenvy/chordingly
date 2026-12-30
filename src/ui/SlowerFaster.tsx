import type { ReactNode } from 'react'
import { Icon } from './Icon'

/** The two speed buttons, with whatever stands between them. */
export function SlowerFaster({ onSlower, onFaster, slowest, fastest, children }: {
  onSlower: () => void
  onFaster: () => void
  /** There is no going further. */
  slowest?: boolean
  fastest?: boolean
  children?: ReactNode
}) {
  return (
    <div className="controls-main">
      <button type="button" className="button label" aria-disabled={slowest} onClick={onSlower}>
        <Icon name="minus" /> Slower
      </button>
      {children}
      <button type="button" className="button label" aria-disabled={fastest} onClick={onFaster}>
        <Icon name="plus" /> Faster
      </button>
    </div>
  )
}
