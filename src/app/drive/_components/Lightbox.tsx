'use client'

import React, { useEffect, useRef, useState } from 'react'
import {
  MarkBin,
  MarkClose,
  MarkDownload
} from '../../setlist/_components/marks'
import { formatBytes, formatStamp } from '../../setlist/_lib/format'
import type { Band, DriveFile } from '../_lib/api'
import { actorName, bandLabel } from '../_lib/group'
import { MarkFile, MarkLeft, MarkRight, MarkSelect, MarkStar } from './marks'

const ctl =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full text-white transition-colors duration-300 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'

/**
 * One file at a time, full screen, on a neutral dark ground (an ink-blue ground
 * would tint every photo while someone is picking). Arrows, keys and swipe step
 * through exactly the files the grid shows.
 */
export function Lightbox({
  files,
  index,
  bands,
  canEdit,
  canDelete,
  picked,
  onPick,
  onIndex,
  onClose,
  onStar,
  onDelete
}: {
  files: DriveFile[]
  index: number
  bands: Band[]
  /** Owner links only: a band member is one tap from download, not from the trash. */
  canDelete: boolean
  picked: boolean
  onPick: (id: string) => void
  canEdit: boolean
  onIndex: (i: number) => void
  onClose: () => void
  onStar: (ids: string[], starred: boolean) => void
  onDelete: (id: string) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const f = files[index]
  const prev = index > 0 ? index - 1 : null
  const next = index < files.length - 1 ? index + 1 : null
  const swipe = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('video, audio'))
        return
      if (e.key === 'ArrowLeft' && prev !== null) onIndex(prev)
      if (e.key === 'ArrowRight' && next !== null) onIndex(next)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [prev, next, onIndex])

  // Warm the neighbours so the next swipe shows a picture, not a blank.
  useEffect(() => {
    for (const i of [prev, next]) {
      const n = i === null ? null : files[i]
      if (!n) continue
      const src =
        n.preview_url ??
        (n.content_type.startsWith('image/') ? n.view_url : null)
      for (const s of [n.thumb_url, src]) if (s) new Image().src = s
    }
  }, [prev, next, files])

  if (!f) return null
  const band = bands.find(b => b.id === f.band_id)
  const meta = [
    band && bandLabel(band),
    f.taken_at ? `ถ่าย ${formatStamp(f.taken_at, 'th')}` : null,
    f.uploaded_by !== 'link' && `อัปโดย ${actorName(f.uploaded_by)}`,
    formatBytes(f.size)
  ].filter(Boolean)

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={f.name}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#141117] p-0 text-white backdrop:bg-[#141117]"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-1 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-4">
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="ปิด"
            title="ปิด"
            className={ctl}
          >
            <MarkClose className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 px-1">
            <p className="truncate text-sm font-bold">{f.name}</p>
            <p className="line-clamp-2 text-xs tabular-nums text-white/80">
              {meta.join(' · ')}
            </p>
          </div>
          <span className="shrink-0 px-1 text-sm tabular-nums text-white/80 sm:px-2">
            {index + 1} / {files.length}
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={() => onStar([f.id], !f.starred)}
              aria-pressed={f.starred}
              aria-label={f.starred ? 'เอาดาวออก' : 'ติดดาว'}
              title={f.starred ? 'เอาดาวออก' : 'ติดดาว'}
              className={ctl}
            >
              <MarkStar filled={f.starred} className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onPick(f.id)}
            aria-pressed={picked}
            aria-label={picked ? 'เอาออกจากที่เลือก' : 'เลือกรูปนี้'}
            title={picked ? 'เอาออกจากที่เลือก' : 'เลือกรูปนี้'}
            className={ctl}
          >
            <MarkSelect
              className={`h-6 w-6 ${picked ? 'text-likq-navy' : ''}`}
              checked={picked}
            />
          </button>
          <a
            href={f.download_url}
            aria-label="ดาวน์โหลด"
            title="ดาวน์โหลด"
            className={ctl}
          >
            <MarkDownload className="h-5 w-5" />
          </a>
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(f.id)}
              aria-label="ย้ายไปถังขยะ"
              title="ย้ายไปถังขยะ"
              className={ctl}
            >
              <MarkBin className="h-5 w-5" />
            </button>
          )}
        </div>

        <div
          className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 md:px-16"
          onPointerDown={e => {
            if (e.pointerType !== 'mouse')
              swipe.current = { x: e.clientX, y: e.clientY }
          }}
          onPointerUp={e => {
            const s = swipe.current
            swipe.current = null
            if (!s) return
            const dx = e.clientX - s.x
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(e.clientY - s.y))
              return
            if (dx > 0 && prev !== null) onIndex(prev)
            if (dx < 0 && next !== null) onIndex(next)
          }}
          // A click on the dark ground, not the picture, closes.
          onClick={e => e.target === e.currentTarget && ref.current?.close()}
        >
          <Media key={f.id} f={f} />
          {prev !== null && (
            <button
              type="button"
              onClick={() => onIndex(prev)}
              aria-label="ก่อนหน้า"
              title="ก่อนหน้า"
              className={`${ctl} absolute left-3 top-1/2 hidden -translate-y-1/2 bg-white/10 md:grid`}
            >
              <MarkLeft className="h-6 w-6" />
            </button>
          )}
          {next !== null && (
            <button
              type="button"
              onClick={() => onIndex(next)}
              aria-label="ถัดไป"
              title="ถัดไป"
              className={`${ctl} absolute right-3 top-1/2 hidden -translate-y-1/2 bg-white/10 md:grid`}
            >
              <MarkRight className="h-6 w-6" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

function Media({ f }: { f: DriveFile }) {
  const [failed, setFailed] = useState(false)
  // wait: only the soft tile shows; fade: the sharp one is fading in; done: tile gone.
  const [stage, setStage] = useState<'wait' | 'fade' | 'done'>('wait')
  const type = f.content_type
  const imageSrc =
    f.preview_url ??
    (type.startsWith('image/') ? f.view_url : null) ??
    f.thumb_url

  if (!failed && type.startsWith('video/') && f.view_url)
    return (
      <video
        src={f.view_url}
        poster={f.thumb_url ?? undefined}
        controls
        playsInline
        onError={() => setFailed(true)}
        className="max-h-full max-w-full bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-likq-beam6"
      />
    )
  if (!failed && type.startsWith('audio/') && f.view_url)
    return (
      <audio
        src={f.view_url}
        controls
        onError={() => setFailed(true)}
        className="w-full max-w-lg"
      />
    )
  if (
    !failed &&
    imageSrc &&
    (type.startsWith('image/') || f.preview_url || f.thumb_url)
  )
    return (
      <>
        {f.thumb_url && f.thumb_url !== imageSrc && stage !== 'done' && (
          // The tile's picture is already cached: show it soft until the sharp one lands.
          // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, sized at upload
          <img
            src={f.thumb_url}
            alt=""
            aria-hidden
            className={`pointer-events-none absolute inset-0 h-full w-full select-none object-contain px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 blur-md md:px-16 ${stage === 'wait' ? 'animate-pulse motion-reduce:animate-none' : ''}`}
          />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, sized at upload */}
        <img
          src={imageSrc}
          alt={f.name}
          // A warmed neighbour is already decoded: show it without a fade.
          ref={el => {
            if (el?.complete && el.naturalWidth) setStage('done')
          }}
          onLoad={() => setStage(s => (s === 'wait' ? 'fade' : s))}
          onTransitionEnd={() => setStage('done')}
          onError={() => setFailed(true)}
          className={`relative max-h-full max-w-full select-none object-contain transition-opacity duration-300 ${stage === 'wait' ? 'opacity-0' : 'opacity-100'}`}
          draggable={false}
        />
      </>
    )
  return (
    <div className="max-w-sm text-center">
      <MarkFile className="mx-auto h-12 w-12 text-likq-beam6" />
      <p className="mt-3 break-words font-bold">{f.name}</p>
      <p className="mt-1 text-sm text-white/80">
        {type === 'application/pdf' && f.view_url
          ? 'เปิดในแท็บใหม่ หรือดาวน์โหลดไปเปิดในเครื่อง'
          : `${failed ? 'เบราว์เซอร์นี้เปิดไฟล์นี้ไม่ได้' : 'ไฟล์ชนิดนี้ดูบนหน้าเว็บไม่ได้'} ดาวน์โหลดไปเปิดในเครื่องแทน`}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        {type === 'application/pdf' && f.view_url && (
          <a
            href={f.view_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-full px-5 text-sm font-bold ring-1 ring-inset ring-white/45 hover:bg-white/10"
          >
            เปิดในแท็บใหม่
          </a>
        )}
        <a
          href={f.download_url}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-likq-ink"
        >
          <MarkDownload className="h-4 w-4" />
          ดาวน์โหลด · {formatBytes(f.size)}
        </a>
      </div>
    </div>
  )
}
