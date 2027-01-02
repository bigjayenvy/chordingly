import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../account/useAccount'
import { fetchSong, isPublished, report } from '../published/api'
import { cleanSong, counts, type MySongs } from '../published/protocol'
import { FREE_PUBLISHED } from '../premium/limits'
import { usePremium } from '../premium/usePremium'
import { markOf } from '../songs/picture'
import { cleanLink, cleanListen, SERVICES, type Listen, type Service } from '../songs/listen'
import type { Song } from '../songs/types'
import { Problem, StepPage, TextField } from './AddSong'
import { BrandMark } from './BrandMark'
import { Icon, type IconName } from './Icon'
import { MoreInTerms } from './Legal'
import { PartOfPremium } from './Premium'
import { address, goTo } from './useRoute'

export const TRY_AGAIN = "That didn't work. Check your connection and try again."
const CANT_KEEP = "We couldn't save a copy here. Your browser may be in private mode, or out of space."

/** Something from the account's server, and a way to ask for it again. */
export function useAnswer<T>(path: string, ready: boolean) {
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
export function toSend(song: Song, writer: string) {
  const { title, key, capo, tuning, bpm, beatsPerBar, barsPerLine, pickupBeats, sections, listen, picture } = song
  const words = { title, key, capo, tuning, bpm, beatsPerBar, barsPerLine, pickupBeats, sections, listen, picture }
  return { ...words, composer: writer.trim(), originalArtist: song.originalArtist?.trim() || writer.trim() }
}

/** Whether the player's copy differs from what everyone sees, whatever the credits. */
export function isChanged(song: Song, published: Song) {
  const plain = (s: Song) => {
    const { composer: _, originalArtist: __, picture: ___, ...rest } = cleanSong(toSend(s, 'x'), 'x') ?? { composer: '', title: '' }
    return JSON.stringify([rest, s.picture ? markOf(s.picture) : s.pictureMark])
  }
  return plain(song) !== plain(published)
}

const whyNotSent = (error: unknown) => {
  const { status } = error as { status?: number }
  if (status === 403) return "You can't publish songs any more."
  if (status === 402) return `You've published your ${FREE_PUBLISHED} free songs. Publishing more is part of premium.`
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
export function PublishState({ song, onDevice, onEditHere, onTake }: {
  song: Song
  onDevice: (id: string) => boolean
  /** Makes an own copy of the published song on this device, and opens it for changes. Throws when it can't be saved. */
  onEditHere: (published: Song, source: string) => Promise<void>
  /** Puts the published version in place of the player's own. */
  onTake: (published: Song, source: string) => Promise<void>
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

  if (!mine) {
    // Until the server has answered, nobody knows.
    if (!answer || theirCopy || answer.stopped !== undefined) return null
    return (
      <section className="publish-note" aria-label="Publishing">
        <Icon name="lock" />
        <div role="status" className="body">
          Not published
          <p className="small muted">Did you write it?</p>
        </div>
        <a className="button label" href={address({ screen: 'publish', id: song.id })}>
          Publish it
        </a>
      </section>
    )
  }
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
                  setProblem(CANT_KEEP),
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
  const changed = !mine.waiting && published && isChanged(song, published)
  // Nothing to do about it, so it stands below. The rest is on top of the page.
  const settled = Boolean(mine.id) && !mine.waiting && !changed && !mine.refused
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
    <section className={settled ? 'publish-line' : 'publish-note'} data-look={settled || mine.waiting ? undefined : mine.refused && !changed ? 'problem' : 'act'} aria-label="Publishing">
      {!settled && <Icon name={mine.waiting ? 'clock' : mine.refused && !changed ? 'info' : 'edit'} />}
      <div role="status" className="body">
        {mine.waiting ? (
          'Waiting for approval'
        ) : changed && mine.edited ? (
          'We corrected something before publishing'
        ) : changed ? (
          "You've changed this song"
        ) : mine.id ? (
          <>
            <Icon name="done" /> Published
          </>
        ) : (
          "We couldn't publish this one"
        )}
        {mine.refused && <p className="small muted">{mine.refused}</p>}
      </div>
      {changed && (
        <div className="publish-do">
          {mine.edited && (
            <button type="button" className="button label" onClick={() => void onTake(published, song.id).catch(() => setProblem(CANT_KEEP))}>
              Use it here too
            </button>
          )}
          <button type="button" className="button label" aria-disabled={busy} onClick={send}>
            {mine.edited ? 'Publish mine' : 'Publish changes'}
          </button>
        </div>
      )}
      <Problem>{problem}</Problem>
    </section>
  )
}

/** How a song stands, where it can't be missed. */
function Notice({ look, icon, title, children }: { look: 'act' | 'good' | 'problem'; icon: IconName; title: string; children: ReactNode }) {
  return (
    <div className="publish-note" data-look={look}>
      <Icon name={icon} />
      <div className="body">
        <h2 className="heading">{title}</h2>
        <p>{children}</p>
      </div>
    </div>
  )
}

/** Offers one of the player's own songs to everyone. */
export function PublishSong({ song, onListen }: {
  song: Song
  /** Keeps where the song can be heard with the player's own copy. */
  onListen: (listen?: Listen) => Promise<void>
}) {
  const premium = usePremium()
  const { state, call } = useAccount()
  const signedIn = state !== 'out' && state !== 'loading'
  const { answer, failed, again } = useAnswer<MySongs>('/published', signedIn)
  const mine = answer?.songs.find((m) => m.source === song.id)
  // Part of the song, so it is changed there and not here.
  const writer = song.composer?.trim() ?? ''
  const [links, setLinks] = useState<Listen>(song.listen ?? {})
  const [wrong, setWrong] = useState<Service>()
  // Never ticked for them, as only their own tick means anything.
  const [agreed, setAgreed] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  // The button is far below what it changes, so go there once the song is sent.
  const [sent, setSent] = useState(0)
  const notice = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sent) return
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    notice.current?.focus({ preventScroll: true })
  }, [sent])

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

  const send = async (work: () => Promise<unknown>, done?: () => void) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
      await again()
      setSure(false)
      done?.()
    } catch (error) {
      setProblem(whyNotSent(error))
    } finally {
      setBusy(false)
    }
  }

  const noWriter = (
    <>
      <p className="body">First add who wrote this song, under Composed by.</p>
      <a className="button main label" href={address({ screen: 'edit', id: song.id, step: 'details' })}>
        Add who wrote it
      </a>
    </>
  )
  const form = (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const bad = SERVICES.find(([service]) => links[service]?.trim() && !cleanLink(service, links[service]))?.[0]
        setWrong(bad)
        if (bad) return setProblem('')
        if (!agreed) return setProblem('Tick the box first.')
        const listen = cleanListen(links)
        void send(async () => {
          await onListen(listen)
          await call('POST', '/published', { source: song.id, song: toSend({ ...song, listen }, writer), agreed: true })
        }, () => {
          // Sending it again needs a tick again.
          setAgreed(false)
          setSent((n) => n + 1)
        })
      }}
    >
      <dl className="rows body">
        <div>
          <dt>Written by</dt>
          <dd>{writer}</dd>
        </div>
      </dl>
      <fieldset className="step listen-links">
        <legend className="label">Where can people hear it? (optional)</legend>
        {SERVICES.map(([service, name, example]) => (
          <TextField
            key={service}
            name={name}
            icon={<BrandMark of={service} />}
            placeholder={example}
            value={links[service] ?? ''}
            problem={wrong === service ? `That isn't a link to ${name}. Copy it from the song's Share button there.` : undefined}
            onChange={(link) => {
              setWrong(undefined)
              setLinks({ ...links, [service]: link })
            }}
          />
        ))}
      </fieldset>
      <Tick on={agreed} onChange={setAgreed}>
        Songs you create are stored in your device for personal use. Publishing will make this song public and subject to
        copyright checks. You may proceed if you are a co-writer and have permission from all other contributors; otherwise, your
        song may be rejected or removed.
      </Tick>
      {song.picture && (
        <p className="small muted">
          The song's picture is published too, so it has to be yours. <a href={address({ screen: 'edit', id: song.id, step: 'details' })}>Change it</a>
        </p>
      )}
      <MoreInTerms />
      <Problem>{problem}</Problem>
      <button className="button main label" aria-disabled={busy}>
        {busy ? 'Sending…' : mine ? 'Send this version' : 'Send for approval'}
      </button>
    </form>
  )
  const next = writer ? form : noWriter
  const used = answer.songs.filter(counts).length
  // One that is up or waiting can always be corrected.
  const free = premium || (mine && counts(mine)) || used < FREE_PUBLISHED
  return page(
    <>
      <div role="status" className="publish-state" ref={notice} tabIndex={-1}>
        {mine?.waiting && (
          <Notice look="act" icon="clock" title="Waiting for approval">
            {mine.id ? 'We got your changes. The version you published before stays up until then.' : 'We got your song. Nobody else can see it yet.'}
          </Notice>
        )}
        {mine?.id && !mine.waiting && (
          <Notice look="good" icon="done" title="Your song is out there">
            Everyone can find and play it. If you change it on your device, publish it again to change it for everyone.
          </Notice>
        )}
        {mine?.refused && (
          <Notice look="problem" icon="info" title="We couldn't publish this one">
            {mine.refused}
          </Notice>
        )}
      </div>
      {mine && counts(mine) && (
        <a className="button label" href={address({ screen: 'my-artist' })}>
          <Icon name="person" /> Your artist page
        </a>
      )}
      {!premium && (
        <p className="body muted">
          {used} of {FREE_PUBLISHED} free songs published
        </p>
      )}
      {free ? next : <PartOfPremium why={`Your first ${FREE_PUBLISHED} published songs are free, and they stay up. Premium lets you publish more.`}>{next}</PartOfPremium>}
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

export function Tick({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="tick body">
      <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  )
}

export function Again({ onAgain }: { onAgain: () => unknown }) {
  return (
    <>
      <Problem>{TRY_AGAIN}</Problem>
      <button type="button" className="button label" onClick={() => void onAgain()}>
        Try again
      </button>
    </>
  )
}

/** What is wrong with a song by another player. */
export function ReportSong({ id }: { id: string }) {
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
