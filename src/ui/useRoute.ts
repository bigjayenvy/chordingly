import { useSyncExternalStore } from 'react'

// Screens live after the # so the phone's back button works, the site stays
// static, and song ids are never sent to the server.

export type Route = { screen: 'song' | 'play'; id: string } | { screen: 'home' | 'add' }

function subscribe(changed: () => void) {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  if (hash === '#/add') return { screen: 'add' }
  const [, screen, id] = hash.match(/^#\/(song|play)\/([\w-]+)$/) ?? []
  return id ? { screen: screen as 'song' | 'play', id } : { screen: 'home' }
}

export function address(route: Route) {
  if (route.screen === 'home') return '#/'
  return 'id' in route ? `#/${route.screen}/${route.id}` : `#/${route.screen}`
}

export function goTo(route: Route) {
  location.hash = address(route)
}

/** Leaves a screen that was opened directly, so there is nothing to go back to. */
export function replaceWith(route: Route) {
  location.replace(address(route))
}
