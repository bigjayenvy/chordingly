import type { Theme } from '../theme/theme'
import { SongCards, type Stars } from './SongCards'
import type { Played } from '../player/preferences'
import type { Song } from '../songs/types'
import { SongFile } from './SongFile'
import { TopBar } from './TopBar'
import { address, type SongsList } from './useRoute'
import { useScreen } from './useScreen'

const LISTS: Record<SongsList, { name: string; none: string }> = {
  everyone: { name: 'For everyone', none: '' },
  recent: { name: 'Recent', none: 'Songs you play show here.' },
  starred: { name: 'Starred', none: 'Tap the star on a song to keep it here.' },
  own: { name: 'Your songs', none: 'Songs you add show here.' },
}

type Props = {
  list: SongsList
  songs: Song[]
  played: Played[]
  stars: Stars
  onPlay: (id: string) => void
  sets: number
  theme: Theme
  onTheme: (theme: Theme) => void
  onRestored: () => void
}

export function SongsPage({ list, songs, played, stars, onPlay, sets, theme, onTheme, onRestored }: Props) {
  useScreen('Songs')
  return (
    <main className="page ready">
      <TopBar at="lists" sets={sets} theme={theme} onTheme={onTheme} />
      <h1 className="title">{LISTS[list].name}</h1>
      <nav className="choices start" aria-label="Lists of songs">
        {(Object.keys(LISTS) as SongsList[]).map((other) => (
          <a
            key={other}
            className="theme-option label"
            href={address({ screen: 'songs', list: other })}
            aria-current={other === list ? 'page' : undefined}
          >
            {LISTS[other].name}
          </a>
        ))}
      </nav>
      {songs.length ? (
        <SongCards songs={songs} played={played} stars={stars} onPlay={onPlay} />
      ) : (
        <p className="body muted">{LISTS[list].none}</p>
      )}
      {/* Here too, as it needs no account. */}
      {list === 'own' && <SongFile onRestored={onRestored} />}
    </main>
  )
}
