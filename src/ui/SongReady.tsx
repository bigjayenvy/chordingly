import { useState } from 'react'
import { songKeys } from '../chords/names'
import { hasAccounts } from '../account/useAccount'
import { canPlayTogether, canShare } from '../group/useGroup'
import { askForMicrophone, canListen } from '../listen/microphone'
import { saveListening, saveTabs, saveView, type Shown, type SongPreferences } from '../player/preferences'
import { hasTab } from '../songs/tab'
import type { Song } from '../songs/types'
import { isPublished } from '../published/api'
import { Problem } from './AddSong'
import { Icon } from './Icon'
import { PublishState, ReportSong } from './Publish'
import { address } from './useRoute'
import { useScreen } from './useScreen'

/** Only for songs the user added. */
export type OwnSongActions = { onTempo: (bpm: number) => void; onEdit: (bpm: number, key?: string) => void; onDelete: () => Promise<void> }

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
  const key = saved.key && keys.includes(saved.key) ? saved.key : song.key
  const bpm = saved.bpm ?? song.bpm
  // "100 BPM, Intro 80": only the sections that differ, and each name once.
  const others = song.sections.flatMap((s) => (s.bpm && s.bpm !== song.bpm ? `${s.name} ${Math.round((s.bpm * bpm) / song.bpm)}` : []))
  const tempo = [`${Math.round(bpm)} BPM`, ...new Set(others)].join(', ')
  const [view, setView] = useState(saved.view)
  const withTab = hasTab(song)
  const [tabs, setTabs] = useState(withTab && saved.tabs !== false)
  const shown: Shown = tabs ? 'tabs' : view
  const views: [Shown, string][] = [['campfire', 'Campfire'], ['sheet', 'Sheet']]
  if (withTab) views.unshift(['tabs', 'Tabs'])
  function changeView(next: Shown) {
    setTabs(next === 'tabs')
    if (withTab) void saveTabs(next === 'tabs')
    if (next === 'tabs') return
    setView(next)
    void saveView(next)
  }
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
        <Row name="Key" value={key ?? 'Not set'} />
        <Row name="Capo" value={song.capo ? `Fret ${song.capo}` : 'None'} />
        <Row name="Tempo" value={tempo} />
        <Row name="Originally played by" value={song.originalArtist} />
        <Row name="Composed by" value={song.composer} />
        <div>
          <dt id="view-row">View</dt>
          <dd>
            <div className="choices" role="radiogroup" aria-labelledby="view-row">
              {views.map(([value, name]) => (
                <label key={value} className="theme-option label">
                  <input type="radio" name="view" checked={shown === value} onChange={() => changeView(value)} />
                  {name}
                </label>
              ))}
            </div>
          </dd>
        </div>
        {canListen() && (
          <div>
            <dt id="listen-row">Pause when I stop</dt>
            <dd>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                aria-labelledby="listen-row"
                checked={listening}
                onChange={(e) => void changeListening(e.target.checked)}
              />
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
      <button className="button main label" onClick={onPlay}>
        <Icon name="play" /> Play
      </button>
      <div className="controls-main">
        <a className="button label" href={address({ screen: 'add-to-set', id: song.id })}>
          <Icon name="set" /> Add to set
        </a>
        {canPlayTogether && canShare(song) && (
          <a className="button label" href={address({ screen: 'together', id: song.id })}>
            <Icon name="together" /> Play together
          </a>
        )}
      </div>
      {hasAccounts && (own || isPublished(song.id)) && <PublishState song={song} onDevice={onDevice} onEditHere={onEditHere} />}
      {own && <OwnSong id={song.id} onEdit={() => own.onEdit(saved.bpm ?? song.bpm, key)} onDelete={own.onDelete} />}
      {!own && (
        <div className="controls-links">
          <a className="link label" href={address({ screen: 'adjust', id: song.id })}>
            <Icon name="edit" /> Edit key and tempo
          </a>
        </div>
      )}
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
          <Icon name="edit" /> Edit song
        </button>
        {hasAccounts && (
          <a className="link label" href={address({ screen: 'publish', id })}>
            <Icon name="publish" /> Publish song
          </a>
        )}
        <button className="link label" onClick={() => setAsking(true)}>
          <Icon name="delete" /> Delete song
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
