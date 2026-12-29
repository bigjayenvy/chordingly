import { useEffect, useState } from 'react'

/**
 * Moves on to a new version of the app by itself, but only while `idle`, so a
 * song or something half typed is never lost.
 */
export function useNewVersion(idle: boolean) {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    const worker = navigator.serviceWorker
    // On a first visit the app starts being kept, which is no new version.
    if (!worker?.controller) return
    const arrived = () => setWaiting(true)
    // An app that stays open for days would never look otherwise.
    const look = () => {
      if (document.visibilityState === 'visible') void worker.ready.then((r) => r.update()).catch(() => {})
    }
    worker.addEventListener('controllerchange', arrived)
    document.addEventListener('visibilitychange', look)
    return () => {
      worker.removeEventListener('controllerchange', arrived)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  useEffect(() => {
    if (waiting && idle) location.reload()
  }, [waiting, idle])
}
