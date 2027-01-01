import { useState } from 'react'
import { songKeys, transposeSong } from '../chords/names'
import { hasAccounts } from '../account/useAccount'
import { canPlayTogether, canShare } from '../group/useGroup'
import { askForMicrophone, canListen } from '../listen/microphone'
import { saveHighlight, saveListening, saveTabs, saveView, type Shown, type SongPreferences } from '../player/preferences'
import { hasTab } from '../songs/tab'
import type { Song } from '../songs/types'
import { isPublished } from '../published/api'
import { Problem } from './AddSong'
import { Cover } from './Cover'
import { Icon, type IconName, IN_PREMIUM, PremiumMark } from './Icon'
import { MoreMenu } from './MoreMenu'
import { PageTop } from './NavBar'
import { PublishState, ReportSong } from './Publish'
import { address } from './useRoute'
import { whatChanged } from './useLookup'
import { countSong, useOpened } from '../published/count'
import { ListenOn, ShareSong } from './ShareSong'
import { SongWords } from './SongWords'
import { useScreen } from './useScreen'
import { useSongHead } from './useSongHead'

/** Only for songs the user added. */
export type OwnSongActions = {
  /** Whether to go back to what was typed, or to keep what the lookup made of it. */
  onTyped: (use: boolean) => void
  onBars: (line: number, bars: number) => void; onEdit: (bpm: number, key?: string) => void; /** The usual tempo is right for it. */ onTempo: () => void; onDelete: () => Promise<void> }

type Props = {
  song: Song
  saved: SongPreferences
  own: OwnSongActions | false
  /** The id of the copy everyone has, when this is the writer's own. */
  everyones?: string
  /** Whether the player has this song of their own here. */
  onDevice: (id: string) => boolean
  onEditHere: (published: Song, source: string) => Promise<void>
  /** Puts the published version in place of the writer's own. */
  onTake: (published: Song, source: string) => Promise<void>
  onPlay: () => void
  onBack: () => void
}

export function SongReady({ song, saved, own, everyones, onDevice, onEditHere, onTake, onPlay, onBack }: Props) {
  useScreen('Song ready')
  useSongHead(song)
  const keys = songKeys(song)
  const key = saved.key && keys.includes(saved.key) ? saved.key : song.key
  const bpm = saved.bpm ?? song.bpm
  const [view, setView] = useState(saved.view)
  const withTab = hasTab(song)
  const [tabs, setTabs] = useState(withTab && saved.tabs !== false)
  const shown: Shown = tabs ? 'tabs' : view
  const views: [Shown, string, IconName][] = [['campfire', 'Campfire', 'fire'], ['sheet', 'Sheet', 'sheet']]
  if (withTab) views.unshift(['tabs', 'Tabs', 'guitar'])
  const [reporting, setReporting] = useState(false)
  function changeView(next: Shown) {
    setTabs(next === 'tabs')
    if (withTab) void saveTabs(next === 'tabs')
    if (next === 'tabs') return
    setView(next)
    void saveView(next)
  }
  const [highlight, setHighlight] = useState(saved.highlight !== false)
  const [listening, setListening] = useState(saved.listen ?? false)
  const [refused, setRefused] = useState(false)
  useOpened(song.id, () => countSong(song.id, 'open'))

  async function changeListening(on: boolean) {
    setRefused(false)
    // Ask now, with a hand free, and not once the song has started.
    if (on && !(await askForMicrophone().then(() => true, () => false))) return setRefused(true)
    setListening(on)
    void saveListening(on)
  }

  const publishing = <PublishState song={song} onDevice={onDevice} onEditHere={onEditHere} onTake={onTake} />
  return (
    <main className={own ? 'page ready song-page with-bar' : 'page ready song-page'}>
      <PageTop onBack={onBack}>
        {isPublished(song.id) && !reporting && (
          <button type="button" className="small" onClick={() => setReporting(true)}>
            <Icon name="flag" /> Report this song
          </button>
        )}
        {own && (
          <MoreMenu about={song.title}>
            {() => (
              <a className="label" href={address({ screen: 'edit', id: song.id, step: 'details' })}>
                <Icon name="picture" /> {song.picture ? 'Change picture' : 'Add a picture'}
              </a>
            )}
          </MoreMenu>
        )}
      </PageTop>
      {/* On top, as it may ask for something. Once all is well it moves below. */}
      {own && song.noTempo ? (
        <section className="publish-note" data-look="act" aria-label="Tempo">
          <Icon name="metronome" />
          <div className="body">
            This song has no tempo yet
            <p className="small muted">It plays at {song.bpm} BPM until you set it.</p>
          </div>
          <div className="publish-do">
            <button type="button" className="button label" onClick={own.onTempo}>
              {song.bpm} is right
            </button>
            <a className="button label" href={address({ screen: 'edit', id: song.id, step: 'tempo' })}>
              Set the tempo
            </a>
          </div>
        </section>
      ) : (
        hasAccounts && own && publishing
      )}
      {reporting && <ReportSong id={song.id} />}
      <header className="song-head">
        <Cover song={song} />
        <div>
          {/* Beside the picture there is less room. */}
          <h1 className={song.title.length > 18 ? 'heading' : 'title'}>{song.title}</h1>
          <dl className="body">
            <Credit name="Originally played by" value={song.originalArtist} link={song.artist && address({ screen: 'artist', slug: song.artist })} />
            <Credit name="Composed by" value={song.composer} />
          </dl>
        </div>
      </header>
      <dl className="tiles body">
        <Tile name="Key" icon="note" value={key ?? 'Not set'} />
        <Tile name="Capo" icon="capo" value={song.capo ? `Fret ${song.capo}` : 'None'} />
        <Tile name="Tempo" icon="metronome" value={`${Math.round(bpm)} BPM`} />
      </dl>
      <section className="view-card" aria-labelledby="view-row">
        <h2 className="label muted" id="view-row">
          View mode
        </h2>
        <div className="segments" role="radiogroup" aria-labelledby="view-row">
          {views.map(([value, name, icon]) => (
            <label key={value} className="segment-option label">
              <input type="radio" name="view" checked={shown === value} onChange={() => changeView(value)} />
              <Icon name={icon} /> {name}
            </label>
          ))}
        </div>
        {/* Tabs have no line to put a box around. */}
        {shown !== 'tabs' && (
          <label className="listen-row lit label">
            <Icon name="highlight" />
            <span>Highlights on play</span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={highlight}
              onChange={(e) => {
                setHighlight(e.target.checked)
                void saveHighlight(e.target.checked)
              }}
            />
          </label>
        )}
        {canListen() && (
          <label className="listen-row label">
            <Icon name="mic" />
            <span>Pause when I stop</span>
            <input type="checkbox" role="switch" className="switch" checked={listening} onChange={(e) => void changeListening(e.target.checked)} />
          </label>
        )}
      </section>
      {own && song.typed && (
        <div className="notes">
          <p className="body muted">{whatChanged(song.typed, song)}</p>
          <div className="controls-main">
            <button type="button" className="button label" onClick={() => own.onTyped(true)}>
              Use what I typed
            </button>
            <button type="button" className="button label" onClick={() => own.onTyped(false)}>
              That's right
            </button>
          </div>
        </div>
      )}
      {listening && (
        <p className="small muted">
          The microphone is on only while a song plays. The sound stays on this device and is never recorded.
        </p>
      )}
      <Problem>{refused && "We can't use the microphone. Allow it for this site in your browser's settings, then try again."}</Problem>
      <button className="button main label" onClick={onPlay}>
        <Icon name="play" /> Play
      </button>
      <div className="controls-main song-ways">
        <a className="button label" href={address({ screen: 'add-to-set', id: song.id })}>
          <Icon name="set" /> Add to set
        </a>
        {canPlayTogether && (canShare(song) || everyones) && (
          // Friends only have the copy that was published, so that is the one to play.
          <a className="button label" aria-description={IN_PREMIUM} href={address({ screen: 'together', id: canShare(song) ? song.id : everyones! })}>
            <Icon name="together" /> Share and Play <PremiumMark />
          </a>
        )}
      </div>
      {(song.rights !== 'private' || everyones) && (
        <div className="controls-main song-ways">
          <ShareSong song={song} id={song.rights !== 'private' ? song.id : everyones!} />
          <a className="button label" aria-label="Make a story picture" href={address({ screen: 'story', id: song.rights !== 'private' ? song.id : everyones! })}>
            <Icon name="picture" /> Story picture
          </a>
        </div>
      )}
      <ListenOn song={song} />
      {hasAccounts && !own && isPublished(song.id) && publishing}
      {own && <OwnSong id={song.id} onEdit={() => own.onEdit(saved.bpm ?? song.bpm, key)} onDelete={own.onDelete} />}
      {/* Only for songs that everyone can open. Search engines read them here too. */}
      {song.rights !== 'private' && (
        <section className="song-words sheet" aria-labelledby="song-words">
          <h2 className="heading" id="song-words">
            Chords and lyrics
          </h2>
          <SongWords song={transposeSong(song, key)} heading="h3" />
        </section>
      )}
    </main>
  )
}

function OwnSong({ id, onEdit, onDelete }: { id: string; onEdit: () => void; onDelete: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!asking) {
    return (
      <div className="bottom-bar own-bar">
        <button className="label" aria-label="Edit song" onClick={onEdit}>
          <Icon name="edit" /> Edit
        </button>
        {hasAccounts && (
          <a className="label" aria-label="Publish song" href={address({ screen: 'publish', id })}>
            <Icon name="publish" /> Publish
          </a>
        )}
        <button className="label danger" aria-label="Delete song" onClick={() => setAsking(true)}>
          <Icon name="delete" /> Delete
        </button>
      </div>
    )
  }
  return (
    <div className="bottom-bar step" role="group" aria-labelledby="delete-question">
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

function Credit({ name, value, link }: { name: string; value?: string; /** To the artist's page, which an approver has looked at. */ link?: string }) {
  if (!value) return null
  return (
    <div>
      <dt className="small muted">{name}</dt>
      <dd>
        {link ? (
          <a href={link}>
            {value} <Icon name="done" />
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}

const Tile = ({ name, icon, value }: { name: string; icon: IconName; value: string }) => (
  <div>
    <dt className="small muted">{name}</dt>
    <dd className="label">
      <Icon name={icon} /> {value}
    </dd>
  </div>
)
