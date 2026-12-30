import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { StackedLine } from './StackedLine'

const KEPT = 'chordingly-bars-guide'
/** Whether the player asked not to see it by itself any more. */
export const guideIsOff = () => {
  try {
    return localStorage.getItem(KEPT) === 'off'
  } catch {
    // They couldn't turn it off, which is worse than never seeing it.
    return true
  }
}
function turnOff(off: boolean) {
  try {
    if (off) localStorage.setItem(KEPT, 'off')
    else localStorage.removeItem(KEPT)
  } catch {
    // Nothing to remember it with.
  }
}

// In the public domain, with the chords our own version has.
const SAMPLE = {
  lyric: 'Amazing grace, how sweet',
  chords: [
    { name: 'G', at: 1 },
    { name: 'C', at: 19 },
  ],
}
const BEAT = 0.5
const MOST = 8

export const GuideLink = ({ onOpen }: { onOpen: () => void }) => (
  <button type="button" className="link label back" onClick={onOpen}>
    <Icon name="clock" /> How to make a line slower or faster
  </button>
)

/** Shows how bars make one line slower or faster. */
export function BarsGuide({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [bars, setBars] = useState(4)
  const [tried, setTried] = useState(false)
  const [off, setOff] = useState(guideIsOff)
  const change = (next: number) => {
    setTried(true)
    setBars(Math.min(MOST, Math.max(1, next)))
  }
  useEffect(() => {
    const shown = dialog.current!
    shown.showModal()
    // Otherwise the first button gets it, with a ring around it.
    title.current!.focus()
    return () => shown.close()
  }, [])
  return (
    <dialog ref={dialog} className="guide" aria-labelledby="guide-title" onCancel={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <div className="step">
        <h2 className="heading" id="guide-title" ref={title} tabIndex={-1}>
          How to make a line slower or faster
        </h2>
        <p className="body">The song keeps one tempo. Each line has its own number of bars, and that sets how long it stays.</p>
        <div className="guide-try">
          {/* It has done its work once someone tries. */}
          <p className={tried ? 'small muted' : 'small muted blink'}>Try it here</p>
          {/* Starts over with each change. */}
          <div className="guide-line sheet" key={bars}>
            <span className="guide-time" style={{ animationDuration: `${bars * 4 * BEAT}s` }} />
            <div>
              <StackedLine line={SAMPLE} index={0} still />
            </div>
          </div>
          <div className="line-editor-row" role="group" aria-label="Duration">
            <p className="body muted">{bars < 4 ? 'Faster' : bars > 4 ? 'Slower' : 'Duration'}</p>
            <div className="stepper">
              <button type="button" aria-label="Shorter" onClick={() => change(bars - 1)}>
                <Icon name="minus" />
              </button>
              <p className="label" role="status">
                {bars} {bars === 1 ? 'bar' : 'bars'}
              </p>
              <button type="button" aria-label="Longer" onClick={() => change(bars + 1)}>
                <Icon name="plus" />
              </button>
            </div>
          </div>
        </div>
        <label className="tick body">
          <input
            type="checkbox"
            checked={off}
            onChange={(event) => {
              setOff(event.target.checked)
              turnOff(event.target.checked)
            }}
          />
          <span>Do not show again</span>
        </label>
        <button type="button" className="button main label" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  )
}
