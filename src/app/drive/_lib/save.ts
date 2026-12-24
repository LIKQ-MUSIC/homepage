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

async function get(url: string, signal: AbortSignal) {
  for (let i = 0; ; i++) {
    let status = 0
    try {
      const res = await fetch(url, { signal })
      status = res.status
      if (res.ok) return await res.blob()
    } catch (e) {
      if (signal.aborted || i > 0) throw e
    }
    // One retry: a cold file can fail, or drop halfway, once under load.
    if (i > 0 || (status && status < 500)) throw new Error(`${status}`)
    await new Promise(r => setTimeout(r, 1000))
  }
}

// A file not yet at the edge comes out of storage slowly and unevenly: with many on the way,
// one stuck file does not hold up the rest.
const LANES = 32
const aheadBytes = () =>
  (platform() === 'computer' ? 320 : 96) * 1024 * 1024

/** How many files from `next` on may be on the way: up to LANES, and no more than `limit` bytes held (always one). */
export function ahead(list: Entry[], from: number, limit: number) {
  let n = 0
  let bytes = 0
  while (from + n < list.length && n < LANES) {
    bytes += list[from + n].bytes
    if (n && bytes > limit) break
    n++
  }
  return n
}

/** The ZIP's files in order, each read in full ahead of its turn. */
function inputs(list: Entry[], signal: AbortSignal, onFile: () => void) {
  const limit = aheadBytes()
  const queue: Promise<Blob>[] = []
  let next = 0
  return (async function* () {
    for (let i = 0; i < list.length; i++) {
      const until = i + ahead(list, i, limit)
      while (next < until) {
        const p = get(list[next++].url, signal)
        // Awaited in turn below; this only keeps a cancel from reporting every queued request.
        p.catch(() => {})
        queue.push(p)
      }
      const input = await queue.shift()!
      yield { name: list[i].path, input, lastModified: new Date(list[i].at) }
      onFile()
    }
  })()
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
    setJob({ title, done: 0, total: list.length, part: from + 1, parts: groups, saved: from, status: 'running', how })
    return c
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
        await downloadZip(inputs(list, c.signal, () => (done++, tick(1))))
          .body!.pipeTo(await handle.createWritable(), { signal: c.signal })
      } else {
        for (let i = from; i < groups.length; i++) {
          tick(i + 1)
          const blob = await downloadZip(
            inputs(groups[i], c.signal, () => (done++, tick(i + 1)))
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
      for await (const x of inputs(slice, c.signal, () => setJob(j => j && { ...j, done: ++done }))) {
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
