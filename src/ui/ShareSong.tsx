import { useState } from 'react'
import type { Song } from '../songs/types'
import { SERVICES } from '../songs/listen'
import { countSong } from '../published/count'
import { BrandMark } from './BrandMark'
import { Icon } from './Icon'
import { address } from './useRoute'

/** Opens the phone's own way to share, or copies the link where there is none. */
export function ShareLink({ title, text, path, children }: { title: string; text: string; path: string; children: string }) {
  const [told, setTold] = useState('')
  async function share() {
    const url = location.origin + path
    // Closing it is no mistake.
    if (navigator.share) return navigator.share({ title, text, url }).catch(() => {})
    await navigator.clipboard.writeText(url).then(
      () => setTold('Link copied'),
      () => setTold(`Copy this link: ${url}`),
    )
  }
  return (
    <div className="share">
      <button type="button" className="button label wide" onClick={() => void share()}>
        <Icon name="publish" /> {children}
      </button>
      <p role="status" className={told ? 'small muted told' : 'visually-hidden'}>
        {told}
      </p>
    </div>
  )
}

export function ShareSong({ song, id }: { song: Song; /** Of the copy that everyone has. */ id: string }) {
  const by = song.originalArtist || song.composer
  const title = `${song.title}${by ? ` by ${by}` : ''}`
  return (
    <ShareLink title={title} text={`${title}: chords and lyrics to play along`} path={address({ screen: 'song', id })}>
      Share song
    </ShareLink>
  )
}

/** Links to where the song can be heard. Plain ones, as a player inside the page could follow people. */
export function ListenOn({ song }: { song: Song }) {
  const links = SERVICES.flatMap(([service, name]) => (song.listen?.[service] ? [{ service, name, link: song.listen[service] }] : []))
  if (!links.length) return null
  return (
    <section className="listen-on" aria-labelledby="listen-on">
      <h2 className="label" id="listen-on">
        Listen on
      </h2>
      <div className="controls-main">
        {links.map(({ service, name, link }) => (
          <a key={name} className="button label" href={link} target="_blank" rel="noopener noreferrer" onClick={() => countSong(song.id, 'listen')}>
            <BrandMark of={service} /> {name}
          </a>
        ))}
      </div>
    </section>
  )
}
