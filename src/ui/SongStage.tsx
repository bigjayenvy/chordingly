import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import type { Shown } from '../player/preferences'
import type { Timeline } from '../player/timeline'
import type { Snapshot, Transport } from '../player/transport'
import type { Song } from '../songs/types'
import { Icon } from './Icon'
import { BarsStepper } from './BarsStepper'
import { CampfireView } from './CampfireView'
import { LineTimer } from './LineTimer'
import { SheetView } from './SheetView'
import { StackedLine } from './StackedLine'
import { TabsView } from './TabsView'

// What the leader and everyone who follows both see.

type Playing = { timeline: Timeline; now: Snapshot }

const isRunning = ({ status }: Snapshot) => status === 'playing' || status === 'count-in'

/** The song's details, the section and the time left on the line. */
export function PlayerHeader({ song, timeline, transport, now, note, highlight, onHighlight, onBack, children }: Playing & {
  song: Song
  transport: Transport
  /** Such as that the microphone is on. */
  note?: string
  /** Whether the line has its box. Missing where that can't be changed. */
  highlight?: boolean
  onHighlight?: (on: boolean) => void
  /** Leaves the song. Missing where something else does. */
  onBack?: () => void
  children?: ReactNode
}) {
  const name = timeline.sections[timeline.lines[now.line]!.section]!.name
  const paused = now.status === 'paused'
  return (
    <>
      <header className="player-header">
        <div className="player-top">
          {onBack && (
            <button type="button" className="player-back" aria-label="Back" onClick={onBack}>
              <Icon name="back" />
            </button>
          )}
          <div className="player-song">
            <h1 className="heading">{song.title}</h1>
            <p className="player-details small">
              {song.originalArtist && <span className="muted">{song.originalArtist} </span>}
              {song.key && (
                <span className="tag key">
                  <Icon name="note" /> Key: {song.key}{' '}
                </span>
              )}
              {song.capo > 0 && <span className="tag">Capo {song.capo} </span>}
              <span className="tag tempo-tag">{now.bpm} BPM</span>
              {note && <span className="tag"> {note}</span>}
            </p>
          </div>
          {children}
        </div>
        <div className="player-now">
          <p className="tag label" data-testid="section">
            {paused && (
              <>
                <Icon name="pause" />
                <span className="visually-hidden">Paused at </span>
              </>
            )}
            <span>{name}</span>
          </p>
          <LineTimer transport={transport} beats={timeline.lines[now.line]!.beats} />
          {highlight !== undefined && (
            <label className="highlight-row label">
              <Icon name="highlight" />
              <span>Highlights</span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                aria-label="Highlights"
                checked={highlight}
                onChange={(event) => onHighlight!(event.target.checked)}
              />
            </label>
          )}
        </div>
      </header>
      {/* Only when it stops: speaking over the song would get in the way. */}
      <p role="status" className="visually-hidden">
        {paused ? `Paused at ${name}` : now.status === 'ended' ? "That's the song." : ''}
      </p>
    </>
  )
}

type StageProps = Playing & {
  view: Shown
  /** Whether the current line has a box around it. */
  highlight?: boolean
  transport: Transport
  controlsHeight: number
  popupHeight: number
  onLine: (index: number, event: MouseEvent) => void
  /** Only for whoever made the song. */
  onBars?: (line: number, bars: number) => void
}

/** Taps on the bars this soon after the song moved on were meant for the line before. */
const TOO_SOON = 400

/** The song itself, under a countdown while it counts in. */
export function SongStage({ timeline, now, view, highlight = true, transport, controlsHeight, popupHeight, onLine, onBars }: StageProps) {
  const running = isRunning(now)
  const movedOn = useRef(-TOO_SOON)
  const last = useRef(now.line)
  useEffect(() => {
    if (last.current !== now.line) movedOn.current = performance.now()
    last.current = now.line
  }, [now.line])
  const stepper = onBars && now.status !== 'count-in' && now.status !== 'ended' && (
    <BarsStepper
      bars={timeline.lines[now.line]!.beats / timeline.beatsPerBar}
      onChange={(bars) => performance.now() - movedOn.current > TOO_SOON && onBars(now.line, bars)}
    />
  )
  return (
    <div className={highlight ? 'stage' : 'stage plain'}>
      {view === 'tabs' ? (
        <TabsView timeline={timeline} transport={transport} current={now.line} count={now.count} controlsHeight={running ? 0 : controlsHeight} />
      ) : view === 'campfire' ? (
        <CampfireView
          timeline={timeline}
          current={now.line}
          running={running}
          controlsHeight={controlsHeight}
          popupHeight={popupHeight}
          slide={30 / now.bpm}
          stepper={stepper}
          onLine={onLine}
        />
      ) : (
        <SheetView timeline={timeline} current={now.line} running={running} stepper={stepper} onLine={onLine} />
      )}
      {/* In Tabs the first notes slide in while it counts, so nothing covers them. */}
      {now.status === 'count-in' && view !== 'tabs' && (
        <div className="countdown" aria-hidden="true">
          <div className="lyric-now line-box" data-testid="first-line">
            <StackedLine line={timeline.lines[now.line]!.line} index={now.line} still />
          </div>
          <div className="countdown-room">
            <p data-testid="countdown">{now.count}</p>
          </div>
        </div>
      )}
    </div>
  )
}
