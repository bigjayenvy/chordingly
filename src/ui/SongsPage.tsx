import { useRef, useState } from 'react'
import { chordNamesOf, searchSongs } from '../songs/search'
import type { Theme } from '../theme/theme'
import { SongCards, type SortBy, type Stars } from './SongCards'
import type { Played } from '../player/preferences'
import type { Song } from '../songs/types'
import { Icon } from './Icon'
import { AppHeader, NavBar } from './NavBar'
import { some, SongFile } from './SongFile'
import { address, type SongsList } from './useRoute'
import { useScreen } from './useScreen'

const LISTS: Record<SongsList, { name: string; none: string }> = {
  own: { name: 'Your songs', none: 'Songs you add show here.' },
  recent: { name: 'Recent', none: 'Songs you play show here.' },
  starred: { name: 'Starred', none: 'Tap the star on a song to keep it here.' },
}
const SORTS: [SortBy, string][] = [['title', 'A to Z'], ['new', 'Newest'], ['plays', 'Most played']]

type Props = {
  list: SongsList
  songs: Song[]
  played: Played[]
  stars: Stars
  onPlay: (id: string) => void
  /** Only the player's own songs can be changed. */
  isOwn: (id: string) => boolean
  onDelete: (id: string) => Promise<void>
  sets: number
  theme: Theme
  onTheme: (theme: Theme) => void
  onRestored: () => void
}

export function SongsPage({ list, songs, played, stars, onPlay, isOwn, onDelete, sets, theme, onTheme, onRestored }: Props) {
  useScreen('Songs')
  const box = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [sorting, setSorting] = useState(false)
  // Recent songs start with the last one played.
  const [sort, setSort] = useState<SortBy>()
  const found = query.trim()
    ? (() => {
        const ids = searchSongs(songs.map((song) => ({ ...song, chordNames: chordNamesOf(song) })), query).map((song) => song.id)
        return ids.map((id) => songs.find((song) => song.id === id)!)
      })()
    : songs
  return (
    <main className="page ready with-nav lists">
      <AppHeader theme={theme} onTheme={onTheme}>
        <div className="list-search">
          <Icon name="search" />
          <input
            ref={box}
            type="search"
            className="field body"
            placeholder="Search your songs…"
            aria-label="Search your songs"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className="icon-button" aria-label="Sort" aria-expanded={sorting} onClick={() => setSorting(!sorting)}>
            <Icon name="sliders" />
          </button>
        </div>
        {sorting && (
          <div className="segments" role="radiogroup" aria-label="Sort by">
            {SORTS.map(([by, name]) => (
              <label key={by} className="segment-option label">
                <input type="radio" name="sort" checked={(sort ?? (list === 'recent' ? undefined : 'title')) === by} onChange={() => setSort(by)} />
                {name}
              </label>
            ))}
          </div>
        )}
      </AppHeader>
      <div className="list-head">
        <h1 className="title">{LISTS[list].name}</h1>
        <span className="small muted">{some(songs.length, 'song')}</span>
        <a className="button label" href={address({ screen: 'add', step: 'paste' })}>
          <Icon name="plus" /> Add song
        </a>
      </div>
      <div className="list-bar">
        <nav className="list-chips" aria-label="Lists of songs">
          {(Object.keys(LISTS) as SongsList[]).map((other) => (
            <a key={other} className="list-chip label" href={address({ screen: 'songs', list: other })} aria-current={other === list ? 'page' : undefined}>
              {other === 'starred' && <Icon name="star" filled />} {LISTS[other].name}
            </a>
          ))}
        </nav>
        {/* The box itself is out of sight further down a long list. */}
        <button
          type="button"
          className="icon-button"
          aria-label="Search these songs"
          onClick={() => {
            scrollTo(0, 0)
            box.current!.focus()
          }}
        >
          <Icon name="search" />
        </button>
      </div>
      {found.length ? (
        <SongCards songs={found} sort={query.trim() ? undefined : sort} played={played} stars={stars} onPlay={onPlay} isOwn={isOwn} onDelete={onDelete} />
      ) : (
        <p className="body muted" role="status">
          {songs.length ? 'None of these songs match. Search all songs on Home.' : LISTS[list].none}
        </p>
      )}
      {list === 'own' && (
        <a className="button label" href={address({ screen: 'import' })}>
          <Icon name="download" /> Import many songs
        </a>
      )}
      {/* Here too, as it needs no account. */}
      {list === 'own' && <SongFile onRestored={onRestored} />}
      <NavBar at="songs" sets={sets} />
    </main>
  )
}
