'use client'

import React, { useMemo, useState } from 'react'
import { focusRing, inputClass } from '../../setlist/_components/chrome'
import { MarkClose, MarkDownload } from '../../setlist/_components/marks'
import { formatBytes } from '../../setlist/_lib/format'
import type { Band, DriveFile } from '../_lib/api'
import { bandMatches, type Filter } from '../_lib/group'
import {
  entries,
  inLine,
  oneFile,
  parts,
  totalBytes,
  type Job,
  type Size
} from '../_lib/save'
import { MarkSearch, MarkStar } from './marks'
import { Sheet } from './Panels'

const isBand = (f: Filter, id: string) => typeof f === 'object' && f.band === id

/** Every band at once, in the order they played, with a search for people who know their name. */
export function BandFinder({
  bands,
  counts,
  starred,
  unsorted,
  current,
  unit,
  onPick
}: {
  bands: Band[]
  counts: Map<string | null, number>
  starred: number
  unsorted: number
  current: Filter
  unit: string
  onPick: (f: Filter) => void
}) {
  const [q, setQ] = useState('')
  const hits = bands.filter(b => bandMatches(b, q))
  const pick = (f: Filter) => {
    setQ('')
    onPick(f)
  }
  return (
    <div>
      <label className="relative block">
        <span className="sr-only">ค้นหาวง</span>
        <MarkSearch className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-likq-ink" />
        <input
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => {
            const only = hits.length === 1 ? hits[0] : null
            if (e.key === 'Enter' && only && counts.get(only.id))
              pick({ band: only.id })
          }}
          enterKeyHint="search"
          autoComplete="off"
          placeholder="พิมพ์ชื่อวง เช่น KIMYORA"
          className={`${inputClass} min-h-12 rounded-full !pl-12`}
        />
      </label>
      {hits.length > 0 ? (
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {hits.map(b => {
            const n = counts.get(b.id) ?? 0
            const on = isBand(current, b.id)
            return (
              <li key={b.id}>
                <button
                  type="button"
                  disabled={n === 0}
                  aria-pressed={on}
                  onClick={() => pick({ band: b.id })}
                  className={`flex h-full min-h-[4.25rem] w-full flex-col justify-center rounded-2xl px-4 py-2.5 text-left transition-colors duration-300 ${focusRing} ${
                    on
                      ? 'bg-likq-ink text-white'
                      : 'bg-white text-likq-ink ring-1 ring-inset ring-likq-ink/15 hover:bg-likq-lavender-pale disabled:bg-transparent disabled:ring-dashed'
                  }`}
                >
                  <span className="text-base font-bold leading-snug [overflow-wrap:anywhere]">
                    {b.name}
                  </span>
                  <span
                    className={`mt-0.5 text-sm tabular-nums ${on ? 'text-white/85' : 'text-likq-obsidian/85'}`}
                  >
                    {[b.stage_time?.slice(0, 5), n ? `${n.toLocaleString()} ${unit}` : 'ไม่มีรูป']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm leading-relaxed">
          ไม่เจอวงที่ชื่อ “{q}” ลองพิมพ์แค่บางส่วนของชื่อ
        </p>
      )}
      {(starred > 0 || unsorted > 0) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {starred > 0 && (
            <Quiet on={current === 'starred'} onClick={() => pick('starred')}>
              <MarkStar filled className="h-4 w-4" />
              ติดดาว {starred.toLocaleString()}
            </Quiet>
          )}
          {unsorted > 0 && (
            <Quiet on={current === 'unsorted'} onClick={() => pick('unsorted')}>
              ไม่ตรงวง {unsorted.toLocaleString()}
            </Quiet>
          )}
        </div>
      )}
    </div>
  )
}

function Quiet({
  on,
  onClick,
  children
}: {
  on: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold tabular-nums transition-colors duration-300 ${focusRing} ${
        on
          ? 'bg-likq-ink text-white'
          : 'text-likq-ink ring-1 ring-inset ring-likq-ink/15 hover:bg-likq-lavender-pale'
      }`}
    >
      {children}
    </button>
  )
}

/** Opens from the sticky bar anywhere down the page. */
export function BandSheet(
  props: React.ComponentProps<typeof BandFinder> & { onClose: () => void }
) {
  const { onClose, onPick, ...rest } = props
  return (
    <Sheet title="เลือกวง" onClose={onClose}>
      <BandFinder
        {...rest}
        onPick={f => {
          onPick(f)
          onClose()
        }}
      />
    </Sheet>
  )
}

const btn = `inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition-colors duration-300 ${focusRing}`

/** The one place a download starts: what you get, how big, how it arrives, then progress and the end. */
export function DownloadSheet({
  title,
  files,
  unit,
  job,
  onStart,
  onCancel,
  onClose
}: {
  title: string
  files: DriveFile[]
  unit: string
  job: Job | null
  onStart: (list: ReturnType<typeof entries>) => void
  onCancel: () => void
  onClose: () => void
}) {
  const phone =
    typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches
  const hasPreview = files.some(f => f.preview_url)
  const [size, setSize] = useState<Size>(phone && hasPreview ? 'social' : 'original')
  const list = useMemo(() => entries(files, size), [files, size])
  const bytes = {
    social: useMemo(() => totalBytes(entries(files, 'social')), [files]),
    original: useMemo(() => files.reduce((n, f) => n + f.size, 0), [files])
  }
  const zips = oneFile() ? 1 : parts(list).length
  const mine = job?.title === title ? job : null
  const running = mine?.status === 'running'
  const line = inLine()
  const external = () => {
    const u = new URL(window.location.href)
    u.searchParams.set('openExternalBrowser', '1')
    return u.toString()
  }

  return (
    <Sheet
      title={`ดาวน์โหลด ${title}`}
      onClose={onClose}
      footer={
        <div className="border-t border-likq-ink/10 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          {mine && mine.status !== 'cancelled' ? (
            <div role="status" aria-live="polite">
              <div className="h-2 overflow-hidden rounded-full bg-likq-lavender-pale">
                <div
                  className="h-full rounded-full bg-likq-ink transition-[width] duration-300"
                  style={{ width: `${(mine.done / Math.max(1, mine.total)) * 100}%` }}
                />
              </div>
              <p className="mt-2 text-sm font-bold tabular-nums text-likq-ink">
                {mine.status === 'done'
                  ? `โหลดครบ ${mine.total.toLocaleString()} ${unit}แล้ว`
                  : mine.status === 'error'
                    ? `โหลดไม่สำเร็จที่${unit}ที่ ${(mine.done + 1).toLocaleString()} จาก ${mine.total.toLocaleString()}`
                    : `กำลังโหลด ${mine.done.toLocaleString()} จาก ${mine.total.toLocaleString()} ${unit}${mine.parts > 1 ? ` · ZIP ไฟล์ที่ ${mine.part} จาก ${mine.parts}` : ''}`}
              </p>
              <p className="mt-1 text-sm leading-relaxed">
                {mine.status === 'done'
                  ? 'ไฟล์ ZIP อยู่ในโฟลเดอร์ดาวน์โหลดของเครื่อง บน iPhone เปิดแอปไฟล์ แล้วแตะ ZIP เพื่อแตกไฟล์'
                  : mine.status === 'error'
                    ? 'เน็ตอาจหลุดระหว่างโหลด ลองอีกครั้งได้เลย'
                    : 'เปิดหน้านี้ค้างไว้จนโหลดเสร็จ ปิดแผงนี้ได้ การโหลดยังทำต่อ'}
              </p>
              <div className="mt-4">
                {running ? (
                  <button
                    type="button"
                    onClick={onCancel}
                    className={`${btn} text-likq-ink ring-1 ring-inset ring-likq-ink/25 hover:bg-likq-lavender-pale`}
                  >
                    <MarkClose className="h-5 w-5" />
                    ยกเลิก
                  </button>
                ) : mine.status === 'error' ? (
                  <button
                    type="button"
                    onClick={() => onStart(list)}
                    className={`${btn} bg-likq-ink text-white hover:bg-likq-navy-deep`}
                  >
                    ลองอีกครั้ง
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className={`${btn} bg-likq-ink text-white hover:bg-likq-navy-deep`}
                  >
                    เสร็จแล้ว
                  </button>
                )}
              </div>
            </div>
          ) : line ? (
            <div className="flex flex-col gap-2">
              <a
                href={external()}
                className={`${btn} bg-likq-ink text-white hover:bg-likq-navy-deep`}
              >
                เปิดใน Safari หรือ Chrome
              </a>
              <button
                type="button"
                onClick={() => onStart(list)}
                className={`${btn} min-h-11 text-sm text-likq-ink hover:bg-likq-lavender-pale`}
              >
                ลองโหลดใน LINE
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onStart(list)}
              className={`${btn} bg-likq-ink text-white hover:bg-likq-navy-deep`}
            >
              <MarkDownload className="h-5 w-5" />
              เริ่มดาวน์โหลด {files.length.toLocaleString()} {unit}
            </button>
          )}
        </div>
      }
    >
      <p className="text-sm tabular-nums">
        {files.length.toLocaleString()} {unit}
      </p>
      {hasPreview && (
        <fieldset className="mt-4" disabled={running}>
          <legend className="text-sm font-bold text-likq-ink">เลือกขนาด</legend>
          <div className="mt-2 grid gap-2">
            <Option
              on={size === 'social'}
              onPick={() => setSize('social')}
              title="ขนาดลงโซเชียล"
              note={`ด้านยาว 2048px ประมาณ ${formatBytes(bytes.social)} เหมาะกับมือถือ ลง IG ได้เลย`}
            />
            <Option
              on={size === 'original'}
              onPick={() => setSize('original')}
              title="ไฟล์ต้นฉบับ"
              note={`${formatBytes(bytes.original)} ชัดที่สุด เหมาะกับคอมพิวเตอร์`}
            />
          </div>
        </fieldset>
      )}
      <p className="mt-4 text-sm leading-relaxed">
        {oneFile()
          ? 'ได้ ZIP ไฟล์เดียว เลือกที่เก็บได้'
          : zips > 1
            ? `ได้ ZIP ${zips} ไฟล์ ไฟล์ละไม่เกิน 200 MB เบราว์เซอร์อาจถามก่อนเก็บแต่ละไฟล์`
            : 'ได้ ZIP ไฟล์เดียว'}
      </p>
      {phone && size === 'original' && bytes.original > 2 * 1024 ** 3 && (
        <p className="mt-3 rounded-2xl bg-likq-lavender-pale px-4 py-3 text-sm leading-relaxed text-likq-ink">
          ไฟล์ต้นฉบับ {formatBytes(bytes.original)} ใหญ่มากสำหรับมือถือ
          แนะนำขนาดลงโซเชียล หรือเปิดลิงก์นี้บนคอมพิวเตอร์
        </p>
      )}
      {line && !mine && (
        <p className="mt-3 rounded-2xl bg-likq-lavender-pale px-4 py-3 text-sm leading-relaxed text-likq-ink">
          แอป LINE มักบันทึกไฟล์ลงเครื่องไม่ได้ เปิดหน้านี้ใน Safari หรือ Chrome
          ก่อน แล้วกดดาวน์โหลดอีกครั้ง
        </p>
      )}
    </Sheet>
  )
}

function Option({
  on,
  onPick,
  title,
  note
}: {
  on: boolean
  onPick: () => void
  title: string
  note: string
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 transition-colors duration-300 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-likq-ink ${
        on ? 'bg-likq-lavender-pale ring-2 ring-inset ring-likq-ink' : 'ring-1 ring-inset ring-likq-ink/15'
      }`}
    >
      <input
        type="radio"
        name="size"
        checked={on}
        onChange={onPick}
        className="mt-1 h-4 w-4 shrink-0 accent-likq-ink"
      />
      <span>
        <span className="block font-bold text-likq-ink">{title}</span>
        <span className="mt-0.5 block text-sm leading-relaxed tabular-nums">{note}</span>
      </span>
    </label>
  )
}

/** Progress for a download whose sheet was closed. */
export function SaveStatus({
  job,
  unit,
  raised,
  onOpen,
  onCancel,
  onClear
}: {
  job: Job
  unit: string
  raised: boolean
  onOpen: () => void
  onCancel: () => void
  onClear: () => void
}) {
  const running = job.status === 'running'
  return (
    <div
      className={`fixed inset-x-0 z-30 flex justify-center px-4 ${raised ? 'bottom-24' : 'bottom-[max(1rem,env(safe-area-inset-bottom))]'}`}
    >
      <div
        role="status"
        aria-live="polite"
        className="flex max-w-full items-center gap-1 rounded-full bg-likq-obsidian py-1.5 pl-5 pr-1.5 text-sm text-white shadow-[0_10px_30px_-18px_rgba(16,6,159,0.9)] animate-fade-in"
      >
        <button
          type="button"
          onClick={onOpen}
          className="min-h-9 truncate text-left tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {running
            ? `กำลังโหลด ${job.title} ${job.done.toLocaleString()}/${job.total.toLocaleString()}`
            : job.status === 'done'
              ? `โหลด ${job.title} ครบ ${job.total.toLocaleString()} ${unit}แล้ว`
              : job.status === 'error'
                ? `โหลด ${job.title} ไม่สำเร็จ แตะเพื่อลองอีกครั้ง`
                : `ยกเลิกการโหลด ${job.title} แล้ว`}
        </button>
        <button
          type="button"
          onClick={running ? onCancel : onClear}
          className="min-h-9 shrink-0 rounded-full px-3 font-bold text-likq-beam6 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {running ? 'ยกเลิก' : 'ปิด'}
        </button>
      </div>
    </div>
  )
}
