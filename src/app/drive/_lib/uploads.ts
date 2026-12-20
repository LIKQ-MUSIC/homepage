'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { putToR2 } from '../../setlist/_lib/api'
import { contentTypeOf } from '../../setlist/_lib/format'
import { driveApi, type DriveFile } from './api'
import { derive, fingerprint } from './derive'

const MAX = 2 * 1024 * 1024 * 1024
// Three PUTs at once keeps a phone's uplink full without starving the page.
const PARALLEL = 3

export type UploadStatus =
  | 'queued'
  | 'preparing'
  | 'uploading'
  | 'done'
  | 'duplicate'
  | 'failed'
  | 'cancelled'

export type UploadItem = {
  key: string
  name: string
  size: number
  status: UploadStatus
  progress: number
  error?: 'tooBig' | 'network'
}

export const isActive = (s: UploadStatus) =>
  s === 'queued' || s === 'preparing' || s === 'uploading'

/**
 * The upload queue: files go straight from the device to R2 through presigned
 * URLs, a few at a time. Thumbnails are made one file at a time, since each
 * decode of a camera photo holds ~100 MB.
 */
export function useUploads(token: string, onAdded: (f: DriveFile) => void) {
  const [items, setItems] = useState<UploadItem[]>([])
  const files = useRef(new Map<string, File>())
  const bandIds = useRef(new Map<string, string>())
  const aborts = useRef(new Map<string, AbortController>())
  const queue = useRef<string[]>([])
  const running = useRef(0)
  const decoding = useRef<Promise<unknown>>(Promise.resolve())
  const added = useRef(onAdded)
  added.current = onAdded

  const patch = (key: string, p: Partial<UploadItem>) =>
    setItems(list => list.map(i => (i.key === key ? { ...i, ...p } : i)))

  const run = useCallback(
    async (key: string) => {
      const file = files.current.get(key)
      if (!file) return
      const ctrl = new AbortController()
      aborts.current.set(key, ctrl)
      try {
        if (file.size > MAX) {
          patch(key, { status: 'failed', error: 'tooBig' })
          return
        }
        patch(key, { status: 'preparing', progress: 0, error: undefined })
        const type = contentTypeOf(file)
        const fp = await fingerprint(file)
        const job = decoding.current.then(() => derive(file, type))
        decoding.current = job.catch(() => {})
        const extra = await job
        if (ctrl.signal.aborted) throw new DOMException('aborted', 'AbortError')

        const slots = await driveApi.slots(token, {
          filename: file.name,
          content_type: type,
          size: file.size,
          fingerprint: fp,
          ...(extra.thumb && {
            thumb: { content_type: extra.thumb.type, size: extra.thumb.size }
          }),
          ...(extra.preview && {
            preview: {
              content_type: extra.preview.type,
              size: extra.preview.size
            }
          })
        })
        if (slots.duplicate) {
          patch(key, { status: 'duplicate', progress: 1 })
          files.current.delete(key)
          return
        }

        patch(key, { status: 'uploading' })
        await putToR2(
          slots.file.upload_url,
          file,
          type,
          p => patch(key, { progress: p }),
          ctrl.signal
        )
        const none = () => {}
        if (slots.thumb && extra.thumb)
          await putToR2(
            slots.thumb.upload_url,
            extra.thumb,
            extra.thumb.type,
            none,
            ctrl.signal
          )
        if (slots.preview && extra.preview)
          await putToR2(
            slots.preview.upload_url,
            extra.preview,
            extra.preview.type,
            none,
            ctrl.signal
          )

        const f = await driveApi.register(token, {
          media_id: slots.file.media_id,
          thumb_media_id: extra.thumb ? (slots.thumb?.media_id ?? null) : null,
          preview_media_id: extra.preview
            ? (slots.preview?.media_id ?? null)
            : null,
          taken_at: extra.takenAt,
          fingerprint: fp,
          band_id: bandIds.current.get(key) ?? null
        })
        added.current(f)
        patch(key, { status: 'done', progress: 1 })
        files.current.delete(key)
      } catch (e) {
        const aborted =
          (e as Error).name === 'AbortError' || ctrl.signal.aborted
        patch(
          key,
          aborted
            ? { status: 'cancelled' }
            : { status: 'failed', error: 'network' }
        )
        if (aborted) files.current.delete(key)
      } finally {
        aborts.current.delete(key)
      }
    },
    [token]
  )

  const pump = useCallback(() => {
    while (running.current < PARALLEL && queue.current.length) {
      const key = queue.current.shift()!
      running.current++
      run(key).finally(() => {
        running.current--
        pump()
      })
    }
  }, [run])

  /** `bandOf` names the band a file was already sorted into, e.g. by its folder. */
  const add = useCallback(
    (list: FileList | File[], bandOf?: (f: File) => string | null) => {
      const fresh = Array.from(list).map(f => {
        const key = crypto.randomUUID()
        files.current.set(key, f)
        const band = bandOf?.(f)
        if (band) bandIds.current.set(key, band)
        queue.current.push(key)
        return {
          key,
          name: f.name,
          size: f.size,
          status: 'queued' as const,
          progress: 0
        }
      })
      if (!fresh.length) return
      setItems(l => [...l, ...fresh])
      pump()
    },
    [pump]
  )

  const cancel = (key: string) => {
    queue.current = queue.current.filter(k => k !== key)
    const ctrl = aborts.current.get(key)
    if (ctrl) ctrl.abort()
    else {
      files.current.delete(key)
      patch(key, { status: 'cancelled' })
    }
  }

  const retry = (key: string) => {
    if (!files.current.has(key)) return
    patch(key, { status: 'queued', progress: 0, error: undefined })
    queue.current.push(key)
    pump()
  }

  const clearFinished = () =>
    setItems(list =>
      list.filter(i => isActive(i.status) || i.status === 'failed')
    )

  const busy = items.some(i => isActive(i.status))
  useEffect(() => {
    if (!busy) return
    // Leaving mid-upload drops the files still on their way.
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])

  return { items, add, cancel, retry, clearFinished, busy }
}
