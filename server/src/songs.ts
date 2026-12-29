import { cleanText, LONGEST_REASON, PUBLISHED_ID } from '../../src/published/protocol'
import { answer, refuse, theShelf, type AccountEnv } from './account'

/** Everything under /songs. It is open to everyone, signed in or not. */
export async function handleSongs(request: Request, env: AccountEnv): Promise<Response> {
  const [, , id = '', act] = new URL(request.url).pathname.split('/')
  const shelf = theShelf(env)
  if (request.method === 'GET' && !id) return answer({ songs: await shelf.list() })
  if (!PUBLISHED_ID.test(id)) return refuse(404, 'Not found')
  if (request.method === 'GET' && !act) {
    const song = await shelf.read(id)
    if (!song) return refuse(404, 'Not found')
    return new Response(song, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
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
