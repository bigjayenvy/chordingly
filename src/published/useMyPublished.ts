import { useEffect, useState } from 'react'
import { useAccount } from '../account/useAccount'
import { readSetting, writeSetting } from '../storage/settings'
import { isPublished } from './api'
import type { MySongs } from './protocol'

const KEPT = 'my-published'

/** By the id of the player's own song, the id under which everyone sees it. */
export type MyPublished = Record<string, string>

/** What this player has published. The last known answer without a signal. `look` asks again when it changes. */
export function useMyPublished(look: string): MyPublished {
  const { state, call } = useAccount()
  const [mine, setMine] = useState<MyPublished>({})
  useEffect(() => {
    let current = true
    void readSetting(KEPT).then((kept) => {
      const good = Object.entries((kept ?? {}) as object).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && isPublished(entry[1]))
      if (current) setMine((now) => (Object.keys(now).length ? now : Object.fromEntries(good)))
    })
    return () => {
      current = false
    }
  }, [])
  const signedIn = state !== 'out' && state !== 'loading'
  useEffect(() => {
    if (!signedIn || !look) return
    let current = true
    call<MySongs>('GET', '/published').then(
      ({ songs }) => {
        if (!current) return
        const next = Object.fromEntries(songs.flatMap(({ source, id }) => (id ? [[source, id]] : [])))
        setMine(next)
        void writeSetting(KEPT, next)
      },
      () => {},
    )
    return () => {
      current = false
    }
  }, [signedIn, look, call])
  return mine
}
