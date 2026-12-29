import { useEffect, useRef, useState } from 'react'
import pick from '../../brand/logos/pick-ember.svg'
import { transposeSong } from '../chords/names'
import { NAME_LENGTH, type Shared, type SongRef } from '../group/protocol'
import { useFollow, type Following } from '../group/useFollow'
import { joinLink, useGroup } from '../group/useGroup'
import { useTransport } from '../player/useTransport'
import { useWakeLock } from '../player/useWakeLock'
import { demoSong, librarySongs } from '../songs/library'
import { describe } from '../songs/sets'
import type { Song } from '../songs/types'
import { readSetting, writeSetting } from '../storage/settings'
import { StepPage, TextField } from './AddSong'
import { ChordPopup } from './ChordPopup'
import { PlayerHeader, SongStage } from './SongStage'
import { useChordPopup } from './useChordPopup'
import { address } from './useRoute'
import { useScreen } from './useScreen'
import { useSweep } from './useSweep'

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
    <StepPage title="Play together" intro={about}>
      {first.shared.stage !== 'private' && <Credits song={first.song} />}
      {session ? (
        <>
          <JoinCode link={joinLink(session.code)} />
          <div className="together-count" role="status">
            <p className="heading">{session.online ? peopleFollowing(session.followers) : 'Connecting…'}</p>
            <p className="body muted">
              {session.online ? 'They see what you see.' : "If this takes long, check your signal. We'll keep trying."}
            </p>
          </div>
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
            <CopyLink link={joinLink(session.code)} />
          </div>
          <div className="controls-links">
            <button type="button" className="link label" onClick={stop}>
              Stop sharing
            </button>
          </div>
        </>
      ) : (
        <LeaderName onDone={start} />
      )}
    </StepPage>
  )
}

function LeaderName({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState('')
  const [problem, setProblem] = useState('')
  useEffect(() => {
    void readSetting('name').then((saved) => {
      if (typeof saved === 'string') setName((typed) => typed || saved)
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

/** Made on this device. No service sees the link. */
function JoinCode({ link }: { link: string }) {
  const [dots, setDots] = useState<{ size: number; path: string }>()
  useEffect(() => {
    let current = true
    void import('qrcode-generator').then(({ default: qrcode }) => {
      const code = qrcode(0, 'M')
      code.addData(link)
      code.make()
      const size = code.getModuleCount()
      let path = ''
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (code.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
      if (current) setDots({ size, path })
    })
    return () => {
      current = false
    }
  }, [link])
  return (
    <div className="join-code">
      {/* Scanners need the empty border. */}
      <svg viewBox={dots ? `-4 -4 ${dots.size + 8} ${dots.size + 8}` : '0 0 1 1'} role="img" aria-label="QR code to join">
        {dots && <path d={dots.path} />}
      </svg>
      <p className="body join-link">{link.replace(/^https?:\/\//, '')}</p>
    </div>
  )
}

function CopyLink({ link }: { link: string }) {
  const [done, setDone] = useState<boolean>()
  return (
    <button
      type="button"
      className="button label"
      onClick={() =>
        navigator.clipboard.writeText(link).then(
          () => setDone(true),
          () => setDone(false),
        )
      }
    >
      <span role="status">
        {done === undefined ? 'Copy link' : done ? 'Copied' : "Couldn't copy. Hold the link above instead."}
      </span>
    </button>
  )
}

// ---- Following

const shareable = [...librarySongs, demoSong]

/** The leader's screen, on someone else's phone. It has no controls. */
export function JoinGroup({ code }: { code: string }) {
  useScreen('Playing together')
  useWakeLock(true)
  const following = useFollow(code)
  const { state, name, shared } = following

  if (state === 'gone') return <Over title="That's it for now." text="This group has ended. Ask for a new link to join another." />
  if (state === 'full') return <Over title="This group is full." text="Try again when someone has left." />

  const place = shared && 'songId' in shared ? shared : undefined
  const song = shareable.find((s) => s.id === place?.songId)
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
            <h1 className="title">{name} is playing a song of their own.</h1>
            <p className="body muted">It stays on their phone. The next shared song shows here by itself.</p>
          </>
        ) : place && !song ? (
          <>
            <h1 className="title">This phone doesn't have that song yet.</h1>
            <p className="body muted">Close Chordingly and open the link again to update it.</p>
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
  useEffect(() => transport.follow(shared.playback, shared.bpm), [transport, shared])
  useSweep(player, transport)
  const passed = open && now.line > open.line
  useEffect(() => {
    if (passed) close()
  })

  const { name } = following
  const message = { paused: `${name} paused the song.`, ended: "That's the song. Nice one." }
  return (
    // Chord shapes still open here, as they are only for this player.
    <main className="player following" ref={player} {...listeners} data-status={now.status} onClick={handleClick}>
      <PlayerHeader song={song} timeline={timeline} now={now} />
      <SongStage
        timeline={timeline}
        now={now}
        view={shared.view}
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
      {open && <ChordPopup chord={open} player={player} onHeight={setPopupHeight} onLost={close} />}
    </main>
  )
}
