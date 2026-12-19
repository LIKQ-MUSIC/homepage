'use client'

import React, { useState } from 'react'
import { focusRing } from '../../setlist/_components/chrome'
import {
  MarkAlert,
  MarkCheck,
  MarkChevron,
  MarkClose
} from '../../setlist/_components/marks'
import { formatBytes } from '../../setlist/_lib/format'
import { isActive, type UploadItem, type useUploads } from '../_lib/uploads'

const statusText = (i: UploadItem) => {
  switch (i.status) {
    case 'queued':
      return 'รอคิว'
    case 'preparing':
      return 'เตรียมไฟล์'
    case 'uploading':
      return `${Math.round(i.progress * 100)}%`
    case 'done':
      return 'เสร็จแล้ว'
    case 'duplicate':
      return 'มีไฟล์นี้อยู่แล้ว ข้าม'
    case 'cancelled':
      return 'ยกเลิกแล้ว'
    case 'failed':
      return i.error === 'tooBig' ? 'ใหญ่เกิน 2 GB' : 'อัปไม่สำเร็จ'
  }
}

/** Every file on its way up, pinned to a corner like Drive's, so the grid stays usable meanwhile. */
export function UploadTray({
  uploads,
  raised
}: {
  uploads: ReturnType<typeof useUploads>
  raised: boolean
}) {
  const [open, setOpen] = useState(true)
  const { items } = uploads
  if (items.length === 0) return null

  const active = items.filter(i => isActive(i.status)).length
  const failed = items.filter(i => i.status === 'failed').length
  const dupes = items.filter(i => i.status === 'duplicate').length
  const finished = items.length - active - failed
  const bytes = items.reduce((n, i) => n + i.size, 0)
  const sent = items.reduce(
    (n, i) =>
      n +
      i.size *
        (i.status === 'done' || i.status === 'duplicate'
          ? 1
          : i.status === 'uploading'
            ? i.progress
            : 0),
    0
  )
  const title = active
    ? `กำลังอัปโหลด ${finished}/${items.length}`
    : failed
      ? `อัปไม่สำเร็จ ${failed} ไฟล์`
      : `อัปโหลดเสร็จ ${items.length} ไฟล์`

  return (
    <section
      aria-label="การอัปโหลด"
      className={`fixed right-0 z-30 w-full px-3 sm:right-4 sm:w-96 sm:px-0 ${
        raised
          ? 'bottom-24'
          : 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
      }`}
    >
      <div className="overflow-hidden rounded-[1.75rem] bg-white shadow-[0_40px_90px_-30px_rgba(16,6,159,0.6)] ring-1 ring-inset ring-likq-ink/10">
        <div className="flex items-center gap-2 py-2 pl-5 pr-2">
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="truncate text-sm font-bold text-likq-ink">{title}</p>
            <p className="truncate text-xs tabular-nums">
              {[
                active > 0 && `${formatBytes(sent)} จาก ${formatBytes(bytes)}`,
                dupes > 0 && `ข้ามไฟล์ซ้ำ ${dupes}`
              ]
                .filter(Boolean)
                .join(' · ') || 'ไฟล์ขึ้นในโฟลเดอร์แล้ว'}
            </p>
          </div>
          {!active && (
            <button
              type="button"
              onClick={uploads.clearFinished}
              aria-label="ปิดรายการที่เสร็จแล้ว"
              title="ปิดรายการที่เสร็จแล้ว"
              className={`grid h-11 w-11 place-items-center rounded-full text-likq-ink hover:bg-likq-lavender-pale ${focusRing}`}
            >
              <MarkClose className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            aria-label={open ? 'ย่อ' : 'ขยาย'}
            title={open ? 'ย่อ' : 'ขยาย'}
            className={`grid h-11 w-11 place-items-center rounded-full text-likq-ink hover:bg-likq-lavender-pale ${focusRing}`}
          >
            <MarkChevron
              className={`h-5 w-5 transition-transform duration-300 ${open ? '' : 'rotate-180'}`}
            />
          </button>
        </div>
        {active > 0 && (
          <div className="h-1 bg-likq-lavender-pale" aria-hidden>
            <div
              className="h-full bg-gradient-to-r from-likq-beam1 via-likq-beam3 to-likq-beam5 transition-[width] duration-500"
              style={{ width: `${bytes ? (sent / bytes) * 100 : 0}%` }}
            />
          </div>
        )}
        {open && (
          <ul className="max-h-[min(18rem,40dvh)] overflow-y-auto overscroll-contain py-1">
            {items.map(i => (
              <li
                key={i.key}
                className="flex items-center gap-3 py-1.5 pl-5 pr-2"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center">
                  {i.status === 'done' || i.status === 'duplicate' ? (
                    <MarkCheck className="h-5 w-5 text-likq-ink" />
                  ) : i.status === 'failed' ? (
                    <MarkAlert className="h-5 w-5 text-red-700" />
                  ) : (
                    <Ring
                      value={i.status === 'uploading' ? i.progress : null}
                    />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-likq-obsidian">
                    {i.name}
                  </p>
                  <p
                    className={`text-xs tabular-nums ${i.status === 'failed' ? 'font-bold text-red-700' : ''}`}
                  >
                    {statusText(i)} · {formatBytes(i.size)}
                  </p>
                </div>
                {isActive(i.status) && (
                  <button
                    type="button"
                    onClick={() => uploads.cancel(i.key)}
                    className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-bold text-likq-navy hover:bg-likq-lavender-pale ${focusRing}`}
                  >
                    ยกเลิก
                  </button>
                )}
                {i.status === 'failed' && i.error !== 'tooBig' && (
                  <button
                    type="button"
                    onClick={() => uploads.retry(i.key)}
                    className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-bold text-likq-navy hover:bg-likq-lavender-pale ${focusRing}`}
                  >
                    ลองใหม่
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Determinate when the bytes are moving, a slow spin while the file waits or is being prepared. */
function Ring({ value }: { value: number | null }) {
  const c = 2 * Math.PI * 9
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-5 w-5 -rotate-90 ${value === null ? 'animate-spin motion-reduce:animate-none' : ''}`}
      aria-hidden
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="text-likq-lavender-pale"
      />
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={value === null ? c * 0.75 : c * (1 - value)}
        className="text-likq-ink transition-[stroke-dashoffset] duration-300"
      />
    </svg>
  )
}
