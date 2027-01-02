import { useEffect, useState, type ReactNode } from 'react'
import { useAccount } from '../account/useAccount'
import { ArtistLinks } from './Artist'
import { artistPictureText, pictureText } from '../published/picture'
import type { ToReview } from '../published/protocol'
import type { Song } from '../songs/types'
import { Problem, StepPage, TextField } from './AddSong'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { Preview } from './Preview'
import { Again, Tick, toSend, TRY_AGAIN, useAnswer } from './Publish'
import { ListenOn } from './ShareSong'
import { tuningName } from '../songs/tuning'
import { SongWords } from './SongWords'
import { address, goTo } from './useRoute'

/** A song that waits, as the approver has it now. */
export type Reviewed = { id: string; version: number; song: Song; changed: boolean }

/** For those who approve songs. The server lets nobody else in. */
export function ReviewSongs() {
  const { state, number, toReview, call } = useAccount()
  const reviewer = toReview !== undefined
  const { answer, failed, again } = useAnswer<ToReview>('/review', reviewer)
  const decide = async (id: string, body: { version?: number } & Decision) => {
    try {
      await call('POST', `/review/${id}`, body)
    } finally {
      // Also after a clash, to show the newer version.
      await again()
    }
  }
  // Songs from before links had pictures get theirs while an approver is here.
  const unpictured = answer?.unpictured
  useEffect(() => {
    if (!unpictured?.length) return
    void (async () => {
      for (const song of unpictured) {
        const picture = await pictureText(song, song.picture)
        if (picture) await call('PUT', `/review/${song.id}/picture`, { picture })
      }
    })().catch(() => {})
  }, [unpictured, call])
  const letPublish = async (owner: string) => {
    await call('DELETE', `/stopped/${owner}`)
    await again()
  }
  const page = (children: ReactNode) => (
    <StepPage title="To approve" intro="Nobody sees these until you say yes." back={() => goTo({ screen: 'account' })}>
      {children}
    </StepPage>
  )
  // Who may review is only known once the server has answered.
  if (state === 'loading' || (state !== 'out' && !number)) return page(<p className="body muted">One moment…</p>)
  if (!reviewer) return page(<p className="body">This page is only for people who approve songs.</p>)
  if (!answer) return page(failed ? <Again onAgain={again} /> : <p className="body muted">One moment…</p>)
  // A server from before this list existed leaves it out.
  const { waiting, reported, stopped = [], artists = [] } = answer
  return page(
    <>
      {!waiting.length && !reported.length && !artists.length && <p className="heading">All done.</p>}
      {reported.map(({ id, title, reasons }) => (
        <section key={id} className="review step" aria-label={`Reports about ${title}`}>
          <header>
            <h2 className="heading">{title}</h2>
            <p className="body muted">{reasons.length === 1 ? 'Reported once' : `Reported ${reasons.length} times`}</p>
          </header>
          <ul className="reasons body">
            {reasons.map((reason, i) => (
              <li key={i}>{reason}</li>
            ))}
          </ul>
          <a className="link label back" href={address({ screen: 'song', id })}>
            Open the song
          </a>
          <Decide yes="Keep it up" no="Take it down" onDecide={(decision) => decide(id, decision)} />
        </section>
      ))}
      {artists.length > 0 && <h2 className="heading">Artist pages</h2>}
      {artists.map(({ id, version, page, update }) => (
        <section key={`${id} ${version}`} className="review step" aria-label={`Page of ${page.name}`}>
          <header>
            <h3 className="heading">{page.name}</h3>
            <p className="small muted">{update ? 'A new version of a page that is already up' : 'A new page'}</p>
          </header>
          {page.photo && <img className="artist-photo" src={`data:image/jpeg;base64,${page.photo}`} alt={`Sent by ${page.name}`} />}
          {page.about && <p className="body">{page.about}</p>}
          <ArtistLinks links={page.links} />
          <Decide
            yes="Show this page"
            no="Don't show it"
            stops={false}
            onDecide={async (decision) => {
              const picture = decision.yes ? await artistPictureText(page) : undefined
              try {
                await call('POST', `/review-artist/${id}`, { version, ...decision, picture })
              } finally {
                await again()
              }
            }}
          />
        </section>
      ))}
      {waiting.length > 0 && (
        <section>
        <h2 className="heading">Songs</h2>
        <ul className="songs">
          {waiting.map(({ id, song, update }) => (
            <li key={id}>
              <a className="song" href={address({ screen: 'review', id })}>
                <span className="label">{song.title}</span>
                <span className="small muted song-credit">
                  {song.composer}
                  {update && ' · New version'}
                </span>
              </a>
            </li>
          ))}
        </ul>
        </section>
      )}
      {stopped.length > 0 && (
        <section className="step">
          <h2 className="heading">Writers who can't publish</h2>
          {stopped.map((writer) => (
            <Stopped key={writer.owner} {...writer} onLet={() => letPublish(writer.owner)} />
          ))}
        </section>
      )}
    </>,
  )
}

/** One song that waits: read it, play it, put it right, and decide. */
export function ReviewSong({ id, reviewed, onEdit, onForget }: {
  id: string
  /** The song the approver has changed, if any. */
  reviewed?: Reviewed
  onEdit: (song: Reviewed) => void
  onForget: () => void
}) {
  const { state, number, toReview, call } = useAccount()
  const { answer, failed, again } = useAnswer<ToReview>('/review', toReview !== undefined)
  const [playing, setPlaying] = useState(false)
  const back = () => goTo({ screen: 'review' })
  const item = answer?.waiting.find((one) => one.id === id)
  // The writer may have sent a newer one meanwhile, which was not what was changed.
  const mine = item && reviewed?.id === id && reviewed.version === item.version && reviewed.changed ? reviewed : undefined
  const song = mine?.song ?? item?.song
  const page = (children: ReactNode) => (
    <StepPage title={song?.title ?? 'To approve'} screen="Song to approve" intro={song ? `Written by ${song.composer}` : ''} back={back}>
      {children}
    </StepPage>
  )
  if (state === 'loading' || (state !== 'out' && !number)) return page(<p className="body muted">One moment…</p>)
  if (toReview === undefined) return page(<p className="body">This page is only for people who approve songs.</p>)
  if (!answer) return page(failed ? <Again onAgain={again} /> : <p className="body muted">One moment…</p>)
  if (!item || !song) {
    return page(
      <>
        <p className="body">This song isn't waiting any more.</p>
        <a className="button label" href={address({ screen: 'review' })}>
          See the others
        </a>
      </>,
    )
  }
  const decide = async (decision: Decision) => {
    try {
      const { version } = item
      const sent = mine && decision.yes ? { song: toSend({ ...song, listen: song.listen ?? item.song.listen }, song.composer ?? '') } : {}
      // What links to it will show, drawn here, as this is the one who has just seen it.
      const picture = decision.yes ? await pictureText(song, song.picture) : undefined
      await call('POST', `/review/${id}`, { version, ...decision, ...sent, picture })
      onForget()
      back()
    } catch (error) {
      // After a clash, show the newer version.
      if ((error as { status?: number }).status === 409) await again()
      throw error
    }
  }
  return page(
    <section className="step" aria-label={song.title}>
      {song.picture && (
        <div className="review-picture">
          <Cover song={song} />
          <p className="small muted">Its picture goes up with it. Say no if it isn't theirs, such as an album cover by someone else.</p>
        </div>
      )}
      <div className="body muted">
        {song.originalArtist !== song.composer && <p>Played by {song.originalArtist}</p>}
        <p>{[song.key && `Key ${song.key}`, song.capo > 0 && `Capo ${song.capo}`, song.tuning && tuningName(song.tuning), `${Math.round(song.bpm)} BPM`].filter(Boolean).join(' · ')}</p>
        {item.update && <p>A new version of a song that is already up.</p>}
      </div>
      <div className="controls-main">
        <button type="button" className="button label" onClick={() => setPlaying(true)}>
          <Icon name="play" /> Preview
        </button>
        <button type="button" className="button label" onClick={() => onEdit(mine ?? { id, version: item.version, song, changed: false })}>
          <Icon name="edit" /> Edit
        </button>
      </div>
      {mine && (
        <p className="body" role="status">
          You changed this song. Publishing it tells the writer.{' '}
          <button type="button" className="text-button" onClick={onForget}>
            Undo my changes
          </button>
        </p>
      )}
      <div className="review-words sheet" role="region" aria-label={`Words and chords of ${song.title}`} tabIndex={0}>
        <SongWords song={song} heading="h2" />
      </div>
      <ListenOn song={{ ...song, listen: song.listen ?? item.song.listen }} />
      <Decide yes="Publish" no="Don't publish" onDecide={decide} />
      {playing && <Preview song={song} onClose={() => setPlaying(false)} />}
    </section>,
  )
}

function Stopped({ owner, reason, titles, onLet }: ToReview['stopped'][number] & { onLet: () => Promise<void> }) {
  const [problem, setProblem] = useState('')
  return (
    <div className="review step">
      <div className="body">
        <p>{titles.length ? titles.join(', ') : 'No songs'}</p>
        <p className="muted">Reason: {reason}</p>
        <p className="small muted account-number">Account number: {owner}</p>
      </div>
      <Problem>{problem}</Problem>
      <button type="button" className="button label" onClick={() => void onLet().catch(() => setProblem(TRY_AGAIN))}>
        Let them publish again
      </button>
    </div>
  )
}

type Decision = { yes: boolean; reason?: string; stop?: boolean }

/** A no always comes with a reason, which the writer gets to read. */
function Decide({ yes, no, stops = true, onDecide }: { yes: string; no: string; /** Whether the writer can be stopped too. */ stops?: boolean; onDecide: (decision: Decision) => Promise<void> }) {
  const [saying, setSaying] = useState(false)
  const [reason, setReason] = useState('')
  const [stop, setStop] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const decide = (yes: boolean) => {
    if (busy) return
    if (!yes && !reason.trim()) return setProblem('Say why, so the writer knows.')
    setBusy(true)
    onDecide(yes ? { yes } : { yes, reason: reason.trim(), ...(stop && { stop }) })
      .catch((error: { status?: number }) =>
        setProblem(error.status === 409 ? 'This song has just changed. Look at it again.' : TRY_AGAIN),
      )
      .finally(() => setBusy(false))
  }
  return (
    <div className="step">
      {saying && (
        <TextField
          name="Why not? The writer sees this."
          placeholder="This song was written by someone else"
          value={reason}
          onChange={(next) => {
            setProblem('')
            setReason(next)
          }}
        />
      )}
      {saying && stops && (
        <Tick on={stop} onChange={setStop}>
          Also stop this writer from publishing, and take all their songs down.
        </Tick>
      )}
      <Problem>{problem}</Problem>
      <div className="controls-main">
        <button type="button" className="button label" aria-disabled={busy} onClick={() => (saying ? decide(false) : setSaying(true))}>
          {no}
        </button>
        {saying ? (
          <button type="button" className="button label" onClick={() => setSaying(false)}>
            Cancel
          </button>
        ) : (
          <button type="button" className="button main label" aria-disabled={busy} onClick={() => decide(true)}>
            {yes}
          </button>
        )}
      </div>
    </div>
  )
}
