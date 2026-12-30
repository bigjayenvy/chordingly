import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

const SEEN = 'chordingly-bars-guide'
const seen = () => {
  try {
    return localStorage.getItem(SEEN) === 'seen'
  } catch {
    // It would come back each time, which is worse than never.
    return true
  }
}

const BEAT = 0.5
const MOST = 8

/** Shows how bars make one line slower or faster. Opens by itself the first time. */
export function BarsGuide() {
  const [open, setOpen] = useState(() => !seen())
  return (
    <>
      <button type="button" className="link label back" onClick={() => setOpen(true)}>
        <Icon name="clock" /> Make a line slower or faster
      </button>
      {open && (
        <Guide
          onClose={() => {
            try {
              localStorage.setItem(SEEN, 'seen')
            } catch {
              // Nothing to remember it with.
            }
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

function Guide({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [bars, setBars] = useState(4)
  useEffect(() => {
    const shown = dialog.current!
    shown.showModal()
    return () => shown.close()
  }, [])
  return (
    <dialog ref={dialog} className="guide" aria-labelledby="guide-title" onCancel={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <div className="step">
        <h2 className="heading" id="guide-title">
          Make a line slower or faster
        </h2>
        <p className="body">The song keeps one tempo. Each line has its own number of bars, and that sets how long it stays.</p>
        <ol className="body">
          <li>Tap the line you want to change.</li>
          <li>
            Under <b>Duration</b>, tap <b>+</b> to make the line slower, or <b>−</b> to make it faster.
          </li>
          <li>Play the song to check it.</li>
        </ol>
        <div className="guide-try">
          <p className="small muted">Try it here</p>
          {/* Starts over with each change. */}
          <div className="guide-line sheet" key={bars}>
            <span className="guide-time" style={{ animationDuration: `${bars * 4 * BEAT}s` }} />
            <span>Bahay kubo, kahit munti</span>
          </div>
          <div className="line-editor-row" role="group" aria-label="Duration">
            <p className="body muted">{bars < 4 ? 'Faster' : bars > 4 ? 'Slower' : 'Duration'}</p>
            <div className="stepper">
              <button type="button" aria-label="Shorter" onClick={() => setBars(Math.max(1, bars - 1))}>
                <Icon name="minus" />
              </button>
              <p className="label" role="status">
                {bars} {bars === 1 ? 'bar' : 'bars'}
              </p>
              <button type="button" aria-label="Longer" onClick={() => setBars(Math.min(MOST, bars + 1))}>
                <Icon name="plus" />
              </button>
            </div>
          </div>
        </div>
        <button type="button" className="button main label" autoFocus onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  )
}
