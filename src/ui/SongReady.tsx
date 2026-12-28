import { useState } from 'react'
import { keyChoices } from '../chords/names'
import { saveKey, saveView, type SongPreferences, type View } from '../player/preferences'
import type { Song } from '../songs/types'

type Props = { song: Song; saved: SongPreferences; onPlay: () => void; onBack: () => void }

export function SongReady({ song, saved, onPlay, onBack }: Props) {
  const keys = keyChoices(song.key)
  const [key, setKey] = useState(saved.key && keys.includes(saved.key) ? saved.key : song.key)
  const [view, setView] = useState(saved.view)

  return (
    <main className="page ready">
      <button className="link label back" onClick={onBack}>
        Back
      </button>
      <h1 className="title">{song.title}</h1>
      <dl className="rows body">
        <div>
          <dt id="key-row">Key</dt>
          <dd>
            {keys.length ? (
              <select
                className="body"
                aria-labelledby="key-row"
                value={key}
                onChange={(e) => {
                  setKey(e.target.value)
                  void saveKey(song.id, e.target.value)
                }}
              >
                {keys.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            ) : (
              (song.key ?? 'Not set')
            )}
          </dd>
        </div>
        <Row name="Capo" value={song.capo ? `Fret ${song.capo}` : 'None'} />
        <Row name="Tempo" value={`${saved.bpm ?? song.bpm} BPM`} />
        <Row name="Originally played by" value={song.originalArtist} />
        <Row name="Composed by" value={song.composer} />
        <div>
          <dt id="view-row">View</dt>
          <dd>
            <select
              className="body"
              aria-labelledby="view-row"
              value={view}
              onChange={(e) => {
                setView(e.target.value as View)
                void saveView(e.target.value as View)
              }}
            >
              <option value="campfire">Campfire</option>
              <option value="sheet">Sheet</option>
            </select>
          </dd>
        </div>
      </dl>
      <button className="button main label" onClick={onPlay}>
        Play
      </button>
    </main>
  )
}

function Row({ name, value }: { name: string; value?: string }) {
  if (!value) return null
  return (
    <div>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </div>
  )
}
