import { useState } from 'react'
import type { Song } from '../songs/types'
import { SERVICES } from '../songs/listen'
import { Icon } from './Icon'
import { address } from './useRoute'

/** Opens the phone's own way to share, or copies the link where there is none. */
export function ShareSong({ song, id }: { song: Song; /** Of the copy that everyone has. */ id: string }) {
  const [told, setTold] = useState('')
  const by = song.originalArtist || song.composer
  async function share() {
    const url = location.origin + address({ screen: 'song', id })
    const title = `${song.title}${by ? ` by ${by}` : ''}`
    if (navigator.share) {
      // Closing it is no mistake.
      return navigator.share({ title, text: `${title}: chords and lyrics to play along`, url }).catch(() => {})
    }
    await navigator.clipboard.writeText(url).then(
      () => setTold('Link copied'),
      () => setTold(`Copy this link: ${url}`),
    )
  }
  return (
    <div>
      <button type="button" className="button label wide" onClick={() => void share()}>
        <Icon name="publish" /> Share this song
      </button>
      <p role="status" className={told ? 'small muted told' : 'visually-hidden'}>
        {told}
      </p>
    </div>
  )
}

/** Links to where the song can be heard. Plain ones, as a player inside the page could follow people. */
export function ListenOn({ song }: { song: Song }) {
  const links = SERVICES.flatMap(([service, name]) => (song.listen?.[service] ? [{ name, link: song.listen[service] }] : []))
  if (!links.length) return null
  return (
    <section className="listen-on" aria-labelledby="listen-on">
      <h2 className="label" id="listen-on">
        Listen on
      </h2>
      <div className="controls-main">
        {links.map(({ name, link }) => (
          <a key={name} className="button label" href={link} target="_blank" rel="noopener noreferrer">
            {name}
          </a>
        ))}
      </div>
    </section>
  )
}
