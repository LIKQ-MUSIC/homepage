'use client'

import React, { useEffect, useId, useRef, useState } from 'react'
import { putToR2, setlistApi, type Media } from '../_lib/api'
import { contentTypeOf, formatBytes } from '../_lib/format'
import type { Dict } from '../_lib/i18n'
import { focusRing } from './chrome'
import { MarkScreen, MarkTrack, MarkUpload } from './marks'

const MAX = 2 * 1024 * 1024 * 1024
const ALLOWED = /^(audio|video|image)\//

type Upload = { name: string; size: number; progress: number }

/**
 * One file slot (a BT or a screen visual). Bytes go from the phone straight to
 * R2 through a presigned URL; the parent only ever sees a finished Media.
 */
export function FileField({
  token,
  bandId,
  kind,
  value,
  onChange,
  onBusy,
  t,
  emptyLabel
}: {
  token: string
  bandId: string
  kind: 'bt' | 'screen' | 'combined'
  value: Media | null
  onChange: (m: Media | null) => void
  onBusy: (busy: boolean) => void
  t: Dict
  emptyLabel?: string
}) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [upload, setUpload] = useState<Upload | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => abortRef.current?.abort(), [])

  async function start(file: File) {
    setError(null)
    const type = contentTypeOf(file)
    if (file.size > MAX) return setError(t.tooBig)
    if (!ALLOWED.test(type) && type !== 'application/octet-stream')
      return setError(t.badType)

    const ctrl = new AbortController()
    abortRef.current = ctrl
    setUpload({ name: file.name, size: file.size, progress: 0 })
    onBusy(true)
    try {
      const slot = await setlistApi.uploadSlot(token, bandId, {
        filename: file.name,
        content_type: type,
        size: file.size
      })
      await putToR2(
        slot.upload_url,
        file,
        type,
        p => setUpload(u => u && { ...u, progress: p }),
        ctrl.signal
      )
      onChange({
        id: slot.media_id,
        filename: slot.filename,
        content_type: type,
        size: file.size,
        url: slot.public_url
      })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(t.uploadFail)
    } finally {
      setUpload(null)
      abortRef.current = null
      onBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const Icon = kind === 'bt' ? MarkTrack : MarkScreen
  const accept =
    kind === 'bt'
      ? 'audio/*,.wav,.mp3,.m4a,.aif,.aiff,.flac'
      : kind === 'combined'
        ? 'video/*'
        : 'video/*,image/*'
  const pct = upload ? Math.round(upload.progress * 100) : 0

  return (
    <div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={e => e.target.files?.[0] && start(e.target.files[0])}
        disabled={!!upload}
      />
      <div className="flex items-center gap-3 rounded-[14px] bg-likq-lavender-pale px-3 py-2.5">
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${
            value || upload
              ? 'bg-likq-ink text-white'
              : 'bg-white text-likq-ink'
          }`}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          {upload ? (
            <>
              <p className="truncate text-sm font-bold text-likq-ink">
                {upload.name}
              </p>
              <p className="text-xs tabular-nums" aria-live="polite">
                {t.uploading(pct)} · {formatBytes(upload.size)}
              </p>
            </>
          ) : value ? (
            <>
              <p className="truncate text-sm font-bold text-likq-ink">
                {value.filename}
              </p>
              <p className="text-xs">
                {formatBytes(value.size)} · {t.uploaded}
              </p>
            </>
          ) : (
            <p className="text-sm">{emptyLabel ?? t.noFile}</p>
          )}
        </div>
        {upload ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className={`min-h-11 shrink-0 rounded-full px-3 text-sm font-bold text-likq-ink ${focusRing}`}
          >
            {t.cancel}
          </button>
        ) : (
          <label
            htmlFor={inputId}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-bold text-likq-ink ring-1 ring-inset ring-likq-ink/20 transition-colors duration-300 hover:bg-likq-ink hover:text-white focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-likq-ink"
          >
            <MarkUpload className="h-4 w-4" />
            {value ? t.replaceFile : t.chooseFile}
          </label>
        )}
      </div>
      {upload && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-likq-ink/10"
          aria-hidden
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-likq-ink via-likq-beam3 to-likq-beam4 transition-[width] duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      {value && !upload && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`mt-1 min-h-11 rounded-full px-1 text-sm text-likq-navy underline-offset-4 hover:underline ${focusRing}`}
        >
          {t.removeFile}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-sm font-bold text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
