/*
 * Setlist production pages, offline. Registered by the player with scope
 * /setlist/production/. Hashed Next files come from the cache first; pages and the
 * setlist API go to the network first and fall back to the last copy. Media is not
 * touched here: the player saves tracks itself and media requests carry a Range header.
 */
const SHELL = 'setlist-shell-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

const cacheFirst = async req => {
  const c = await caches.open(SHELL)
  const hit = await c.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) c.put(req, res.clone())
  return res
}

// Venue wifi can hang rather than fail: after 4 s answer from the cache when there is a
// copy, and keep waiting for the network when there is not.
const networkFirst = async req => {
  const c = await caches.open(SHELL)
  const net = fetch(req).then(res => {
    if (res.ok) c.put(req, res.clone())
    return res
  })
  try {
    return await Promise.race([
      net,
      new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 4000))
    ])
  } catch {
    return (await c.match(req, { ignoreVary: true })) || net
  }
}

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET' || req.headers.has('range')) return
  const url = new URL(req.url)
  if (url.origin === location.origin) {
    e.respondWith(url.pathname.startsWith('/_next/static/') ? cacheFirst(req) : networkFirst(req))
  } else if (url.pathname.includes('/setlist/production/')) {
    e.respondWith(networkFirst(req))
  }
})
