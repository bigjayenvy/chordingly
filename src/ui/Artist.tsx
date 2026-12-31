import { useEffect, useState, type ReactNode } from 'react'
import { useAccount } from '../account/useAccount'
import { artistPhoto, fetchArtist } from '../published/api'
import { LONGEST_ABOUT, LONGEST_ARTIST, type Artist, type ArtistPage, type MyArtist } from '../published/artist'
import { counts, type MySongs } from '../published/protocol'
import type { Song } from '../songs/types'
import { countArtist, useOpened } from '../published/count'
import { cleanLink, LINKS, SERVICES, type Links, type Service } from '../songs/listen'
import { artistDescription, artistTitle } from '../songs/about'
import { Problem, StepPage, TextField } from './AddSong'
import { asImage } from '../songs/picture'
import { readArtistPhoto } from '../songs/readPicture'
import { BrandMark } from './BrandMark'
import { Icon } from './Icon'
import { PageTop } from './NavBar'
import { Again, Tick, useAnswer } from './Publish'
import { ShareLink } from './ShareSong'
import { some as shortCount } from './SongFile'
import { SignIn } from './SignIn'
import { usePageHead } from './useSongHead'
import { address, goTo } from './useRoute'
import { useScreen } from './useScreen'

/** Milliseconds. Often enough to catch the start of a gig, and light on a phone's data. */
const LOOK_EVERY = 60_000
const LISTEN = new Set<string>(SERVICES.map(([service]) => service))

/** The links, those to listen first. Plain ones, as with songs. */
export function ArtistLinks({ links, onListen }: { links: Links; onListen?: () => void }) {
  const part = (heading: string, listen: boolean) => {
    const some = LINKS.filter(([service]) => links[service] && LISTEN.has(service) === listen)
    if (!some.length) return null
    return (
      <section className="listen-on" aria-label={heading}>
        <h2 className="label">{heading}</h2>
        <div className="controls-main">
          {some.map(([service, name]) => (
            <a key={service} className="button label" href={links[service]} target="_blank" rel="noopener noreferrer" onClick={listen ? onListen : undefined}>
              <BrandMark of={service} /> {name}
            </a>
          ))}
        </div>
      </section>
    )
  }
  return (
    <>
      {part('Listen on', true)}
      {part('Follow on', false)}
    </>
  )
}

/** What fans see: /artist/inflo. */
export function ArtistScreen({ slug }: { slug: string }) {
  const [page, setPage] = useState<ArtistPage | 'gone' | 'unreachable'>()
  const [turn, setTurn] = useState(0)
  useScreen('Artist')
  useEffect(() => {
    let current = true
    fetchArtist(slug).then(
      (found) => current && setPage(found),
      () => current && setPage('unreachable'),
    )
    return () => {
      current = false
    }
  }, [slug, turn])
  const found = typeof page === 'object' ? page : undefined
  const here = found !== undefined
  const ids = found?.songs.map((song) => song.id) ?? []
  useOpened(here ? slug : undefined, () => countArtist(slug, ids, 'open'))
  // Someone who scanned a poster early waits here for the first song.
  useEffect(() => {
    if (!here) return
    const look = () => {
      if (document.visibilityState === 'visible') fetchArtist(slug).then(setPage, () => {})
    }
    const timer = setInterval(look, LOOK_EVERY)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [slug, here])
  usePageHead(found && { title: artistTitle(found), about: artistDescription(found), path: address({ screen: 'artist', slug }) })

  if (!found) {
    return (
      <StepPage
        title={page === 'gone' ? 'No artist here' : page ? "We can't reach this page" : 'One moment…'}
        screen="Artist"
        intro={page === 'gone' ? 'This page may have been taken down, or the link has a slip in it.' : page ? 'Check your connection and try again.' : ''}
        back={() => goTo({ screen: 'home' })}
      >
        {page === 'unreachable' && (
          <button type="button" className="button main label" onClick={() => setTurn(turn + 1)}>
            Try again
          </button>
        )}
      </StepPage>
    )
  }
  return (
    <main className="page ready artist-page">
      <PageTop onBack={() => (history.length > 1 ? history.back() : goTo({ screen: 'home' }))} />
      <header className="artist-head">
        {/* The server answers only our own sites, and a plain picture doesn't say where it is shown. */}
        {found.hasPhoto && <img className="artist-photo" crossOrigin="anonymous" src={artistPhoto(slug)} alt="" />}
        <h1 className="title">{found.name}</h1>
        {found.about && <p className="body muted">{found.about}</p>}
      </header>
      <div role="status">
        {found.live && (
          <section className="publish-card">
            <h2 className="heading">Playing now</h2>
            <p className="body muted">Join, and the chords and lyrics move on your phone as they play.</p>
            <a className="button main label" href={address({ screen: 'join', code: found.live })}>
              Join
            </a>
          </section>
        )}
      </div>
      <ArtistLinks links={found.links} onListen={() => countArtist(slug, ids, 'listen')} />
      <section className="part">
        <h2 className="heading">{shortCount(found.songs.length, 'song')} to play along</h2>
        <ul className="songs">
          {found.songs.map((song) => (
            <li key={song.id}>
              <a className="song" href={address({ screen: 'song', id: song.slug ?? song.id })}>
                <span className="label">{song.title}</span>
                <span className="small muted song-credit">{shortCount(song.chords, 'chord')}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <ShareLink title={found.name} text={`${found.name}: chords and lyrics to play along`} path={address({ screen: 'artist', slug })}>
        Share this page
      </ShareLink>
      <p className="small muted">
        Is this page pretending to be someone? <a href="mailto:admin@bigcavestudios.com">Tell us</a>.
      </p>
    </main>
  )
}

/** For someone who has published nothing yet: what to do, one step after the other. */
function FirstSong({ own }: { own: Song[] }) {
  return (
    <StepPage title="Publish your first song" screen="Your artist page" intro="Then you can make your artist page, with all your songs under one link." back={() => goTo({ screen: 'account' })}>
      <ol className="first-steps body">
        <li>
          <strong>Add a song you wrote.</strong> Paste the lyrics and chords, and set the tempo.
        </li>
        <li>
          <strong>Publish it.</strong> Tap Publish on the song's page. Someone reads it before it's shown.
        </li>
        <li>
          <strong>Make your artist page.</strong> You don't have to wait for the approval.
        </li>
      </ol>
      <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
        Add a song
      </a>
      {own.length > 0 && (
        <section className="part">
          <h2 className="heading">Or publish one you have</h2>
          <ul className="songs">
            {own.map((song) => (
              <li key={song.id}>
                <a className="song" href={address({ screen: 'publish', id: song.id })}>
                  <span className="label">{song.title}</span>
                  <span className="small muted song-credit">{song.composer || song.originalArtist}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </StepPage>
  )
}

const whyNotSent = (error: unknown) => {
  const { status } = error as { status?: number }
  if (status === 403) return "You can't publish any more."
  if (status === 409) return 'Publish a song first, so there is something on your page.'
  return "That didn't work. Check your connection and try again."
}

/** Where the artist makes their page. */
export function MyArtistPage({ own }: { /** The songs on this device. */ own: Song[] }) {
  const { state, call } = useAccount()
  const signedIn = state !== 'out' && state !== 'loading'
  const { answer, failed, again } = useAnswer<MyArtist>('/artist', signedIn)
  const published = useAnswer<MySongs>('/published', signedIn)
  const back = () => goTo({ screen: 'account' })
  const live = answer?.shown && answer.slug ? answer.slug : undefined
  const page = (children: ReactNode) => (
    <StepPage
      title="Your artist page"
      intro="One link for your bio, with all your published songs."
      back={back}
      className="in-cards"
      top={
        live && (
          <a className="label" href={address({ screen: 'artist', slug: live })}>
            <Icon name="eye" /> View live
          </a>
        )
      }
    >
      {children}
    </StepPage>
  )
  // Where the page for artists leads, so most who come here are new.
  if (state === 'out') return <SignIn signUp why="Your first 10 published songs are free." />
  if (!answer || !published.answer) {
    const retry = () => Promise.all([again(), published.again()])
    return page(failed || published.failed ? <Again onAgain={retry} /> : <p className="body muted">One moment…</p>)
  }
  if (!answer.page && !published.answer.songs.some(counts)) return <FirstSong own={own} />
  return page(
    <>
      <div role="status" className="publish-state">
        {answer.waiting && (
          <>
            <h2 className="heading">Waiting for approval</h2>
            <p className="body muted">{answer.shown ? 'Your page stays as it was until then.' : 'Nobody else can see it yet.'}</p>
          </>
        )}
        {answer.refused && (
          <>
            <h2 className="heading">We couldn't show this one</h2>
            <p className="body">{answer.refused}</p>
          </>
        )}
      </div>
      {live && (
        <div className="card action-grid">
          <a className="button label" aria-label="Open your page" href={address({ screen: 'artist', slug: live })}>
            <Icon name="view" /> Open page
          </a>
          <ShareLink title={answer.page?.name ?? ''} text={`${answer.page?.name}: chords and lyrics to play along`} path={address({ screen: 'artist', slug: live })}>
            Share page
          </ShareLink>
          <a className="button label" aria-label="Make a gig poster" href={address({ screen: 'poster', slug: live })}>
            <Icon name="poster" /> Gig poster
          </a>
          <a className="button label" aria-label="See your numbers" href={address({ screen: 'numbers' })}>
            <Icon name="chart" /> Numbers
          </a>
        </div>
      )}
      <ArtistForm
        // Starts over with what the server has now.
        key={JSON.stringify([answer.waiting, answer.shown, answer.refused])}
        first={answer.page}
        shown={answer.shown}
        send={async (next) => {
          await call('PUT', '/artist', { page: next, agreed: true })
          await again()
        }}
        remove={
          answer.page &&
          (async () => {
            await call('DELETE', '/artist')
            await again()
          })
        }
      />
    </>,
  )
}

function ArtistForm({ first, shown, send, remove }: { first?: Artist; /** Approved, so the name is theirs. */ shown: boolean; send: (next: Artist) => Promise<void>; remove?: () => Promise<void> }) {
  const [name, setName] = useState(first?.name ?? '')
  const [about, setAbout] = useState(first?.about ?? '')
  const [links, setLinks] = useState<Links>(first?.links ?? {})
  const [photo, setPhoto] = useState(first?.photo)
  const [agreed, setAgreed] = useState(false)
  const [wrong, setWrong] = useState<Service>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const run = (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setProblem('')
    work()
      .catch((error) => setProblem(whyNotSent(error)))
      .finally(() => setBusy(false))
  }
  async function choose(file?: File) {
    if (!file) return
    setProblem('')
    const next = await readArtistPhoto(file).catch(() => undefined)
    if (!next) return setProblem("We can't read that picture. Try another one, such as a JPEG or PNG.")
    setPhoto(next)
  }
  return (
    <form
      className="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const bad = LINKS.find(([service]) => links[service]?.trim() && !cleanLink(service, links[service]))?.[0]
        setWrong(bad)
        if (!name.trim()) return setProblem('Add the name of the artist or band.')
        if (bad) return setProblem('')
        if (!agreed) return setProblem('Tick the box first.')
        run(() => send({ name: name.trim(), about: about.trim(), links, ...(photo && { photo }) }))
      }}
    >
      <div className="card">
      <h2 className="label">Photo and name</h2>
      <div className="artist-photo-choice">
        {photo ? (
          <img className="artist-photo" src={asImage(photo)} alt="Your photo" />
        ) : (
          <span className="artist-photo empty">
            <Icon name="person" />
          </span>
        )}
        <div className="controls-main">
          <label className="button label file">
            <Icon name="camera" /> {photo ? 'Change' : 'Add a photo'}
            <input
              type="file"
              accept="image/*"
              aria-label={photo ? 'Change photo' : 'Add a photo'}
              onChange={(event) => {
                void choose(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>
          {photo && (
            <button type="button" className="button label" aria-label="Remove photo" onClick={() => setPhoto(undefined)}>
              <Icon name="delete" /> Remove
            </button>
          )}
        </div>
      </div>
      <TextField name="Artist or band" known={shown && name.trim() === first?.name} placeholder="Such as The Embers" value={name} onChange={(next) => setName(next.slice(0, LONGEST_ARTIST))} />
      <label className="body">
        <span className="label">About you (optional)</span>
        <textarea className="field body" rows={4} maxLength={LONGEST_ABOUT} value={about} onChange={(event) => setAbout(event.target.value)} />
        <span className="small muted count">
          {about.length} of {LONGEST_ABOUT}
        </span>
      </label>
      </div>
      {/* Not a fieldset: iPhones put its heading on the border. */}
      <div className="card" role="group" aria-labelledby="find-you">
        <h2 className="label" id="find-you">
          Where can fans find you? (optional)
        </h2>
        {LINKS.map(([service, title, example]) => (
          <TextField
            key={service}
            name={title}
            icon={<BrandMark of={service} />}
            placeholder={example}
            value={links[service] ?? ''}
            problem={wrong === service ? `That isn't a link to ${title}. Copy it from your page there.` : undefined}
            onChange={(link) => {
              setWrong(undefined)
              setLinks({ ...links, [service]: link })
            }}
          />
        ))}
      </div>
      <div className="card">
        <Tick on={agreed} onChange={setAgreed}>
          I am this artist, or I may speak for them, and I may use this photo.
        </Tick>
      </div>
      <Problem>{problem}</Problem>
      <button className="button main label" aria-disabled={busy}>
        {busy ? 'One moment…' : 'Send for approval'}
      </button>
      {remove &&
        (sure ? (
          <div className="step" role="group" aria-label="Take the page down">
            <p className="body">Take your page down? Your songs stay up.</p>
            <div className="controls-main">
              <button type="button" className="button label" autoFocus onClick={() => setSure(false)}>
                Cancel
              </button>
              <button type="button" className="button label" onClick={() => run(remove)}>
                Take it down
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link label take-down" onClick={() => setSure(true)}>
            <Icon name="delete" /> Take the page down
          </button>
        ))}
    </form>
  )
}
