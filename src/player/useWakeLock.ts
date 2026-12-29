import { useEffect } from 'react'

/** Keeps the screen on while `on`. Carries on quietly where that can't be done. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let done = false

    async function ask() {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        const got = await navigator.wakeLock.request('screen')
        // Playing may have stopped while we waited.
        if (done) void got.release()
        else lock = got
      } catch {
        // Low battery, or the browser said no. The song plays on.
      }
    }

    void ask()
    // The browser lets go of it whenever the tab is hidden.
    document.addEventListener('visibilitychange', ask)
    return () => {
      done = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release().catch(() => {})
    }
  }, [on])
}
