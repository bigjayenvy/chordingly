import { useEffect, useState } from 'react'
import { Connection } from './connection'
import { cleanName, cleanShared, type Shared } from './protocol'

export type Following = {
  state: 'joining' | 'in' | 'gone' | 'full'
  name: string
  /** The leader is connected. */
  here: boolean
  online: boolean
  /** Times are this device's own. */
  shared?: Shared
}

/** Everything a follower sees comes from here. They only ever listen. */
export function useFollow(code: string): Following {
  const [following, setFollowing] = useState<Following>({ state: 'joining', name: '', here: false, online: false })
  useEffect(() => {
    let sent: Shared | undefined
    const change = (by: Partial<Following>) => setFollowing((f) => ({ ...f, ...by }))
    const show = () => {
      if (sent?.stage !== 'song') return change({ shared: sent })
      const time = connection.toLocal(sent.playback.time)
      if (time !== undefined) change({ shared: { ...sent, playback: { ...sent.playback, time } } })
    }
    const connection = new Connection(code, {
      hello: () => ({ type: 'follow' }),
      onOnline: (online) => change({ online }),
      onClock: show,
      onMessage: (message) => {
        if (message.type === 'room') {
          sent = cleanShared(message.shared)
          change({ state: 'in', name: cleanName(message.name), here: message.here })
          show()
        } else if (message.type === 'gone' || message.type === 'full') {
          change({ state: message.type })
          connection.close()
        }
      },
    })
    return () => connection.close()
  }, [code])
  return following
}
