import { useEffect, useEffectEvent, useState } from 'react'
import { describeDevice } from '../account/devices'
import type { Asked } from '../account/protocol'
import { makeNonce, makePair, makePromise, share, type Shared } from '../account/unlock'
import { useAccount } from '../account/useAccount'

const LOOK_EVERY = 2000

/** waiting: no other device has seen it yet. compare: one shows the number. */
export type Asking = { state: 'waiting' | 'compare' | 'no' | 'over'; number?: string }

/** On a new device: asks the others to unlock it, for as long as it is shown. */
export function useAskToUnlock(): Asking & { again: () => void } {
  const { call, enterCode } = useAccount()
  const [asking, setAsking] = useState<Asking>({ state: 'waiting' })
  const [turn, setTurn] = useState(0)

  const ask = useEffectEvent(async (stopped: () => boolean, asked: (id: string) => void) => {
    const pair = await makePair()
    const nonce = makeNonce()
    const { id } = await call<{ id: string }>('POST', '/unlock', { promise: await makePromise(pair.key, nonce) })
    asked(id)
    let shared: Shared | undefined
    while (!stopped()) {
      await new Promise((done) => setTimeout(done, LOOK_EVERY))
      if (stopped()) return
      if (document.visibilityState !== 'visible') continue
      // A lost signal is no reason to give up.
      const now = await call<Asked>('GET', '/unlock').catch(() => undefined)
      if (!now || stopped()) continue
      if (now.id !== id) return setAsking({ state: 'over' })
      if (now.no) return setAsking({ state: 'no' })
      if (now.helper && !shared) {
        const next = await share(pair, pair.key, nonce, now.helper)
        const about = await next.seal('about', describeDevice(navigator.userAgent, navigator.maxTouchPoints))
        if (!(await call('PUT', '/unlock', { id, key: pair.key, nonce, about }).then(() => true, () => false))) continue
        shared = next
        setAsking({ state: 'compare', number: next.number })
      }
      if (now.code && shared) {
        const code = await shared.open('code', now.code)
        const good = typeof code === 'string' && (await enterCode(code))
        void call('DELETE', '/unlock').catch(() => {})
        if (!good) setAsking({ state: 'over' })
        return
      }
    }
  })

  useEffect(() => {
    let stopped = false
    let open = false
    setAsking({ state: 'waiting' })
    ask(() => stopped, () => {
      open = true
      if (stopped) leave()
    }).catch(() => stopped || setAsking({ state: 'over' }))
    const leave = () => open && void call('DELETE', '/unlock').catch(() => {})
    return () => {
      stopped = true
      leave()
    }
  }, [turn, call])

  return { ...asking, again: () => setTurn(turn + 1) }
}
