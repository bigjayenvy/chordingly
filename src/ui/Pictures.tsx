import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { fetchArtist, fetchPhoto, fetchSong, isPublished } from '../published/api'
import type { ArtistPage } from '../published/artist'
import { drawPoster, drawStory } from '../published/tall'
import { demoSong, librarySongs } from '../songs/library'
import { songSlug } from '../songs/slug'
import type { Song } from '../songs/types'
import { StepPage, TextField } from './AddSong'
import { Icon } from './Icon'
import { CopyButton } from './QrCode'
import { address, goTo } from './useRoute'

/** Gets something once. `gone` when there is none, `failed` without a signal. */
function useOnce<T>(get: () => Promise<T | 'gone'>) {
  const [turn, setTurn] = useState(0)
  const [found, setFound] = useState<T | 'gone' | 'failed'>()
  const ask = useEffectEvent(get)
  useEffect(() => {
    let current = true
    ask().then(
      (next) => current && setFound(next),
      () => current && setFound('failed'),
    )
    return () => {
      current = false
    }
  }, [turn])
  const again = () => {
    setFound(undefined)
    setTurn(turn + 1)
  }
  return { found, again }
}

function Missing({ state, back, again }: { state?: 'gone' | 'failed'; back: () => void; again: () => void }) {
  return (
    <StepPage
      title={state === 'gone' ? 'Nothing here to draw' : state ? "We can't reach this" : 'One moment…'}
      screen="Picture"
      intro={state === 'gone' ? "Only what everyone can open has a picture. This may have been taken down." : state ? 'Check your connection and try again.' : ''}
      back={back}
    >
      {state === 'failed' && (
        <button type="button" className="button main label" onClick={again}>
          Try again
        </button>
      )}
    </StepPage>
  )
}

/** Shows a drawing, and lets it be sent or saved. `what` changes whenever the drawing should. */
function Drawing({ what, draw, name, alt, children }: { what: string; draw: () => Promise<Blob>; /** Of the file. */ name: string; alt: string; children?: ReactNode }) {
  const [drawn, setDrawn] = useState<{ file: File; link: string }>()
  const [failed, setFailed] = useState(false)
  const start = useEffectEvent(draw)
  useEffect(() => {
    let current = true
    let link = ''
    // Not at every letter while someone types.
    const timer = setTimeout(() => {
      start().then(
        (blob) => {
          if (!current) return
          link = URL.createObjectURL(blob)
          setFailed(false)
          setDrawn({ file: new File([blob], name, { type: 'image/png' }), link })
        },
        () => current && setFailed(true),
      )
    }, 200)
    return () => {
      current = false
      clearTimeout(timer)
      // After the next one is shown.
      if (link) setTimeout(() => URL.revokeObjectURL(link), 5000)
    }
  }, [what, name])
  if (failed) return <p className="body" role="alert">We couldn't draw this on your device. Close some other apps and open this page again.</p>
  if (!drawn) return <p className="body muted" role="status">Drawing…</p>
  const { file, link } = drawn
  const canSend = navigator.canShare?.({ files: [file] })
  return (
    <>
      <img className="picture" src={link} alt={alt} />
      <div className="step">
        {canSend && (
          <button type="button" className="button main label" onClick={() => void navigator.share({ files: [file] }).catch(() => {})}>
            <Icon name="publish" /> Share picture
          </button>
        )}
        <a className={canSend ? 'button label' : 'button main label'} href={link} download={name}>
          <Icon name="download" /> Save picture
        </a>
        {children}
      </div>
    </>
  )
}

const included = [...librarySongs, demoSong]

/** A tall picture of a song, for a story. */
export function StoryPage({ id }: { id: string }) {
  const back = () => goTo({ screen: 'song', id })
  const { found, again } = useOnce(async (): Promise<{ song: Song; photo?: string } | 'gone'> => {
    const own = included.find((song) => song.id === id)
    const song = own ?? (isPublished(id) ? await fetchSong(id) : 'gone')
    if (song === 'gone') return song
    const photo = song.artist && (await fetchPhoto(song.artist))
    return { song, ...(photo && { photo }) }
  })
  if (!found || typeof found === 'string') return <Missing state={found} back={back} again={again} />
  const { song, photo } = found
  // The address that lasts, also when the page was opened by its id.
  const link = `${location.origin}/song/${encodeURIComponent(song.slug ?? songSlug(song, 'pub'))}`
  const by = song.originalArtist || song.composer || ''
  return (
    <StepPage title="Story picture" intro={`${song.title}, for Instagram and Facebook stories.`} back={back}>
      <Drawing
        what={link}
        draw={() => drawStory({ title: song.title, by, sections: song.sections, link, photo })}
        name={`${song.title} story.png`}
        alt={`${song.title}${by && ` by ${by}`}, with its first chords and a QR code to play along`}
      >
        <CopyButton text={link}>Copy link</CopyButton>
        <p className="body muted">Add a link sticker to your story and paste the song's link. People can tap that, as they can't scan their own screen.</p>
      </Drawing>
    </StepPage>
  )
}

/** A page to print. Its code leads to the artist's page, which lasts, and from there to whatever they play. */
export function PosterPage({ slug }: { slug: string }) {
  const [when, setWhen] = useState('')
  const back = () => goTo({ screen: 'my-artist' })
  const { found, again } = useOnce(async (): Promise<{ artist: ArtistPage; photo?: string } | 'gone'> => {
    const artist = await fetchArtist(slug)
    if (artist === 'gone') return artist
    const photo = artist.hasPhoto && (await fetchPhoto(slug))
    return { artist, ...(photo && { photo }) }
  })
  if (!found || typeof found === 'string') return <Missing state={found} back={back} again={again} />
  const { artist, photo } = found
  const link = location.origin + address({ screen: 'artist', slug })
  return (
    <StepPage title="Gig poster" intro="Print it, or show it on a screen. It works at every gig." back={back}>
      <TextField name="When and where (optional)" placeholder="Friday 8 PM, Cubao" value={when} onChange={(next) => setWhen(next.slice(0, 60))} />
      <Drawing
        what={`${link} ${when.trim()}`}
        draw={() => drawPoster({ name: artist.name, link, photo, when: when.trim() })}
        name={`${artist.name} gig poster.png`}
        alt={`Play along with ${artist.name}${when.trim() && `, ${when.trim()}`}, with a large QR code to scan`}
      >
        <section className="part">
          <h2 className="heading">At the gig</h2>
          <ol className="first-steps body">
            <li>Open one of your published songs, or a set with them, and tap Share and Play.</li>
            <li>Make a link, then turn on Show on your artist page.</li>
            <li>Tap Start for everyone. People who scan the poster can join.</li>
          </ol>
        </section>
      </Drawing>
    </StepPage>
  )
}
