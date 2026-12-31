// Keeps the whole app on the device, so it opens without a connection.
// vite.config.ts fills in the two placeholders and writes this out as /sw.js.
// Only the app's own files are kept here. Songs a user adds live in IndexedDB
// and never pass through this file.

const PREFIX = 'chordingly-'
const CACHE = PREFIX + '__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      // The page that is open carries on as it is. The new version shows
      // on the next visit to Home, so a song is never interrupted.
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Keep the version before this one too: an open page may still need it.
      const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE)
      await Promise.all(old.slice(0, -1).map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(answer(request))
})

async function answer(request) {
  const current = await caches.open(CACHE)
  const saved =
    // The page of a song or an artist is the same app. So its address isn't sent once the app is kept.
    request.mode === 'navigate' && /^\/((song|artist)\/[^/]*)?$/.test(new URL(request.url).pathname)
      ? await current.match('/')
      : ((await current.match(request, { ignoreVary: true })) ?? (await caches.match(request, { ignoreVary: true })))
  return saved ?? fetch(request)
}
