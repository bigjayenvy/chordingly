import type { Listed } from '../published/protocol'
import { address } from './useRoute'

export function SongList({ name, songs, more }: { name: string; songs: Listed[]; more?: { href: string; text: string } }) {
  return (
    <section aria-label={name}>
      <h2 className="heading">{name}</h2>
      <ul className="songs">
        {songs.map((song) => (
          <li key={song.id}>
            <a className="song" href={address({ screen: 'song', id: song.id })}>
              <span className="label">{song.title}</span>
              <span className="small muted song-credit">{shortCredit(song)}</span>
              <span className="small muted song-chords">{song.chords === 1 ? '1 chord' : `${song.chords} chords`}</span>
            </a>
          </li>
        ))}
      </ul>
      {more && (
        <a className="link label back" href={more.href}>
          {more.text}
        </a>
      )}
    </section>
  )
}

/** "John Newton (words), traditional tune" is just "John Newton" in a list. */
function shortCredit({ composer, originalArtist }: Listed) {
  return (composer ?? originalArtist ?? '').split(' (')[0]
}
