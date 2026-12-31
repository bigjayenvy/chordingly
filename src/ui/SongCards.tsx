import { useEffect, useState, type ReactNode } from 'react'
import { loadKeys, loadPlays, type Played } from '../player/preferences'
import { listed } from '../published/protocol'
import { loadStars, saveStar } from '../songs/stars'
import type { Song } from '../songs/types'
import { Cover } from './Cover'
import { Icon } from './Icon'
import { MoreMenu } from './MoreMenu'
import { shortCredit } from './SongList'
import { useWholeTitle } from './useWholeTitle'
import { address } from './useRoute'

/** The songs with a star. `synced` counts the syncs that changed something here. */
export function useStars(synced: number) {
  const [stars, setStars] = useState<Set<string>>()
  useEffect(() => {
    let current = true
    void loadStars().then((next) => current && setStars(next))
    return () => {
      current = false
    }
  }, [synced])
  const toggle = (id: string) => {
    const next = new Set(stars)
    const on = !next.delete(id)
    if (on) next.add(id)
    setStars(next)
    void saveStar(id, on)
  }
  return { stars, toggle }
}
export type Stars = ReturnType<typeof useStars>

/** Short, as in "2h ago". */
export function timeAgo(at: number, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - at) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return days < 365 ? `${Math.floor(days / 7)}w ago` : `${Math.floor(days / 365)}y ago`
}

export type SortBy = 'title' | 'new' | 'plays'

type Props = {
  songs: Song[]
  /** As they come when missing. */
  sort?: SortBy
  played: Played[]
  stars: Stars
  onPlay: (id: string) => void
  isOwn: (id: string) => boolean
  onDelete: (id: string) => Promise<void>
}

export function SongCards({ songs, sort, played, stars, onPlay, isOwn, onDelete }: Props) {
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [plays, setPlays] = useState<Record<string, number>>({})
  useEffect(() => {
    let current = true
    void loadKeys().then((next) => current && setKeys(next))
    void loadPlays().then((next) => current && setPlays(next))
    return () => {
      current = false
    }
  }, [songs.length])
  const by = {
    title: (a: Song, b: Song) => a.title.localeCompare(b.title),
    new: (a: Song, b: Song) => (b.addedAt ?? 0) - (a.addedAt ?? 0),
    plays: (a: Song, b: Song) => (plays[b.id] ?? 0) - (plays[a.id] ?? 0),
  }
  const sorted = sort ? [...songs].sort(by[sort]) : songs
  return (
    <ul className="songs">
      {sorted.map((song) => {
        const { chords } = listed(song)
        const key = keys[song.id] ?? song.key
        const at = played.find((p) => p.id === song.id)?.at
        const times = plays[song.id]
        const starred = stars.stars?.has(song.id) ?? false
        const about = [at && timeAgo(at), times && (times === 1 ? '1 play' : `${times} plays`)].filter(Boolean).join(' • ')
        return (
          <Card key={song.id} title={song.title}>
            <Cover song={song} />
            {/* It covers the whole card, below the buttons. */}
            <a href={address({ screen: 'song', id: song.id })}>
              <span className="label">{song.title}</span>
              <span className="small muted">{shortCredit(listed(song))}</span>
            </a>
            <div className="card-buttons">
              <button type="button" className="icon-button star" aria-label={`Star ${song.title}`} aria-pressed={starred} onClick={() => stars.toggle(song.id)}>
                <Icon name="star" filled={starred} />
              </button>
              <a className="icon-button play-now" href={address({ screen: 'play', id: song.id })} aria-label={`Play ${song.title} now`} onClick={() => onPlay(song.id)}>
                <span>
                  <Icon name="play" />
                </span>
              </a>
              <MoreMenu about={song.title}>{() => <CardMenu song={song} own={isOwn(song.id)} onDelete={onDelete} />}</MoreMenu>
            </div>
            <div className="card-about small">
              <span className="chip">{chords === 1 ? '1 chord' : `${chords} chords`}</span>
              {key && (
                <span className="chip key">
                  <Icon name="note" /> Key: {key}
                </span>
              )}
              {about && <span className="muted played">{about}</span>}
            </div>
          </Card>
        )
      })}
    </ul>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="song-card" ref={useWholeTitle(title)}>
      {children}
    </li>
  )
}

function CardMenu({ song, own, onDelete }: { song: Song; own: boolean; onDelete: Props['onDelete'] }) {
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState(false)
  if (asking) {
    return (
      <div role="group" aria-label={`Delete ${song.title}`}>
        <p className="body">Delete this song from your device? You can't undo this.</p>
        <button type="button" className="label" autoFocus onClick={() => setAsking(false)}>
          Keep it
        </button>
        <button type="button" className="label danger" onClick={() => void onDelete(song.id).catch(() => setFailed(true))}>
          <Icon name="delete" /> Delete
        </button>
        {failed && (
          <p role="alert" className="small problem">
            We couldn't delete it. Try again.
          </p>
        )}
      </div>
    )
  }
  return (
    <>
      <a className="label" href={address({ screen: 'song', id: song.id })}>
        <Icon name="song" /> Open
      </a>
      <a className="label" href={address({ screen: 'add-to-set', id: song.id })}>
        <Icon name="set" /> Add to set
      </a>
      {own && (
        <>
          <a className="label" href={address({ screen: 'edit', id: song.id, step: 'check' })}>
            <Icon name="edit" /> Edit
          </a>
          <a className="label" href={address({ screen: 'edit', id: song.id, step: 'details' })}>
            <Icon name="picture" /> {song.picture ? 'Change picture' : 'Add a picture'}
          </a>
          <button type="button" className="label danger" onClick={() => setAsking(true)}>
            <Icon name="delete" /> Delete
          </button>
        </>
      )}
    </>
  )
}
