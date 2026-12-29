import { useEffect, useState } from 'react'
import { loadKeys, loadPlays, type Played } from '../player/preferences'
import { listed } from '../published/protocol'
import { loadStars, saveStar } from '../songs/stars'
import type { Song } from '../songs/types'
import { Icon } from './Icon'
import { shortCredit } from './SongList'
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

type Props = { songs: Song[]; played: Played[]; stars: Stars; onPlay: (id: string) => void }

export function SongCards({ songs, played, stars, onPlay }: Props) {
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
  return (
    <ul className="songs">
      {songs.map((song) => {
        const { chords } = listed(song)
        const key = keys[song.id] ?? song.key
        const at = played.find((p) => p.id === song.id)?.at
        const times = plays[song.id]
        const starred = stars.stars?.has(song.id) ?? false
        const about = [key && `Key of ${key}`, at && timeAgo(at), times && (times === 1 ? '1 play' : `${times} plays`)].filter(Boolean).join(' • ')
        return (
          <li key={song.id} className="song-card">
            {/* It covers the whole card, below the two buttons. */}
            <a href={address({ screen: 'song', id: song.id })}>
              <span className="label">{song.title}</span>
              <span className="small muted">{shortCredit(listed(song))}</span>
            </a>
            <span className="chip small">{chords === 1 ? '1 chord' : `${chords} chords`}</span>
            <a
              className="icon-button"
              href={address({ screen: 'play', id: song.id })}
              aria-label={`Play ${song.title} now`}
              onClick={() => onPlay(song.id)}
            >
              <Icon name="playLine" />
            </a>
            <button
              type="button"
              className="icon-button"
              aria-label={`Star ${song.title}`}
              aria-pressed={starred}
              onClick={() => stars.toggle(song.id)}
            >
              <Icon name="star" filled={starred} />
            </button>
            <span className="small muted about">{about}</span>
          </li>
        )
      })}
    </ul>
  )
}
