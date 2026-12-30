import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Asked } from '../account/protocol'
import { makePair, shareWith, type Pair, type Shared } from '../account/unlock'
import { useAccount } from '../account/useAccount'
import { Problem } from './AddSong'
import { Icon } from './Icon'

/** Coming back to the app looks at once, so this is only for a screen left open. */
const LOOK_EVERY = 15_000
const WHILE_ASKED = 1500

type Shown = { id: string; shared: Shared; name: string }

/** On a device that syncs: a new one asks to be unlocked. Never over a song. */
export function UnlockRequest() {
  const { state, code, call } = useAccount()
  const [shown, setShown] = useState<Shown>()
  const [done, setDone] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const helping = useRef<{ id: string; pair: Pair }>(undefined)
  const closed = useRef('')
  const ready = state === 'on' && code !== undefined

  /** Says when to look again. */
  const look = useEffectEvent(async (): Promise<number> => {
    const now = await call<Asked>('GET', '/unlock')
    if (!now.id || now.no || now.code || now.id === closed.current) {
      setShown(undefined)
      return LOOK_EVERY
    }
    if (!now.helper) {
      const pair = await makePair()
      helping.current = { id: now.id, pair }
      await call('PUT', '/unlock', { id: now.id, helper: pair.key })
      return WHILE_ASKED
    }
    const mine = helping.current
    // Another of the player's devices is on it, or this one was reloaded.
    if (mine?.id !== now.id || mine.pair.key !== now.helper) {
      setShown(undefined)
      return LOOK_EVERY
    }
    if (now.about && shown?.id !== now.id) {
      const shared = await shareWith(mine.pair, now)
      const about = (await shared?.open('about', now.about).catch(() => undefined)) as { name?: unknown } | undefined
      if (!shared || !about) {
        closed.current = now.id
        return LOOK_EVERY
      }
      setProblem('')
      setDone('')
      setShown({ id: now.id, shared, name: typeof about.name === 'string' ? about.name.slice(0, 40) : 'device' })
    }
    return WHILE_ASKED
  })

  useEffect(() => {
    if (!ready) return setShown(undefined)
    let timer = 0
    let stopped = false
    let looking = false
    const again = async () => {
      if (looking) return
      clearTimeout(timer)
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      looking = true
      const wait = await look().catch(() => LOOK_EVERY)
      looking = false
      if (!stopped) timer = window.setTimeout(again, wait)
    }
    void again()
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    window.addEventListener('online', again)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('focus', again)
      window.removeEventListener('online', again)
    }
  }, [ready])

  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(''), 6000)
    return () => clearTimeout(timer)
  }, [done])

  async function answer({ id, shared, name }: Shown, yes: boolean) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await call('PUT', '/unlock', { id, ...(yes ? { code: await shared.seal('code', code) } : { no: true }) })
      closed.current = id
      setShown(undefined)
      setDone(yes ? `Your ${name} is unlocked.` : `Your songs stay locked there. If that wasn't you, check who can use your Google account.`)
    } catch {
      setProblem("That didn't work. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="unlock-request" role="region" aria-label="New device">
      <div role="status">
        {shown && (
          <div className="step">
            <h2 className="heading with-icon">
              <Icon name="lock" /> Unlock this {shown.name}?
            </h2>
            <p className="body muted">It signed in to your account and wants to open your songs. Approve only if you see the same number there.</p>
            <p className="match title">{shown.shared.number}</p>
          </div>
        )}
        {done && !shown && <p className="body">{done}</p>}
      </div>
      {shown && (
        <>
          <Problem>{problem}</Problem>
          <div className="controls-main">
            <button type="button" className="button label" aria-disabled={busy} onClick={() => void answer(shown, false)}>
              Not me
            </button>
            <button type="button" className="button main label" aria-disabled={busy} onClick={() => void answer(shown, true)}>
              Approve
            </button>
          </div>
        </>
      )}
    </div>
  )
}
