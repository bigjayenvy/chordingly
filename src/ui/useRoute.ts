import { useSyncExternalStore } from 'react'

// Screens live after the # so the phone's back button works, the site stays
// static, and song ids are never sent to the server.

export type AddStep = 'paste' | 'check' | 'details' | 'tempo'
export type Route = { screen: 'song' | 'play'; id: string } | { screen: 'home' } | { screen: 'add'; step: AddStep }

function subscribe(changed: () => void) {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const [adding, step = 'paste'] = hash.match(/^#\/add(?:\/(check|details|tempo))?$/) ?? []
  if (adding) return { screen: 'add', step: step as AddStep }
  const [, screen, id] = hash.match(/^#\/(song|play)\/([\w-]+)$/) ?? []
  return id ? { screen: screen as 'song' | 'play', id } : { screen: 'home' }
}

export function address(route: Route) {
  if (route.screen === 'home') return '#/'
  if (route.screen === 'add') return route.step === 'paste' ? '#/add' : `#/add/${route.step}`
  return `#/${route.screen}/${route.id}`
}

export function goTo(route: Route) {
  location.hash = address(route)
}

/** Leaves a screen that was opened directly, so there is nothing to go back to. */
export function replaceWith(route: Route) {
  location.replace(address(route))
}

/** Leaves a set of steps for good, so the back button doesn't return to them. */
export function finishSteps(count: number, route: Route, done: () => void) {
  const leave = () => {
    replaceWith(route)
    done()
  }
  window.addEventListener('popstate', leave, { once: true })
  history.go(-count)
}
