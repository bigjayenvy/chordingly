import { useEffect } from 'react'
import { songDescription, songTitle } from '../songs/about'
import type { Song } from '../songs/types'
import { address } from './useRoute'

const HOME = 'https://chordingly.com'

type Head = { title: string; about: string; path: string }

/** Tells search engines about a page. Without one, it asks not to be listed, and isn't named. */
export function usePageHead(head: Head | undefined) {
  const { title = '', about = '', path } = head ?? {}
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=canonical]')
    const description = document.querySelector<HTMLMetaElement>('meta[name=description]')
    const before = description?.content ?? ''
    if (link) link.href = `${HOME}${path ?? '/'}`
    let hidden = document.querySelector<HTMLMetaElement>('meta[name=robots]')
    if (path) {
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
      if (link) link.href = `${HOME}/`
      if (description) description.content = before
      hidden?.remove()
    }
  }, [title, about, path])
}

/** One of the player's own songs is only on their device, so it stays out of searches. */
export function useSongHead(song: Song) {
  usePageHead(song.rights === 'private' ? undefined : { title: songTitle(song), about: songDescription(song), path: address({ screen: 'song', id: song.id }) })
}
