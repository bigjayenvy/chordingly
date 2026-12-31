import { useEffect } from 'react'
import { songDescription, songTitle } from '../songs/about'
import type { Song } from '../songs/types'
import { address } from './useRoute'

const HOME = 'https://chordingly.com'

/**
 * Tells search engines about a song's page. One of the player's own songs is
 * only on their device, so it isn't named and asks not to be listed.
 */
export function useSongHead(song: Song) {
  const open = song.rights !== 'private'
  const [title, about, path] = [songTitle(song), songDescription(song), address({ screen: 'song', id: song.id })]
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=canonical]')
    const description = document.querySelector<HTMLMetaElement>('meta[name=description]')
    const before = [`${HOME}/`, description?.content ?? ''] as const
    if (link) link.href = open ? HOME + path : `${HOME}/`
    let hidden = document.querySelector<HTMLMetaElement>('meta[name=robots]')
    if (open) {
      hidden?.remove()
      hidden = null
      document.title = title
      if (description) description.content = about
    } else if (!hidden) {
      hidden = document.createElement('meta')
      hidden.name = 'robots'
      hidden.content = 'noindex'
      document.head.append(hidden)
    }
    return () => {
      if (link) link.href = before[0]
      if (description) description.content = before[1]
      hidden?.remove()
    }
  }, [open, title, about, path])
}
