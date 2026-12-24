'use client'

import { useQuery } from '@tanstack/react-query'
import React, { useEffect, useRef, useState } from 'react'
import { focusRing } from '../../setlist/_components/chrome'
import { MarkClose, MarkPlay } from '../../setlist/_components/marks'
import { formatStamp } from '../../setlist/_lib/format'
import { driveApi } from '../_lib/api'
import { actorName, groupActivity, type ActivityGroup } from '../_lib/group'
import { MarkFile, MarkRestore, MarkSelect } from './marks'

/** A side sheet on wide screens, a bottom sheet on phones. */
export function Sheet({
  title,
  onClose,
  children,
  footer
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    // Keyboard users land back on what opened the sheet, not at the top of the page.
    const opener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (d && !d.open) d.showModal()
    // The sheet itself takes focus, so its title is read first and no button lights up on open.
    d?.focus()
    return () => opener?.focus({ preventScroll: true })
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={e => e.target === e.currentTarget && e.currentTarget.close()}
      aria-label={title}
      tabIndex={-1}
      className="fixed inset-x-0 outline-none bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] bg-white p-0 text-likq-obsidian shadow-[0_40px_90px_-30px_rgba(16,6,159,0.6)] backdrop:bg-likq-ink/50 animate-fade-in motion-reduce:animate-none md:inset-y-0 md:left-auto md:right-0 md:h-dvh md:max-h-none md:w-[28rem] md:rounded-l-[1.75rem] md:rounded-tr-none"
    >
      <div className="flex h-full max-h-[inherit] flex-col">
        <div className="flex items-center gap-2 py-3 pl-6 pr-3">
          <h2 className="flex-1 text-lg font-bold text-likq-ink">{title}</h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="ปิด"
            className={`grid h-11 w-11 place-items-center rounded-full text-likq-ink hover:bg-likq-lavender-pale ${focusRing}`}
          >
            <MarkClose className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6">
          {children}
        </div>
        {footer}
      </div>
    </dialog>
  )
}

const DAY = 86_400_000

export function TrashPanel({
  token,
  days,
  onRestore,
  onClose
}: {
  token: string
  days: number
  onRestore: (ids: string[]) => Promise<unknown>
  onClose: () => void
}) {
  const query = useQuery({
    queryKey: ['drive', token, 'trash'],
    queryFn: () => driveApi.trash(token)
  })
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const files = query.data?.files ?? []
  const ids = [...picked].filter(id => files.some(f => f.id === id))

  const restore = async (list: string[]) => {
    setBusy(true)
    await onRestore(list)
    setPicked(new Set())
    setBusy(false)
  }

  return (
    <Sheet
      title="ถังขยะ"
      onClose={onClose}
      footer={
        files.length > 0 && (
          <div className="flex items-center gap-3 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_30px_-18px_rgba(16,6,159,0.5)]">
            <button
              type="button"
              onClick={() =>
                setPicked(
                  ids.length === files.length
                    ? new Set()
                    : new Set(files.map(f => f.id))
                )
              }
              className={`min-h-11 rounded-full px-3 text-sm font-bold text-likq-navy hover:bg-likq-lavender-pale ${focusRing}`}
            >
              {ids.length === files.length ? 'ไม่เลือกเลย' : 'เลือกทั้งหมด'}
            </button>
            <button
              type="button"
              disabled={ids.length === 0 || busy}
              onClick={() => restore(ids)}
              className={`ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-likq-ink px-5 text-sm font-bold text-white transition-colors duration-300 hover:bg-likq-navy-deep disabled:opacity-40 ${focusRing}`}
            >
              <MarkRestore className="h-4 w-4" />
              {ids.length ? `กู้คืน ${ids.length} ไฟล์` : 'กู้คืน'}
            </button>
          </div>
        )
      }
    >
      <p className="text-sm leading-relaxed">
        ไฟล์ในถังขยะจะถูกลบถาวรเมื่อครบ {days} วัน ระหว่างนั้นกู้คืนได้
      </p>
      {query.isLoading ? (
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-likq-lavender-pale motion-reduce:animate-none" />
      ) : query.isError ? (
        <p className="mt-6 font-bold text-red-700">โหลดถังขยะไม่สำเร็จ</p>
      ) : files.length === 0 ? (
        <p className="mt-10 text-center font-bold text-likq-ink">ถังขยะว่าง</p>
      ) : (
        <ul className="mt-4 grid grid-cols-3 gap-1.5">
          {files.map(f => {
            const on = picked.has(f.id)
            const left = f.deleted_at
              ? Math.max(
                  0,
                  Math.ceil(
                    (Date.parse(f.deleted_at) + days * DAY - Date.now()) / DAY
                  )
                )
              : days
            return (
              <li key={f.id} className="relative">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`${f.name}, ลบโดย ${actorName(f.deleted_by ?? '')}, เหลือ ${left} วัน`}
                  onClick={() =>
                    setPicked(s => {
                      const n = new Set(s)
                      if (n.has(f.id)) n.delete(f.id)
                      else n.add(f.id)
                      return n
                    })
                  }
                  className={`block aspect-square w-full overflow-hidden rounded-[10px] bg-likq-lavender-pale transition-transform duration-300 ${focusRing} ${on ? 'scale-[0.92] ring-2 ring-likq-ink ring-offset-2' : ''}`}
                >
                  {f.thumb_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL
                    <img
                      src={f.thumb_url}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover opacity-80"
                    />
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-likq-ink">
                      {f.content_type.startsWith('video/') ? (
                        <MarkPlay className="h-6 w-6" />
                      ) : (
                        <MarkFile className="h-6 w-6" />
                      )}
                      <span className="line-clamp-2 break-all text-center text-xs text-likq-obsidian">
                        {f.name}
                      </span>
                    </span>
                  )}
                </button>
                <span
                  className={`pointer-events-none absolute left-1 top-1 ${on ? 'text-likq-ink' : 'text-white drop-shadow-[0_1px_2px_rgba(16,6,159,0.8)]'}`}
                >
                  <MarkSelect className="h-5 w-5" checked={on} />
                </span>
                <p className="mt-1 truncate text-xs tabular-nums">
                  เหลือ {left} วัน
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}

const verb: Record<string, (n: number) => string> = {
  upload: n => `อัปโหลด ${n} ไฟล์`,
  delete: n => `ย้าย ${n} ไฟล์ไปถังขยะ`,
  restore: n => `กู้คืน ${n} ไฟล์`,
  star: n => `ติดดาว ${n} ไฟล์`,
  unstar: n => `เอาดาวออก ${n} ไฟล์`,
  move: n => `ย้ายวง ${n} ไฟล์`
}

function describe(g: ActivityGroup, detail: string) {
  if (g.action === 'link')
    return detail === 'off'
      ? 'ปิดลิงก์สาธารณะ'
      : `เปิดลิงก์ให้ทุกคนที่มีลิงก์${detail === 'edit' ? 'แก้ไขได้' : 'ดูได้'}`
  if (g.action === 'share') {
    const [role, emails] = detail.split(':')
    return `แชร์ให้ ${emails?.split(',').join(', ')} (${role === 'edit' ? 'แก้ไขได้' : 'ดูได้'})`
  }
  if (g.action === 'unshare') return `ถอนสิทธิ์ ${detail}`
  const text = verb[g.action]?.(g.count) ?? g.action
  // One file: name it instead of the count.
  return g.filename ? text.replace(/ 1 ไฟล์/, ` ${g.filename}`) : text
}

export function ActivityPanel({
  token,
  onClose
}: {
  token: string
  onClose: () => void
}) {
  const query = useQuery({
    queryKey: ['drive', token, 'activity'],
    queryFn: () => driveApi.activity(token)
  })
  const rows = query.data?.activity ?? []
  const groups = groupActivity(rows)
  const detail = new Map(rows.map(r => [r.id, r.detail]))

  return (
    <Sheet title="ประวัติ" onClose={onClose}>
      {query.isLoading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-likq-lavender-pale motion-reduce:animate-none" />
      ) : query.isError ? (
        <p className="mt-2 font-bold text-red-700">โหลดประวัติไม่สำเร็จ</p>
      ) : groups.length === 0 ? (
        <p className="mt-10 text-center font-bold text-likq-ink">
          ยังไม่มีความเคลื่อนไหว
        </p>
      ) : (
        <ol className="space-y-4">
          {groups.map(g => (
            <li key={g.key} className="flex gap-3">
              <span
                className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-likq-lavender-pale text-xs font-bold uppercase text-likq-ink"
                aria-hidden
              >
                {actorName(g.actor).slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="break-words leading-snug">
                  <span className="font-bold text-likq-ink">
                    {actorName(g.actor)}
                  </span>{' '}
                  {describe(g, detail.get(g.key) ?? '')}
                </p>
                <p className="mt-0.5 text-xs tabular-nums">
                  {formatStamp(g.at, 'th')}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  )
}
