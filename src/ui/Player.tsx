import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { loadTempo, loadView, saveTempo, saveView, type View } from '../player/preferences'
import { useTransport } from '../player/useTransport'
import type { Song } from '../songs/types'
import { CampfireView } from './CampfireView'
import { PlayerControls } from './PlayerControls'
import { SheetView } from './SheetView'

const FADE_AFTER = 3000
// Page-turn pedals send these keys.
const PEDAL_KEYS = ['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft']

type Props = { song: Song; playNow: boolean; onStop: () => void }

/** Reads the saved view and tempo, then opens the player. */
export function Player(props: Props) {
  const { id } = props.song
  const [saved, setSaved] = useState<{ view: View; bpm?: number }>()
  useEffect(() => {
    let current = true
    void Promise.all([loadView(), loadTempo(id)]).then(([view, bpm]) => {
      if (current) setSaved({ view, bpm })
    })
    return () => {
      current = false
    }
  }, [id])
  return saved && <OpenPlayer {...props} savedView={saved.view} savedBpm={saved.bpm} />
}

function OpenPlayer({ song, playNow, onStop, savedView, savedBpm }: Props & { savedView: View; savedBpm?: number }) {
  const { timeline, transport, now } = useTransport(song, savedBpm)
  const [view, setView] = useState(savedView)
  const [controlsHeight, setControlsHeight] = useState(0)
  const controls = useRef<HTMLDivElement>(null)
  const running = now.status === 'playing' || now.status === 'count-in'
  const [visible, show] = useFadingControls(running)

  useEffect(() => {
    if (playNow) transport.play()
  }, [playNow, transport])

  useLayoutEffect(() => {
    const el = controls.current!
    const measure = () => setControlsHeight(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    // Space on a focused button presses that button.
    const onButton = event.target instanceof HTMLButtonElement
    if (PEDAL_KEYS.includes(event.key) || (event.key === ' ' && !onButton)) {
      event.preventDefault()
      if (!event.repeat) transport.toggle()
    } else if (!running && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      transport.goToLine(now.line + (event.key === 'ArrowDown' ? 1 : -1))
    } else {
      show()
    }
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  function onTap(event: MouseEvent) {
    if ((event.target as Element).closest('button')) show()
    else if (running) transport.pause()
  }

  function onLine(index: number) {
    if (!running) transport.goToLine(index)
  }

  function onTempo(change: 'slower' | 'faster') {
    transport[change]()
    void saveTempo(song.id, transport.snapshot().bpm)
  }

  function onView(next: View) {
    setView(next)
    void saveView(next)
  }

  const section = timeline.lines[now.line]!.section
  const name = timeline.sections[section]!.name

  return (
    <main
      className="player"
      data-status={now.status}
      onClick={onTap}
      onPointerMove={(event) => event.pointerType === 'mouse' && show()}
    >
      <header className="player-header">
        <h1 className="heading">{now.status === 'paused' ? `Paused at ${name}` : name}</h1>
        {now.status === 'count-in' && <p className="label muted">Count-in</p>}
        <p className="beats" aria-hidden="true">
          {Array.from({ length: timeline.beatsPerBar }, (_, i) => (
            <span key={i} className={running && i === now.beat ? 'beat on' : 'beat'} />
          ))}
        </p>
      </header>
      {view === 'campfire' ? (
        <CampfireView
          timeline={timeline}
          current={now.line}
          running={running}
          controlsHeight={controlsHeight}
          slide={30 / now.bpm}
          onLine={onLine}
        />
      ) : (
        <SheetView timeline={timeline} current={now.line} running={running} onLine={onLine} />
      )}
      <PlayerControls
        ref={controls}
        visible={visible}
        status={now.status}
        bpm={now.bpm}
        sections={timeline.sections}
        section={section}
        view={view}
        transport={transport}
        onTempo={onTempo}
        onView={onView}
        onStop={onStop}
      />
    </main>
  )
}

/** Shows the controls while stopped, and for three seconds after play or any use. */
function useFadingControls(running: boolean): [boolean, () => void] {
  const [faded, setFaded] = useState(false)
  const timer = useRef(0)
  const show = useCallback(() => {
    clearTimeout(timer.current)
    setFaded(false)
    if (running) timer.current = window.setTimeout(() => setFaded(true), FADE_AFTER)
  }, [running])
  useEffect(() => {
    show()
    return () => clearTimeout(timer.current)
  }, [show])
  return [!running || !faded, show]
}
