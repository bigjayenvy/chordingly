import { useEffect, useState } from 'react'

const look = () => {
  if (document.visibilityState === 'visible') void navigator.serviceWorker?.ready.then((r) => r.update()).catch(() => {})
}
/** For an app that simply stays open. */
const NOW_AND_THEN = 30 * 60 * 1000

/**
 * Moves on to a new version of the app by itself, but only while `idle`, so a
 * song or something half typed is never lost.
 */
export function useNewVersion(idle: boolean) {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    const worker = navigator.serviceWorker
    if (!worker) return
    // On a first visit the app starts being kept, which is no new version.
    // The change after that one is, also in a tab that was never closed.
    let kept = worker.controller !== null
    const arrived = () => {
      if (kept) setWaiting(true)
      kept = true
    }
    const timer = setInterval(look, NOW_AND_THEN)
    worker.addEventListener('controllerchange', arrived)
    document.addEventListener('visibilitychange', look)
    // A phone can bring a page back just as it was left.
    window.addEventListener('pageshow', look)
    return () => {
      clearInterval(timer)
      worker.removeEventListener('controllerchange', arrived)
      document.removeEventListener('visibilitychange', look)
      window.removeEventListener('pageshow', look)
    }
  }, [])
  useEffect(() => {
    if (idle) look()
  }, [idle])
  useEffect(() => {
    if (waiting && idle) location.reload()
  }, [waiting, idle])
}
