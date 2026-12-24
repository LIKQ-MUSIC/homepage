'use client'

import React, { useMemo, useState } from 'react'
import { focusRing, inputClass } from '../../setlist/_components/chrome'
import { MarkClose, MarkDownload } from '../../setlist/_components/marks'
import { formatBytes } from '../../setlist/_lib/format'
import type { Band, DriveFile } from '../_lib/api'
import { bandMatches, type Filter } from '../_lib/group'
import {
  PHOTOS_MAX,
  canSaveToPhotos,
  entries,
  inLine,
  oneFile,
  parts,
  platform,
  totalBytes,
  type Entry,
  type Job,
  type Size
} from '../_lib/save'
import { MarkSearch, MarkStar } from './marks'
import { Sheet } from './Panels'

const isBand = (f: Filter, id: string) => typeof f === 'object' && f.band === id

export type BandStat = { count: number; cover: string | null }

/** Every band at once, in the order they played, each over one of its own photos, with a search. */
export function BandFinder({
  bands,
  stats,
  starred,
  unsorted,
  current,
  unit,
  onPick
}: {
  bands: Band[]
  stats: Map<string, BandStat>
  starred: number
  unsorted: number
  current: Filter | null
  unit: string
  onPick: (f: Filter) => void
}) {
  const [q, setQ] = useState('')
  const hits = bands.filter(b => bandMatches(b, q))
  // A name typed in Thai or misspelt still leaves the whole list to pick from.
  const shown = hits.length ? hits : bands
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
          name="band"
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => {
            const only = hits.length === 1 ? hits[0] : null
            if (e.key === 'Enter' && only && stats.get(only.id)?.count)
              pick({ band: only.id })
          }}
          enterKeyHint="search"
          autoComplete="off"
          placeholder="พิมพ์ชื่อวง เช่น KIMYORA"
          className={`${inputClass} min-h-12 rounded-full !pl-12 placeholder:text-likq-obsidian/80`}
        />
      </label>
      <p className="sr-only" aria-live="polite">
        {q ? (hits.length ? `เจอ ${hits.length} วง` : 'ไม่เจอวงนี้') : ''}
      </p>
      {q && !hits.length && (
        <p className="mt-3 text-sm leading-relaxed">
          ไม่เจอวงที่ชื่อ “{q}” ลองพิมพ์ชื่อภาษาอังกฤษแค่บางส่วน หรือเลือกจากรายชื่อด้านล่าง
        </p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map(b => {
          const s = stats.get(b.id)
          const n = s?.count ?? 0
          const on = !!current && isBand(current, b.id)
          return (
            <li key={b.id}>
              <button
                type="button"
                disabled={n === 0}
                aria-pressed={on}
                onClick={() => pick({ band: b.id })}
                className={`group relative flex h-full min-h-[6.5rem] w-full flex-col justify-end overflow-hidden rounded-2xl px-3 pb-2.5 pt-6 sm:min-h-32 sm:px-3.5 text-left transition-[transform,box-shadow] duration-300 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${focusRing} ${
                  s?.cover
                    ? 'bg-likq-ink text-white hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgba(16,6,159,0.9)]'
                    : 'bg-white text-likq-ink ring-1 ring-inset ring-likq-ink/15 hover:bg-likq-lavender-pale disabled:bg-transparent'
                } ${on ? 'outline outline-[3px] outline-offset-2 outline-likq-ink' : ''}`}
              >
                {s?.cover && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed thumbnail, already 640px */}
                    <img
                      src={s.cover}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                    {/* Ink from the bottom keeps white names readable on any stage light. */}
                    <span className="absolute inset-0 bg-gradient-to-t from-likq-ink from-10% via-likq-ink/85 via-55% to-likq-ink/0" />
                  </>
                )}
                <span className="relative text-base font-bold leading-snug [overflow-wrap:break-word]">
                  {b.name}
                </span>
                <span
                  className={`relative mt-0.5 text-sm tabular-nums ${s?.cover ? 'text-white/90' : 'text-likq-obsidian/85'}`}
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
const primary = `${btn} bg-likq-ink text-white hover:bg-likq-navy-deep`
const secondary = `${btn} text-likq-ink ring-1 ring-inset ring-likq-ink/25 hover:bg-likq-lavender-pale`

const WHERE = {
  iphone:
    'ไฟล์ ZIP อยู่ในแอปไฟล์ > ดาวน์โหลด แตะ ZIP เพื่อแตกไฟล์ แล้วเลือกรูปทั้งหมด กดแชร์ > บันทึกรูปภาพ เพื่อเก็บลงแอปรูปภาพ',
  android:
    'ไฟล์ ZIP อยู่ในแอป Files > ดาวน์โหลด แตะ ZIP แล้วกดแตกไฟล์ รูปจะขึ้นในแกลเลอรี',
  computer: 'ไฟล์ ZIP อยู่ในโฟลเดอร์ดาวน์โหลด หรือที่ที่คุณเลือกตอนบันทึก'
}

/** The one place a download starts: what you get, how big, how it arrives, then progress and the end. */
export function DownloadSheet({
  title,
  from,
  files,
  unit,
  job,
  size: picked,
  onSize: setSize,
  onStart,
  onPrepare,
  onShare,
  onCancel,
  onDone,
  onClose
}: {
  title: string
  /** Where the files come from when the title does not say, e.g. the band of a picked set. */
  from?: string
  files: DriveFile[]
  unit: string
  job: Job | null
  /** Null until the customer picks: the page never picks a size for them. */
  size: Size | null
  onSize: (size: Size) => void
  onStart: (list: Entry[], fromPart?: number) => void
  onPrepare: (list: Entry[], batch?: number) => void
  onShare: () => void
  onCancel: () => void
  /** "เสร็จแล้ว": the download is over, nothing left to show for it. */
  onDone: () => void
  onClose: () => void
}) {
  const phone =
    typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches
  const hasPreview = files.some(f => f.preview_url)
  // Files with no small copy only come as originals: nothing to pick.
  const size = picked ?? (hasPreview ? null : 'original')
  const list = useMemo(() => entries(files, size ?? 'original'), [files, size])
  const bytes = {
    social: useMemo(() => totalBytes(entries(files, 'social')), [files]),
    original: useMemo(() => files.reduce((n, f) => n + f.size, 0), [files])
  }
  const zips = oneFile() ? 1 : parts(list).length
  const mine = job?.title === title ? job : null
  const running = mine?.status === 'running'
  const busy =
    job && !mine && (job.status === 'running' || job.status === 'ready') ? job : null
  const line = inLine()
  const photos =
    phone &&
    !line &&
    files.every(f => f.content_type.startsWith('image/')) &&
    canSaveToPhotos()
  const batches = Math.ceil(files.length / PHOTOS_MAX)
  // Safari opens the same band with the size already picked: one tap left.
  const external = () => {
    const u = new URL(window.location.href)
    if (size) u.searchParams.set('save', size)
    u.searchParams.set('openExternalBrowser', '1')
    return u.toString()
  }
  const openOutside = (
    <a href={external()} className={primary}>
      เปิดใน Safari หรือ Chrome
    </a>
  )

  const progress = mine && mine.status !== 'cancelled' && (
    <div role="status" aria-live="polite">
      <div className="h-2 overflow-hidden rounded-full bg-likq-lavender-pale">
        <div
          className="h-full rounded-full bg-likq-ink transition-[width] duration-300"
          style={{
            width: `${running ? Math.min(99, Math.max(mine.done / Math.max(1, mine.total), mine.bytes / Math.max(1, mine.size)) * 100) : (mine.done / Math.max(1, mine.total)) * 100}%`
          }}
        />
      </div>
      <p className="mt-2 text-sm font-bold tabular-nums text-likq-ink">
        {mine.status === 'done'
          ? mine.how === 'photos'
            ? `บันทึกครบ ${mine.total.toLocaleString()} ${unit}แล้ว`
            : line
              ? `ส่ง ZIP ให้ LINE แล้ว ${mine.total.toLocaleString()} ${unit}`
              : `โหลดครบ ${mine.total.toLocaleString()} ${unit}แล้ว`
          : mine.status === 'ready'
            ? mine.parts > 1
              ? `ชุด ${mine.part} จาก ${mine.parts} พร้อมบันทึก · บันทึกแล้ว ${(mine.saved * PHOTOS_MAX).toLocaleString()} จาก ${mine.total.toLocaleString()} ${unit}`
              : `${unit}พร้อมแล้ว ${mine.total.toLocaleString()} ${unit}`
            : mine.status === 'error'
              ? `โหลดไม่สำเร็จที่${unit}ที่ ${(mine.done + 1).toLocaleString()} จาก ${mine.total.toLocaleString()}`
              : `กำลังโหลด ${mine.done.toLocaleString()} จาก ${mine.total.toLocaleString()} ${unit}${mine.parts > 1 ? (mine.how === 'photos' ? ` · ชุดที่ ${mine.part} จาก ${mine.parts}` : ` · ZIP ไฟล์ที่ ${mine.part} จาก ${mine.parts}`) : ''}`}
      </p>
      <p className="mt-1 text-sm leading-relaxed">
        {mine.status === 'done'
          ? mine.how === 'photos'
            ? 'รูปอยู่ในแอปรูปภาพแล้ว'
            : line
              ? 'ถ้าไม่เห็นไฟล์ในเครื่อง แปลว่า LINE ไม่ได้เก็บไว้ เปิดหน้านี้ใน Safari หรือ Chrome แล้วกดโหลดอีกครั้ง'
              : WHERE[platform()]
          : mine.status === 'ready'
            ? `แตะปุ่มด้านล่าง แล้วเลือก บันทึกรูปภาพ ในเมนูแชร์${mine.parts > 1 ? ' ชุดถัดไปจะเตรียมให้เองหลังบันทึก' : ''}`
            : mine.status === 'error'
              ? mine.how === 'photos' && mine.saved > 0
                ? `บันทึกไปแล้ว ${mine.saved} ชุด ลองอีกครั้งจะทำต่อจากชุดที่ ${mine.saved + 1}`
                : mine.saved > 0
                ? `ZIP ${mine.saved} ไฟล์แรกบันทึกไว้แล้ว ลองอีกครั้งจะโหลดต่อจากไฟล์ที่ ${mine.saved + 1}`
                : 'เน็ตอาจหลุดระหว่างโหลด ลองอีกครั้งได้เลย'
              : `ได้แล้ว ${formatBytes(mine.bytes)} จากประมาณ ${formatBytes(mine.size)} เปิดหน้านี้ค้างไว้จนโหลดเสร็จ ปิดแผงนี้ได้ การโหลดยังทำต่อ`}
      </p>
      <div className="mt-4 flex flex-col gap-2">
        {running ? (
          <button type="button" onClick={onCancel} className={secondary}>
            <MarkClose className="h-5 w-5" />
            ยกเลิก
          </button>
        ) : mine.status === 'ready' ? (
          <button type="button" onClick={onShare} className={primary}>
            {mine.parts > 1
              ? `บันทึกชุด ${mine.part} จาก ${mine.parts} ลงแอปรูปภาพ`
              : `บันทึก ${mine.total.toLocaleString()} ${unit}ลงแอปรูปภาพ`}
          </button>
        ) : mine.status === 'error' ? (
          <>
            <button
              type="button"
              onClick={() =>
                mine.how === 'photos'
                  ? onPrepare(list, mine.saved)
                  : onStart(list, mine.saved)
              }
              className={primary}
            >
              ลองอีกครั้ง
            </button>
            <button type="button" onClick={onCancel} className={secondary}>
              เลือกขนาดหรือวิธีอื่น
            </button>
          </>
        ) : (
          <>
            {line && mine.how === 'zip' && openOutside}
            <button
              type="button"
              onClick={onDone}
              className={line ? secondary : primary}
            >
              เสร็จแล้ว
            </button>
          </>
        )}
      </div>
    </div>
  )

  return (
    <Sheet
      title={`ดาวน์โหลด ${title}`}
      onClose={onClose}
      footer={
        <div className="border-t border-likq-ink/10 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          {progress ||
            (line ? (
              <div className="flex flex-col gap-2">
                {openOutside}
                {size && (
                  <button
                    type="button"
                    onClick={() => onStart(list)}
                    className={`${btn} min-h-11 text-sm text-likq-ink hover:bg-likq-lavender-pale`}
                  >
                    ลองโหลดใน LINE
                  </button>
                )}
              </div>
            ) : !size ? (
              <button type="button" disabled className={`${secondary} disabled:cursor-not-allowed disabled:hover:bg-transparent`}>
                เลือกขนาดก่อนดาวน์โหลด
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                {busy && (
                  <p className="mb-1 text-sm leading-relaxed text-likq-ink">
                    กำลังโหลด {busy.title} อยู่ เริ่มอันนี้จะยกเลิกอันนั้น
                  </p>
                )}
                {photos && (
                  <button type="button" onClick={() => onPrepare(list)} className={primary}>
                    {batches > 1
                      ? `บันทึกลงแอปรูปภาพ · ${batches} ชุด`
                      : `บันทึก ${files.length.toLocaleString()} ${unit}ลงแอปรูปภาพ`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStart(list)}
                  className={photos ? secondary : primary}
                >
                  <MarkDownload className="h-5 w-5" />
                  {photos ? 'โหลดเป็น ZIP' : 'เริ่มดาวน์โหลด'} ·{' '}
                  {formatBytes(size === 'social' ? bytes.social : bytes.original)}
                </button>
              </div>
            ))}
        </div>
      }
    >
      <p className="text-sm tabular-nums">
        {[`${files.length.toLocaleString()} ${unit}`, from].filter(Boolean).join(' · ')}
      </p>
      {hasPreview && (
        <fieldset
          className="mt-4"
          disabled={!!mine && mine.status !== 'cancelled' && mine.status !== 'error'}
        >
          <legend className="text-sm font-bold text-likq-ink">เลือกขนาด</legend>
          <div className="mt-2 grid gap-2">
            <Option
              on={size === 'social'}
              onPick={() => setSize('social')}
              title="For Social"
              note={`ประมาณ ${formatBytes(bytes.social)} โหลดเร็ว ชัดพอสำหรับลง IG`}
            />
            <Option
              on={size === 'original'}
              onPick={() => setSize('original')}
              title="ต้นฉบับ"
              note={`${formatBytes(bytes.original)} ไฟล์เต็มจากกล้อง โหลดช้ากว่า`}
            />
          </div>
        </fieldset>
      )}
      {size && (
        <p className="mt-4 text-sm leading-relaxed">
          {photos
            ? batches > 1
              ? `บันทึกลงแอปรูปภาพทีละชุด ชุดละ ${PHOTOS_MAX} ${unit} แตะบันทึกทุกชุดจนครบ หรือโหลดเป็น ZIP`
              : 'บันทึกลงแอปรูปภาพได้ตรง ๆ หรือโหลดเป็น ZIP'
            : oneFile()
              ? 'ได้ ZIP ไฟล์เดียว (รูปทั้งหมดรวมในไฟล์เดียว) เลือกที่เก็บได้'
              : zips > 1
                ? `ได้ ZIP ${zips} ไฟล์ ไฟล์ละไม่เกิน 200 MB เบราว์เซอร์อาจถามก่อนเก็บแต่ละไฟล์`
                : 'ได้ ZIP ไฟล์เดียว (รูปทั้งหมดรวมในไฟล์เดียว)'}
          {!line && !photos && ` ${WHERE[platform()]}`}
        </p>
      )}
      {!phone && size === 'original' && zips > 3 && (
        <p className="mt-3 rounded-2xl bg-likq-lavender-pale px-4 py-3 text-sm leading-relaxed text-likq-ink">
          ต้นฉบับจะได้ ZIP {zips} ไฟล์ ถ้าอยากได้ไฟล์เดียว เปิดลิงก์นี้ใน Chrome หรือ Edge
        </p>
      )}
      {phone && size === 'original' && bytes.original > 2 * 1024 ** 3 && (
        <p className="mt-3 rounded-2xl bg-likq-lavender-pale px-4 py-3 text-sm leading-relaxed text-likq-ink">
          ต้นฉบับ {formatBytes(bytes.original)} เช็กพื้นที่ว่างในเครื่องก่อน
          และเปิดหน้านี้ค้างไว้จนโหลดเสร็จ
        </p>
      )}
      {line && !mine && (
        <p className="mt-3 rounded-2xl bg-likq-lavender-pale px-4 py-3 text-sm leading-relaxed text-likq-ink">
          แอป LINE มักบันทึกไฟล์ลงเครื่องไม่ได้ เปิดหน้านี้ใน Safari หรือ Chrome
          ก่อน ขนาดที่เลือกไว้จะตามไปด้วย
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
        className="flex max-w-full items-center gap-1 rounded-full bg-likq-obsidian py-1 pl-5 pr-1 text-sm text-white shadow-[0_10px_30px_-18px_rgba(16,6,159,0.9)] animate-fade-in motion-reduce:animate-none"
      >
        <button
          type="button"
          onClick={onOpen}
          className="min-h-11 truncate text-left tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {running
            ? `กำลังโหลด ${job.title} ${job.done.toLocaleString()}/${job.total.toLocaleString()}`
            : job.status === 'ready'
              ? `${job.title} ชุดที่ ${job.part} พร้อมบันทึก แตะเพื่อบันทึก`
              : job.status === 'done'
                ? job.how === 'photos'
                  ? `บันทึก ${job.title} ลงแอปรูปภาพแล้ว`
                  : inLine()
                    ? `ส่ง ZIP ${job.title} ให้ LINE แล้ว`
                    : `โหลด ${job.title} ครบ ${job.total.toLocaleString()} ${unit}แล้ว`
                : job.status === 'error'
                  ? `โหลด ${job.title} ไม่สำเร็จ แตะเพื่อลองอีกครั้ง`
                  : `ยกเลิกการโหลด ${job.title} แล้ว`}
        </button>
        <button
          type="button"
          onClick={running ? onCancel : onClear}
          className="min-h-11 shrink-0 rounded-full px-4 font-bold text-likq-beam6 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {running ? 'ยกเลิก' : 'ปิด'}
        </button>
      </div>
    </div>
  )
}
