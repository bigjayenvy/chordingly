import { useEffect, useRef, useState } from 'react'
import pick from '../../brand/logos/pick-ember.svg'
import { transposeSong } from '../chords/names'
import { hasAccounts, useAccount } from '../account/useAccount'
import { loadProfile } from '../account/useProfile'
import { NAME_LENGTH, type Shared, type SongRef } from '../group/protocol'
import { useFollow, type Following } from '../group/useFollow'
import { joinLink, leading, useGroup } from '../group/useGroup'
import { useTransport } from '../player/useTransport'
import { useWakeLock } from '../player/useWakeLock'
import { demoSong, librarySongs } from '../songs/library'
import { describe } from '../songs/sets'
import { countSong } from '../published/count'
import { fetchSong, isPublished } from '../published/api'
import type { Song } from '../songs/types'
import { readSetting, writeSetting } from '../storage/settings'
import type { MyArtist } from '../published/artist'
import { PartOfPremium } from './Premium'
import { Problem, StepPage, TextField } from './AddSong'
import { ChordPopup } from './ChordPopup'
import { CopyButton, QrCode } from './QrCode'
import { PlayerHeader, SongStage } from './SongStage'
import { useAnswer } from './Publish'
import { useChordPopup } from './useChordPopup'
import { address } from './useRoute'
import { useScreen } from './useScreen'

export const peopleFollowing = (n: number) =>
  n === 0 ? 'Nobody following yet' : n === 1 ? '1 person following' : `${n} people following`

function Credits({ song }: { song: Song }) {
  return (
    <div className="small muted">
      {song.originalArtist && <p>Originally played by: {song.originalArtist}</p>}
      {song.composer && <p>Composed by: {song.composer}</p>}
    </div>
  )
}

/** Where the leader gets the link, before starting a song or a set. */
export function PlayTogether({ about, first, notShared = 0, onStart }: {
  about: string
  /** The first song, as followers will be told about it. */
  first: { song: Song; shared: Shared }
  /** Songs in this set that stay on the leader's device. */
  notShared?: number
  onStart: () => void
}) {
  const { session, start, stop, share } = useGroup()
  const key = JSON.stringify(first.shared)
  useEffect(() => share(JSON.parse(key) as Shared), [key, share])
  // The code stays up while people scan it.
  useWakeLock(Boolean(session))

  return (
    <StepPage title="Share and Play" intro={about}>
      {first.shared.stage !== 'private' && <Credits song={first.song} />}
      {session ? (
        <>
          <QrCode link={joinLink(session.code)} label="QR code to join" />
          <p className="body join-link">{joinLink(session.code).replace(/^https?:\/\//, '')}</p>
          <div className="together-count" role="status">
            <p className="heading">{session.online ? peopleFollowing(session.followers) : 'Connecting…'}</p>
            <p className="body muted">
              {session.online ? 'They see what you see.' : "If this takes long, check your signal. We'll keep trying."}
            </p>
          </div>
          {hasAccounts && session.online && <OnMyPage key={session.code} />}
          {notShared > 0 && (
            <p className="body muted">
              {notShared === 1 ? 'One song in this set was' : `${notShared} songs in this set were`} added by you and
              {notShared === 1 ? ' stays' : ' stay'} on your device. People following won't see{' '}
              {notShared === 1 ? 'it' : 'them'}.
            </p>
          )}
          <div className="step">
            <button type="button" className="button main label" onClick={onStart}>
              Start for everyone
            </button>
            <CopyButton text={joinLink(session.code)}>Copy link</CopyButton>
          </div>
          <div className="controls-links">
            <button type="button" className="link label" onClick={stop}>
              Stop sharing
            </button>
          </div>
        </>
      ) : (
        <PartOfPremium why="With premium you can lead, and friends see your screen as you play. Following someone is always free.">
          <LeaderName onDone={start} />
        </PartOfPremium>
      )}
    </StepPage>
  )
}

const ON_MY_PAGE = 'group-on-my-page'

/** For an artist with a page: whoever opens it, such as from a poster, can join. Off until they want it. */
function OnMyPage() {
  const { state, call } = useAccount()
  const { answer } = useAnswer<MyArtist>('/artist', state !== 'out' && state !== 'loading')
  const [on, setOn] = useState<boolean>()
  const [failed, setFailed] = useState(false)
  const shown = answer?.shown
  useEffect(() => {
    void readSetting(ON_MY_PAGE).then((kept) => setOn(kept === true))
  }, [])
  useEffect(() => {
    if (!shown || !on) return
    call('PUT', '/artist/live', leading()).then(
      () => setFailed(false),
      () => setFailed(true),
    )
  }, [shown, on, call])
  if (!shown || on === undefined) return null
  return (
    <div>
      <label className="switch-row body">
        <span>
          Show on your artist page
          <span className="small muted">Anyone who opens the page or scans your gig poster can join.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          checked={on}
          onChange={({ target: { checked } }) => {
            setOn(checked)
            setFailed(false)
            void writeSetting(ON_MY_PAGE, checked)
            if (!checked) call('DELETE', '/artist/live').catch(() => setFailed(true))
          }}
        />
      </label>
      <Problem>{failed && "That didn't work. Check your connection, then turn it off and on again."}</Problem>
    </div>
  )
}

function LeaderName({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')
  useEffect(() => {
    void Promise.all([readSetting('name'), loadProfile()]).then(([saved, profile]) => {
      const known = typeof saved === 'string' ? saved : profile.name
      if (known) setName((typed) => typed || known.slice(0, NAME_LENGTH))
    })
  }, [])
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!name.trim()) return setProblem('Add your name, so people know who they follow.')
        void writeSetting('name', name.trim())
        onDone(name.trim())
      }}
    >
      <p className="body muted">
        Friends open a link and see your screen as you play. Your name and the song you're on are sent to their phones.
      </p>
      <TextField
        name="Your name"
        placeholder="Sam"
        value={name}
        problem={problem}
        onChange={(next) => {
          setProblem('')
          setName(next.slice(0, NAME_LENGTH))
        }}
      />
      <button className="button main label">Make a link</button>
    </form>
  )
}

// ---- Following

const shareable = [...librarySongs, demoSong]

/** A song that may be shared. One by a player is fetched, as it may not be on this phone. */
function useSharedSong(id = '') {
  const included = shareable.find((song) => song.id === id)
  const [fetched, setFetched] = useState<Song>()
  useEffect(() => {
    if (!isPublished(id)) return
    let current = true
    fetchSong(id).then(
      (song) => current && song !== 'gone' && setFetched(song),
      () => {},
    )
    return () => {
      current = false
    }
  }, [id])
  return included ?? (fetched?.id === id ? fetched : undefined)
}

/** The leader's screen, on someone else's phone. It has no controls. */
export function JoinGroup({ code }: { code: string }) {
  useScreen('Playing together')
  useWakeLock(true)
  const following = useFollow(code)
  const { state, name, shared } = following
  const place = shared && 'songId' in shared ? shared : undefined
  const song = useSharedSong(place?.songId)

  if (state === 'gone') return <Over title="That's it for now." text="This group has ended. Ask for a new link to join another." />
  if (state === 'full') return <Over title="This group is full." text="Try again when someone has left." />

  if (shared?.stage === 'song' && song && shared.playback.status !== 'ready') {
    // A new song, key or capo starts afresh. A new speed or place doesn't.
    return <FollowSong key={[song.id, shared.key, shared.capo].join()} {...{ following, song, shared }} />
  }
  return (
    <main className="page follow">
      <div className="follow-message">
        {state === 'joining' ? (
          <h1 className="title">Joining…</h1>
        ) : shared?.stage === 'end' ? (
          <h1 className="title">That's the set. Nice one.</h1>
        ) : shared?.stage === 'private' ? (
          <>
            <h1 className="title">A private song</h1>
            <p className="body muted">{name} is playing a song of their own. It stays on their phone. The next shared song shows here by itself.</p>
          </>
        ) : place && !song && isPublished(place.songId) ? (
          <h1 className="title">Getting the song…</h1>
        ) : place && !song ? (
          <>
            <h1 className="title">Song not found</h1>
            <p className="body muted">This phone doesn't have that song yet. Close Chordingly and open the link again to update it.</p>
          </>
        ) : shared?.stage === 'next' && song && place ? (
          <>
            <p className="body muted">Next up</p>
            <h1 className="title">{song.title}</h1>
            <p className="body muted">{about(song, place)}</p>
            <Credits song={song} />
          </>
        ) : (
          <>
            <img src={pick} alt="" />
            <h1 className="title">You're in.</h1>
            <p className="body muted">
              Waiting for {name} to start{song && ` ${song.title}`}
            </p>
            {song && <Credits song={song} />}
          </>
        )}
      </div>
      <FollowingBar following={following} />
    </main>
  )
}

const about = (song: Song, { key, capo, bpm }: SongRef) =>
  describe({ song: { ...song, capo }, key, bpm, note: '', seconds: 0 })

function Over({ title, text }: { title: string; text: string }) {
  return (
    <main className="page follow">
      <div className="follow-message">
        <img src={pick} alt="" />
        <h1 className="title">{title}</h1>
        <p className="body muted">{text}</p>
      </div>
      <a className="button main label" href={address({ screen: 'home' })}>
        Go to Chordingly
      </a>
    </main>
  )
}

function FollowingBar({ following, message }: { following: Following; message?: string }) {
  const { state, name, here, online } = following
  const trouble =
    state === 'in' && !online
      ? "Your signal dropped. We'll catch up when it's back."
      : state === 'in' && !here
        ? `${name} lost their signal. Hold on.`
        : ''
  return (
    <div>
      <p role="status" className="body follow-status">
        {trouble || message}
      </p>
      <div className="following-bar">
        <span className="label">{name ? `Following ${name}` : 'Joining…'}</span>
        <a className="link label" href={address({ screen: 'home' })}>
          Leave
        </a>
      </div>
    </div>
  )
}

function FollowSong({ following, song: original, shared }: {
  following: Following
  song: Song
  shared: Extract<Shared, { stage: 'song' }>
}) {
  const [song] = useState(() => ({ ...transposeSong(original, shared.key), capo: shared.capo }))
  const { timeline, transport, now } = useTransport(song)
  const player = useRef<HTMLElement>(null)
  const { open, close, handleClick, listeners } = useChordPopup()
  const [popupHeight, setPopupHeight] = useState(0)
  const { id } = original
  // Playing along at a gig is playing too.
  useEffect(() => countSong(id, 'play'), [id])
  useEffect(() => transport.follow(shared.playback, shared.bpm), [transport, shared])
  const passed = open && now.line > open.line
  useEffect(() => {
    if (passed) close()
  })

  const { name } = following
  const message = { paused: `${name} paused the song.`, ended: "That's the song. Nice one." }
  return (
    // Chord shapes still open here, as they are only for this player.
    <main className="player following" ref={player} {...listeners} data-status={now.status} onClick={handleClick}>
      <PlayerHeader song={song} transport={transport} timeline={timeline} now={now} timer={shared.view === 'tabs'} />
      <SongStage
        timeline={timeline}
        now={now}
        view={shared.view}
        transport={transport}
        controlsHeight={0}
        popupHeight={popupHeight}
        onLine={() => {}}
      />
      <footer>
        <Credits song={song} />
        <FollowingBar
          following={following}
          message={now.status === 'paused' || now.status === 'ended' ? message[now.status] : undefined}
        />
      </footer>
      {open && <ChordPopup chord={open} tuning={song.tuning} player={player} onHeight={setPopupHeight} onLost={close} />}
    </main>
  )
}
