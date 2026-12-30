import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useAccount } from '../account/useAccount'
import { fetchSong, isPublished, report } from '../published/api'
import { cleanSong, type Listed, type MySongs, type ToReview } from '../published/protocol'
import { searchSongs } from '../songs/search'
import type { Song } from '../songs/types'
import { Problem, StepPage, TextField } from './AddSong'
import { MoreInTerms } from './Legal'
import { PartOfPremium } from './Premium'
import { SongList } from './SongList'
import { StackedLine } from './StackedLine'
import { address, goTo } from './useRoute'

const TRY_AGAIN = "That didn't work. Check your connection and try again."

/** Something from the account's server, and a way to ask for it again. */
function useAnswer<T>(path: string, ready: boolean) {
  const { call } = useAccount()
  const [answer, setAnswer] = useState<T>()
  const [failed, setFailed] = useState(false)
  const again = useCallback(
    () =>
      call<T>('GET', path).then(
        (next) => {
          setAnswer(next)
          setFailed(false)
        },
        () => setFailed(true),
      ),
    [call, path],
  )
  useEffect(() => {
    if (ready) void again()
  }, [ready, again])
  return { answer, failed, again }
}

/** What everyone gets to see of a song. Credits are the writer's to change. */
function toSend(song: Song, writer: string) {
  const { title, key, capo, bpm, beatsPerBar, barsPerLine, pickupBeats, sections } = song
  const words = { title, key, capo, bpm, beatsPerBar, barsPerLine, pickupBeats, sections }
  return { ...words, composer: writer.trim(), originalArtist: song.originalArtist?.trim() || writer.trim() }
}

/** Whether the player's copy differs from what everyone sees, whatever the credits. */
export function isChanged(song: Song, published: Song) {
  const plain = (s: Song) => {
    const { composer: _, originalArtist: __, ...rest } = cleanSong(toSend(s, 'x'), 'x') ?? { composer: '', title: '' }
    return JSON.stringify(rest)
  }
  return plain(song) !== plain(published)
}

const whyNotSent = (error: unknown) => {
  const { status } = error as { status?: number }
  if (status === 403) return "You can't publish songs any more."
  if (status === 402) return 'Publishing a new song is part of premium.'
  if (status === 429) return 'You have as many songs waiting as we can take. Try again when some are approved.'
  if (status === 422) {
    return "This song has something we can't publish, such as a very long line or an unclear chord. Edit it and try again."
  }
  return TRY_AGAIN
}

/**
 * On a song's own page: whether it is out there, and the way to publish what
 * the player has changed since.
 */
export function PublishState({ song, onDevice, onEditHere }: {
  song: Song
  onDevice: (id: string) => boolean
  /** Makes an own copy of the published song on this device, and opens it for changes. Throws when it can't be saved. */
  onEditHere: (published: Song, source: string) => Promise<void>
}) {
  const { state, call } = useAccount()
  const { answer, again } = useAnswer<MySongs>('/published', state !== 'out' && state !== 'loading')
  const theirCopy = isPublished(song.id)
  const mine = answer?.songs.find((m) => (theirCopy ? m.id === song.id : m.source === song.id))
  const [published, setPublished] = useState<Song>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const id = theirCopy ? undefined : mine?.id
  useEffect(() => {
    if (!id) return
    let current = true
    fetchSong(id).then(
      (found) => current && found !== 'gone' && setPublished(found),
      () => {},
    )
    return () => {
      current = false
    }
  }, [id])

  if (!mine) return null
  if (theirCopy) {
    return (
      <section className="publish-card" aria-label="Your song">
        <p className="heading">This is your song</p>
        {onDevice(mine.source) ? (
          <>
            <p className="body muted">It's the copy everyone sees. To change it, edit your own copy and publish it again.</p>
            <a className="button label" href={address({ screen: 'song', id: mine.source })}>
              Open your copy
            </a>
          </>
        ) : (
          <>
            <p className="body muted">
              You added it on another device. You can edit the version everyone sees here, and then publish it again.
            </p>
            <Problem>{problem}</Problem>
            <button
              type="button"
              className="button label"
              onClick={() =>
                void onEditHere(song, mine.source).catch(() =>
                  setProblem("We couldn't save a copy here. Your browser may be in private mode, or out of space."),
                )
              }
            >
              Edit it here
            </button>
            {state !== 'on' && (
              <p className="body muted">
                Changed it on the other device since? <a href={address({ screen: 'account' })}>Use sync</a> to get that version
                instead.
              </p>
            )}
          </>
        )}
      </section>
    )
  }
  const page = address({ screen: 'publish', id: song.id })
  const changed = !mine.waiting && published && isChanged(song, published)
  const send = () => {
    if (busy || !published) return
    setBusy(true)
    setProblem('')
    // The credits stay as they were published. What the writer agreed to then still holds.
    const credits = { composer: published.composer, originalArtist: published.originalArtist }
    call('POST', '/published', { source: song.id, song: { ...toSend(song, published.composer ?? ''), ...credits }, agreed: true })
      .then(again, (error) => setProblem(whyNotSent(error)))
      .finally(() => setBusy(false))
  }
  return (
    <section className="publish-card" aria-label="Publishing">
      <div role="status">
        {mine.waiting ? (
          <>
            <p className="heading">Waiting for approval</p>
            <p className="body muted">
              {mine.id ? 'The version you published before stays up until then.' : 'Nobody else can see it yet.'}
            </p>
          </>
        ) : changed ? (
          <>
            <p className="heading">You've changed this song</p>
            <p className="body muted">Everyone else still sees the version you published before.</p>
          </>
        ) : mine.id ? (
          <p className="heading">Your song is out there</p>
        ) : (
          <p className="heading">We couldn't publish this one</p>
        )}
        {mine.refused && <p className="body">{mine.refused}</p>}
      </div>
      <Problem>{problem}</Problem>
      {changed && (
        <button type="button" className="button label" aria-disabled={busy} onClick={send}>
          Publish your changes
        </button>
      )}
      <a className="link label back" href={page}>
        {mine.waiting ? 'Changed it again? Send the new version' : mine.id ? 'Change the credits or take it back' : 'Try again'}
      </a>
    </section>
  )
}

/** Offers one of the player's own songs to everyone. */
export function PublishSong({ song }: { song: Song }) {
  const { state, call } = useAccount()
  const signedIn = state !== 'out' && state !== 'loading'
  const { answer, failed, again } = useAnswer<MySongs>('/published', signedIn)
  const mine = answer?.songs.find((m) => m.source === song.id)
  const [writer, setWriter] = useState(song.composer ?? '')
  const [wrote, setWrote] = useState(false)
  const [allows, setAllows] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)

  const page = (children: ReactNode) => (
    <StepPage
      title="Publish your song"
      intro={`Show ${song.title} to everyone who uses Chordingly.`}
      back={() => goTo({ screen: 'song', id: song.id })}
    >
      {children}
    </StepPage>
  )
  if (state === 'loading') return page(<p className="body muted">One moment…</p>)
  if (!signedIn) {
    return page(
      <>
        <p className="body muted">You need an account for this, so you can change your song or take it back later.</p>
        <a className="button main label" href={address({ screen: 'account' })}>
          Go to your account
        </a>
      </>,
    )
  }
  if (!answer) return page(failed ? <Again onAgain={again} /> : <p className="body muted">One moment…</p>)
  if (answer.stopped !== undefined) {
    return page(
      <>
        <h2 className="heading">You can't publish songs any more</h2>
        <p className="body">{answer.stopped}</p>
        <p className="body muted">Your songs are still on your devices, and you can play them as before.</p>
      </>,
    )
  }

  const send = async (work: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
      await again()
      setSure(false)
    } catch (error) {
      setProblem(whyNotSent(error))
    } finally {
      setBusy(false)
    }
  }

  const form = (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!writer.trim()) return setProblem('Add who wrote the song.')
        if (!wrote || !allows) return setProblem('Tick both boxes first.')
        void send(() => call('POST', '/published', { source: song.id, song: toSend(song, writer), agreed: true }))
      }}
    >
      <p className="body muted">
        This is only for songs you wrote yourself. Please don't send songs by other people. Someone from Chordingly reads each
        song before it's shown.
      </p>
      <TextField name="Written by" placeholder="Your name, or your band's" value={writer} onChange={setWriter} />
      <Tick on={wrote} onChange={setWrote}>
        I wrote the words and the music. If others wrote it with me, they agree.
      </Tick>
      <Tick on={allows} onChange={setAllows}>
        Chordingly may show the words, chords and credits to everyone, and people may play it together. I can take it back at
        any time.
      </Tick>
      <MoreInTerms />
      <Problem>{problem}</Problem>
      <button className="button main label" aria-disabled={busy}>
        {mine ? 'Send this version' : 'Send for approval'}
      </button>
    </form>
  )
  return page(
    <>
      <div role="status" className="publish-state">
        {mine?.waiting && (
          <>
            <h2 className="heading">Waiting for approval</h2>
            <p className="body muted">
              {mine.id ? 'The version you published before stays up until then.' : 'Nobody else can see it yet.'}
            </p>
          </>
        )}
        {mine?.id && !mine.waiting && (
          <>
            <h2 className="heading">Your song is out there</h2>
            <p className="body muted">
              Everyone can find and play it. If you change it on your device, publish it again to change it for everyone.
            </p>
          </>
        )}
        {mine?.refused && (
          <>
            <h2 className="heading">We couldn't publish this one</h2>
            <p className="body">{mine.refused}</p>
          </>
        )}
      </div>
      {mine ? form : <PartOfPremium why="Show songs you wrote to everyone who uses Chordingly.">{form}</PartOfPremium>}
      {mine &&
        (sure ? (
          <div className="step" role="group" aria-label="Take it back">
            <p className="body">Take this song back? It goes from Chordingly for everyone. It stays on your own devices.</p>
            <div className="controls-main">
              <button type="button" className="button label" autoFocus onClick={() => setSure(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="button label"
                aria-disabled={busy}
                onClick={() => void send(() => call('DELETE', `/published/${song.id}`))}
              >
                Take it back
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link label back" onClick={() => setSure(true)}>
            Take it back
          </button>
        ))}
    </>,
  )
}

function Tick({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="tick body">
      <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

function Again({ onAgain }: { onAgain: () => unknown }) {
  return (
    <>
      <Problem>{TRY_AGAIN}</Problem>
      <button type="button" className="button label" onClick={() => void onAgain()}>
        Try again
      </button>
    </>
  )
}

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
  const letPublish = async (owner: string) => {
    await call('DELETE', `/stopped/${owner}`)
    await again()
  }
  const page = (children: ReactNode) => (
    <StepPage title="Songs to approve" intro="Nobody sees these until you say yes." back={() => goTo({ screen: 'account' })}>
      {children}
    </StepPage>
  )
  // Who may review is only known once the server has answered.
  if (state === 'loading' || (state !== 'out' && !number)) return page(<p className="body muted">One moment…</p>)
  if (!reviewer) return page(<p className="body">This page is only for people who approve songs.</p>)
  if (!answer) return page(failed ? <Again onAgain={again} /> : <p className="body muted">One moment…</p>)
  // A server from before this list existed leaves it out.
  const { waiting, reported, stopped = [] } = answer
  return page(
    <>
      {!waiting.length && !reported.length && <p className="heading">All done.</p>}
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
      {waiting.map(({ id, version, song, update }) => (
        <section key={`${id} ${version}`} className="review step" aria-label={song.title}>
          <header>
            <h2 className="heading">{song.title}</h2>
            <p className="body muted">Written by {song.composer}</p>
            {song.originalArtist !== song.composer && <p className="body muted">Played by {song.originalArtist}</p>}
            {update && <p className="body muted">A new version of a song that is already up.</p>}
          </header>
          <div className="review-words sheet" role="region" aria-label={`Words and chords of ${song.title}`} tabIndex={0}>
            {song.sections.map((section, s) => (
              <div key={s}>
                <h3 className="label">{section.name}</h3>
                {section.lines.map((line, i) => (
                  <div key={i}>
                    <StackedLine line={line} index={i} still />
                    {line.tab && <pre className="check-tab small">{line.tab.stave}</pre>}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <Decide yes="Publish" no="Don't publish" onDecide={(decision) => decide(id, { version, ...decision })} />
        </section>
      ))}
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
function Decide({ yes, no, onDecide }: { yes: string; no: string; onDecide: (decision: Decision) => Promise<void> }) {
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
      {saying && (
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

/** On a song by another player. */
export function ReportSong({ id }: { id: string }) {
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) {
    return (
      <p role="status" className="body">
        Thanks for telling us. We'll look at it.
      </p>
    )
  }
  if (!asking) {
    return (
      <button type="button" className="link label back" onClick={() => setAsking(true)}>
        Report this song
      </button>
    )
  }
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!reason.trim()) return setProblem("Tell us what's wrong with it.")
        report(id, reason.trim()).then(
          () => setSent(true),
          () => setProblem(TRY_AGAIN),
        )
      }}
    >
      <TextField
        name="What's wrong with this song?"
        placeholder="It was written by someone else"
        value={reason}
        problem={problem}
        onChange={(next) => {
          setProblem('')
          setReason(next)
        }}
      />
      <button className="button label">Send report</button>
    </form>
  )
}

/** All songs submitted by players, with a search of their own. */
export function PlayersSongs({ list }: { list: Listed[] }) {
  const [query, setQuery] = useState('')
  const found = query.trim() ? searchSongs(list, query) : list
  return (
    <StepPage title="Songs Submitted by Players" intro="Written by people who use Chordingly." back={() => goTo({ screen: 'home' })}>
      <input
        type="search"
        className="search body"
        placeholder="Search these songs"
        aria-label="Search these songs"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {found.length ? <SongList name={query.trim() ? 'Songs found' : 'Newest first'} songs={found} /> : <p className="body muted">No songs found.</p>}
    </StepPage>
  )
}

/** While a song by a player is on its way, or can't be shown. */
export function OpeningSong({ state, onAgain }: { state?: 'gone' | 'unreachable'; onAgain: () => void }) {
  return (
    <StepPage
      title={state === 'gone' ? "This song isn't here any more" : state ? "We couldn't get this song" : 'Opening…'}
      screen="Song"
      intro={state === 'gone' ? 'The writer may have taken it back.' : state ? 'Check your connection and try again.' : ''}
      back={() => goTo({ screen: 'home' })}
    >
      {state === 'unreachable' && (
        <button type="button" className="button label" onClick={onAgain}>
          Try again
        </button>
      )}
    </StepPage>
  )
}
