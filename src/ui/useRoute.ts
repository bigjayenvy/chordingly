import { useSyncExternalStore } from 'react'

// Screens live after the # so the phone's back button works, the site stays
// static, and song ids are never sent to the server.

export type EditStep = 'check' | 'details' | 'tempo'
export type AddStep = 'paste' | EditStep
/** Screens inside one set. `end` comes after its last song. */
export type SetRoute = { screen: 'set'; setId: string } & (
  | { step: 'list' | 'songs' | 'together' | 'end' }
  | { step: 'song' | 'next' | 'play'; songId: string }
)
/** The lists of songs that have a page. */
export type SongsList = 'recent' | 'starred' | 'own'

export type Route = SetRoute | { screen: 'new-set' } | { screen: 'account' } | { screen: 'sets' } | { screen: 'songs'; list: SongsList } | { screen: 'review'; id?: string } | { screen: 'premium' } | { screen: 'terms' } | { screen: 'privacy' } | { screen: 'publish'; id: string } | { screen: 'unlock'; code: string } | { screen: 'join'; code: string } | { screen: 'together'; id: string } | { screen: 'add-to-set'; id: string } | { screen: 'song' | 'play'; id: string } | { screen: 'home' } | { screen: 'add'; step: AddStep } | { screen: 'edit'; id: string; step: EditStep }

function subscribe(changed: () => void) {
  window.addEventListener('hashchange', changed)
  return () => window.removeEventListener('hashchange', changed)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const [adding, step = 'paste'] = hash.match(/^#\/add(?:\/(check|details|tempo))?$/) ?? []
  if (adding) return { screen: 'add', step: step as AddStep }
  const [, edited, editStep] = hash.match(/^#\/edit\/([\w-]+)\/(check|details|tempo)$/) ?? []
  if (edited) return { screen: 'edit', id: edited, step: editStep as EditStep }
  const [, code] = hash.match(/^#\/join\/(\w+)$/) ?? []
  if (code) return { screen: 'join', code: code.toLowerCase() }
  if (hash === '#/account') return { screen: 'account' }
  if (hash === '#/sets') return { screen: 'sets' }
  const list = /^#\/songs\/(recent|starred|own)$/.exec(hash)?.[1]
  if (list) return { screen: 'songs', list: list as SongsList }
  if (hash === '#/review') return { screen: 'review' }
  const [, reviewed] = hash.match(/^#\/review\/(pub-[0-9a-f-]+)$/) ?? []
  if (reviewed) return { screen: 'review', id: reviewed }
  if (hash === '#/premium') return { screen: 'premium' }
  if (hash === '#/terms') return { screen: 'terms' }
  if (hash === '#/privacy') return { screen: 'privacy' }
  const [, key] = hash.match(/^#\/unlock\/([\w-]+)$/) ?? []
  if (key) return { screen: 'unlock', code: key }
  if (hash === '#/new-set') return { screen: 'new-set' }
  const [, adds] = hash.match(/^#\/add-to-set\/([\w-]+)$/) ?? []
  if (adds) return { screen: 'add-to-set', id: adds }
  const [, setId, setStep, songId] = hash.match(/^#\/set\/([\w-]+)(?:\/(songs|together|end|song|next|play)(?:\/([\w-]+))?)?$/) ?? []
  if (setId) {
    if (songId) return { screen: 'set', setId, step: setStep as 'song' | 'next' | 'play', songId }
    return { screen: 'set', setId, step: setStep === 'songs' || setStep === 'together' || setStep === 'end' ? setStep : 'list' }
  }
  const [, screen, id] = hash.match(/^#\/(song|play|together|publish)\/([\w-]+)$/) ?? []
  return id ? { screen: screen as 'song' | 'play' | 'together' | 'publish', id } : { screen: 'home' }
}

export function address(route: Route) {
  if (route.screen === 'home') return '#/'
  if (route.screen === 'add') return route.step === 'paste' ? '#/add' : `#/add/${route.step}`
  if (route.screen === 'edit') return `#/edit/${route.id}/${route.step}`
  if (route.screen === 'new-set') return '#/new-set'
  if (route.screen === 'songs') return `#/songs/${route.list}`
  if (route.screen === 'sets' || route.screen === 'terms' || route.screen === 'privacy') return `#/${route.screen}`
  if (route.screen === 'review') return route.id ? `#/review/${route.id}` : '#/review'
  if (route.screen === 'account' || route.screen === 'premium') return `#/${route.screen}`
  if (route.screen === 'unlock') return `#/unlock/${route.code}`
  if (route.screen === 'join') return `#/join/${route.code}`
  if (route.screen === 'set') {
    const step = route.step === 'list' ? '' : `/${route.step}`
    return `#/set/${route.setId}${step}${'songId' in route ? `/${route.songId}` : ''}`
  }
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
  // If there was nothing to go back to, leave from here instead.
  const wait = window.setTimeout(() => {
    window.removeEventListener('popstate', leave)
    leave()
  }, 1000)
  const leave = () => {
    clearTimeout(wait)
    replaceWith(route)
    done()
  }
  window.addEventListener('popstate', leave, { once: true })
  history.go(-count)
}
