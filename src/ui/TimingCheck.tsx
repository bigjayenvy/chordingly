import { useState } from 'react'
import { useTransport } from '../player/useTransport'
import { demoSong, librarySongs } from '../songs/library'
import type { Song } from '../songs/types'

const SONGS = [demoSong, ...librarySongs]

// Temporary: for checking the timing on a phone. Campfire View replaces it in step 4.
export function TimingCheck() {
  const [song, setSong] = useState(demoSong)
  return (
    <div className="card">
      <label className="label">
        Song{' '}
        <select
          className="label"
          value={song.id}
          onChange={(e) => setSong(SONGS.find((s) => s.id === e.target.value)!)}
        >
          {SONGS.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <Check key={song.id} song={song} />
    </div>
  )
}

function Check({ song }: { song: Song }) {
  const { timeline, transport, now } = useTransport(song)
  const line = timeline.lines[now.line]!
  const running = now.status === 'playing' || now.status === 'count-in'
  const message = {
    ready: 'Ready when you are',
    'count-in': 'Count-in',
    playing: 'Playing',
    paused: 'Paused',
    ended: 'The end',
  }[now.status]

  return (
    <div data-testid="timing">
      <p className="label">
        {timeline.sections[line.section]!.name}. {message}. {now.bpm} BPM
      </p>
      <p className="beats" aria-hidden="true">
        {Array.from({ length: timeline.beatsPerBar }, (_, i) => (
          <span key={i} className={running && i === now.beat ? 'beat on' : 'beat'} />
        ))}
      </p>
      <p className="lyric-now" data-testid="line-now">
        {line.line.lyric}
      </p>
      <p className="lyric-next next">{timeline.lines[now.line + 1]?.line.lyric ?? '\u00a0'}</p>
      <div className="buttons">
        <button className="button label" onClick={() => transport.slower()}>
          Slower
        </button>
        <button className="button main label" onClick={() => transport.toggle()}>
          {running ? 'Pause' : now.status === 'paused' ? 'Resume' : 'Play'}
        </button>
        <button className="button label" onClick={() => transport.faster()}>
          Faster
        </button>
      </div>
    </div>
  )
}
