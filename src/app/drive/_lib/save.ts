import { downloadZip } from 'client-zip'
import { useCallback, useRef, useState } from 'react'
import { clean, zipSupported } from '../../setlist/_lib/zip'
import type { DriveFile } from './api'

export type Size = 'social' | 'original'

export type Entry = { path: string; url: string; bytes: number; at: string }

// A phone holds each part in memory before saving it, so a part stays small enough for any of them.
export const PART_BYTES = 200 * 1024 * 1024
// Previews measured about 310 KB; their real size is only known once fetched.
const PREVIEW_GUESS = 330 * 1024

/** Two cameras both make IMG_0001.JPG: the ZIP keeps both. */
function uniquePath(name: string, ext: string | null, seen: Map<string, number>) {
  const dot = name.lastIndexOf('.')
  const stem = clean(dot > 0 ? name.slice(0, dot) : name) || 'file'
  const tail = ext ?? (dot > 0 ? name.slice(dot) : '')
  const key = `${stem}${tail}`.toLowerCase()
  const n = (seen.get(key) ?? 0) + 1
  seen.set(key, n)
  return n === 1 ? `${stem}${tail}` : `${stem} (${n})${tail}`
}

/** What goes in the ZIP: the 2048px preview for social, the file as uploaded otherwise. */
export function entries(files: DriveFile[], size: Size): Entry[] {
  const seen = new Map<string, number>()
  return files.map(f => {
    const small = size === 'social' && f.preview_url
    return {
      path: uniquePath(f.name, small ? '.webp' : null, seen),
      url: small ? f.preview_url! : f.download_url,
      bytes: small ? Math.min(f.size, PREVIEW_GUESS) : f.size,
      at: f.taken_at ?? f.created_at
    }
  })
}

export const totalBytes = (list: Entry[]) => list.reduce((n, e) => n + e.bytes, 0)

/** Consecutive runs of at most `limit` bytes; a single bigger file gets a part of its own. */
export function parts(list: Entry[], limit = PART_BYTES): Entry[][] {
  const out: Entry[][] = []
  let cur: Entry[] = []
  let bytes = 0
  for (const e of list) {
    if (cur.length && bytes + e.bytes > limit) {
      out.push(cur)
      cur = []
      bytes = 0
    }
    cur.push(e)
    bytes += e.bytes
  }
  if (cur.length) out.push(cur)
  return out
}

/** Streams to one file where the browser can write to disk; elsewhere, ZIP parts built in memory. */
export const oneFile = () => zipSupported()

export const inLine = () =>
  typeof navigator !== 'undefined' && /\bLine\//i.test(navigator.userAgent)

// A file not yet at the edge can fail, or drop halfway: one bad moment must not end a long download.
const TRIES = 4

async function get(url: string, signal: AbortSignal, onBytes: (n: number) => void) {
  for (let i = 1; ; i++) {
    let status = 0
    let got = 0
    try {
      const res = await fetch(url, { signal })
      status = res.status
      if (res.ok) {
        const reader = res.body!.getReader()
        const chunks: Uint8Array<ArrayBuffer>[] = []
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          chunks.push(value)
          got += value.length
          onBytes(value.length)
        }
        return new Blob(chunks, { type: res.headers.get('content-type') ?? '' })
      }
    } catch (e) {
      onBytes(-got)
      if (signal.aborted || i >= TRIES) throw e
    }
    if (i >= TRIES || (status >= 400 && status < 500)) throw new Error(`${status}`)
    await new Promise(r => setTimeout(r, 1000 * i))
  }
}

const LANES = 32
const aheadBytes = () =>
  (platform() === 'computer' ? 320 : 96) * 1024 * 1024

/**
 * Loads many at once and hands each over as it lands, so one slow file holds up nothing.
 * At most LANES on the way, and no more than `limit` bytes (always one, however big).
 */
export async function* pool<T>(list: Entry[], limit: number, load: (e: Entry) => Promise<T>) {
  const going = new Map<Entry, Promise<{ entry: Entry; value: T }>>()
  let next = 0
  let bytes = 0
  while (next < list.length || going.size) {
    while (
      next < list.length &&
      going.size < LANES &&
      (!going.size || bytes + list[next].bytes <= limit)
    ) {
      const entry = list[next++]
      bytes += entry.bytes
      const p = load(entry).then(value => ({ entry, value }))
      // The race below reports it; this only keeps a cancel from reporting every other request.
      p.catch(() => {})
      going.set(entry, p)
    }
    const got = await Promise.race(going.values())
    going.delete(got.entry)
    bytes -= got.entry.bytes
    yield got
  }
}

/** The ZIP's files, in the order they arrive. */
async function* inputs(
  list: Entry[],
  signal: AbortSignal,
  onFile: () => void,
  onBytes: (n: number) => void
) {
  for await (const { entry, value } of pool(list, aheadBytes(), e =>
    get(e.url, signal, onBytes)
  )) {
    yield { name: entry.path, input: value, lastModified: new Date(entry.at) }
    onFile()
  }
}

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  // The browser has the file by then; the URL only holds memory.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export type Job = {
  title: string
  done: number
  total: number
  /** Received so far, of `size`: moves while the first files are still on their way. */
  bytes: number
  size: number
  part: number
  parts: number
  /** ZIP parts already saved: a retry carries on from the next one. */
  saved: number
  /** "ready": photos fetched for the share sheet, waiting for the tap that opens it. */
  status: 'running' | 'ready' | 'done' | 'error' | 'cancelled'
  how: 'zip' | 'photos'
}

/** Phones that can hand photos to the share sheet, where "Save images" puts them in Photos. */
export const canSaveToPhotos = () => {
  try {
    return (
      typeof navigator !== 'undefined' &&
      !!navigator.canShare?.({
        files: [new File([''], 'a.jpg', { type: 'image/jpeg' })]
      })
    )
  } catch {
    return false
  }
}
// The share sheet holds every photo in memory and gets slow past a few dozen: bigger sets go in batches.
export const PHOTOS_MAX = 30

export const platform = () => {
  if (typeof navigator === 'undefined') return 'computer'
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
    return 'iphone'
  return /Android/.test(ua) ? 'android' : 'computer'
}

/** One download at a time for the page: progress, cancel, retry from the failed part, and how it ended. */
export function useSave() {
  const [job, setJob] = useState<Job | null>(null)
  const ctl = useRef<AbortController | null>(null)
  const ready = useRef<File[]>([])
  const pending = useRef<{ title: string; list: Entry[]; batch: number } | null>(null)

  const begin = (title: string, list: Entry[], groups: number, how: Job['how'], from: number) => {
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    setJob({ title, done: 0, total: list.length, bytes: 0, size: totalBytes(list), part: from + 1, parts: groups, saved: from, status: 'running', how })
    return c
  }
  // Every chunk of 32 downloads would redraw the page: a few times a second is enough.
  const counter = (c: AbortController, start = 0) => {
    let bytes = start
    let shown = 0
    return (n: number) => {
      bytes += n
      if (c.signal.aborted || performance.now() - shown < 250) return
      shown = performance.now()
      setJob(j => j && { ...j, bytes })
    }
  }
  const failed = (e: unknown, c: AbortController) => {
    const cancelled = (e as Error).name === 'AbortError' || c.signal.aborted
    setJob(j => j && { ...j, status: cancelled ? 'cancelled' : 'error' })
  }

  const start = useCallback(async (title: string, zipName: string, list: Entry[], from = 0) => {
    const groups = oneFile() ? [list] : parts(list)
    const c = begin(title, list, groups.length, 'zip', from)
    // Photos in parts already saved count as done.
    let done = groups.slice(0, from).reduce((n, g) => n + g.length, 0)
    const tick = (part: number) =>
      setJob(j => j && { ...j, done, part })
    tick(from + 1)
    const onBytes = counter(c, totalBytes(groups.slice(0, from).flat()))
    try {
      if (oneFile()) {
        const picker = (
          window as unknown as {
            showSaveFilePicker: (o: object) => Promise<FileSystemFileHandle>
          }
        ).showSaveFilePicker
        const handle = await picker({
          suggestedName: `${zipName}.zip`,
          types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }]
        })
        // pipeTo aborts the file on failure or cancel: no half ZIP is left behind.
        await downloadZip(inputs(list, c.signal, () => (done++, tick(1)), onBytes))
          .body!.pipeTo(await handle.createWritable(), { signal: c.signal })
      } else {
        for (let i = from; i < groups.length; i++) {
          tick(i + 1)
          const blob = await downloadZip(
            inputs(groups[i], c.signal, () => (done++, tick(i + 1)), onBytes)
          ).blob()
          if (c.signal.aborted) throw new DOMException('cancelled', 'AbortError')
          saveBlob(
            blob,
            groups.length > 1
              ? `${zipName} (${i + 1} จาก ${groups.length}).zip`
              : `${zipName}.zip`
          )
          setJob(j => j && { ...j, saved: i + 1 })
        }
      }
      setJob(j => j && { ...j, done: list.length, status: 'done' })
    } catch (e) {
      failed(e, c)
    }
  }, [])

  /**
   * Fetch one batch of photos, then wait for a tap: the share sheet only opens straight from one.
   * A band of 162 goes in 6 batches; part / parts count them, saved is how many went to Photos.
   */
  const prepare = useCallback(async (title: string, list: Entry[], batch = 0) => {
    const batches = Math.max(1, Math.ceil(list.length / PHOTOS_MAX))
    const c = begin(title, list, batches, 'photos', batch)
    const slice = list.slice(batch * PHOTOS_MAX, (batch + 1) * PHOTOS_MAX)
    let done = batch * PHOTOS_MAX
    setJob(j => j && { ...j, done })
    pending.current = { title, list, batch }
    try {
      const out: File[] = []
      for await (const x of inputs(slice, c.signal, () => setJob(j => j && { ...j, done: ++done }), counter(c, totalBytes(list.slice(0, batch * PHOTOS_MAX))))) {
        const blob = x.input
        out.push(new File([blob], x.name, { type: blob.type || 'image/jpeg', lastModified: x.lastModified.getTime() }))
      }
      ready.current = out
      setJob(j => j && { ...j, done, status: 'ready' })
    } catch (e) {
      failed(e, c)
    }
  }, [])

  const share = useCallback(async () => {
    try {
      await navigator.share({ files: ready.current })
      ready.current = []
      const p = pending.current
      const next = p ? p.batch + 1 : 0
      setJob(j => j && { ...j, saved: next })
      if (p && next * PHOTOS_MAX < p.list.length) prepare(p.title, p.list, next)
      else setJob(j => j && { ...j, status: 'done' })
    } catch (e) {
      // Closing the share sheet is not a failure: the photos stay ready for another try.
      if ((e as Error).name !== 'AbortError') setJob(j => j && { ...j, status: 'error' })
    }
  }, [prepare])

  const cancel = useCallback(() => ctl.current?.abort(), [])
  const clear = useCallback(() => {
    ready.current = []
    pending.current = null
    setJob(null)
  }, [])
  return { job, start, prepare, share, cancel, clear }
}
