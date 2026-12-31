import type { Listed } from '../src/published/protocol'
import type { ArtistPage } from '../src/published/artist'
import { artistDescription, artistTitle, songDescription, songTitle } from '../src/songs/about'
import { ARTIST_SLUG, INCLUDED, isPublicSlug, songSlug } from '../src/songs/slug'

// The site is made of files. This runs only for the page of a song, to give it
// a title and a description of its own, and for the list of pages that search
// engines ask for. It keeps nothing and writes nothing down.

type Env = { ASSETS: Fetcher; GROUP: Fetcher }
type Known = { title: string; originalArtist?: string; composer?: string; key?: string }

const HOME = 'https://chordingly.com'
const ask = (env: Env, path: string, what = 'songs') => env.GROUP.fetch(`https://group/${what}${path}`, { headers: { Origin: HOME } })

/** The song that everyone finds under this name. Undefined when we can't tell. */
async function find(env: Env, name: string): Promise<Known | 'none' | undefined> {
  if (!isPublicSlug(name)) return 'none'
  const included = INCLUDED.find((song) => songSlug(song, 'pub') === name)
  if (included) return included
  try {
    const response = await ask(env, `/${encodeURIComponent(name)}`)
    if (response.status === 404) return 'none'
    return response.ok ? ((await response.json()) as Known) : undefined
  } catch {
    return undefined
  }
}

type Head = { title: string; about: string; path: string; picture: string }

async function songPage(request: Request, env: Env, name: string): Promise<Response> {
  const song = await find(env, name)
  // One of a player's own songs opens only on their devices. Nobody else gets anything here.
  if (!song || song === 'none') return withHead(request, env, undefined, song === 'none' && name.endsWith('-pub'))
  const coded = encodeURIComponent(name)
  return withHead(request, env, { title: songTitle(song), about: songDescription(song), path: `/song/${coded}`, picture: `/share/${coded}.png` })
}

async function artistPage(request: Request, env: Env, name: string): Promise<Response> {
  const coded = encodeURIComponent(name)
  const response = ARTIST_SLUG.test(name) ? await ask(env, `/${coded}`, 'artists').catch(() => undefined) : new Response(null, { status: 404 })
  if (!response?.ok) return withHead(request, env, undefined, response?.status === 404)
  const artist = (await response.json()) as ArtistPage
  return withHead(request, env, { title: artistTitle(artist), about: artistDescription(artist), path: `/artist/${coded}`, picture: `/share/artist/${coded}.png` })
}

/** The app, as it is for a page that search engines may list, or may not. */
async function withHead(request: Request, env: Env, head: Head | undefined, missing = false): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL('/', request.url))
  const set = (attribute: string, value: string) => ({ element: (el: Element) => void el.setAttribute(attribute, value) })
  if (!head) {
    const plain = new HTMLRewriter().on('head', { element: (el) => void el.append('<meta name="robots" content="noindex">', { html: true }) }).transform(page)
    return new Response(plain.body, { status: missing ? 404 : 200, headers: plain.headers })
  }
  const { title, about } = head
  const [address, picture] = [HOME + head.path, HOME + head.picture]
  return new HTMLRewriter()
    .on('title', { element: (el) => void el.setInnerContent(title) })
    .on('meta[name=description]', set('content', about))
    .on('meta[property="og:title"]', set('content', title))
    .on('meta[property="og:description"]', set('content', about))
    .on('meta[property="og:url"]', set('content', address))
    .on('meta[property="og:image"]', set('content', picture))
    .on('meta[property="og:image:alt"]', set('content', title))
    .on('link[rel=canonical]', set('href', address))
    .transform(page)
}

/** What a link to a song shows. Our own picture when the song has none. */
async function sharePicture(request: Request, env: Env, name: string, artist: boolean): Promise<Response> {
  if (artist) {
    const found = ARTIST_SLUG.test(name) ? await ask(env, `/${encodeURIComponent(name)}/picture`, 'artists').catch(() => undefined) : undefined
    if (found?.ok) return new Response(found.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' } })
    return env.ASSETS.fetch(new URL('/share.png', request.url))
  }
  if (isPublicSlug(name) && !INCLUDED.some((song) => songSlug(song, 'pub') === name)) {
    const found = await ask(env, `/${encodeURIComponent(name)}/picture`).catch(() => undefined)
    if (found?.ok) return new Response(found.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } })
    return env.ASSETS.fetch(new URL('/share.png', request.url))
  }
  return env.ASSETS.fetch(request)
}

async function sitemap(env: Env): Promise<Response> {
  const listed = await ask(env, '')
    .then(async (response) => (response.ok ? ((await response.json()) as { songs: Listed[] }).songs : []))
    .catch(() => [])
  const artists = await ask(env, '', 'artists')
    .then(async (response) => (response.ok ? ((await response.json()) as { artists: string[] }).artists : []))
    .catch(() => [])
  const songs = [...INCLUDED.map((song) => songSlug(song, 'pub')), ...listed.flatMap(({ slug }) => slug ?? [])]
  const pages = ['', 'about', 'artists', 'faq', ...artists.map((slug) => `artist/${encodeURIComponent(slug)}`), ...songs.map((slug) => `song/${encodeURIComponent(slug)}`)]
  const lines = pages.map((page) => `  <url><loc>${HOME}/${page}</loc></url>`)
  const text = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>\n`
  return new Response(text, { headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600' } })
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/sitemap.xml') return sitemap(env)
    const [, artist, picture] = pathname.match(/^\/share\/(artist\/)?([^/]+)\.png$/) ?? []
    if (picture) return sharePicture(request, env, decodeURIComponent(picture), Boolean(artist)).catch(() => env.ASSETS.fetch(new URL('/share.png', request.url)))
    const [, kind, coded] = pathname.match(/^\/(song|artist)\/([^/]+)$/) ?? []
    if (!coded) return env.ASSETS.fetch(request)
    try {
      return await (kind === 'song' ? songPage : artistPage)(request, env, decodeURIComponent(coded))
    } catch {
      // The app itself always opens.
      return env.ASSETS.fetch(new URL('/', request.url))
    }
  },
} satisfies ExportedHandler<Env>
