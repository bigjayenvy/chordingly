import type { FromApp, FromServer } from './protocol'

// Built in for the live site, so it can't be forgotten on a new host.
const LIVE_SERVER = 'wss://chordingly-group.vistafrommanila.workers.dev'
/** Other builds are told. Without it, playing together stays hidden. */
export const GROUP_URL: string = import.meta.env.VITE_GROUP_URL || (import.meta.env.VITE_LIVE_SITE ? LIVE_SERVER : '')

const LONGEST_WAIT = 8000
const PINGS_AT_START = 5
const PING_EVERY = 20_000
const NO_ANSWER = 5000
/** Smaller corrections than this can't be seen, and would only cause jitter. */
const WORTH_FIXING = 10

type Sample = { trip: number; offset: number }

/** The clock difference from the quickest answer, which is the most exact one. */
export function bestOffset(samples: Sample[]): number | undefined {
  return samples.reduce<Sample | undefined>((best, s) => (!best || s.trip < best.trip ? s : best), undefined)?.offset
}

type Handlers = {
  hello: () => FromApp | Promise<FromApp>
  onMessage: (message: FromServer) => void
  /** The two clocks are matched, or matched better than before. */
  onClock: () => void
  onOnline: (online: boolean) => void
}

/** Stays connected to a group, and knows what time it is on the server. */
export class Connection {
  #url: string
  #on: Handlers
  #socket?: WebSocket
  #tries = 0
  #samples: Sample[] = []
  #offset?: number
  #closed = false
  #again = 0
  #pinging = 0
  #answer = 0

  constructor(code: string, on: Handlers) {
    this.#url = `${GROUP_URL}/room/${code}`
    this.#on = on
    document.addEventListener('visibilitychange', this.#wake)
    window.addEventListener('online', this.#wake)
    this.#open()
  }

  send(message: FromApp) {
    if (this.#socket?.readyState === WebSocket.OPEN) this.#socket.send(JSON.stringify(message))
  }

  /** From this device's performance.now() to the server's clock. */
  toServer = (local: number) => (this.#offset === undefined ? undefined : local + this.#offset)
  toLocal = (server: number) => (this.#offset === undefined ? undefined : server - this.#offset)

  close() {
    this.#closed = true
    document.removeEventListener('visibilitychange', this.#wake)
    window.removeEventListener('online', this.#wake)
    this.#drop()
  }

  #open() {
    this.#drop()
    if (this.#closed) return
    const socket = new WebSocket(this.#url)
    this.#socket = socket
    // A connection can hang without ever failing.
    this.#answer = window.setTimeout(() => this.#lost(socket), NO_ANSWER)
    socket.onopen = async () => {
      const hello = await this.#on.hello()
      if (socket !== this.#socket) return
      this.send(hello)
      this.#measure()
    }
    socket.onmessage = (event) => {
      if (socket !== this.#socket) return
      const message = JSON.parse(String(event.data)) as FromServer
      if (message.type === 'pong') this.#pong(message)
      else this.#on.onMessage(message)
    }
    socket.onclose = () => this.#lost(socket)
  }

  #drop() {
    clearTimeout(this.#again)
    clearTimeout(this.#pinging)
    clearTimeout(this.#answer)
    const socket = this.#socket
    this.#socket = undefined
    socket?.close()
  }

  #lost(socket: WebSocket) {
    if (socket !== this.#socket) return
    this.#drop()
    this.#on.onOnline(false)
    const wait = Math.min(LONGEST_WAIT, 500 * 2 ** this.#tries++)
    // Not all at once, when a whole crowd loses its signal together.
    this.#again = window.setTimeout(() => this.#open(), wait * (0.5 + Math.random() / 2))
  }

  /** A sleeping phone may have lost its connection, and its clock may have stopped. */
  #wake = () => {
    if (document.visibilityState !== 'visible') return
    this.#tries = 0
    if (this.#socket?.readyState === WebSocket.OPEN) this.#measure()
    else if (this.#socket?.readyState !== WebSocket.CONNECTING) this.#open()
  }

  #measure() {
    this.#samples = []
    this.#ping(PINGS_AT_START)
  }

  #ping(left: number) {
    clearTimeout(this.#pinging)
    const socket = this.#socket
    this.send({ type: 'ping', sent: performance.now() })
    clearTimeout(this.#answer)
    if (socket) this.#answer = window.setTimeout(() => this.#lost(socket), NO_ANSWER)
    this.#pinging = window.setTimeout(() => this.#ping(Math.max(0, left - 1)), left > 1 ? 150 : PING_EVERY)
  }

  #pong({ sent, now }: { sent: number; now: number }) {
    clearTimeout(this.#answer)
    this.#tries = 0
    this.#on.onOnline(true)
    const trip = performance.now() - sent
    this.#samples = [...this.#samples, { trip, offset: now - sent - trip / 2 }].slice(-8)
    const offset = bestOffset(this.#samples)!
    if (this.#offset !== undefined && Math.abs(offset - this.#offset) < WORTH_FIXING) return
    this.#offset = offset
    this.#on.onClock()
  }
}
