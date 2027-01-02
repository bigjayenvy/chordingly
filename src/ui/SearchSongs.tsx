import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Listed } from '../published/protocol'
import { searchSongs, webSearchUrl } from '../songs/search'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { shortCredit } from './SongList'
import { address, goTo } from './useRoute'

type Findable = Listed & {
  chordNames?: string[]
  picture?: string
  /** Started on this device, for a song that isn't published. */
  myPlays?: number
}

const short = new Intl.NumberFormat('en', { notation: 'compact' })
const times = (n: number) => `${short.format(n)} ${n === 1 ? 'play' : 'plays'}`

/** Who played it, and how often it was played here. */
function about(song: Findable) {
  const plays = song.plays ? times(song.plays) : song.myPlays ? `${times(song.myPlays)} by you` : ''
  return [shortCredit(song), plays].filter(Boolean).join(' · ')
}

type Props = {
  /** Every song that can be found. */
  songs: Findable[]
  query: string
  onQuery: (query: string) => void
  onOpen: (open: boolean) => void
}

/** As in app.css, where the rest of the page steps aside. */
const ON_A_PHONE = '(max-width: 767px) and (pointer: coarse)'

/** More than this doesn't help, and hides the page. */
const MOST = 8

/** The search box, with a list below it that follows what is typed. */
export function SearchSongs({ songs, query, onQuery, onOpen }: Props) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    onOpen(open)
  }, [open, onOpen])
  // A tap anywhere else closes the list. Only once it is a whole tap, as the
  // page moves when the list goes, and would slip away from under the finger.
  useEffect(() => {
    if (!open) return
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('click', away)
    return () => document.removeEventListener('click', away)
  }, [open])
  const box = useRef<HTMLDivElement>(null)
  // The list fills the room that is left, above a phone's keyboard, and scrolls
  // by itself. An iPhone also moves the page up when its keyboard opens, and
  // doesn't always say so. So look at each frame, and follow what can be seen.
  useEffect(() => {
    if (!open) return
    const here = box.current!
    const phone = matchMedia(ON_A_PHONE)
    if (phone.matches) window.scrollTo(0, 0)
    let last = ''
    let frame = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const { height = innerHeight, offsetTop = 0, pageTop = 0 } = window.visualViewport ?? {}
      const shift = phone.matches ? Math.max(0, Math.round(pageTop)) : 0
      if (here.style.getPropertyValue('--shift') !== `${shift}px`) here.style.setProperty('--shift', `${shift}px`)
      const room = `${Math.round(offsetTop + height - here.getBoundingClientRect().bottom)}px`
      if (room !== last) here.style.setProperty('--room', (last = room))
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [open])
  const typed = query.trim() !== ''
  const found = typed ? searchSongs(songs, query).slice(0, MOST) : []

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
      // Only when the focus goes somewhere else, as with Tab. On an iPhone a
      // tap on a link takes it nowhere, and closing now would lose that tap.
      onBlur={(event) => event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
      onKeyDown={onKey}
    >
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          // Enter opens the best match.
          const first = found[0]
          if (first) goTo({ screen: 'song', id: first.id })
          // Nothing to open, so at least put the keyboard away.
          else (document.activeElement as HTMLElement | null)?.blur()
        }}
      >
        <Icon name="search" />
        <input
          type="search"
          className="search body"
          placeholder="Song, artist, chords…"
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
        <button
          type="button"
          className="link label search-close"
          onClick={() => {
            ;(document.activeElement as HTMLElement | null)?.blur()
            setOpen(false)
          }}
        >
          Close
        </button>
      )}
      {open && typed && (
        <div className="search-list" role="region" aria-label="Songs found">
          <p role="status" className={found.length ? 'visually-hidden' : 'body'}>
            {found.length ? `${found.length} ${found.length === 1 ? 'song' : 'songs'}` : 'Not in your songs yet'}
          </p>
          {found.length > 0 ? (
            <ul>
              {found.map((song) => (
                <li key={song.id}>
                  <a href={address({ screen: 'song', id: song.id })}>
                    <Cover song={song} />
                    <span>
                      <span className="label">{song.title}</span>
                      <span className="small muted">{about(song)}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p className="small muted">Find the chords on the web, copy them, then add them here.</p>
              {/* Side by side, to stay clear of a phone's keyboard. */}
              <div className="controls-main">
                <a className="button label" href={webSearchUrl(query)} target="_blank" rel="noopener noreferrer">
                  Search the web
                </a>
                <a className="button main label" href={address({ screen: 'add', step: 'paste' })}>
                  Add a Song
                </a>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
