import { useRef, useState, type KeyboardEvent } from 'react'
import type { Listed } from '../published/protocol'
import { searchSongs, webSearchUrl } from '../songs/search'
import { Icon } from './Icon'
import { shortCredit } from './SongList'
import { address } from './useRoute'

type Findable = Listed & { chordNames?: string[] }

type Props = {
  /** Every song that can be found. */
  songs: Findable[]
  /** Something to start with, before anything is typed. */
  suggested: Listed[]
  /** Whether there are more songs by players than those suggested. */
  morePlayers: boolean
  query: string
  onQuery: (query: string) => void
}

/** More than this doesn't help, and hides the page. */
const MOST = 8

/** The search box, with a list below it that follows what is typed. */
export function SearchSongs({ songs, suggested, morePlayers, query, onQuery }: Props) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const typed = query.trim() !== ''
  const found = typed ? searchSongs(songs, query).slice(0, MOST) : suggested

  /** Up and down walk through the box and the list. */
  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      box.current!.querySelector('input')!.focus()
      return setOpen(false)
    }
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!by) return
    event.preventDefault()
    setOpen(true)
    const stops = [...box.current!.querySelectorAll<HTMLElement>('input, a')]
    stops[stops.indexOf(document.activeElement as HTMLElement) + by]?.focus()
  }

  return (
    <div
      className="search-box"
      ref={box}
      onFocus={() => setOpen(true)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
      onKeyDown={onKey}
    >
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          // Enter opens the best match.
          const first = typed && found[0]
          if (first) location.hash = address({ screen: 'song', id: first.id })
        }}
      >
        <Icon name="search" />
        <input
          type="search"
          className="search body"
          placeholder="Search a song, artist, or chords…"
          aria-label="Search a song, artist or chords"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setOpen(true)
            onQuery(event.target.value)
          }}
        />
      </form>
      {open && (
        <div className="search-list" role="region" aria-label={typed ? 'Songs found' : 'Songs to start with'}>
          <p role="status" className={found.length ? 'visually-hidden' : 'body'}>
            {found.length ? `${found.length} ${found.length === 1 ? 'song' : 'songs'}` : 'Not in your songs yet'}
          </p>
          {found.length > 0 && !typed && <p className="small muted">Songs to start with</p>}
          {found.length > 0 ? (
            <ul>
              {found.map((song) => (
                <li key={song.id}>
                  <a href={address({ screen: 'song', id: song.id })}>
                    <span className="label">{song.title}</span>
                    <span className="small muted">{shortCredit(song)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p className="body muted">Find the chords on the web, copy them, then come back and add them here.</p>
              <a className="button label" href={webSearchUrl(query)} target="_blank" rel="noopener noreferrer">
                Search the web
              </a>
              {/* The list covers the one on the page. */}
              <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
                Add a Song
              </a>
            </>
          )}
          {!typed && (
            <a className="link label" href={address({ screen: 'songs', list: 'everyone' })}>
              See all songs for everyone
            </a>
          )}
          {!typed && morePlayers && (
            <a className="link label" href={address({ screen: 'players' })}>
              See all songs by players
            </a>
          )}
        </div>
      )}
    </div>
  )
}
