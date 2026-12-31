import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Song } from '../songs/types'
import { readSetting } from '../storage/settings'
import { Connection, GROUP_URL } from './connection'
import { CODE, type Shared, type SongRef } from './protocol'

/** Playing together, for the one who leads. */
export type Group = {
  session?: { code: string; name: string; followers: number; online: boolean }
  start: (name: string) => void
  stop: () => void
  /** Says what is on the leader's screen. Times are this device's own. Does nothing outside a group. */
  share: (shared: Shared) => void
}

export const GroupContext = createContext<Group>({ start: () => {}, stop: () => {}, share: () => {} })
export const useGroup = () => useContext(GroupContext)

/** Songs the player added are never shared. */
export const canShare = (song: Song) => song.rights !== 'private'
export const canPlayTogether = GROUP_URL !== ''

/** What followers are told about a song. */
export const songRef = (song: Song, key: string | undefined, bpm: number): SongRef => ({
  songId: song.id,
  key,
  capo: song.capo,
  bpm,
})

const LETTERS = '23456789abcdefghjkmnpqrstuvwxyz'
const makeCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => LETTERS[n % LETTERS.length]).join('')

export const joinLink = (code: string) => `${location.origin}/#/join/${code}`

// Kept for this tab only, so a reload carries on leading the same group.
const KEPT = 'group'
type Kept = { code: string; name: string; secret: string }

function readKept(): Kept | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null') as Kept | null
    return kept && CODE.test(kept.code) ? kept : undefined
  } catch {
    return undefined
  }
}

/** Proves to the server that this device leads its group. */
export const leading = () => {
  const { code, secret } = readKept() ?? {}
  return code && { code, secret }
}

function keep(kept?: Kept) {
  try {
    if (kept) sessionStorage.setItem(KEPT, JSON.stringify(kept))
    else sessionStorage.removeItem(KEPT)
  } catch {
    // The group still works until the page is closed.
  }
}

export function useGroupState(): Group {
  const [session, setSession] = useState<Group['session']>()
  const connection = useRef<Connection>(undefined)
  const latest = useRef<Shared>(undefined)

  const actions = useMemo(() => {
    const send = () => {
      const shared = latest.current
      const link = connection.current
      if (!shared || !link) return
      if (shared.stage !== 'song') return link.send({ type: 'share', shared })
      const time = link.toServer(shared.playback.time)
      // Before the clocks are matched it would be wrong. It is sent then.
      if (time !== undefined) link.send({ type: 'share', shared: { ...shared, playback: { ...shared.playback, time } } })
    }
    const lead = (kept: Kept) => {
      connection.current?.close()
      keep(kept)
      const { code, name, secret } = kept
      setSession({ code, name, followers: 0, online: false })
      const change = (by: Partial<NonNullable<Group['session']>>) => setSession((s) => s && { ...s, ...by })
      let entered = false
      connection.current = new Connection(code, {
        hello: async () => {
          const { token } = ((await readSetting('account').catch(() => undefined)) ?? {}) as { token?: string }
          return { type: 'lead', secret, name, ...(token && { token }) }
        },
        onOnline: (online) => {
          if (!online) entered = false
          change({ online })
        },
        onClock: send,
        onMessage: (message) => {
          if (message.type === 'followers') {
            change({ followers: message.count })
            // The first count means we are in, perhaps after a lost signal.
            if (!entered) send()
            entered = true
          }
          if (message.type === 'taken') lead({ ...kept, code: makeCode() })
          if (message.type === 'gone' || message.type === 'premium') stop()
        },
      })
    }
    const stop = () => {
      connection.current?.send({ type: 'end' })
      connection.current?.close()
      connection.current = undefined
      keep()
      setSession(undefined)
    }
    return {
      lead,
      stop,
      start: (name: string) => lead({ code: makeCode(), name, secret: crypto.randomUUID() }),
      share: (shared: Shared) => {
        latest.current = shared
        send()
      },
    }
  }, [])

  useEffect(() => {
    const kept = canPlayTogether && readKept()
    if (kept) actions.lead(kept)
    return () => connection.current?.close()
  }, [actions])

  return useMemo(() => ({ session, start: actions.start, stop: actions.stop, share: actions.share }), [session, actions])
}
