import type { ReactNode } from 'react'
import { Icon } from './Icon'

const MOST_BARS = 32

type Props = {
  title: string
  /** A heading with everything below it. */
  section?: boolean
  /** What else this could have been, when we read it wrong. */
  others?: { name: string; onChoose: () => void }[]
  /** Missing for a heading, which takes no time. */
  bars?: number
  onBars: (bars: number) => void
  onDuplicate: () => void
  onAdd: () => void
  onRemove: () => void
  onClose: () => void
  /** What is being edited. */
  children: ReactNode
}

export function LineEditor({ title, section, others = [], bars, onBars, onDuplicate, onAdd, onRemove, onClose, children }: Props) {
  return (
    <div className="line-editor" role="group" aria-label={title} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <div className="line-editor-head">
        <p className="body muted">{title}</p>
        <div className="line-editor-tools">
          <button type="button" className="icon-button" aria-label={section ? 'Duplicate section' : 'Duplicate'} onClick={onDuplicate}>
            <Icon name="copy" />
          </button>
          <button type="button" className="icon-button remove" aria-label="Remove" onClick={onRemove}>
            <Icon name="delete" />
          </button>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
      </div>
      {children}
      {bars !== undefined && (
        <div className="line-editor-row" role="group" aria-label="How long this line lasts">
          <div>
            <p className="body muted">Duration</p>
            <p className="bar-dashes" aria-hidden="true">
              {Array.from({ length: bars }, (_, i) => (
                <span key={i} />
              ))}
            </p>
          </div>
          <div className="stepper">
            <button type="button" aria-label="Shorter" onClick={() => onBars(Math.max(1, bars - 1))}>
              <Icon name="minus" />
            </button>
            <p className="label" role="status">
              {bars} {bars === 1 ? 'bar' : 'bars'}
            </p>
            <button type="button" aria-label="Longer" onClick={() => onBars(Math.min(MOST_BARS, bars + 1))}>
              <Icon name="plus" />
            </button>
          </div>
        </div>
      )}
      <div className="line-editor-foot">
        <div>
          <button type="button" className="small" onClick={onAdd}>
            <Icon name="plus" /> Add New Line
          </button>
          {others.map(({ name, onChoose }) => (
            <button key={name} type="button" className="small" onClick={onChoose}>
              {name}
            </button>
          ))}
        </div>
        <button type="button" className="button main label" onClick={onClose}>
          <Icon name="check" /> Done
        </button>
      </div>
    </div>
  )
}
