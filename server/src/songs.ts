import { cleanText, LONGEST_REASON, PUBLISHED_ID } from '../../src/published/protocol'
import { isPublicSlug } from '../../src/songs/slug'
import { answer, refuse, theShelf, type AccountEnv } from './account'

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
