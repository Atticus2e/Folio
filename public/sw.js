/*
 * Folio's service worker: the app shell, so Folio opens with no connection.
 *
 * It is not a data cache. Every book change goes through /api/, and that path
 * is never intercepted — a stale book would be worse than an honest error.
 *
 *   navigation   network first (so a deploy is picked up at once), cached
 *                index.html when the network fails
 *   /assets/*    cache first; Vite fingerprints these names, so a cached file
 *                can never be out of date
 *   /api/*       untouched
 *   other local  cache first, then fill
 */

const VERSION = 'v1'
const SHELL = `folio-shell-${VERSION}`
const RUNTIME = `folio-runtime-${VERSION}`
const PRELOAD = ['/', '/index.html', '/site.webmanifest', '/icon-192.png', '/icon-512.png', '/mark.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      // One missing icon should not abandon the whole install.
      await Promise.all(PRELOAD.map((url) => cache.add(url).catch(() => {})))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL, RUNTIME]
      for (const key of await caches.keys()) {
        if (key.startsWith('folio-') && !keep.includes(key)) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (url.pathname === '/sw.js') return

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          const cache = await caches.open(SHELL)
          cache.put('/index.html', response.clone()).catch(() => {})
          return response
        } catch {
          const cache = await caches.open(SHELL)
          const cached = (await cache.match('/index.html')) || (await cache.match('/'))
          return (
            cached ||
            new Response('Folio needs a connection the first time it opens.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain' },
            })
          )
        }
      })(),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL)
        const hit = await cache.match(request)
        if (hit) return hit
        const response = await fetch(request)
        if (response.ok) cache.put(request, response.clone()).catch(() => {})
        return response
      })(),
    )
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(RUNTIME)
      const hit = await cache.match(request)
      if (hit) return hit
      try {
        const response = await fetch(request)
        if (response.ok) cache.put(request, response.clone()).catch(() => {})
        return response
      } catch {
        return new Response('', { status: 504 })
      }
    })(),
  )
})
