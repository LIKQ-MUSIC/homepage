'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useSearchParams } from 'next/navigation'
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { HeaderLane, Notice, focusRing } from '../../setlist/_components/chrome'
import {
  MarkBin,
  MarkClose,
  MarkDownload,
  MarkPlay,
  MarkUpload
} from '../../setlist/_components/marks'
import { formatDate } from '../../setlist/_lib/format'
import { clean } from '../../setlist/_lib/zip'
import { driveApi, isNotFound, type DriveFile, type Folder } from '../_lib/api'
import { bandFromPath, filesFromDrop } from '../_lib/folders'
import {
  applyFilter,
  bandLabel,
  byStage,
  filterFromParam,
  filterParam,
  findBand,
  sections,
  summarize,
  type Filter,
  type Section
} from '../_lib/group'
import { inLine, platform, useSave, type Size } from '../_lib/save'
import { useUploads } from '../_lib/uploads'
import { BandFinder, BandSheet, DownloadSheet, SaveStatus } from './Finder'
import { Lightbox } from './Lightbox'
import {
  MarkBack,
  MarkChevron,
  MarkFile,
  MarkHistory,
  MarkLink,
  MarkMore,
  MarkMove,
  MarkSelect,
  MarkStar
} from './marks'
import { ActivityPanel, Sheet, TrashPanel } from './Panels'
import { UploadTray } from './UploadTray'

type Toast = { text: string; undo?: () => void }

const PRO_KEY = 'likq-drive-photographer'

// Capture times read as the venue's clock, wherever the phone is.
const clock = new Intl.DateTimeFormat('th-TH', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Bangkok'
})

const pill = `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors duration-300 ${focusRing}`

/** The one page every Drive link opens: the folder, sorted by band when it follows an event. */
export function DriveView({ token }: { token: string }) {
  const qc = useQueryClient()
  // The URL holds the view: a band link opens on that band, and back steps out of a photo or a band.
  const params = useSearchParams()
  const bandParam = params.get('band')
  const viewing = params.get('p')
  // No band in the URL: the band list only, which needs counts and covers, not 5,000 signed files.
  const view = bandParam ?? 'none'
  const every = useMemo(() => ['drive', token, 'view'], [token])
  const key = useMemo(() => [...every, view], [every, view])
  const query = useQuery({
    queryKey: key,
    queryFn: () => driveApi.folder(token, view),
    retry: (n, e) => !isNotFound(e) && n < 2,
    // Picks up other people's uploads; signed links live at least an hour.
    refetchInterval: 10 * 60_000,
    // Switching band keeps the header and band list on screen while that band's files arrive.
    placeholderData: prev => prev && { ...prev, files: [] }
  })
  const data = query.data
  const switching = query.isPlaceholderData

  const setFolder = useCallback(
    (fn: (d: Folder) => Folder) =>
      qc.setQueryData<Folder>(key, d => (d ? fn(d) : d)),
    [qc, key]
  )
  // Counts and covers on the band list come from the server: refresh every view once uploads settle.
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const uploads = useUploads(token, f => {
    setFolder(d =>
      d.files.some(x => x.id === f.id) ? d : { ...d, files: [...d.files, f] }
    )
    clearTimeout(settle.current)
    settle.current = setTimeout(
      () => qc.invalidateQueries({ queryKey: every }),
      5000
    )
  })

  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [panel, setPanel] = useState<'trash' | 'activity' | 'tools' | null>(
    null
  )
  const [moveOpen, setMoveOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [dragging, setDragging] = useState(false)
  const [bandSheet, setBandSheet] = useState(false)
  const [saveFor, setSaveFor] = useState<{
    title: string
    from?: string
    zip: string
    files: DriveFile[]
    size: Size | null
  } | null>(null)
  const save = useSave()
  // What the running download was started from, to reopen its sheet from the status pill.
  const saving = useRef<typeof saveFor>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  const canEdit = data?.access.role === 'edit'
  // The group link can edit: star, move and trash stay hidden until a photographer turns this on.
  const [pro, setPro] = useState(false)
  const [line, setLine] = useState(false)
  useEffect(() => {
    setPro(localStorage.getItem(PRO_KEY) === '1')
    setLine(inLine())
  }, [])
  const togglePro = () => {
    localStorage.setItem(PRO_KEY, pro ? '0' : '1')
    setPro(!pro)
  }
  const editing = canEdit && pro
  const files = useMemo(() => data?.files ?? [], [data?.files])
  const bands = useMemo(() => byStage(data?.bands ?? []), [data?.bands])
  const hasEvent = !!data?.event
  const summary = useMemo(
    () => data?.summary ?? summarize(data?.files ?? [], data?.bands ?? []),
    [data]
  )
  const stats = useMemo(
    () =>
      new Map(
        summary.bands.map(b => [b.id, { count: b.count, cover: b.cover_url }])
      ),
    [summary]
  )
  const missing =
    !!bandParam &&
    !['all', 'starred', 'unsorted'].includes(bandParam) &&
    bands.length > 0 &&
    !findBand(bands, bandParam)
  const home = (!bandParam && bands.length > 0) || missing
  const filter = filterFromParam(bandParam, bands)

  const pushed = useRef(false)
  const nav = useCallback((next: Record<string, string | null>, push: boolean) => {
    const q = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(next)) {
      if (v) q.set(k, v)
      else q.delete(k)
    }
    const url = `${window.location.pathname}${q.size ? `?${q}` : ''}`
    if (push) window.history.pushState(null, '', url)
    else window.history.replaceState(null, '', url)
  }, [])
  useEffect(() => {
    const pop = () => {
      pushed.current = false
      fromList.current = false
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  // Set when a band was opened from the list: "รายชื่อวง" then steps back instead of adding a page.
  const fromList = useRef(false)
  const go = (band: string | null) => {
    fromList.current = !!band && home
    nav({ band, p: null, save: null }, true)
    window.scrollTo({ top: 0 })
    moved.current = true
  }
  // The tapped button is gone after a band change; focus starts again at the new heading.
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    titleRef.current?.focus({ preventScroll: true })
  }, [bandParam])
  const setFilter = (f: Filter) => go(filterParam(f, bands) ?? 'all')
  const goHome = () => {
    if (!fromList.current) return go(null)
    fromList.current = false
    window.history.back()
    moved.current = true
  }

  // Back from a photo lands on that photo in the grid, even after swiping through 40 more.
  const [returnTo, setReturnTo] = useState<string | null>(null)
  const lastSeen = useRef<string | null>(null)
  useEffect(() => {
    if (viewing) lastSeen.current = viewing
    else if (lastSeen.current) {
      setReturnTo(lastSeen.current)
      lastSeen.current = null
    }
  }, [viewing])
  const openPhoto = useCallback(
    (id: string) => {
      pushed.current = true
      nav({ p: id }, true)
    },
    [nav]
  )
  const closePhoto = () => {
    if (pushed.current) {
      pushed.current = false
      window.history.back()
    } else nav({ p: null }, false)
  }
  const setViewing = (id: string | null) =>
    id ? nav({ p: id }, false) : closePhoto()

  const shown = applyFilter(files, filter)
  const unit = files.every(f => f.content_type.startsWith('image/'))
    ? 'รูป'
    : 'ไฟล์'
  const current =
    typeof filter === 'object' ? bands.find(b => b.id === filter.band) : null
  const filterTitle =
    filter === 'starred'
      ? 'ติดดาว'
      : filter === 'unsorted'
        ? 'ไม่ตรงวง'
        : filter === 'all'
          ? hasEvent
            ? 'รูปทุกวง'
            : data?.folder.name ?? ''
          : (current?.name ?? '')
  const groups = hasEvent && filter === 'all' ? sections(shown, bands) : null
  // The order the lightbox steps through: exactly what is on screen.
  const ordered = groups ? groups.flatMap(g => g.files) : shown

  // Opened from LINE's "เปิดใน Safari": the sheet comes back with the size already picked.
  const resumed = useRef(false)
  useEffect(() => {
    const size = params.get('save')
    if (resumed.current || home || switching || !shown.length) return
    if (size !== 'social' && size !== 'original') return
    resumed.current = true
    nav({ save: null }, false)
    askSave(filterTitle, shown, size)
    // Runs once, when the band's files first arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, switching, shown.length])

  // The sticky bar's download only shows once the big one in the header has scrolled away.
  const heroRef = useRef<HTMLDivElement>(null)
  const [heroOut, setHeroOut] = useState(false)
  useEffect(() => {
    const el = heroRef.current
    if (!el) return setHeroOut(false)
    const io = new IntersectionObserver(([e]) => setHeroOut(!e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [home, bandParam, !!data])

  // Tabs and history entries name the band being looked at.
  useEffect(() => {
    if (!data) return
    const where = home ? (data.event?.name ?? data.folder.name) : filterTitle
    document.title = `${where} · รูปงาน | LiKQ MUSIC`
  }, [data, home, filterTitle])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 4000)
    return () => clearTimeout(t)
  }, [toast])

  // Drop files anywhere on the page.
  useEffect(() => {
    if (!canEdit) return
    let depth = 0
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => hasFiles(e) && (depth++, setDragging(true))
    const leave = (e: DragEvent) =>
      hasFiles(e) && --depth <= 0 && ((depth = 0), setDragging(false))
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault()
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      if (!e.dataTransfer) return
      // A folder named after a band sorts its photos there, whatever the camera clock says.
      filesFromDrop(e.dataTransfer).then(list => {
        const paths = new Map(list.map(x => [x.file, x.path]))
        uploads.add(
          list.map(x => x.file),
          f => bandFromPath(paths.get(f) ?? '', bands)
        )
      }, () => setToast({ text: 'อ่านโฟลเดอร์ไม่สำเร็จ ลองอีกครั้ง' }))
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [canEdit, uploads, bands])

  const trashKey = ['drive', token, 'trash']
  // Every view caches its own files, and each carries the folder's counts.
  const refresh = () => qc.invalidateQueries({ queryKey: every })
  const fail = (what: string) => () => {
    setToast({ text: `${what}ไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง` })
    refresh()
  }

  const star = (ids: string[], starred: boolean, quiet = false) => {
    setFolder(d => ({
      ...d,
      files: d.files.map(f => (ids.includes(f.id) ? { ...f, starred } : f))
    }))
    driveApi
      .update(token, { ids, starred })
      .then(refresh, fail(starred ? 'ติดดาว' : 'เอาดาวออก'))
    // Everyone with the link sees stars: say it happened, and offer the way back.
    if (!quiet)
      setToast({
        text: `${starred ? 'ติดดาว' : 'เอาดาวออก'} ${ids.length.toLocaleString()} ${unit}แล้ว`,
        undo: () => star(ids, !starred, true)
      })
  }

  const move = (ids: string[], band_id: string | null) => {
    setFolder(d => ({
      ...d,
      files: d.files.map(f => (ids.includes(f.id) ? { ...f, band_id } : f))
    }))
    driveApi.update(token, { ids, band_id }).then(refresh, fail('ย้ายวง'))
    const b = bands.find(x => x.id === band_id)
    setToast({
      text: `ย้าย ${ids.length} ไฟล์ไป${b ? ` ${b.name}` : 'ที่ไม่ตรงวง'}`
    })
  }

  const restore = (ids: string[]) =>
    driveApi
      .restore(token, ids)
      .then(() => {
        refresh()
        qc.invalidateQueries({ queryKey: trashKey })
        setToast({ text: `กู้คืน ${ids.length} ไฟล์แล้ว` })
      })
      .catch(fail('กู้คืน'))

  const remove = (ids: string[]) => {
    setFolder(d => ({
      ...d,
      files: d.files.filter(f => !ids.includes(f.id)),
      trash_count: d.trash_count + ids.length
    }))
    driveApi
      .remove(token, ids)
      .then(() => {
        refresh()
        qc.invalidateQueries({ queryKey: trashKey })
        setToast({
          text: `ย้าย ${ids.length} ไฟล์ไปถังขยะ`,
          undo: () => restore(ids)
        })
      })
      .catch(fail('ย้ายไปถังขยะ'))
  }

  const toggle = useCallback(
    (id: string) =>
      setSelected(s => {
        const next = new Set(s)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
    []
  )
  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
    setMoveOpen(false)
  }

  function askSave(
    title: string,
    list: DriveFile[],
    size: Size | null = null,
    from?: string
  ) {
    setSaveFor({
      title,
      from,
      zip: clean(`${data?.folder.name ?? 'Drive'} ${from ? `${from} ` : ''}${title}`),
      files: list,
      size
    })
  }

  const copyLink = () => {
    // An edit or owner link never leaves through this button.
    if (canEdit && !data?.view_token) {
      setToast({ text: 'แชร์ไม่ได้ ลิงก์กลุ่มของโฟลเดอร์นี้ปิดอยู่' })
      return
    }
    const u = new URL(window.location.href)
    if (data?.view_token) u.pathname = `/drive/${data.view_token}`
    u.search = ''
    const b = home ? null : filterParam(filter, bands)
    if (b) u.searchParams.set('band', b)
    // Opened from LINE, the link goes to Safari or Chrome, where downloads work.
    u.searchParams.set('openExternalBrowser', '1')
    navigator.clipboard.writeText(u.toString()).then(
      () => setToast({ text: 'คัดลอกลิงก์แล้ว คนที่ได้ลิงก์ดูและโหลดได้ แต่แก้ไม่ได้' }),
      () => setToast({ text: 'คัดลอกไม่ได้ กดค้างที่แถบที่อยู่ด้านบนแทน' })
    )
  }

  if (query.isError && !data) {
    return isNotFound(query.error) ? (
      <Notice
        title="ลิงก์นี้ใช้ไม่ได้แล้ว"
        hint="ลิงก์อาจถูกปิดหรือถอนสิทธิ์ไปแล้ว ขอลิงก์ใหม่จากคนที่แชร์ให้คุณ"
      />
    ) : (
      <Notice
        title="เปิดโฟลเดอร์ไม่สำเร็จ"
        action={
          <button
            type="button"
            onClick={() => query.refetch()}
            className={`${pill} bg-likq-ink text-white`}
          >
            ลองอีกครั้ง
          </button>
        }
      />
    )
  }

  const viewIndex = viewing ? ordered.findIndex(f => f.id === viewing) : -1
  const selectedIds = [...selected].filter(id => files.some(f => f.id === id))
  const finder = {
    bands,
    stats,
    starred: summary.starred,
    unsorted: hasEvent ? summary.unsorted : 0,
    current: home ? null : filter,
    unit,
    onPick: setFilter
  }
  const ghost = `${pill} text-white ring-1 ring-inset ring-white/45 hover:bg-white/10 focus-visible:outline-white`
  const touch =
    typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches
  // From the folder counts, so the buttons are in place before this view's files arrive.
  const viewCount =
    filter === 'all'
      ? summary.count
      : filter === 'starred'
        ? summary.starred
        : filter === 'unsorted'
          ? summary.unsorted
          : (stats.get(filter.band)?.count ?? 0)
  const canSaveShown = !home && viewCount > 0 && !(filter === 'all' && touch)
  const saveShown = () => !switching && askSave(filterTitle, shown)
  const openLine = () => {
    const u = new URL(window.location.href)
    u.searchParams.set('openExternalBrowser', '1')
    return u.toString()
  }

  return (
    <div
      className={`${selecting ? 'pb-40' : 'pb-24'} motion-reduce:[&_*]:!transition-none`}
    >
      {line && (
        // LINE's own browser rarely saves files: say so before anyone taps download.
        <div className="bg-likq-lavender-pale px-4 py-2.5 text-sm text-likq-ink">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span>ดาวน์โหลดรูปได้เมื่อเปิดใน Safari หรือ Chrome</span>
            <a
              href={openLine()}
              className={`inline-flex min-h-11 items-center rounded-full px-3 font-bold underline underline-offset-4 ${focusRing}`}
            >
              เปิดใน Safari หรือ Chrome
            </a>
          </div>
        </div>
      )}
      <HeaderLane wide>
        {data ? (
          <>
            <div className="flex items-start gap-3">
              <p className="min-w-0 flex-1 pt-1 text-sm text-white/85">
                {data.event &&
                  [
                    // The list's heading is the event itself: the date is all this line adds.
                    !home && data.event.name,
                    data.event.event_date &&
                      formatDate(data.event.event_date, 'th')
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              </p>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setPanel('tools')}
                  aria-label={`เครื่องมือช่างภาพ${pro ? ' (โหมดช่างภาพเปิดอยู่)' : ''}`}
                  className={`${pill} -mr-2 -mt-1 shrink-0 px-3 text-white/90 hover:bg-white/10 focus-visible:outline-white ${pro ? 'bg-white/15' : ''}`}
                >
                  <MarkMore className="h-5 w-5" />
                  {pro && <span>ช่างภาพ</span>}
                </button>
              )}
            </div>
            {home ? (
              <>
                <h1
                  ref={titleRef}
                  tabIndex={-1}
                  className="mt-2 break-words font-nunito text-3xl font-light leading-[1.14] tracking-[-0.01em] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:text-4xl [text-wrap:balance]"
                >
                  {data.event?.name ?? data.folder.name}
                </h1>
                <p className="mt-2 text-sm tabular-nums text-white/90">
                  {[
                    `${summary.count.toLocaleString()} ${unit}`,
                    `${summary.bands.filter(b => b.count > 0).length} วง`,
                    data.access.actor.includes('@') &&
                      `เข้าในชื่อ ${data.access.actor}`
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <button
                  type="button"
                  onClick={copyLink}
                  className={`${ghost} mt-4`}
                >
                  <MarkLink className="h-4 w-4" />
                  แชร์ให้ดูและโหลด
                </button>
              </>
            ) : (
              <>
                {bands.length > 0 && (
                  <button
                    type="button"
                    onClick={goHome}
                    className={`${pill} -ml-3 mt-1 px-3 text-white/90 hover:bg-white/10 focus-visible:outline-white`}
                  >
                    <MarkBack className="h-4 w-4" />
                    รายชื่อวง
                  </button>
                )}
                <h1
                  ref={titleRef}
                  tabIndex={-1}
                  className="mt-1 break-words font-nunito text-4xl font-light leading-[1.1] tracking-[-0.01em] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:text-5xl [text-wrap:balance]"
                >
                  {filterTitle}
                </h1>
                <p className="mt-2 text-sm tabular-nums text-white/90">
                  {[
                    current?.stage_time &&
                      `ขึ้นเล่น ${current.stage_time.slice(0, 5)}`,
                    `${viewCount.toLocaleString()} ${unit}`
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {canSaveShown && (
                  <div
                    ref={heroRef}
                    className="mt-5 flex flex-wrap items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={saveShown}
                      aria-disabled={switching}
                      className={`${pill} min-h-12 bg-white px-6 text-base tabular-nums text-likq-ink hover:-translate-y-0.5 focus-visible:outline-white ${switching ? 'cursor-progress opacity-80' : ''}`}
                    >
                      <MarkDownload className="h-5 w-5" />
                      {current
                        ? 'ดาวน์โหลดรูปวงนี้'
                        : filter === 'all'
                          ? 'ดาวน์โหลดทุกวง'
                          : 'ดาวน์โหลดกลุ่มนี้'}
                      {` · ${viewCount.toLocaleString()} ${unit}`}
                    </button>
                    {current && (
                      <button type="button" onClick={copyLink} className={ghost}>
                        <MarkLink className="h-4 w-4" />
                        แชร์วงนี้
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
            {canEdit && (
              <>
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={e => {
                    if (e.target.files) uploads.add(e.target.files)
                    e.target.value = ''
                  }}
                />
                <input
                  ref={folderRef}
                  type="file"
                  hidden
                  {...{ webkitdirectory: '' }}
                  onChange={e => {
                    if (e.target.files)
                      uploads.add(
                        Array.from(e.target.files).filter(
                          f => !f.name.startsWith('.')
                        ),
                        f => bandFromPath(f.webkitRelativePath, bands)
                      )
                    e.target.value = ''
                  }}
                />
              </>
            )}
          </>
        ) : (
          // As tall as the header it stands in for, so nothing below jumps when the data lands.
          <div
            key="loading"
            className={`mt-3 animate-pulse rounded-2xl bg-white/10 motion-reduce:animate-none ${bandParam ? 'h-[20.25rem] sm:h-56' : 'h-44'}`}
          />
        )}
      </HeaderLane>

      {data && !home && (
        <div className="sticky top-0 z-20 bg-likq-paper/95 shadow-[0_10px_30px_-24px_rgba(16,6,159,0.9)] backdrop-blur supports-[backdrop-filter]:bg-likq-paper/85">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-3 py-2 md:px-8">
            {bands.length > 0 ? (
              <button
                type="button"
                onClick={() => setBandSheet(true)}
                aria-haspopup="dialog"
                className={`inline-flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-likq-ink ring-1 ring-inset ring-likq-ink/15 transition-colors duration-300 hover:bg-likq-lavender-pale ${focusRing}`}
              >
                <span className="truncate">{filterTitle}</span>
                <MarkChevron className="h-4 w-4 shrink-0" />
              </button>
            ) : (
              <span className="truncate px-2 text-sm font-bold text-likq-ink">
                {`${summary.count.toLocaleString()} ${unit}`}
              </span>
            )}
            <span className="flex-1" />
            <div className="flex shrink-0 items-center gap-1">
              {viewCount > 0 && (
                <button
                  type="button"
                  aria-pressed={selecting}
                  disabled={switching}
                  onClick={() =>
                    selecting ? stopSelecting() : setSelecting(true)
                  }
                  className={`${pill} px-3 ${selecting ? 'bg-likq-ink text-white' : 'text-likq-ink hover:bg-likq-lavender-pale'}`}
                >
                  {selecting ? (
                    <MarkClose className="h-4 w-4" />
                  ) : (
                    <MarkSelect className="h-4 w-4" />
                  )}
                  {selecting ? 'เลิกเลือก' : 'เลือกรูป'}
                </button>
              )}
              {canSaveShown && heroOut && !selecting && (
                <button
                  type="button"
                  onClick={saveShown}
                  aria-disabled={switching}
                  aria-label={`ดาวน์โหลด ${filterTitle} ${viewCount.toLocaleString()} ${unit}`}
                  className={`${pill} bg-likq-ink px-3.5 text-white hover:bg-likq-navy-deep animate-fade-in`}
                >
                  <MarkDownload className="h-4 w-4" />
                  ดาวน์โหลด
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl px-3 pt-4 md:px-8 md:pt-6">
        {!data ? (
          <Skeleton />
        ) : home ? (
          <>
            {missing && (
              <p
                role="status"
                className="mx-1 mb-5 rounded-2xl bg-likq-lavender-pale px-4 py-3 text-sm leading-relaxed text-likq-ink"
              >
                ไม่เจอวงที่ชื่อ “{bandParam}” ในงานนี้ เลือกวงจากรายชื่อด้านล่างได้เลย
              </p>
            )}
            <section aria-labelledby="find-band" className="px-1 pb-8 pt-2">
              <h2
                id="find-band"
                className="text-xl font-bold leading-snug text-likq-ink"
              >
                หารูปวงของคุณ
              </h2>
              <p className="mb-4 mt-1 text-sm leading-relaxed">
                แตะชื่อวงเพื่อดูและดาวน์โหลดเฉพาะรูปของวงนั้น
              </p>
              <BandFinder {...finder} />
              <p className="mt-4 max-w-prose text-sm leading-relaxed">
                รูปจัดเข้าวงตามเวลาที่ถ่ายเทียบกับเวลาขึ้นเล่นจริง
                {summary.unsorted > 0 && ' ถ้าไม่เจอรูปของคุณ ลองดูใน ไม่ตรงวง'}
              </p>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`${pill} -ml-3 mt-4 px-3 text-likq-navy hover:bg-likq-lavender-pale`}
              >
                ดูรูปทุกวงต่อกัน · {summary.count.toLocaleString()} {unit}
              </button>
            </section>
          </>
        ) : switching ? (
          <Skeleton />
        ) : summary.count === 0 ? (
          <Empty canEdit={canEdit} onPick={() => inputRef.current?.click()} />
        ) : shown.length === 0 ? (
          <div className="py-16 text-center">
            <p>ยังไม่มี{unit}ในกลุ่มนี้</p>
            {current && summary.unsorted > 0 && (
              <button
                type="button"
                onClick={() => setFilter('unsorted')}
                className={`${pill} mt-4 text-likq-ink ring-1 ring-inset ring-likq-ink/20 hover:bg-likq-lavender-pale`}
              >
                ดูใน ไม่ตรงวง
              </button>
            )}
          </div>
        ) : (
          <VirtualTiles
            groups={groups ?? [{ key: 'all', band: null, files: shown }]}
            focusId={returnTo}
            head={
              groups &&
              (g => (
                <div className="mb-3 flex items-end justify-between gap-3 px-1">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold leading-snug text-likq-ink">
                      {g.band ? (
                        <button
                          type="button"
                          onClick={() => setFilter({ band: g.band!.id })}
                          className={`inline-flex min-h-11 items-center rounded-md text-left underline-offset-4 hover:underline ${focusRing}`}
                        >
                          {g.band.name}
                        </button>
                      ) : (
                        'ไม่ตรงวง'
                      )}
                    </h2>
                    <p className="text-sm tabular-nums">
                      {[
                        g.band?.stage_time?.slice(0, 5),
                        `${g.files.length.toLocaleString()} ${unit}`
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      {!g.band &&
                        ' · เวลาถ่ายไม่ตรงช่วงเล่นของวงไหน หรือไฟล์ไม่มีเวลาถ่าย'}
                    </p>
                  </div>
                  <span className="flex shrink-0 gap-1">
                    {selecting && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelected(
                            s => new Set([...s, ...g.files.map(f => f.id)])
                          )
                        }
                        className={`${pill} px-3 text-likq-navy hover:bg-likq-lavender-pale`}
                      >
                        เลือกทั้งกลุ่ม
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`ดาวน์โหลด ${g.band ? g.band.name : 'ไม่ตรงวง'}`}
                      onClick={() =>
                        askSave(g.band ? g.band.name : 'ไม่ตรงวง', g.files)
                      }
                      className={`${pill} px-3 text-likq-navy hover:bg-likq-lavender-pale`}
                    >
                      <MarkDownload className="h-4 w-4" />
                      ดาวน์โหลด
                    </button>
                  </span>
                </div>
              ))
            }
            selecting={selecting}
            selected={selected}
            canEdit={editing}
            onToggle={toggle}
            onOpen={openPhoto}
            onStar={star}
          />
        )}
      </main>

      {selecting && (
        <SelectionBar
          count={selectedIds.length}
          unit={unit}
          canEdit={editing}
          allPicked={selectedIds.length >= shown.length}
          onPickAll={() => setSelected(new Set(shown.map(f => f.id)))}
          hasEvent={hasEvent}
          moveOpen={moveOpen}
          setMoveOpen={setMoveOpen}
          bands={bands}
          onStar={() =>
            star(
              selectedIds,
              !selectedIds.every(id => files.find(f => f.id === id)?.starred)
            )
          }
          allStarred={
            selectedIds.length > 0 &&
            selectedIds.every(id => files.find(f => f.id === id)?.starred)
          }
          onMove={b => {
            move(selectedIds, b)
            stopSelecting()
          }}
          onDownload={() =>
            askSave(
              `${unit}ที่เลือก`,
              files.filter(f => selected.has(f.id)),
              null,
              filterTitle
            )
          }
          onDelete={() => {
            remove(selectedIds)
            stopSelecting()
          }}
          onClose={stopSelecting}
        />
      )}

      {canEdit && <UploadTray uploads={uploads} raised={selecting} />}

      {viewIndex >= 0 && data && (
        <Lightbox
          files={ordered}
          index={viewIndex}
          bands={bands}
          canEdit={editing}
          canDelete={editing}
          picked={!!viewing && selected.has(viewing)}
          onPick={id => {
            setSelecting(true)
            toggle(id)
          }}
          onIndex={i => setViewing(ordered[i]?.id ?? null)}
          onClose={closePhoto}
          onStar={star}
          onDelete={id => {
            const next = ordered[viewIndex + 1] ?? ordered[viewIndex - 1]
            remove([id])
            setViewing(next && next.id !== id ? next.id : null)
          }}
        />
      )}

      {bandSheet && (
        <BandSheet {...finder} onClose={() => setBandSheet(false)} />
      )}

      {saveFor && (
        <DownloadSheet
          title={saveFor.title}
          from={saveFor.from}
          files={saveFor.files}
          unit={unit}
          job={save.job}
          size={saveFor.size}
          onSize={size => setSaveFor(s => s && { ...s, size })}
          onStart={(list, from) => {
            saving.current = saveFor
            save.start(saveFor.title, saveFor.zip, list, from)
          }}
          onPrepare={(list, batch) => {
            saving.current = saveFor
            save.prepare(saveFor.title, list, batch)
          }}
          onShare={save.share}
          onCancel={save.cancel}
          onDone={() => {
            save.clear()
            setSaveFor(null)
          }}
          onClose={() => {
            // A finished download needs no pill afterwards.
            if (save.job?.status === 'done' && save.job.title === saveFor.title)
              save.clear()
            setSaveFor(null)
          }}
        />
      )}

      {save.job && !saveFor && (
        <SaveStatus
          job={save.job}
          unit={unit}
          raised={selecting}
          onOpen={() => setSaveFor(saving.current)}
          onCancel={save.cancel}
          onClear={save.clear}
        />
      )}

      {panel === 'tools' && data && (
        <Sheet title="เครื่องมือช่างภาพ" onClose={() => setPanel(null)}>
          <p className="text-sm leading-relaxed">
            สำหรับคนถ่ายรูปและผู้จัดงาน คนในวงดูและดาวน์โหลดได้โดยไม่ต้องใช้เมนูนี้
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={pro}
            onClick={togglePro}
            className={`mt-4 flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors duration-300 ${focusRing} ${pro ? 'bg-likq-lavender-pale ring-2 ring-inset ring-likq-ink' : 'ring-1 ring-inset ring-likq-ink/15 hover:bg-likq-lavender-pale'}`}
          >
            <span className="flex-1">
              <span className="block font-bold text-likq-ink">โหมดช่างภาพ</span>
              <span className="mt-0.5 block text-sm leading-relaxed">
                เปิดปุ่มติดดาว ย้ายวง และลบรูป เฉพาะในเครื่องนี้
              </span>
            </span>
            <span
              aria-hidden
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-300 ${pro ? 'bg-likq-ink' : 'bg-likq-obsidian/30'}`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-[left] duration-300 ${pro ? 'left-6' : 'left-1'}`}
              />
            </span>
          </button>
          <ul className="mt-2 grid gap-2">
            {[
              {
                label: 'อัปโหลดไฟล์',
                icon: <MarkUpload className="h-5 w-5" />,
                run: () => inputRef.current?.click()
              },
              // iPhone and iPad cannot pick a folder.
              ...(platform() === 'iphone'
                ? []
                : [
                    {
                      label: 'อัปโหลดโฟลเดอร์ (ตั้งชื่อโฟลเดอร์ตามวง)',
                      icon: <MarkUpload className="h-5 w-5" />,
                      run: () => folderRef.current?.click()
                    }
                  ]),
              {
                label: `ถังขยะ${data.trash_count ? ` · ${data.trash_count.toLocaleString()} ไฟล์` : ''}`,
                icon: <MarkBin className="h-5 w-5" />,
                run: () => setPanel('trash')
              },
              {
                label: 'ประวัติการแก้ไข',
                icon: <MarkHistory className="h-5 w-5" />,
                run: () => setPanel('activity')
              }
            ].map(x => (
              <li key={x.label}>
                <button
                  type="button"
                  onClick={() => {
                    x.run()
                    if (!x.label.startsWith('ถังขยะ') && !x.label.startsWith('ประวัติ'))
                      setPanel(null)
                  }}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-left font-bold text-likq-ink ring-1 ring-inset ring-likq-ink/15 transition-colors duration-300 hover:bg-likq-lavender-pale ${focusRing}`}
                >
                  {x.icon}
                  {x.label}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {panel === 'trash' && data && (
        <TrashPanel
          token={token}
          days={data.trash_days}
          onRestore={restore}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'activity' && (
        <ActivityPanel token={token} onClose={() => setPanel(null)} />
      )}

      {dragging && (
        <div
          className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-likq-ink/70 p-6 animate-fade-in"
          aria-hidden
        >
          <div className="rounded-[2rem] bg-white px-10 py-8 text-center shadow-[0_40px_90px_-30px_rgba(16,6,159,0.6)]">
            <MarkUpload className="mx-auto h-8 w-8 text-likq-ink" />
            <p className="mt-3 text-lg font-bold text-likq-ink">
              วางไฟล์เพื่ออัปโหลด
            </p>
          </div>
        </div>
      )}

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {toast && (
          <div
            className={`pointer-events-auto flex items-center gap-3 rounded-full bg-likq-obsidian py-2 pl-5 pr-2 text-sm text-white shadow-[0_10px_30px_-18px_rgba(16,6,159,0.9)] animate-fade-in motion-reduce:animate-none ${selecting ? 'mb-24' : ''}`}
          >
            <span>{toast.text}</span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.()
                  setToast(null)
                }}
                className="min-h-11 rounded-full px-3 font-bold text-likq-beam6 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                เลิกทำ
              </button>
            ) : (
              <span className="w-3" />
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Skeleton() {
  return (
    <Grid>
      {Array.from({ length: 12 }, (_, i) => (
        <li
          key={i}
          className="aspect-square animate-pulse rounded-[10px] bg-likq-lavender-pale motion-reduce:animate-none"
        />
      ))}
    </Grid>
  )
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-1.5 lg:grid-cols-6">
      {children}
    </ul>
  )
}

type Row = { key: string; head?: Section; files?: DriveFile[] }

/**
 * The grid with only the rows near the viewport in the page: a folder of
 * thousands of photos would otherwise build every tile up front and freeze a phone.
 */
function VirtualTiles({
  groups,
  focusId,
  head,
  selecting,
  selected,
  canEdit,
  onToggle,
  onOpen,
  onStar
}: {
  groups: Section[]
  /** Scrolled into view when it changes: the photo the lightbox closed on. */
  focusId: string | null
  head: ((g: Section) => React.ReactNode) | null
  selecting: boolean
  selected: Set<string>
  canEdit: boolean
  onToggle: (id: string) => void
  onOpen: (id: string) => void
  onStar: (ids: string[], starred: boolean) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, cols: 3, gap: 4, top: 0 })

  // Columns and gaps follow Grid: 3 and 4px, 4 and 6px from sm, 6 from lg.
  const read = useCallback(() => {
    const el = ref.current
    if (!el) return
    const w = window.innerWidth
    const next = {
      width: el.clientWidth,
      cols: w >= 1024 ? 6 : w >= 640 ? 4 : 3,
      gap: w >= 640 ? 6 : 4,
      top: el.getBoundingClientRect().top + window.scrollY
    }
    setBox(b =>
      b.width === next.width && b.cols === next.cols && b.top === next.top
        ? b
        : next
    )
  }, [])
  // The header above can change height on any render; reading it is one rect.
  useLayoutEffect(read)
  useEffect(() => {
    const ro = new ResizeObserver(read)
    if (ref.current) ro.observe(ref.current)
    // Content above the grid (the band search) changes its offset without resizing it.
    ro.observe(document.body)
    return () => ro.disconnect()
  }, [read])

  const rows = useMemo(() => {
    const out: Row[] = []
    for (const g of groups) {
      if (head) out.push({ key: `h:${g.key}`, head: g })
      for (let i = 0; i < g.files.length; i += box.cols)
        out.push({ key: `${g.key}:${i}`, files: g.files.slice(i, i + box.cols) })
    }
    return out
  }, [groups, head, box.cols])

  const tile = (box.width - box.gap * (box.cols - 1)) / box.cols
  const v = useWindowVirtualizer({
    count: box.width ? rows.length : 0,
    estimateSize: i => (rows[i]?.head ? 92 : tile + box.gap),
    getItemKey: i => rows[i]?.key ?? i,
    overscan: 4,
    scrollMargin: box.top
  })
  useEffect(() => v.measure(), [v, box.width, box.cols])
  useEffect(() => {
    if (!focusId) return
    const i = rows.findIndex(r => r.files?.some(f => f.id === focusId))
    if (i < 0) return
    v.scrollToIndex(i, { align: 'center' })
    // Keyboard focus follows: the next Tab starts from the photo you came back to.
    const t = setTimeout(
      () =>
        document
          .querySelector<HTMLElement>(`[data-id="${focusId}"]`)
          ?.focus({ preventScroll: true }),
      150
    )
    return () => clearTimeout(t)
    // Only when the photo changes, not on every resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId])

  return (
    <div ref={ref} className="relative" style={{ height: v.getTotalSize() }}>
      {v.getVirtualItems().map(item => {
        const row = rows[item.index]
        if (!row) return null
        return (
          <div
            key={item.key}
            data-index={item.index}
            ref={v.measureElement}
            className="absolute inset-x-0 top-0 flow-root"
            style={{ transform: `translateY(${item.start - box.top}px)` }}
          >
            {row.head ? (
              <div className={item.index ? 'pt-8' : ''}>{head?.(row.head)}</div>
            ) : (
              <ul
                className="grid gap-1 pb-1 sm:gap-1.5 sm:pb-1.5"
                style={{
                  gridTemplateColumns: `repeat(${box.cols}, minmax(0, 1fr))`
                }}
              >
                {row.files?.map(f => (
                  <Tile
                    key={f.id}
                    f={f}
                    selecting={selecting}
                    checked={selected.has(f.id)}
                    canEdit={canEdit}
                    // The first screen of photos goes ahead of the rest.
                    first={item.index < 3}
                    onToggle={onToggle}
                    onOpen={onOpen}
                    onStar={onStar}
                  />
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

const Tile = React.memo(function Tile({
  f,
  selecting,
  checked,
  canEdit,
  first,
  onToggle,
  onOpen,
  onStar
}: {
  f: DriveFile
  selecting: boolean
  checked: boolean
  canEdit: boolean
  first: boolean
  // The page's own handlers, not per-tile closures, so a scroll re-renders no tile.
  onToggle: (id: string) => void
  onOpen: (id: string) => void
  onStar: (ids: string[], starred: boolean) => void
}) {
  const [broken, setBroken] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const video = f.content_type.startsWith('video/')
  const img = !broken && f.thumb_url
  return (
    <li className="group relative aspect-square">
      <button
        type="button"
        data-id={f.id}
        onClick={() => (selecting ? onToggle(f.id) : onOpen(f.id))}
        aria-pressed={selecting ? checked : undefined}
        aria-label={[
          f.taken_at && `ถ่าย ${clock.format(new Date(f.taken_at))}`,
          f.name,
          f.starred && 'ติดดาว'
        ]
          .filter(Boolean)
          .join(' ')}
        className={`block h-full w-full overflow-hidden rounded-[10px] bg-likq-lavender-pale transition-[transform,box-shadow] duration-300 [transition-timing-function:cubic-bezier(0.16,1,0.3,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-likq-ink ${
          checked
            ? 'scale-[0.92] ring-2 ring-likq-ink ring-offset-2 ring-offset-likq-paper'
            : ''
        } ${img && !loaded ? 'animate-pulse motion-reduce:animate-none' : ''}`}
      >
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, already sized in the browser at upload
          <img
            src={f.thumb_url!}
            alt=""
            loading={first ? 'eager' : 'lazy'}
            fetchPriority={first ? 'high' : 'auto'}
            decoding="async"
            // Scrolling back remounts the tile: a cached picture shows at once, no second fade.
            ref={el => {
              if (el?.complete && el.naturalWidth) setLoaded(true)
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setBroken(true)}
            className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        ) : (
          <span className="flex h-full w-full flex-col items-center justify-center gap-2 p-2 text-likq-ink">
            {video ? (
              <MarkPlay className="h-7 w-7" />
            ) : (
              <MarkFile className="h-7 w-7" />
            )}
            <span className="line-clamp-2 break-all text-center text-xs leading-snug text-likq-obsidian">
              {f.name}
            </span>
          </span>
        )}
        {video && img && (
          <span className="absolute bottom-1.5 left-1.5 grid h-7 w-7 place-items-center rounded-full bg-likq-ink/75 text-white">
            <MarkPlay className="h-3.5 w-3.5" />
          </span>
        )}
      </button>
      {selecting && (
        <span
          className={`pointer-events-none absolute left-1.5 top-1.5 ${checked ? 'text-likq-ink' : 'text-white drop-shadow-[0_1px_2px_rgba(16,6,159,0.8)]'}`}
        >
          <MarkSelect className="h-6 w-6" checked={checked} />
        </span>
      )}
      {!selecting && canEdit && (
        <button
          type="button"
          onClick={() => onStar([f.id], !f.starred)}
          aria-label={f.starred ? 'เอาดาวออก' : 'ติดดาว'}
          aria-pressed={f.starred}
          className={`absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-full transition-opacity duration-300 ${focusRing} ${
            f.starred
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100'
          }`}
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-likq-ink/75 text-white">
            <MarkStar filled={f.starred} className="h-4 w-4" />
          </span>
        </button>
      )}
      {!selecting && !canEdit && f.starred && (
        // A mark only: starring is the photographer's call.
        <span className="pointer-events-none absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-likq-ink/75 text-white">
          <MarkStar filled className="h-4 w-4" />
        </span>
      )}
    </li>
  )
})

function Empty({ canEdit, onPick }: { canEdit: boolean; onPick: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-xl font-bold text-likq-ink">ยังไม่มีไฟล์</p>
      {canEdit ? (
        <>
          <p className="mt-2 leading-relaxed">
            ลากไฟล์หรือโฟลเดอร์มาวางที่หน้านี้ หรือกดอัปโหลด
            โฟลเดอร์ที่ตั้งชื่อตามวงจะถูกจัดเข้าวงนั้น
            ไฟล์อื่นจัดเข้าวงตามเวลาที่ถ่ายให้เอง
          </p>
          <button
            type="button"
            onClick={onPick}
            className={`${pill} mt-6 bg-likq-ink px-6 text-white hover:bg-likq-navy-deep`}
          >
            <MarkUpload className="h-4 w-4" />
            อัปโหลดไฟล์
          </button>
        </>
      ) : (
        <p className="mt-2">เมื่อมีคนอัปโหลด ไฟล์จะขึ้นที่นี่</p>
      )}
    </div>
  )
}

function SelectionBar({
  count,
  unit,
  canEdit,
  hasEvent,
  moveOpen,
  setMoveOpen,
  bands,
  allStarred,
  allPicked,
  onPickAll,
  onStar,
  onMove,
  onDownload,
  onDelete,
  onClose
}: {
  count: number
  unit: string
  canEdit: boolean
  hasEvent: boolean
  moveOpen: boolean
  setMoveOpen: (v: boolean) => void
  bands: Folder['bands']
  allStarred: boolean
  allPicked: boolean
  onPickAll: () => void
  onStar: () => void
  onMove: (bandId: string | null) => void
  onDownload: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const none = count === 0
  const act = `inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold text-white transition-colors duration-300 hover:bg-white/10 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white`
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {moveOpen && (
        <div
          className="mx-auto mb-2 max-h-[50dvh] w-full max-w-md overflow-y-auto rounded-[1.75rem] bg-white p-2 shadow-[0_40px_90px_-30px_rgba(16,6,159,0.6)] animate-scale-in"
          role="menu"
          aria-label="ย้ายไปวง"
        >
          {bands.map(b => (
            <button
              key={b.id}
              type="button"
              role="menuitem"
              onClick={() => onMove(b.id)}
              className={`flex min-h-11 w-full items-center rounded-2xl px-4 text-left text-likq-ink hover:bg-likq-lavender-pale ${focusRing}`}
            >
              {bandLabel(b)}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={() => onMove(null)}
            className={`flex min-h-11 w-full items-center rounded-2xl px-4 text-left text-likq-obsidian hover:bg-likq-lavender-pale ${focusRing}`}
          >
            ไม่ตรงวง
          </button>
        </div>
      )}
      <div className="mx-auto flex w-full max-w-3xl items-center gap-1 overflow-x-auto rounded-full bg-likq-ink py-1.5 pl-5 pr-1.5 text-white shadow-[0_10px_30px_-18px_rgba(16,6,159,0.9)] [scrollbar-width:none]">
        <span
          className={`mr-auto shrink-0 text-sm font-bold tabular-nums ${none ? '' : 'sr-only sm:not-sr-only'}`}
          aria-live="polite"
        >
          {none ? `แตะ${unit}เพื่อเลือก` : `เลือก ${count.toLocaleString()}`}
        </span>
        <span aria-hidden className="flex-1" />
        {!canEdit && !allPicked && (
          <button type="button" onClick={onPickAll} className={act}>
            เลือกทั้งหมด
          </button>
        )}
        {canEdit && (
          <>
            <button
              type="button"
              disabled={none}
              onClick={onDelete}
              aria-label="ย้ายไปถังขยะ"
              className={act}
            >
              <MarkBin className="h-4 w-4" />
              <span className="hidden sm:inline">ลบ</span>
            </button>
            <button
              type="button"
              disabled={none}
              onClick={onStar}
              aria-label={allStarred ? 'เอาดาวออก' : 'ติดดาว'}
              className={act}
            >
              <MarkStar filled={allStarred} className="h-4 w-4" />
              <span className="hidden sm:inline">
                {allStarred ? 'เอาดาวออก' : 'ติดดาว'}
              </span>
            </button>
            {hasEvent && (
              <button
                type="button"
                disabled={none}
                aria-expanded={moveOpen}
                aria-label="ย้ายวง"
                onClick={() => setMoveOpen(!moveOpen)}
                className={act}
              >
                <MarkMove className="h-4 w-4" />
                <span className="hidden sm:inline">ย้ายวง</span>
              </button>
            )}
          </>
        )}
        <button
          type="button"
          disabled={none}
          onClick={onDownload}
          className="ml-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold tabular-nums text-likq-ink transition-colors duration-300 hover:bg-likq-lavender-pale disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <MarkDownload className="h-4 w-4" />
          ดาวน์โหลด{none ? '' : ` ${count.toLocaleString()}`}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="เลิกเลือก"
          className={`${act} w-11 justify-center px-0 sm:ml-0`}
        >
          <MarkClose className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}
