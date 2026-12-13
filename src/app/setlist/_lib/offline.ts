'use client'

/**
 * Tracks saved for offline play live in Cache Storage, keyed by their public CDN url:
 * a re-upload gets a new url, so a stale copy is never served for a changed song.
 */
const MEDIA = 'setlist-media-v1'
const SHELL = 'setlist-shell-v1'
const SW = '/setlist-sw.js'

export const offlineSupported = () =>
  typeof window !== 'undefined' && 'caches' in window

export async function savedUrls(): Promise<Set<string>> {
  if (!offlineSupported()) return new Set()
  const keys = await (await caches.open(MEDIA)).keys()
  return new Set(keys.map(r => r.url))
}

/** Streams the file to disk while counting bytes, so a 1 GB video never sits in memory. */
export async function saveTrack(
  url: string,
  size: number,
  contentType: string,
  onProgress: (fraction: number) => void,
  signal: AbortSignal
) {
  const res = await fetch(url, { signal, mode: 'cors' })
  if (!res.ok || !res.body) throw new Error(`CDN ${res.status}`)
  const total = Number(res.headers.get('content-length')) || size
  let got = 0
  const count = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctl) {
      got += chunk.byteLength
      onProgress(Math.min(1, got / total))
      ctl.enqueue(chunk)
    }
  })
  const body = new Response(res.body.pipeThrough(count), {
    headers: {
      'Content-Type': res.headers.get('content-type') || contentType,
      'Content-Length': String(total)
    }
  })
  await (await caches.open(MEDIA)).put(url, body)
  if (got < total) {
    await removeTracks([url])
    throw new Error('incomplete')
  }
}

export async function removeTracks(urls: string[]) {
  const c = await caches.open(MEDIA)
  await Promise.all(urls.map(u => c.delete(u)))
}

/** A playable src: the saved copy when there is one, otherwise the network url. */
export async function trackSrc(url: string) {
  if (offlineSupported()) {
    const hit = await (await caches.open(MEDIA)).match(url)
    if (hit) return { src: URL.createObjectURL(await hit.blob()), local: true }
  }
  return { src: url, local: false }
}

export async function storageEstimate() {
  const e = await navigator.storage?.estimate?.()
  return e?.quota ? { used: e.usage ?? 0, free: e.quota - (e.usage ?? 0) } : null
}

/** Asks the browser not to evict saved tracks under storage pressure. */
export const keepStorage = () => navigator.storage?.persist?.().catch(() => false)

/**
 * Lets this page reopen with no internet: the worker answers from its cache when the
 * network fails. The page's own files loaded before the worker took over, so they are
 * copied in here once.
 */
export async function enableOfflinePage(apiPath: string) {
  if (!('serviceWorker' in navigator) || !offlineSupported()) return
  await navigator.serviceWorker.register(SW, { scope: '/setlist/production/' })
  const c = await caches.open(SHELL)
  const own = performance
    .getEntriesByType('resource')
    .map(e => e.name)
    .filter(u => {
      const url = new URL(u)
      return (
        (url.origin === location.origin && url.pathname.startsWith('/_next/static/')) ||
        url.pathname.endsWith(apiPath)
      )
    })
  await Promise.all(
    [location.href, ...own].map(u => c.add(u).catch(() => undefined))
  )
}
