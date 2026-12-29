import { useState } from 'react'
import { songKeys } from '../chords/names'
import { hasAccounts } from '../account/useAccount'
import { canPlayTogether, canShare } from '../group/useGroup'
import { askForMicrophone, canListen } from '../listen/microphone'
import { saveKey, saveListening, saveTabs, saveView, type Shown, type SongPreferences } from '../player/preferences'
import { hasTab } from '../songs/tab'
import type { Song } from '../songs/types'
import { isPublished } from '../published/api'
import { Problem } from './AddSong'
import { PublishState, ReportSong } from './Publish'
import { address } from './useRoute'
import { useScreen } from './useScreen'

/** Only for songs the user added. */
export type OwnSongActions = { onEdit: (bpm: number) => void; onDelete: () => Promise<void> }

type Props = {
  song: Song
  saved: SongPreferences
  own: OwnSongActions | false
  /** Whether the player has this song of their own here. */
  onDevice: (id: string) => boolean
  onEditHere: (published: Song, source: string) => Promise<void>
  onPlay: () => void
  onBack: () => void
}

export function SongReady({ song, saved, own, onDevice, onEditHere, onPlay, onBack }: Props) {
  useScreen('Song ready')
  const keys = songKeys(song)
  const [key, setKey] = useState(saved.key && keys.includes(saved.key) ? saved.key : song.key)
  const [view, setView] = useState(saved.view)
  const withTab = hasTab(song)
  const [tabs, setTabs] = useState(withTab && saved.tabs !== false)
  const [listening, setListening] = useState(saved.listen ?? false)
  const [refused, setRefused] = useState(false)

  async function changeListening(on: boolean) {
    setRefused(false)
    // Ask now, with a hand free, and not once the song has started.
    if (on && !(await askForMicrophone().then(() => true, () => false))) return setRefused(true)
    setListening(on)
    void saveListening(on)
  }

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
              value={tabs ? 'tabs' : view}
              onChange={(e) => {
                const next = e.target.value as Shown
                setTabs(next === 'tabs')
                if (withTab) void saveTabs(next === 'tabs')
                if (next === 'tabs') return
                setView(next)
                void saveView(next)
              }}
            >
              {withTab && <option value="tabs">Tabs</option>}
              <option value="campfire">Campfire</option>
              <option value="sheet">Sheet</option>
            </select>
          </dd>
        </div>
        {canListen() && (
          <div>
            <dt id="listen-row">Pause when I stop</dt>
            <dd>
              <select
                className="body"
                aria-labelledby="listen-row"
                value={listening ? 'on' : 'off'}
                onChange={(e) => void changeListening(e.target.value === 'on')}
              >
                <option value="off">Off</option>
                <option value="on">On</option>
              </select>
            </dd>
          </div>
        )}
      </dl>
      {listening && (
        <p className="small muted">
          The microphone is on only while a song plays. The sound stays on this device and is never recorded.
        </p>
      )}
      <Problem>{refused && "We can't use the microphone. Allow it for this site in your browser's settings, then try again."}</Problem>
      <div className="controls-main">
        <a className="button label" href={address({ screen: 'add-to-set', id: song.id })}>
          Add to set
        </a>
        {canPlayTogether && canShare(song) && (
          <a className="button label" href={address({ screen: 'together', id: song.id })}>
            Play together
          </a>
        )}
      </div>
      <button className="button main label" onClick={onPlay}>
        Play
      </button>
      {hasAccounts && (own || isPublished(song.id)) && <PublishState song={song} onDevice={onDevice} onEditHere={onEditHere} />}
      {own && <OwnSong id={song.id} onEdit={() => own.onEdit(saved.bpm ?? song.bpm)} onDelete={own.onDelete} />}
      {isPublished(song.id) && <ReportSong id={song.id} />}
    </main>
  )
}

function OwnSong({ id, onEdit, onDelete }: { id: string; onEdit: () => void; onDelete: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!asking) {
    return (
      <div className="controls-links">
        <button className="link label" onClick={onEdit}>
          Edit song
        </button>
        {hasAccounts && (
          <a className="link label" href={address({ screen: 'publish', id })}>
            Publish song
          </a>
        )}
        <button className="link label" onClick={() => setAsking(true)}>
          Delete song
        </button>
      </div>
    )
  }
  return (
    <div className="step" role="group" aria-labelledby="delete-question">
      <p className="body" id="delete-question">
        Delete this song from your device? You can't undo this.
      </p>
      <div className="controls-main">
        {/* The safe answer comes first and takes the focus. */}
        <button className="button label" autoFocus onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button className="button label" onClick={() => void onDelete().catch(() => setFailed(true))}>
          Delete
        </button>
      </div>
      <Problem>{failed && "We couldn't delete this song. Close the app, open it and try again."}</Problem>
    </div>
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
