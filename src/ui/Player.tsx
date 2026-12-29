import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { transposeSong } from '../chords/names'
import { saveView, type SongPreferences, type View } from '../player/preferences'
import { useTransport } from '../player/useTransport'
import { useWakeLock } from '../player/useWakeLock'
import type { Song } from '../songs/types'
import { CampfireView } from './CampfireView'
import { ChordPopup } from './ChordPopup'
import { PlayerControls } from './PlayerControls'
import { SheetView } from './SheetView'
import { StackedLine } from './StackedLine'
import { useChordPopup } from './useChordPopup'
import { useScreen } from './useScreen'
import { useSweep } from './useSweep'

const FADE_AFTER = 3000
/** Lets the last chord ring before a set moves on. */
const NEXT_AFTER = 2000
// Page-turn pedals send these keys.
export const PEDAL_KEYS = ['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft']

type Props = {
  song: Song
  saved: SongPreferences
  playNow: boolean
  onPlayed: () => void
  onTempo: (bpm: number) => void
  /** Only in a set: goes on to the next song. */
  onNext?: () => void
  onStop: () => void
}

export function Player({ song: original, saved, playNow, onPlayed, onTempo: keepTempo, onNext, onStop }: Props) {
  const song = useMemo(() => transposeSong(original, saved.key), [original, saved.key])
  const { timeline, transport, now } = useTransport(song, saved.bpm)
  const [view, setView] = useState(saved.view)
  const player = useRef<HTMLElement>(null)
  const { open: openChord, close: closeChord, handleClick, listeners } = useChordPopup()
  const [popupHeight, setPopupHeight] = useState(0)
  const [controlsHeight, setControlsHeight] = useState(0)
  const controls = useRef<HTMLDivElement>(null)
  const running = now.status === 'playing' || now.status === 'count-in'
  const counting = now.status === 'count-in'
  const [visible, show] = useFadingControls(running)
  // The menu stays open until it is closed, or the song stops or starts.
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [running])
  useSweep(player, transport)

  useWakeLock(running)
  useScreen('Player')

  useEffect(() => {
    if (!playNow) return
    // Count from when the player can be seen, so a slow phone doesn't miss the 4.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => transport.play())
    })
    return () => cancelAnimationFrame(frame)
  }, [playNow, transport])

  useLayoutEffect(() => {
    const el = controls.current!
    const measure = () => setControlsHeight(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // A song counts as recent once it has started, not when it is only opened.
  const played = useEffectEvent(onPlayed)
  useEffect(() => {
    if (running) played()
  }, [running])

  const ended = now.status === 'ended'
  const next = useEffectEvent(() => onNext?.())
  useEffect(() => {
    if (!ended) return
    const timer = setTimeout(next, NEXT_AFTER)
    return () => clearTimeout(timer)
  }, [ended])

  // Both hands are on the guitar, so nobody can close the pop-up. It goes when
  // the song has moved past its line.
  const passed = openChord && running && now.line > openChord.line
  useEffect(() => {
    if (passed) closeChord()
  })

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    // Space on a focused button presses that button, except on a chord, where
    // it still pauses and Enter opens the shape.
    const onButton = event.target instanceof HTMLButtonElement && !event.target.dataset.chord
    if (event.key === 'Escape' && openChord) return closeChord()
    if (PEDAL_KEYS.includes(event.key) || (event.key === ' ' && !onButton)) {
      event.preventDefault()
      if (event.repeat) return
      if (ended && onNext) onNext()
      else transport.toggle()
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
    if (handleClick(event)) return
    if ((event.target as Element).closest('button')) show()
    else if (running) transport.pause()
  }

  function onLine(index: number, event: MouseEvent) {
    // A tap that opens or closes a chord does nothing else.
    if (running || openChord || (event.target as Element).closest('[data-chord]')) return
    transport.goToLine(index)
  }

  function onTempo(change: 'slower' | 'faster') {
    transport[change]()
    keepTempo(transport.snapshot().bpm)
  }

  function onView(next: View) {
    setView(next)
    void saveView(next)
  }

  const section = timeline.lines[now.line]!.section
  const name = timeline.sections[section]!.name
  const details = [
    song.originalArtist,
    song.key && `Key ${song.key}`,
    song.capo > 0 && `Capo ${song.capo}`,
    `${now.bpm} BPM`,
  ].filter(Boolean)

  return (
    <main
      className="player"
      ref={player}
      {...listeners}
      data-status={now.status}
      onClick={onTap}
      onPointerMove={(event) => event.pointerType === 'mouse' && show()}
    >
      <header className="player-header">
        <h1 className="heading">{song.title}</h1>
        {running && !counting && (
          <button className="menu-button label" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {menu ? 'Close' : 'Menu'}
          </button>
        )}
        <p className="player-details small muted">{details.join(' · ')}</p>
        <p className="label" data-testid="section">
          {now.status === 'paused' ? `Paused at ${name}` : name}
        </p>
        <p className="beats" aria-hidden="true">
          {Array.from({ length: timeline.beatsPerBar }, (_, i) => (
            <span key={i} className={running && i === now.beat ? 'beat on' : 'beat'} />
          ))}
        </p>
      </header>
      {/* Only when it stops: speaking over the song would get in the way. */}
      <p role="status" className="visually-hidden">
        {now.status === 'paused' ? `Paused at ${name}` : now.status === 'ended' ? "That's the song." : ''}
      </p>
      <div className="stage">
        {view === 'campfire' ? (
          <CampfireView
            timeline={timeline}
            current={now.line}
            running={running}
            controlsHeight={controlsHeight}
            popupHeight={popupHeight}
            slide={30 / now.bpm}
            onLine={onLine}
          />
        ) : (
          <SheetView timeline={timeline} current={now.line} running={running} onLine={onLine} />
        )}
        {counting && (
          <div className="countdown" aria-hidden="true">
            <div className="lyric-now" data-testid="first-line">
              <StackedLine line={timeline.lines[now.line]!.line} index={now.line} still />
            </div>
            <div className="countdown-room">
              <p data-testid="countdown">{now.count}</p>
            </div>
          </div>
        )}
      </div>
      <PlayerControls
        ref={controls}
        visible={(visible || menu) && !counting}
        menu={menu}
        status={now.status}
        bpm={now.bpm}
        sections={timeline.sections}
        section={section}
        view={view}
        transport={transport}
        onTempo={onTempo}
        onView={onView}
        onNext={onNext}
        onStop={onStop}
      />
      {openChord && <ChordPopup chord={openChord} player={player} onHeight={setPopupHeight} onLost={closeChord} />}
    </main>
  )
}

/** Shows the controls while stopped, and for three seconds after any use. */
function useFadingControls(running: boolean): [boolean, () => void] {
  const [faded, setFaded] = useState(false)
  const timer = useRef(0)
  const show = useCallback(() => {
    clearTimeout(timer.current)
    setFaded(false)
    if (running) timer.current = window.setTimeout(() => setFaded(true), FADE_AFTER)
  }, [running])
  useEffect(() => {
    // The countdown takes over as play starts, so they go at once.
    setFaded(running)
    return () => clearTimeout(timer.current)
  }, [running])
  return [!running || !faded, show]
}
