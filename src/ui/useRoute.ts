import { useSyncExternalStore } from 'react'

// Screens live after the #, so the site stays static. Only a song's page
// and an artist's page have addresses of their own, /song/... and /artist/..., so that people and search engines can read it.

export type EditStep = 'check' | 'details' | 'tempo'
export type AddStep = 'paste' | EditStep
/** Screens inside one set. `end` comes after its last song. */
export type SetRoute = { screen: 'set'; setId: string } & (
  | { step: 'list' | 'songs' | 'together' | 'end' }
  | { step: 'song' | 'next' | 'play'; songId: string }
)
/** The lists of songs that have a page. */
export type SongsList = 'recent' | 'starred' | 'own'

export type Route = SetRoute | { screen: 'new-set' } | { screen: 'account'; signUp?: true } | { screen: 'sets' } | { screen: 'artist'; slug: string } | { screen: 'my-artist' } | { screen: 'numbers' } | { screen: 'import' } | { screen: 'story'; id: string } | { screen: 'poster'; slug: string } | { screen: 'songs'; list: SongsList } | { screen: 'review'; id?: string } | { screen: 'premium' } | { screen: 'terms' } | { screen: 'privacy' } | { screen: 'publish'; id: string } | { screen: 'unlock'; code: string } | { screen: 'join'; code: string } | { screen: 'together'; id: string } | { screen: 'add-to-set'; id: string } | { screen: 'song'; id: string } | { screen: 'play'; id: string } | { screen: 'home' } | { screen: 'add'; step: AddStep } | { screen: 'edit'; id: string; step: EditStep }

const MOVES = ['hashchange', 'popstate', 'moved']
function subscribe(changed: () => void) {
  for (const move of MOVES) window.addEventListener(move, changed)
  return () => {
    for (const move of MOVES) window.removeEventListener(move, changed)
  }
}

/** The names of songs in addresses, by their ids. App keeps them up to date. */
let names = new Map<string, string>()
export const nameSongs = (next: Map<string, string>) => void (names = next)

function move(to: string, replace: boolean) {
  if (new URL(to, location.href).href === location.href) return
  if (replace) history.replaceState(null, '', to)
  else history.pushState(null, '', to)
  window.dispatchEvent(new Event('moved'))
}

/** Follows links inside the app without loading it again. */
export function followLinks() {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href]')
    if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin) return
    if (link.pathname !== '/' && !/^\/(song|artist)\//.test(link.pathname)) return
    event.preventDefault()
    move(link.href, false)
  })
}

export function useRoute(): Route {
  const { pathname, hash } = new URL(useSyncExternalStore(subscribe, () => location.href))
  const [, named] = pathname.match(/^\/song\/([^/]+)$/) ?? []
  const [, artist] = pathname.match(/^\/artist\/([^/]+)$/) ?? []
  if (artist && !hash.startsWith('#/')) return { screen: 'artist', slug: readable(artist) }
  // The name may hold letters that an address can only write in code.
  if (named && !hash.startsWith('#/')) return { screen: 'song', id: readable(named) }
  const [adding, step = 'paste'] = hash.match(/^#\/add(?:\/(check|details|tempo))?$/) ?? []
  if (adding) return { screen: 'add', step: step as AddStep }
  const [, edited, editStep] = hash.match(/^#\/edit\/([\w-]+)\/(check|details|tempo)$/) ?? []
  if (edited) return { screen: 'edit', id: edited, step: editStep as EditStep }
  const [, code] = hash.match(/^#\/join\/(\w+)$/) ?? []
  if (code) return { screen: 'join', code: code.toLowerCase() }
  if (hash === '#/account') return { screen: 'account' }
  if (hash === '#/account/sign-up') return { screen: 'account', signUp: true }
  if (hash === '#/my-artist-page') return { screen: 'my-artist' }
  const [, poster] = hash.match(/^#\/poster\/([^/]+)$/) ?? []
  if (poster) return { screen: 'poster', slug: readable(poster) }
  if (hash === '#/numbers') return { screen: 'numbers' }
  if (hash === '#/import') return { screen: 'import' }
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
  const [, screen, id] = hash.match(/^#\/(song|play|together|publish|story)\/([\w-]+)$/) ?? []
  return id ? ({ screen, id } as Route) : { screen: 'home' }
}

function readable(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

export function address(route: Route) {
  if (route.screen === 'song') return `/song/${encodeURIComponent(names.get(route.id) ?? route.id)}`
  if (route.screen === 'artist') return `/artist/${encodeURIComponent(route.slug)}`
  return `/${hashOf(route)}`
}

function hashOf(route: Exclude<Route, { screen: 'song' | 'artist' }>) {
  if (route.screen === 'home') return '#/'
  if (route.screen === 'my-artist') return '#/my-artist-page'
  if (route.screen === 'poster') return `#/poster/${encodeURIComponent(route.slug)}`
  if (route.screen === 'add') return route.step === 'paste' ? '#/add' : `#/add/${route.step}`
  if (route.screen === 'edit') return `#/edit/${route.id}/${route.step}`
  if (route.screen === 'new-set') return '#/new-set'
  if (route.screen === 'songs') return `#/songs/${route.list}`
  if (route.screen === 'sets' || route.screen === 'terms' || route.screen === 'privacy') return `#/${route.screen}`
  if (route.screen === 'review') return route.id ? `#/review/${route.id}` : '#/review'
  if (route.screen === 'account' && route.signUp) return '#/account/sign-up'
  if (route.screen === 'account' || route.screen === 'premium' || route.screen === 'numbers' || route.screen === 'import') return `#/${route.screen}`
  if (route.screen === 'unlock') return `#/unlock/${route.code}`
  if (route.screen === 'join') return `#/join/${route.code}`
  if (route.screen === 'set') {
    const step = route.step === 'list' ? '' : `/${route.step}`
    return `#/set/${route.setId}${step}${'songId' in route ? `/${route.songId}` : ''}`
  }
  return `#/${route.screen}/${route.id}`
}

export function goTo(route: Route) {
  move(address(route), false)
}

/** Leaves a screen that was opened directly, so there is nothing to go back to. */
export function replaceWith(route: Route) {
  move(address(route), true)
}

/** Leaves a set of steps for good, so the back button doesn't return to them. */
export function finishSteps(count: number, route: Route, done: () => void) {
  // Going back no steps would load the page again.
  if (count <= 0) {
    replaceWith(route)
    return done()
  }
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
