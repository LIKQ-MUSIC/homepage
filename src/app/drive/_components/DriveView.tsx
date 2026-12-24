'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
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
import { formatBytes, formatDate } from '../../setlist/_lib/format'
import {
  clean,
  saveFiles,
  zipSupported,
  type ZipEntry
} from '../../setlist/_lib/zip'
import { driveApi, isNotFound, type DriveFile, type Folder } from '../_lib/api'
import { bandFromPath, filesFromDrop } from '../_lib/folders'
import {
  applyFilter,
  bandLabel,
  sections,
  type Filter,
  type Section
} from '../_lib/group'
import { useUploads } from '../_lib/uploads'
import { Lightbox } from './Lightbox'
import { MarkFile, MarkHistory, MarkMove, MarkSelect, MarkStar } from './marks'
import { ActivityPanel, TrashPanel } from './Panels'
import { UploadTray } from './UploadTray'

type Toast = { text: string; undo?: () => void }

const pill = `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors duration-300 ${focusRing}`

/** The one page every Drive link opens: the folder, sorted by band when it follows an event. */
export function DriveView({ token, band }: { token: string; band?: string }) {
  const qc = useQueryClient()
  const key = useMemo(() => ['drive', token], [token])
  const query = useQuery({
    queryKey: key,
    queryFn: () => driveApi.folder(token),
    retry: (n, e) => !isNotFound(e) && n < 2,
    // Picks up other people's uploads and keeps the hourly signed links fresh.
    refetchInterval: 60_000
  })
  const data = query.data

  const setFolder = useCallback(
    (fn: (d: Folder) => Folder) =>
      qc.setQueryData<Folder>(key, d => (d ? fn(d) : d)),
    [qc, key]
  )
  const uploads = useUploads(token, f =>
    setFolder(d =>
      d.files.some(x => x.id === f.id) ? d : { ...d, files: [...d.files, f] }
    )
  )

  const [filter, setFilter] = useState<Filter>(band ? { band } : 'all')
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<string | null>(null)
  const [panel, setPanel] = useState<'trash' | 'activity' | null>(null)
  const [moveOpen, setMoveOpen] = useState(false)
  const [toast, setToast] = useState<Toast | null>(null)
  const [dragging, setDragging] = useState(false)
  const [zip, setZip] = useState<{ files: number; total: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)

  const canEdit = data?.access.role === 'edit'
  const files = data?.files ?? []
  const bands = data?.bands ?? []
  const hasEvent = !!data?.event
  const shown = applyFilter(files, filter)
  const groups = hasEvent && filter === 'all' ? sections(shown, bands) : null
  // The order the lightbox steps through: exactly what is on screen.
  const ordered = groups ? groups.flatMap(g => g.files) : shown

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

  const fail = () => {
    setToast({ text: 'บันทึกไม่สำเร็จ ลองอีกครั้ง' })
    qc.invalidateQueries({ queryKey: key })
  }

  const star = (ids: string[], starred: boolean) => {
    setFolder(d => ({
      ...d,
      files: d.files.map(f => (ids.includes(f.id) ? { ...f, starred } : f))
    }))
    driveApi.update(token, { ids, starred }).catch(fail)
  }

  const move = (ids: string[], band_id: string | null) => {
    setFolder(d => ({
      ...d,
      files: d.files.map(f => (ids.includes(f.id) ? { ...f, band_id } : f))
    }))
    driveApi.update(token, { ids, band_id }).catch(fail)
    const b = bands.find(x => x.id === band_id)
    setToast({
      text: `ย้าย ${ids.length} ไฟล์ไป${b ? ` ${b.name}` : 'ที่ไม่ตรงวง'}`
    })
  }

  const restore = (ids: string[]) =>
    driveApi
      .restore(token, ids)
      .then(() => {
        qc.invalidateQueries({ queryKey: key })
        qc.invalidateQueries({ queryKey: [...key, 'trash'] })
        setToast({ text: `กู้คืน ${ids.length} ไฟล์แล้ว` })
      })
      .catch(fail)

  const remove = (ids: string[]) => {
    setFolder(d => ({
      ...d,
      files: d.files.filter(f => !ids.includes(f.id)),
      trash_count: d.trash_count + ids.length
    }))
    driveApi
      .remove(token, ids)
      .then(() => {
        qc.invalidateQueries({ queryKey: [...key, 'trash'] })
        setToast({
          text: `ย้าย ${ids.length} ไฟล์ไปถังขยะ`,
          undo: () => restore(ids)
        })
      })
      .catch(fail)
  }

  const toggle = (id: string) =>
    setSelected(s => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const stopSelecting = () => {
    setSelecting(false)
    setSelected(new Set())
    setMoveOpen(false)
  }

  async function download(list: DriveFile[], name: string) {
    // The ZIP streams each file through fetch; the signed download link serves it.
    const entries: ZipEntry[] = list.map(f => ({
      path: uniquePath(f, list),
      media: {
        id: f.id,
        filename: f.name,
        content_type: f.content_type,
        size: f.size,
        url: f.download_url,
        download_url: f.download_url,
        uploaded_at: f.created_at
      }
    }))
    setZip({ files: 0, total: entries.length })
    try {
      await saveFiles(`${clean(name)}.zip`, entries, n =>
        setZip({ files: n, total: entries.length })
      )
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setToast({ text: 'ดาวน์โหลดไม่สำเร็จ ลองอีกครั้ง' })
    } finally {
      setZip(null)
    }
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

  const totalBytes = files.reduce((n, f) => n + f.size, 0)
  const starredCount = files.filter(f => f.starred).length
  const unsortedCount = files.filter(f => !f.band_id).length
  const viewIndex = viewing ? ordered.findIndex(f => f.id === viewing) : -1
  const selectedIds = [...selected].filter(id => files.some(f => f.id === id))

  return (
    <div className={selecting ? 'pb-40' : 'pb-24'}>
      <HeaderLane wide>
        {data ? (
          <>
            {data.event && (
              <p className="pt-1 text-sm text-white/85">
                {[
                  data.event.name,
                  data.event.event_date &&
                    formatDate(data.event.event_date, 'th')
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
            <h1 className="mt-2 break-words font-nunito text-3xl font-light sm:text-4xl leading-[1.14] tracking-[-0.01em] [text-wrap:balance]">
              {data.folder.name}
            </h1>
            <p className="mt-2 text-sm tabular-nums text-white/90">
              {[
                `${files.length.toLocaleString()} ไฟล์`,
                files.length > 0 && formatBytes(totalBytes),
                canEdit ? 'คุณแก้ไขได้' : 'ดูและดาวน์โหลดได้',
                data.access.actor.includes('@') &&
                  `เข้าในชื่อ ${data.access.actor}`
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className={`${pill} bg-white px-5 text-likq-ink hover:-translate-y-0.5 focus-visible:outline-white`}
                  >
                    <MarkUpload className="h-4 w-4" />
                    อัปโหลดไฟล์
                  </button>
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
                  <button
                    type="button"
                    onClick={() => folderRef.current?.click()}
                    className={`${pill} border border-white/60 px-5 text-white hover:bg-white/10 focus-visible:outline-white`}
                  >
                    <MarkUpload className="h-4 w-4" />
                    อัปโหลดโฟลเดอร์
                  </button>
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
              {files.length > 0 && (
                <button
                  type="button"
                  disabled={!!zip}
                  onClick={() =>
                    download(
                      shown,
                      filter === 'all'
                        ? data.folder.name
                        : `${data.folder.name} ${filterName(filter, bands)}`
                    )
                  }
                  className={`${pill} text-white ring-1 ring-inset ring-white/45 hover:bg-white hover:text-likq-ink focus-visible:outline-white disabled:opacity-60`}
                >
                  <MarkDownload className="h-4 w-4" />
                  {zip
                    ? `กำลังโหลด ${zip.files}/${zip.total}`
                    : filter === 'all'
                      ? 'ดาวน์โหลดทั้งหมด'
                      : 'ดาวน์โหลดที่แสดงอยู่'}
                </button>
              )}
            </div>
            {files.length > 0 && !zipSupported() && (
              <p className="mt-3 max-w-prose text-sm text-white/85">
                เบราว์เซอร์นี้จะโหลดทีละไฟล์ ถ้าอยากได้ ZIP ก้อนเดียว เปิดใน
                Chrome บนคอมพิวเตอร์
              </p>
            )}
          </>
        ) : (
          <div className="mt-3 h-28 animate-pulse rounded-2xl bg-white/10 motion-reduce:animate-none" />
        )}
      </HeaderLane>

      {data && (
        <div className="sticky top-0 z-20 bg-likq-paper/95 shadow-[0_10px_30px_-24px_rgba(16,6,159,0.9)] backdrop-blur supports-[backdrop-filter]:bg-likq-paper/85">
          <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-3 py-2 md:px-8">
            <div
              className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 py-1 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="group"
              aria-label="กรองไฟล์"
            >
              <Chip
                on={filter === 'all'}
                onClick={() => setFilter('all')}
                label="ทั้งหมด"
                count={files.length}
              />
              {starredCount > 0 && (
                <Chip
                  on={filter === 'starred'}
                  onClick={() => setFilter('starred')}
                  label="ติดดาว"
                  count={starredCount}
                  icon={<MarkStar filled className="h-3.5 w-3.5" />}
                />
              )}
              {bands
                .map(b => ({
                  b,
                  n: files.filter(f => f.band_id === b.id).length
                }))
                .filter(
                  x =>
                    x.n > 0 ||
                    (typeof filter === 'object' && filter.band === x.b.id)
                )
                .map(({ b, n }) => (
                  <Chip
                    key={b.id}
                    on={typeof filter === 'object' && filter.band === b.id}
                    onClick={() => setFilter({ band: b.id })}
                    label={bandLabel(b)}
                    count={n}
                  />
                ))}
              {hasEvent && unsortedCount > 0 && (
                <Chip
                  on={filter === 'unsorted'}
                  onClick={() => setFilter('unsorted')}
                  label="ไม่ตรงวง"
                  count={unsortedCount}
                />
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {canEdit && files.length > 0 && (
                <ToolButton
                  label={selecting ? 'เลิกเลือก' : 'เลือก'}
                  pressed={selecting}
                  onClick={() =>
                    selecting ? stopSelecting() : setSelecting(true)
                  }
                >
                  {selecting ? (
                    <MarkClose className="h-5 w-5" />
                  ) : (
                    <MarkSelect className="h-5 w-5" />
                  )}
                </ToolButton>
              )}
              {canEdit && (
                <>
                  <ToolButton
                    label={`ถังขยะ${data.trash_count ? ` (${data.trash_count})` : ''}`}
                    onClick={() => setPanel('trash')}
                  >
                    <MarkBin className="h-5 w-5" />
                    {data.trash_count > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-likq-ink px-1 text-xs font-bold tabular-nums text-white ring-2 ring-likq-paper">
                        {data.trash_count}
                      </span>
                    )}
                  </ToolButton>
                  <ToolButton
                    label="ประวัติ"
                    onClick={() => setPanel('activity')}
                  >
                    <MarkHistory className="h-5 w-5" />
                  </ToolButton>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl px-3 pt-4 md:px-8 md:pt-6">
        {!data ? (
          <Grid>
            {Array.from({ length: 12 }, (_, i) => (
              <li
                key={i}
                className="aspect-square animate-pulse rounded-[10px] bg-likq-lavender-pale motion-reduce:animate-none"
              />
            ))}
          </Grid>
        ) : files.length === 0 ? (
          <Empty canEdit={canEdit} onPick={() => inputRef.current?.click()} />
        ) : shown.length === 0 ? (
          <p className="py-16 text-center">ไม่มีไฟล์ในกลุ่มนี้</p>
        ) : (
          <VirtualTiles
            groups={groups ?? [{ key: 'all', band: null, files: shown }]}
            head={
              groups &&
              (g => (
                <div className="mb-3 grid grid-cols-[1fr_auto] items-center gap-x-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold leading-snug text-likq-ink">
                      {g.band ? (
                        <>
                          {g.band.stage_time && (
                            <span className="mr-2 font-nunito tabular-nums">
                              {g.band.stage_time.slice(0, 5)}
                            </span>
                          )}
                          {g.band.name}
                        </>
                      ) : (
                        'ไม่ตรงวง'
                      )}
                    </h2>
                    <p className="text-sm tabular-nums">
                      {g.files.length} ไฟล์
                      {!g.band &&
                        ' · เวลาถ่ายไม่ตรงช่วงเล่นของวงไหน หรือไฟล์ไม่มีเวลาถ่าย'}
                    </p>
                  </div>
                  <span className="flex gap-1">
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
                      disabled={!!zip}
                      onClick={() =>
                        download(
                          g.files,
                          `${data.folder.name} ${g.band ? g.band.name : 'ไม่ตรงวง'}`
                        )
                      }
                      className={`${pill} px-3 text-likq-navy hover:bg-likq-lavender-pale disabled:opacity-50`}
                    >
                      <MarkDownload className="h-4 w-4" />
                      <span className="sr-only sm:not-sr-only">ดาวน์โหลด</span>
                    </button>
                  </span>
                </div>
              ))
            }
            selecting={selecting}
            selected={selected}
            canEdit={canEdit}
            onToggle={toggle}
            onOpen={setViewing}
            onStar={star}
          />
        )}
      </main>

      {selecting && (
        <SelectionBar
          count={selectedIds.length}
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
            download(
              files.filter(f => selected.has(f.id)),
              `${data?.folder.name ?? 'files'} เลือก`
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
          canEdit={canEdit}
          onIndex={i => setViewing(ordered[i]?.id ?? null)}
          onClose={() => setViewing(null)}
          onStar={star}
          onDelete={id => {
            const next = ordered[viewIndex + 1] ?? ordered[viewIndex - 1]
            remove([id])
            setViewing(next && next.id !== id ? next.id : null)
          }}
        />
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
            className={`pointer-events-auto flex items-center gap-3 rounded-full bg-likq-obsidian py-2 pl-5 pr-2 text-sm text-white shadow-[0_10px_30px_-18px_rgba(16,6,159,0.9)] animate-fade-in ${selecting ? 'mb-24' : ''}`}
          >
            <span>{toast.text}</span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.()
                  setToast(null)
                }}
                className="min-h-9 rounded-full px-3 font-bold text-likq-beam6 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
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

function filterName(filter: Filter, bands: Folder['bands']) {
  if (filter === 'starred') return 'ติดดาว'
  if (filter === 'unsorted') return 'ไม่ตรงวง'
  if (typeof filter === 'object')
    return bands.find(b => b.id === filter.band)?.name ?? ''
  return ''
}

/** Two cameras both make IMG_0001.JPG: the ZIP keeps both. */
function uniquePath(f: DriveFile, list: DriveFile[]) {
  const same = list.filter(x => x.name === f.name)
  if (same.length < 2) return clean(f.name) || 'file'
  const dot = f.name.lastIndexOf('.')
  const n = same.indexOf(f) + 1
  return dot > 0
    ? `${clean(f.name.slice(0, dot))} (${n})${f.name.slice(dot)}`
    : `${clean(f.name)} (${n})`
}

function Chip({
  on,
  onClick,
  label,
  count,
  icon
}: {
  on: boolean
  onClick: () => void
  label: string
  count: number
  icon?: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-bold transition-colors duration-300 ${focusRing} ${
        on
          ? 'bg-likq-ink text-white'
          : 'bg-white text-likq-ink ring-1 ring-inset ring-likq-ink/15 hover:bg-likq-lavender-pale'
      }`}
    >
      {icon}
      {label}
      <span
        className={`tabular-nums ${on ? 'text-white/80' : 'text-likq-obsidian/80'}`}
      >
        {count}
      </span>
    </button>
  )
}

function ToolButton({
  label,
  onClick,
  pressed,
  children
}: {
  label: string
  onClick: () => void
  pressed?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`relative grid h-11 w-11 place-items-center rounded-full transition-colors duration-300 ${focusRing} ${
        pressed
          ? 'bg-likq-ink text-white'
          : 'text-likq-ink hover:bg-likq-lavender-pale'
      }`}
    >
      {children}
    </button>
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
  head,
  selecting,
  selected,
  canEdit,
  onToggle,
  onOpen,
  onStar
}: {
  groups: Section[]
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
  onToggle,
  onOpen,
  onStar
}: {
  f: DriveFile
  selecting: boolean
  checked: boolean
  canEdit: boolean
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
        onClick={() => (selecting ? onToggle(f.id) : onOpen(f.id))}
        aria-pressed={selecting ? checked : undefined}
        aria-label={`${f.name}${f.starred ? ' ติดดาว' : ''}`}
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
            loading="lazy"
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
      {!selecting && (canEdit || f.starred) && (
        <button
          type="button"
          onClick={canEdit ? () => onStar([f.id], !f.starred) : undefined}
          disabled={!canEdit}
          aria-label={f.starred ? 'เอาดาวออก' : 'ติดดาว'}
          aria-pressed={f.starred}
          className={`absolute right-0.5 top-0.5 grid h-10 w-10 place-items-center rounded-full transition-opacity duration-300 ${focusRing} ${
            f.starred
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:hidden'
          } disabled:cursor-default`}
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-likq-ink/75 text-white">
            <MarkStar filled={f.starred} className="h-4 w-4" />
          </span>
        </button>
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
  hasEvent,
  moveOpen,
  setMoveOpen,
  bands,
  allStarred,
  onStar,
  onMove,
  onDownload,
  onDelete,
  onClose
}: {
  count: number
  hasEvent: boolean
  moveOpen: boolean
  setMoveOpen: (v: boolean) => void
  bands: Folder['bands']
  allStarred: boolean
  onStar: () => void
  onMove: (bandId: string | null) => void
  onDownload: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const none = count === 0
  const act = `inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-white transition-colors duration-300 hover:bg-white/10 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white`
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
          className="mr-auto shrink-0 text-sm font-bold tabular-nums"
          aria-live="polite"
        >
          {none ? 'แตะไฟล์เพื่อเลือก' : `เลือก ${count}`}
        </span>
        <button type="button" disabled={none} onClick={onStar} className={act}>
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
            onClick={() => setMoveOpen(!moveOpen)}
            className={act}
          >
            <MarkMove className="h-4 w-4" />
            <span className="hidden sm:inline">ย้ายวง</span>
          </button>
        )}
        <button
          type="button"
          disabled={none}
          onClick={onDownload}
          className={act}
        >
          <MarkDownload className="h-4 w-4" />
          <span className="hidden sm:inline">ดาวน์โหลด</span>
        </button>
        <button
          type="button"
          disabled={none}
          onClick={onDelete}
          className={act}
        >
          <MarkBin className="h-4 w-4" />
          <span className="hidden sm:inline">ลบ</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="เลิกเลือก"
          title="เลิกเลือก"
          className={`${act} w-11 justify-center px-0`}
        >
          <MarkClose className="h-5 w-5" />
        </button>
      </div>
    </div>
  )
}
