import type { MouseEvent, ReactNode } from 'react'
import type { Shown } from '../player/preferences'
import type { Timeline } from '../player/timeline'
import type { Snapshot, Transport } from '../player/transport'
import type { Song } from '../songs/types'
import { CampfireView } from './CampfireView'
import { SheetView } from './SheetView'
import { StackedLine } from './StackedLine'
import { TabsView } from './TabsView'

// What the leader and everyone who follows both see.

type Playing = { timeline: Timeline; now: Snapshot }

const isRunning = ({ status }: Snapshot) => status === 'playing' || status === 'count-in'

/** The song's details, the section and the beat. */
export function PlayerHeader({ song, timeline, now, note, children }: Playing & {
  song: Song
  /** Such as that the microphone is on. */
  note?: string
  children?: ReactNode
}) {
  const name = timeline.sections[timeline.lines[now.line]!.section]!.name
  const paused = now.status === 'paused'
  const details = [
    song.originalArtist,
    song.key && `Key ${song.key}`,
    song.capo > 0 && `Capo ${song.capo}`,
    `${now.bpm} BPM`,
    note,
  ].filter(Boolean)
  return (
    <>
      <header className="player-header">
        <h1 className="heading">{song.title}</h1>
        {children}
        <p className="player-details small muted">{details.join(' · ')}</p>
        <p className="label" data-testid="section">
          {paused ? `Paused at ${name}` : name}
        </p>
        <p className="beats" aria-hidden="true">
          {Array.from({ length: timeline.beatsPerBar }, (_, i) => (
            <span key={i} className={isRunning(now) && i === now.beat ? 'beat on' : 'beat'} />
          ))}
        </p>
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
  transport: Transport
  controlsHeight: number
  popupHeight: number
  onLine: (index: number, event: MouseEvent) => void
}

/** The song itself, under a countdown while it counts in. */
export function SongStage({ timeline, now, view, transport, controlsHeight, popupHeight, onLine }: StageProps) {
  const running = isRunning(now)
  return (
    <div className="stage">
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
          onLine={onLine}
        />
      ) : (
        <SheetView timeline={timeline} current={now.line} running={running} onLine={onLine} />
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
