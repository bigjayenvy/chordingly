import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { transposeSong } from '../chords/names'
import { canShare, songRef, useGroup } from '../group/useGroup'
import { addPlay, saveHighlight, saveListening, saveTabs, saveView, type Shown, type SongPreferences, type View } from '../player/preferences'
import { useListening } from '../listen/useListening'
import { useTransport } from '../player/useTransport'
import { useWakeLock } from '../player/useWakeLock'
import { withBars } from '../songs/bars'
import { hasTab } from '../songs/tab'
import type { Song } from '../songs/types'
import { ChordPopup } from './ChordPopup'
import { Icon } from './Icon'
import { PlayerControls } from './PlayerControls'
import { PlayerHeader, SongStage } from './SongStage'
import { useChordPopup } from './useChordPopup'
import { useScreen } from './useScreen'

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
  /** Only for the player's own song: keeps how long a line lasts. */
  onBars?: (line: number, bars: number) => void
  /** Only in a set: goes on to the next song. */
  onNext?: () => void
  onStop: () => void
}

export function Player({ song: given, saved, playNow, onPlayed, onBars, onNext, onStop }: Props) {
  // As it was when it was opened. A longer line is saved to the song while it
  // plays, and that must not start it over.
  const [original] = useState(given)
  const song = useMemo(() => transposeSong(original, saved.key), [original, saved.key])
  const { timeline, transport, now, change } = useTransport(song, saved.bpm)
  const [latest, setLatest] = useState(song)
  const [view, setView] = useState(saved.view)
  const [highlight, setHighlight] = useState(saved.highlight !== false)
  const withTab = hasTab(song)
  const [tabs, setTabs] = useState(withTab && saved.tabs !== false)
  const shown: Shown = tabs ? 'tabs' : view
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
  const [typing, setTyping] = useState(false)
  const [listening, setListening] = useState(saved.listen ?? false)
  const [heardStop, setHeardStop] = useState(false)
  useEffect(() => {
    if (running) setHeardStop(false)
  }, [running])
  const microphone = useListening(listening, now.status, (timeline.beatsPerBar * 60_000) / now.bpm, (ago) => {
    transport.pauseBack(ago)
    setHeardStop(true)
  })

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
  // Going on after a pause is still the same time. Playing it again is not.
  const counted = useRef(false)
  useEffect(() => {
    if (ended) counted.current = false
    else if (now.status === 'playing' && !counted.current) {
      counted.current = true
      void addPlay(original.id)
    }
  }, [ended, now.status, original.id])

  const next = useEffectEvent(() => onNext?.())
  useEffect(() => {
    if (!ended) return
    const timer = setTimeout(next, NEXT_AFTER)
    return () => clearTimeout(timer)
  }, [ended])

  // When playing together, everyone follows from here.
  const { share } = useGroup()
  const tell = useEffectEvent(() => {
    if (!canShare(original)) return share({ stage: 'private' })
    share({ stage: 'song', ...songRef(original, song.key, transport.songBpm), view: shown, playback: transport.playback() })
  })
  useEffect(() => {
    tell()
    return transport.onChange(() => tell())
  }, [transport, shown, share])

  // Both hands are on the guitar, so nobody can close the pop-up. It goes when
  // the song has moved past its line.
  const passed = openChord && running && now.line > openChord.line
  useEffect(() => {
    if (passed) closeChord()
  })

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // Typing a number moves the cursor, not the song.
    const onSwitch = event.target instanceof HTMLInputElement && event.target.type === 'checkbox'
    if (event.target instanceof HTMLInputElement && !onSwitch) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    // Space on a focused button presses that button, except on a chord, where
    // it still pauses and Enter opens the shape.
    const onButton = onSwitch || (event.target instanceof HTMLButtonElement && !event.target.dataset.chord)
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
    // Changing these is no reason to cover the song with the controls.
    if ((event.target as Element).closest('.bars-stepper, .highlight-row')) return
    if ((event.target as Element).closest('button, label')) show()
    else if (running) transport.pause()
  }

  function onLine(index: number, event: MouseEvent) {
    // A tap that opens or closes a chord does nothing else.
    if (running || openChord || (event.target as Element).closest('[data-chord]')) return
    transport.goToLine(index)
  }

  function changeBars(line: number, bars: number) {
    const next = withBars(latest, line, bars)
    setLatest(next)
    change(next)
    onBars!(line, bars)
  }

  function showTabs(on: boolean) {
    setTabs(on)
    void saveTabs(on)
  }

  function onView(next: View) {
    setView(next)
    void saveView(next)
  }

  const section = timeline.lines[now.line]!.section

  return (
    <main
      className="player"
      ref={player}
      {...listeners}
      data-status={now.status}
      onClick={onTap}
      onPointerMove={(event) => event.pointerType === 'mouse' && show()}
    >
      <PlayerHeader
        song={song}
        transport={transport}
        timeline={timeline}
        now={now}
        onBack={onStop}
        timer={shown === 'tabs' || !highlight}
        onBars={onBars && changeBars}
        // Tabs have no line to put a box around.
        highlight={shown === 'tabs' ? undefined : highlight}
        onHighlight={(on) => {
          setHighlight(on)
          void saveHighlight(on)
        }}
        note={microphone === 'on' ? 'Listening' : microphone === 'failed' ? "Can't hear you" : ''}
      >
        {running && !counting && (
          <button className="menu-button" aria-label={menu ? 'Close' : 'Menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Icon name={menu ? 'close' : 'menu'} />
          </button>
        )}
      </PlayerHeader>
      {withTab && (
        <div className="tab-switch" role="group" aria-label="Show">
          {([['Chords', false], ['Tabs', true]] as const).map(([name, on]) => (
            <button key={name} className="section-button label" aria-pressed={tabs === on} onClick={() => showTabs(on)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <SongStage
        timeline={timeline}
        now={now}
        view={shown}
        highlight={highlight}
        transport={transport}
        controlsHeight={controlsHeight}
        popupHeight={popupHeight}
        onLine={onLine}
      />
      <PlayerControls
        ref={controls}
        visible={(visible || menu || typing) && !counting}
        menu={menu}
        status={now.status}
        line={now.line}
        bars={timeline.lines[now.line]!.beats / timeline.beatsPerBar}
        heardStop={heardStop}
        listening={listening}
        onStopListening={() => {
          setListening(false)
          void saveListening(false)
        }}
        sections={timeline.sections}
        section={section}
        view={view}
        tabs={withTab ? tabs : undefined}
        onTabs={showTabs}
        transport={transport}
        onBars={onBars && changeBars}
        onTyping={(on) => {
          setTyping(on)
          // From here it fades again, as after any other use.
          show()
        }}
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
