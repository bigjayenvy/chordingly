import { cleanText, COUNTED, type Kind, LONGEST_REASON, PUBLISHED_ID } from '../../src/published/protocol'
import { ARTIST_SLUG, isPublicSlug } from '../../src/songs/slug'
import { answer, refuse, theShelf, type AccountEnv, theRoom } from './account'

/** Everything under /songs. It is open to everyone, signed in or not. */
export async function handleSongs(request: Request, env: AccountEnv): Promise<Response> {
  const [, , name = '', act] = new URL(request.url).pathname.split('/')
  let id = name
  try {
    id = decodeURIComponent(name)
  } catch {
    // Not a name of ours, so it isn't found.
  }
  const shelf = theShelf(env)
  if (request.method === 'GET' && !id) return answer({ songs: await shelf.list() })
  if (request.method === 'GET' && !act) {
    if (!PUBLISHED_ID.test(id) && !isPublicSlug(id)) return refuse(404, 'Not found')
    const song = await shelf.read(id)
    if (!song) return refuse(404, 'Not found')
    return new Response(song, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
  }
  if (request.method === 'GET' && act === 'picture') {
    const png = await shelf.picture(id)
    return png ? new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } }) : refuse(404, 'Not found')
  }
  if (!PUBLISHED_ID.test(id)) return refuse(404, 'Not found')
  if (request.method === 'GET' && act === 'image') {
    const image = await shelf.songPicture(id)
    return image ? new Response(image, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' } }) : refuse(404, 'Not found')
  }
  if (request.method === 'POST' && act === 'count') {
    const kind = await kindOf(request)
    if (!kind) return refuse(400, 'Not understood')
    await shelf.count(id, kind)
    return answer({})
  }
  if (request.method === 'POST' && act === 'report') {
    const text = await request.text()
    let reason = ''
    try {
      if (text.length < 5000) reason = cleanText((JSON.parse(text) as { reason?: unknown }).reason, LONGEST_REASON)
    } catch {
      // Answered below.
    }
    if (!reason) return refuse(400, 'Not understood')
    await shelf.report(id, reason)
    return answer({})
  }
  return refuse(404, 'Not found')
}

/** One more, with nothing about who. Undefined when it isn't asked for well. */
async function kindOf(request: Request): Promise<Kind | undefined> {
  const text = await request.text()
  try {
    const { kind } = JSON.parse(text.slice(0, 100)) as { kind?: Kind }
    return COUNTED.find((one) => one === kind)
  } catch {
    return undefined
  }
}

/** Everything under /artists. To read and to count, and open to everyone. */
export async function handleArtists(request: Request, env: AccountEnv): Promise<Response> {
  const [, , name = '', act] = new URL(request.url).pathname.split('/')
  const shelf = theShelf(env)
  const counting = request.method === 'POST' && act === 'count'
  if (request.method !== 'GET' && !counting) return refuse(404, 'Not found')
  if (!name) return answer({ artists: await shelf.artistSlugs() })
  let slug = ''
  try {
    slug = decodeURIComponent(name)
  } catch {
    // Answered below.
  }
  if (!ARTIST_SLUG.test(slug)) return refuse(404, 'Not found')
  if (counting) {
    const kind = await kindOf(request)
    if (!kind) return refuse(400, 'Not understood')
    await shelf.count(slug, kind)
    return answer({})
  }
  if (act === 'photo' || act === 'picture') {
    const image = act === 'photo' ? await shelf.artistPhoto(slug) : await shelf.artistPicture(slug)
    if (!image) return refuse(404, 'Not found')
    return new Response(image, { headers: { 'Content-Type': act === 'photo' ? 'image/jpeg' : 'image/png', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } })
  }
  const page = act ? null : await shelf.artist(slug)
  if (!page) return refuse(404, 'Not found')
  const { live, ...rest } = page
  // Only while they are there, as a group can end without a word.
  return answer(live && (await theRoom(env, live).isLed()) ? page : rest)
}
