import { useEffect, useRef, type Ref } from 'react'
import type { Status, Transport } from '../player/transport'
import type { View } from '../player/preferences'

type Props = {
  ref: Ref<HTMLDivElement>
  visible: boolean
  /** Opened from the menu button, so show everything. */
  menu: boolean
  status: Status
  bpm: number
  /** Paused because the player stopped. */
  heardStop: boolean
  listening: boolean
  onStopListening: () => void
  sections: { name: string }[]
  section: number
  view: View
  /** Whether tab is showing. Missing when the song has none. */
  tabs?: boolean
  onTabs: (on: boolean) => void
  transport: Transport
  onTempo: (change: 'slower' | 'faster') => void
  onView: (view: View) => void
  onNext?: () => void
  onStop: () => void
}

export function PlayerControls(props: Props) {
  const { status, bpm, sections, section, view, transport, visible } = props
  const running = status === 'playing' || status === 'count-in'
  const otherView: View = view === 'campfire' ? 'sheet' : 'campfire'
  const row = useRef<HTMLDivElement>(null)

  // Keep the current section's button in sight when there are many.
  useEffect(() => {
    const el = row.current!
    const button = el.children[section] as HTMLElement | undefined
    if (button) el.scrollLeft = button.offsetLeft - (el.clientWidth - button.offsetWidth) / 2
  }, [section, visible])

  const message = { ready: 'Ready when you are.', paused: 'Ready when you are.', ended: "That's the song. Nice one." }
  const main = { ready: 'Play', paused: 'Resume', ended: 'Play again' }

  return (
    <div className={running ? 'controls running' : 'controls'} ref={props.ref} inert={!visible} data-testid="controls">
      <p className="controls-message body muted">
        {!running && `${status === 'paused' && props.heardStop ? 'We heard you stop. ' : ''}${message[status]} `}
        <span className="bpm">{bpm} BPM</span>
      </p>
      <div className="controls-main">
        <button className="button label" onClick={() => props.onTempo('slower')}>
          Slower
        </button>
        <button className="button main label" onClick={() => transport.toggle()}>
          {running ? 'Pause' : main[status]}
        </button>
        <button className="button label" onClick={() => props.onTempo('faster')}>
          Faster
        </button>
      </div>
      <div className="controls-sections" ref={row}>
        {sections.map(({ name }, i) => (
          <button
            key={i}
            className="section-button label"
            aria-current={i === section || undefined}
            onClick={() => transport.goToSection(i)}
          >
            {name}
          </button>
        ))}
      </div>
      {(!running || props.menu) && (
        <div className="controls-links">
          <button
            className="link label"
            onClick={() => {
              transport.goToLine(0)
              transport.play()
            }}
          >
            From the top
          </button>
          {props.tabs !== undefined && (
            <button className="link label tab-link" onClick={() => props.onTabs(!props.tabs)}>
              {props.tabs ? 'Chords' : 'Tabs'}
            </button>
          )}
          {!props.tabs && (
            <button className="link label" onClick={() => props.onView(otherView)}>
              {otherView === 'sheet' ? 'Sheet View' : 'Campfire View'}
            </button>
          )}
          {props.listening && (
            <button className="link label" onClick={props.onStopListening}>
              Stop listening
            </button>
          )}
          {props.onNext && (
            <button className="link label" onClick={props.onNext}>
              Next song
            </button>
          )}
          <button className="link label" onClick={props.onStop}>
            Stop
          </button>
        </div>
      )}
    </div>
  )
}
