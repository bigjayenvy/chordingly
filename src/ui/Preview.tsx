import { useEffect, useRef, useState } from 'react'
import { useTransport } from '../player/useTransport'
import { useWakeLock } from '../player/useWakeLock'
import { withBars } from '../songs/bars'
import type { Song } from '../songs/types'
import { Icon } from './Icon'
import { PlayerHeader, SongStage } from './SongStage'

type Props = {
  song: Song
  /** Keeps how long a line lasts, when that may be changed here. */
  onBars?: (line: number, bars: number) => void
  onClose: () => void
}

/** Plays a song, or a part of one, before it is saved or published. */
export function Preview({ song: given, onBars, onClose }: Props) {
  // As it was when it was opened. Changing a line must not start it over.
  const [song] = useState(given)
  const [latest, setLatest] = useState(song)
  const { timeline, transport, now, change } = useTransport(song)
  const dialog = useRef<HTMLDialogElement>(null)
  const running = now.status === 'playing' || now.status === 'count-in'
  useWakeLock(running)
  useEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
    transport.play()
    return () => transport.pause()
  }, [transport])

  function changeBars(line: number, bars: number) {
    const next = withBars(latest, line, bars)
    setLatest(next)
    change(next)
    onBars!(line, bars)
  }
  return (
    <dialog ref={dialog} className="preview" aria-label={`Preview of ${song.title}`} onClose={onClose}>
      <div className="player" data-status={now.status}>
        <PlayerHeader song={song} timeline={timeline} transport={transport} now={now} />
        <SongStage
          timeline={timeline}
          now={now}
          view="sheet"
          transport={transport}
          controlsHeight={0}
          popupHeight={0}
          onLine={(line) => !running && transport.goToLine(line)}
          onBars={onBars && changeBars}
        />
        <div className="controls-main">
          <button type="button" className="button label" onClick={() => dialog.current!.close()}>
            Close
          </button>
          <button type="button" className="button main label" onClick={() => transport.toggle()}>
            <Icon name={running ? 'pause' : 'play'} /> {running ? 'Pause' : now.status === 'ended' ? 'Play again' : 'Play'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
