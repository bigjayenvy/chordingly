import { useEffect, useRef, type Ref } from 'react'
import { BpmField } from './BpmField'
import { Icon } from './Icon'
import { SlowerFaster } from './SlowerFaster'
import { address } from './useRoute'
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
  onTempo: (change: 'slower' | 'faster' | number) => void
  onTyping: (typing: boolean) => void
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
      <div className="controls-message body muted">
        {!running && <p>{`${status === 'paused' && props.heardStop ? 'We heard you stop. ' : ''}${message[status]}`}</p>}
        <BpmField bpm={bpm} onChange={(next) => next && props.onTempo(next)} onTyping={props.onTyping} />
      </div>
      <SlowerFaster onSlower={() => props.onTempo('slower')} onFaster={() => props.onTempo('faster')}>
        {/* Only an icon, as everyone knows these two. Its name is read out. */}
        <button className="button main" aria-label={running ? 'Pause' : main[status]} onClick={() => transport.toggle()}>
          <Icon name={running ? 'pause' : 'play'} />
        </button>
      </SlowerFaster>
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
        <div className="controls-more">
          <button
            className="small"
            onClick={() => {
              transport.goToLine(0)
              transport.play()
            }}
          >
            <Icon name="top" /> Start Again
          </button>
          {props.tabs !== undefined && (
            <button className="small tab-link" onClick={() => props.onTabs(!props.tabs)}>
              <Icon name="view" /> {props.tabs ? 'Chords' : 'Tabs'}
            </button>
          )}
          {!props.tabs && (
            <button className="small" aria-label={otherView === 'sheet' ? 'Sheet View' : 'Campfire View'} onClick={() => props.onView(otherView)}>
              <Icon name="view" /> {otherView === 'sheet' ? 'Sheet' : 'Campfire'}
            </button>
          )}
          {props.listening && (
            <button className="small" onClick={props.onStopListening}>
              <Icon name="mute" /> Stop listening
            </button>
          )}
          {props.onNext && (
            <button className="small" onClick={props.onNext}>
              <Icon name="next" /> Next song
            </button>
          )}
          <button className="small" onClick={props.onStop}>
            <Icon name="stop" /> Stop
          </button>
          <a className="small" href={address({ screen: 'home' })}>
            <Icon name="home" /> Home
          </a>
        </div>
      )}
    </div>
  )
}
