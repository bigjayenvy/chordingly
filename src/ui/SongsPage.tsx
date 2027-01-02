import { useRef, useState } from 'react'
import { chordNamesOf, searchSongs } from '../songs/search'
import type { Theme } from '../theme/theme'
import { SongCards, type SortBy, type Stars } from './SongCards'
import type { Played } from '../player/preferences'
import type { Song } from '../songs/types'
import { hasAccounts, useAccount } from '../account/useAccount'
import type { MySongs } from '../published/protocol'
import { Icon } from './Icon'
import { AppHeader, NavBar } from './NavBar'
import { useAnswer } from './Publish'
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

type Standing = 'all' | 'published' | 'waiting' | 'rejected'
const STANDINGS: [Standing, string][] = [['all', 'All'], ['published', 'Published'], ['waiting', 'Waiting'], ['rejected', 'Rejected']]
const ABOUT: Partial<Record<Standing, string>> = {
  waiting: 'Nobody else sees what is waiting until it is approved.',
  rejected: 'Nobody else sees what was rejected. It stays on your own devices. Open a song to see why.',
}

/** How each of the player's songs stands. A published one can have a new version that waits or was declined. */
function useStandings(wanted: boolean) {
  const { state } = useAccount()
  const { answer } = useAnswer<MySongs>('/published', wanted && hasAccounts && state !== 'out' && state !== 'loading')
  return (song: Song, standing: Standing) => {
    const mine = answer?.songs.find((m) => m.source === song.id)
    if (standing === 'all') return true
    return Boolean(mine && { published: mine.id, waiting: mine.waiting, rejected: mine.refused && !mine.waiting }[standing])
  }
}

export function SongsPage({ list, songs: all, played, stars, onPlay, isOwn, onDelete, sets, theme, onTheme, onRestored }: Props) {
  useScreen('Songs')
  const box = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [sorting, setSorting] = useState(false)
  const [standing, setStanding] = useState<Standing>('all')
  const stands = useStandings(list === 'own')
  // Without a song that was sent in, there is nothing to choose from.
  const choices = list === 'own' ? STANDINGS.map(([is, name]) => ({ is, name, count: all.filter((song) => stands(song, is)).length })) : []
  const canChoose = choices.some(({ is, count }) => is !== 'all' && count > 0)
  const shown = canChoose ? standing : 'all'
  const songs = shown === 'all' ? all : all.filter((song) => stands(song, shown))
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
      {canChoose && (
        <div>
          <div className="song-filter" role="radiogroup" aria-label="Which songs">
            {choices.map(({ is, name, count }) => (
              <label key={is} className="list-chip label">
                <input type="radio" name="standing" checked={shown === is} onChange={() => setStanding(is)} />
                {name} <span className="muted">{count}</span>
              </label>
            ))}
          </div>
          {ABOUT[shown] && songs.length > 0 && <p className="small muted">{ABOUT[shown]}</p>}
        </div>
      )}
      {found.length ? (
        <SongCards songs={found} sort={query.trim() ? undefined : sort} played={played} stars={stars} onPlay={onPlay} isOwn={isOwn} onDelete={onDelete} />
      ) : (
        <p className="body muted" role="status">
          {songs.length ? 'None of these songs match. Search all songs on Home.' : shown === 'all' ? LISTS[list].none : 'None of your songs.'}
        </p>
      )}
      {/* Here too, as it needs no account. */}
      {list === 'own' && <SongFile onRestored={onRestored} />}
      <NavBar at="songs" sets={sets} />
    </main>
  )
}
