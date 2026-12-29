import type { ReactNode } from 'react'
import type { RowKind } from '../songs/paste'
import { Icon } from './Icon'

const KINDS: [RowKind, string][] = [
  ['chords', 'Chords'],
  ['lyrics', 'Lyrics'],
  ['section', 'Section'],
]
const MOST_BARS = 32

type Props = {
  title: string
  kind: RowKind
  /** Missing for tab, which can't be anything else. */
  onKind?: (kind: RowKind) => void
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

export function LineEditor({ title, kind, onKind, bars, onBars, onDuplicate, onAdd, onRemove, onClose, children }: Props) {
  return (
    <div className="line-editor" role="group" aria-label={title} onKeyDown={(event) => event.key === 'Escape' && onClose()}>
      <div className="line-editor-head">
        <p className="body muted">{title}</p>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      {children}
      {onKind && (
        <fieldset className="line-editor-row">
          <legend className="body muted">Line type</legend>
          <div className="segments">
            {KINDS.map(([value, name]) => (
              <label key={value} className="segment-option label">
                <input type="radio" name="kind" checked={kind === value} onChange={() => onKind(value)} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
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
          <button type="button" className="small" onClick={onDuplicate}>
            <Icon name="copy" /> {kind === 'section' ? 'Duplicate section' : 'Duplicate'}
          </button>
          <button type="button" className="small" onClick={onAdd}>
            <Icon name="plus" /> Add New Line
          </button>
          <button type="button" className="small remove" onClick={onRemove}>
            <Icon name="delete" /> Remove
          </button>
        </div>
        <button type="button" className="button main label" onClick={onClose}>
          <Icon name="check" /> Done
        </button>
      </div>
    </div>
  )
}
