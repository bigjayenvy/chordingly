import type { Listed } from '../published/protocol'
import { address } from './useRoute'

export function SongList({ name, songs }: { name: string; songs: Listed[] }) {
  return (
    <section aria-label={name}>
      <h2 className="heading">{name}</h2>
      <SongLinks songs={songs} />
    </section>
  )
}

export function SongLinks({ songs }: { songs: Listed[] }) {
  return (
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
  )
}

/**
 * Who played it first, or else who wrote it. "John Newton (words), traditional
 * tune" is just "John Newton" in a list.
 */
export function shortCredit({ composer, originalArtist }: Listed) {
  return (originalArtist ?? composer ?? '').split(' (')[0]
}
