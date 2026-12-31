import { LINKS, cleanLink, type Links } from '../songs/listen'
import { cleanText, type Listed } from './protocol'

// A band's or a songwriter's own page, /artist/inflo, for the link in their
// profile. Like a song, nobody sees it before someone has approved it. The app
// and the server share this file.

export type Artist = { name: string; about: string; links: Links; /** A square JPEG, as text. */ photo?: string }

/** What everyone gets. The photo has an address of its own. */
export type ArtistPage = Omit<Artist, 'photo'> & { slug: string; hasPhoto: boolean; songs: Listed[]; /** The code of the group they lead right now, if they show it here. */ live?: string }

/** What the artist sees of their own page. */
export type MyArtist = { page?: Artist; slug?: string; /** Everyone can open it. */ shown: boolean; waiting: boolean; refused?: string }

export const LONGEST_ARTIST = 60
export const LONGEST_ABOUT = 400

/** A JPEG that a phone made small. */
const isPhoto = (raw: unknown): raw is string => typeof raw === 'string' && raw.length < 400_000 && /^\/9j\/[\w+/]+={0,2}$/.test(raw)

/** Keeps only what belongs on a page. Undefined without a name. */
export function cleanArtist(raw: unknown): Artist | undefined {
  const { name, about, links, photo } = (raw ?? {}) as Record<string, unknown>
  const clean = cleanText(name, LONGEST_ARTIST)
  if (!clean || (photo !== undefined && !isPhoto(photo))) return undefined
  const given = (links ?? {}) as Record<string, unknown>
  const good = LINKS.flatMap(([service]) => {
    const link = cleanLink(service, given[service])
    return link ? [[service, link]] : []
  })
  return { name: clean, about: cleanText(about, LONGEST_ABOUT), links: Object.fromEntries(good) as Links, ...(photo !== undefined && { photo }) }
}
