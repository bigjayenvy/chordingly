import { CODE } from '../../src/group/protocol'
import { handleArtists, handleSongs } from './songs'
import { handleAccount, type AccountEnv } from './account'
import type { Room } from './room'

export { Account } from './account'
export { Room } from './room'
export { Shelf } from './shelf'

type Env = AccountEnv & { ROOMS: DurableObjectNamespace<Room> }

const OUR_SITES = /^(https:\/\/(www\.)?chordingly\.com|https:\/\/chordingly[\w-]*\.vercel\.app|https:\/\/chordingly\.vistafrommanila\.workers\.dev|http:\/\/localhost:\d+)$/

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    const site = request.headers.get('Origin') ?? ''
    const ours = OUR_SITES.test(site)

    const [, code = ''] = pathname.match(/^\/room\/(\w+)$/) ?? []
    if (CODE.test(code)) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
      if (!ours) return new Response('Not allowed', { status: 403 })
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request)
    }

    if (/^\/(account|songs|artists)(\/|$)/.test(pathname)) {
      if (!ours) return new Response('Not allowed', { status: 403 })
      const response =
        request.method === 'OPTIONS'
          ? new Response(null, {
              status: 204,
              headers: {
                'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
                'Access-Control-Allow-Headers': 'Authorization, Content-Type',
                'Access-Control-Max-Age': '86400',
              },
            })
          : pathname.startsWith('/songs')
            ? await handleSongs(request, env)
            : pathname.startsWith('/artists')
              ? await handleArtists(request, env)
              : await handleAccount(request, env)
      response.headers.set('Access-Control-Allow-Origin', site)
      response.headers.set('Vary', 'Origin')
      return response
    }
    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
