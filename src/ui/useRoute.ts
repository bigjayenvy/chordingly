import { useSyncExternalStore } from 'react'

// Screens live after the # so the phone's back button works, the site stays
// static, and song ids are never sent to the server.

function subscribe(changed: () => void) {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}

/** The id of the song being played, if any. */
export function usePlayingId(): string | undefined {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  return hash.match(/^#\/play\/([\w-]+)$/)?.[1]
}

export function openPlayer(id: string) {
  location.hash = `#/play/${id}`
}

export function openHome() {
  location.replace('#/')
}
