import { DurableObject } from 'cloudflare:workers'
import { cleanName, cleanShared, CODE, type FromApp, type FromServer, type Shared } from '../../src/group/protocol'

// Links the phones of a group. One Room for each group, which only its leader
// can change. It holds a name, a song's id and a place in it, and nothing else.

type Env = { ROOMS: DurableObjectNamespace<Room> }
type Kept = { secret: string; name: string; shared?: Shared }
type Role = 'leader' | 'follower' | 'new'

const HOURS_KEPT = 12
const MOST_PEOPLE = 500
const LONGEST_MESSAGE = 1000
/** Far more than the app ever sends. */
const MESSAGES_PER_10S = 100
const OUR_SITES = /^(https:\/\/(www\.)?chordingly\.com|https:\/\/chordingly[\w-]*\.vercel\.app|http:\/\/localhost:\d+)$/

export default {
  async fetch(request, env) {
    const [, code = ''] = new URL(request.url).pathname.match(/^\/room\/(\w+)$/) ?? []
    if (!CODE.test(code)) return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    if (!OUR_SITES.test(request.headers.get('Origin') ?? '')) return new Response('Not allowed', { status: 403 })
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request)
  },
} satisfies ExportedHandler<Env>

export class Room extends DurableObject<Env> {
  #heard = new Map<WebSocket, { since: number; count: number }>()

  async fetch() {
    const { 0: theirs, 1: ours } = new WebSocketPair()
    // Lets the room sleep while phones stay connected, which costs nothing.
    this.ctx.acceptWebSocket(ours)
    this.#setRole(ours, 'new')
    return new Response(null, { status: 101, webSocket: theirs })
  }

  async webSocketMessage(socket: WebSocket, text: string | ArrayBuffer) {
    if (typeof text !== 'string' || text.length > LONGEST_MESSAGE || this.#tooMany(socket)) {
      return socket.close(1008, 'Too much')
    }
    let message: FromApp
    try {
      message = JSON.parse(text) as FromApp
    } catch {
      return socket.close(1008, 'Not understood')
    }
    switch (message?.type) {
      case 'ping':
        return this.#tell(socket, { type: 'pong', sent: Number(message.sent), now: Date.now() })
      case 'lead':
        return this.#lead(socket, message)
      case 'follow':
        return this.#follow(socket)
      case 'share':
        return this.#share(socket, message)
      case 'end':
        if (this.#role(socket) === 'leader') await this.#end()
    }
  }

  async webSocketClose(socket: WebSocket) {
    await this.#left(socket)
  }

  async webSocketError(socket: WebSocket) {
    await this.#left(socket)
  }

  async alarm() {
    await this.#end()
  }

  async #lead(socket: WebSocket, { secret, name }: { secret: unknown; name: unknown }) {
    if (typeof secret !== 'string' || secret.length < 20) return socket.close(1008, 'No secret')
    const kept = await this.#kept()
    if (kept && kept.secret !== secret) return this.#tell(socket, { type: 'taken' })
    // A leader who comes back leaves the old connection behind.
    for (const old of this.#people('leader')) if (old !== socket) old.close(1000, 'Replaced')
    this.#setRole(socket, 'leader')
    const room: Kept = { ...kept, secret, name: cleanName(name) || 'Someone' }
    await this.ctx.storage.put('room', room)
    await this.ctx.storage.setAlarm(Date.now() + HOURS_KEPT * 60 * 60 * 1000)
    this.#tell(socket, { type: 'followers', count: this.#people('follower').length })
    this.#tellFollowers(room, true)
  }

  async #follow(socket: WebSocket) {
    const room = await this.#kept()
    if (!room) return this.#tell(socket, { type: 'gone' })
    if (this.#people('follower').length >= MOST_PEOPLE) return this.#tell(socket, { type: 'full' })
    this.#setRole(socket, 'follower')
    this.#tell(socket, this.#about(room, this.#people('leader').length > 0))
    this.#count()
  }

  async #share(socket: WebSocket, message: { shared: unknown }) {
    const shared = cleanShared(message.shared)
    const room = await this.#kept()
    if (this.#role(socket) !== 'leader' || !shared || !room) return
    const next = { ...room, shared }
    await this.ctx.storage.put('room', next)
    this.#tellFollowers(next, true)
  }

  async #left(socket: WebSocket) {
    const role = this.#role(socket)
    this.#setRole(socket, 'new')
    this.#heard.delete(socket)
    if (role === 'follower') this.#count()
    if (role === 'leader' && !this.#people('leader').length) {
      const room = await this.#kept()
      if (room) this.#tellFollowers(room, false)
    }
  }

  async #end() {
    await this.ctx.storage.deleteAll()
    await this.ctx.storage.deleteAlarm()
    for (const socket of this.ctx.getWebSockets()) {
      this.#tell(socket, { type: 'gone' })
      socket.close(1000, 'Ended')
    }
  }

  #kept = () => this.ctx.storage.get<Kept>('room')

  #about = ({ name, shared }: Kept, here: boolean): FromServer => ({ type: 'room', name, here, shared })

  #tellFollowers(room: Kept, here: boolean) {
    for (const socket of this.#people('follower')) this.#tell(socket, this.#about(room, here))
  }

  #count() {
    const count = this.#people('follower').length
    for (const socket of this.#people('leader')) this.#tell(socket, { type: 'followers', count })
  }

  // Kept with the connection, so it is still known after the room has slept.
  #role = (socket: WebSocket) => socket.deserializeAttachment() as Role
  #setRole = (socket: WebSocket, role: Role) => socket.serializeAttachment(role)
  #people = (role: Role) =>
    this.ctx.getWebSockets().filter((s) => s.readyState === WebSocket.OPEN && this.#role(s) === role)

  #tell(socket: WebSocket, message: FromServer) {
    try {
      socket.send(JSON.stringify(message))
    } catch {
      // It has just gone.
    }
  }

  #tooMany(socket: WebSocket) {
    const now = Date.now()
    let heard = this.#heard.get(socket)
    if (!heard || now - heard.since > 10_000) this.#heard.set(socket, (heard = { since: now, count: 0 }))
    return ++heard.count > MESSAGES_PER_10S
  }
}
