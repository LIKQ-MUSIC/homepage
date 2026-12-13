'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import React, { useContext, useEffect, useRef, useState } from 'react'
import {
  isNotFound,
  setlistApi,
  type Media,
  type ProductionBand,
  type SongRow
} from '../_lib/api'
import {
  formatBytes,
  formatDate,
  formatDuration,
  formatStamp,
  previewKind,
  stageTime
} from '../_lib/format'
import { useLang, type Dict, type Lang } from '../_lib/i18n'
import {
  bandEntries,
  bandFolder,
  clean,
  onlyKind,
  saveFiles,
  zipSupported,
  type ZipEntry
} from '../_lib/zip'
import {
  HeaderLane,
  LangSwitch,
  Notice,
  StatusBadge,
  focusRing
} from './chrome'
import {
  MarkAlert,
  MarkDownload,
  MarkPlay,
  MarkPrint,
  MarkScreen,
  MarkTrack
} from './marks'
import { OpenPreview, PreviewDialog, type PreviewItem } from './Preview'

/** The crew's run sheet: every band in running order, what plays, what shows, what changed. */
export function ProductionView({ token }: { token: string }) {
  const { lang, t } = useLang()
  // Held here, not in a row: each save by a band replaces its song rows.
  const [preview, setPreview] = useState<PreviewItem | null>(null)
  const query = useQuery({
    queryKey: ['setlist-production', token],
    queryFn: () => setlistApi.production(token),
    retry: (n, e) => !isNotFound(e) && n < 2,
    // Also keeps the signed download links (1 hour) fresh.
    refetchInterval: 60_000
  })

  if (query.isError && !query.data) {
    return (
      <Notice
        title={isNotFound(query.error) ? t.notFound : t.loadError}
        hint={isNotFound(query.error) ? t.notFoundHint : undefined}
      />
    )
  }

  const data = query.data
  const bands = data?.bands ?? []
  const allFiles = bands.flatMap((b, i) => bandEntries(b, bandFolder(b, i)))
  const done = bands.filter(b => b.status === 'complete').length
  const changed = bands.filter(b => b.status === 'changed').length

  return (
    <div className="pb-20 print:pb-0">
      <HeaderLane wide>
        <div className="flex justify-end print:hidden">
          <LangSwitch />
        </div>
        {data ? (
          <>
            <h1 className="font-nunito font-light leading-[1.14] tracking-[-0.01em] mt-3 text-4xl print:text-3xl">
              {data.event.name}
            </h1>
            <p className="mt-2 text-sm text-white/90 print:text-likq-obsidian">
              {[
                data.event.event_date &&
                  formatDate(data.event.event_date, lang),
                t.prodSummary(done, bands.length),
                changed > 0 && t.prodChanged(changed)
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
              <Link
                href={`/setlist/production/${token}/play`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-likq-ink transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <MarkPlay className="h-4 w-4" />
                {t.playerOpen}
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/45 px-5 text-sm font-bold text-white transition-colors duration-300 hover:bg-white hover:text-likq-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <MarkPrint className="h-4 w-4" />
                {t.print}
              </button>
              <ZipButton
                dark
                name={`${clean(data.event.name)}.zip`}
                entries={allFiles}
                label={t.zipAll}
                t={t}
              />
              <span className="text-sm text-white/85">{t.autoRefresh}</span>
            </div>
            <ZipHint files={allFiles.length} t={t} />
          </>
        ) : (
          <div className="mt-3 h-24 animate-pulse rounded-2xl bg-white/10 motion-reduce:animate-none" />
        )}
      </HeaderLane>

      <main className="mx-auto w-full max-w-5xl space-y-4 px-4 pt-6 md:px-8 print:max-w-none print:space-y-3 print:px-0 print:pt-3">
        <DaySchedule bands={bands} t={t} />
        <OpenPreview value={setPreview}>
          {bands.map((b, i) => (
            <BandSheet key={b.id} band={b} index={i} t={t} lang={lang} />
          ))}
        </OpenPreview>
      </main>
      {preview && (
        <PreviewDialog
          item={{
            ...preview,
            // The refetched copy: its signed download link is still valid after an hour.
            media:
              allFiles.find(e => e.media.id === preview.media.id)?.media ??
              preview.media
          }}
          t={t}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}

/** "10:20" or "17:00-18:00" -> minutes of its first time; no time sorts last. */
const minutesOf = (s: string) => {
  const m = /(\d{1,2})[:.](\d{2})/.exec(s)
  return m ? Number(m[1]) * 60 + Number(m[2]) : Infinity
}
const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** The whole day on one card, earliest first, so the crew sees their first call without opening every band. */
function DaySchedule({ bands, t }: { bands: ProductionBand[]; t: Dict }) {
  if (!bands.some(b => b.soundcheck)) return null
  const rows = bands
    .flatMap(b => {
      const start = stageTime(b.stage_time)
      return [
        b.soundcheck && {
          at: minutesOf(b.soundcheck),
          time: b.soundcheck,
          check: true,
          band: b
        },
        start && {
          at: minutesOf(start),
          time: b.set_minutes
            ? `${start}-${clock(minutesOf(start) + b.set_minutes)}`
            : start,
          check: false,
          band: b
        }
      ].filter(r => !!r)
    })
    // Same minute: the sound check is listed first.
    .sort((a, b) => a.at - b.at || Number(b.check) - Number(a.check))

  return (
    <section className="break-inside-avoid rounded-[1.75rem] bg-white p-5 shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)] md:p-6 print:rounded-none print:p-0 print:shadow-none">
      <h2 className="text-xl font-bold text-likq-ink">{t.daySchedule}</h2>
      {/* One grid for all rows (subgrid), so times line up but take only the width they need. */}
      <ol className="mt-3 grid grid-cols-[fit-content(9rem)_1fr] gap-x-4">
        {rows.map(r => (
          <li
            key={`${r.band.id}-${r.check}`}
            className="col-span-2 grid grid-cols-subgrid items-baseline border-t border-likq-ink/10 py-2.5 text-sm first:border-t-0"
          >
            <span className="font-nunito text-base font-bold tabular-nums text-likq-ink">
              {r.time}
            </span>
            <span className="min-w-0 font-bold text-likq-ink">
              <span
                className={`mr-2 inline-block rounded-full px-2 py-0.5 text-xs ${
                  r.check
                    ? 'bg-likq-lavender-pale'
                    : 'ring-1 ring-inset ring-likq-ink/25'
                }`}
              >
                {r.check ? t.kindCheck : t.kindShow}
              </span>
              {r.band.name}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function BandSheet({
  band: b,
  index,
  t,
  lang
}: {
  band: ProductionBand
  index: number
  t: Dict
  lang: Lang
}) {
  const folder = bandFolder(b, index)
  const files = bandEntries(b, folder)
  const total = b.songs.reduce((s, x) => s + (x.duration_sec ?? 0), 0)
  const over = b.set_minutes ? total - b.set_minutes * 60 : 0
  const stamp =
    b.status === 'changed'
      ? b.content_updated_at
      : (b.submitted_at ?? b.content_updated_at)
  // Files uploaded after the last send are what the crew must re-download.
  const since = b.status === 'changed' ? b.submitted_at : null

  return (
    <section
      className={`break-inside-avoid rounded-[1.75rem] bg-white p-5 md:p-6 print:rounded-none print:p-0 print:shadow-none ${
        b.status === 'changed'
          ? 'shadow-[inset_0_0_0_2px_#FCA5A5]'
          : 'shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)]'
      }`}
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-nunito text-2xl font-bold tabular-nums text-likq-ink">
          {stageTime(b.stage_time) ?? ''}
        </span>
        <h2 className="min-w-0 flex-1 text-xl font-bold text-likq-ink">
          {b.name}
        </h2>
        <StatusBadge status={b.status} t={t} />
        <p className="basis-full text-sm tabular-nums">
          {b.soundcheck && (
            <span className="mr-2 inline-block rounded-full bg-likq-lavender-pale px-2 py-0.5 text-xs font-bold text-likq-ink">
              {t.soundcheck(b.soundcheck)}
            </span>
          )}
          {[
            b.songs.length > 0 && t.totalLength(formatDuration(total)),
            b.set_minutes && t.minutes(b.set_minutes),
            stamp &&
              (b.status === 'complete'
                ? t.sentAt(formatStamp(stamp, lang))
                : t.lastEdit(formatStamp(stamp, lang)))
          ]
            .filter(Boolean)
            .join(' · ')}{' '}
          {over > 0 && (
            <span className="inline-block whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-800">
              {t.over(formatDuration(over))}
            </span>
          )}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 empty:hidden print:hidden">
        <ZipButton
          name={`${folder}.zip`}
          entries={files}
          label={t.zipBand}
          t={t}
        />
        <ZipButton
          name={`${folder} - Sound.zip`}
          entries={onlyKind(files, 'sound')}
          label={t.zipSound}
          Mark={MarkTrack}
          t={t}
        />
        <ZipButton
          name={`${folder} - Screen.zip`}
          entries={onlyKind(files, 'screen')}
          label={t.zipScreen}
          Mark={MarkScreen}
          t={t}
        />
      </div>

      {/* Shown even before the band starts: the organiser may have pre-filled it. */}
      {b.production_note && (
        <div className="mt-4 rounded-[1.25rem] px-4 py-3 ring-1 ring-inset ring-likq-ink/[0.12]">
          <p className="text-sm font-bold text-likq-ink">{t.colNote}</p>
          <p className="mt-1 whitespace-pre-line leading-relaxed">
            {b.production_note}
          </p>
        </div>
      )}

      {b.status === 'empty' ? (
        <p className="mt-4 text-sm">{t.nothingYet}</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_minmax(0,18rem)]">
            <div className="rounded-[1.25rem] bg-likq-lavender-pale px-4 py-3">
              <p className="text-sm font-bold text-likq-ink">{t.mcLabel}</p>
              <p className="mt-1 whitespace-pre-line leading-relaxed">
                {b.mc_intro || '…'}
              </p>
              {(b.contact_name || b.contact_phone) && (
                <p className="mt-2 text-sm">
                  {t.contact}: {b.contact_name}{' '}
                  {b.contact_phone && (
                    <a
                      href={`tel:${b.contact_phone}`}
                      className={`inline-flex min-h-11 items-center font-bold text-likq-navy underline-offset-4 hover:underline print:min-h-0 ${focusRing}`}
                    >
                      {b.contact_phone}
                    </a>
                  )}
                </p>
              )}
            </div>
            <div className="rounded-[1.25rem] px-4 py-3 ring-1 ring-inset ring-likq-ink/[0.12]">
              <p className="flex items-center gap-1.5 text-sm font-bold text-likq-ink">
                <MarkScreen className="h-4 w-4" />
                {t.bandScreen}
              </p>
              <div className="mt-1">
                <FileLink
                  media={b.screen}
                  title={`${b.name} · ${t.bandScreen}`}
                  t={t}
                  empty={t.noScreen}
                  since={since}
                />
              </div>
            </div>
          </div>

          {b.songs.length > 0 && (
            <div className="mt-5 text-sm leading-5">
              {/* Each line carries its own label for a phone and a screen reader. */}
              <div
                aria-hidden
                className={`hidden gap-x-6 pb-2 font-bold text-likq-ink lg:grid print:grid ${songCols}`}
              >
                <span>#</span>
                <span>{t.colSong}</span>
                <span className="text-right">{t.colLength}</span>
                <span>{t.colBt}</span>
                <span>{t.colScreen}</span>
              </div>
              <ol>
                {b.songs.map(s => (
                  <li
                    key={s.id}
                    className={`grid break-inside-avoid grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-3 border-t border-likq-ink/10 pt-3 lg:gap-x-6 lg:pb-3 print:gap-x-6 print:py-2 ${songCols}`}
                  >
                    <span className="font-nunito font-bold tabular-nums text-likq-ink">
                      {s.position}
                    </span>
                    <span className="break-words font-bold text-likq-ink">
                      {/* A talk left unnamed reads as just the chip. */}
                      {s.is_talk && s.title.trim().toLowerCase() === 'talk'
                        ? null
                        : `${s.title} `}
                      {s.is_talk && (
                        <span className="inline-block rounded-full bg-likq-lavender-pale px-2 text-xs leading-5">
                          {t.talk}
                        </span>
                      )}
                    </span>
                    <span className="text-right tabular-nums">
                      {s.duration_sec ? formatDuration(s.duration_sec) : ''}
                    </span>
                    <SongField label={t.colBt}>
                      <SoundCell song={s} t={t} since={since} />
                    </SongField>
                    <SongField label={t.colScreen}>
                      <ScreenCell
                        song={s}
                        bandScreen={b.screen}
                        t={t}
                        since={since}
                      />
                    </SongField>
                    {s.note && (
                      <div className="col-[2/-1] flex gap-3 py-2.5 lg:pb-0 lg:pt-2 print:pb-0 print:pt-1">
                        <span className="w-12 shrink-0 text-likq-obsidian/80 lg:w-auto print:w-auto">
                          {t.colNote}
                        </span>
                        <p className="min-w-0 max-w-[75ch] whitespace-pre-line break-words">
                          {s.note}
                        </p>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </section>
  )
}

/** Song columns on a computer and on paper. Narrower screens stack the same cells. */
const songCols =
  'lg:grid-cols-[1.25rem_minmax(0,1.1fr)_4rem_minmax(0,1fr)_minmax(0,1.1fr)] print:grid-cols-[1.25rem_minmax(0,1.1fr)_4rem_minmax(0,1fr)_minmax(0,1.1fr)]'

/** A column on a computer; on a phone, its own labelled line under the song. */
function SongField({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="col-[2/-1] flex gap-3 py-2.5 lg:col-auto lg:py-0 print:col-auto print:py-0">
      <span className="w-12 shrink-0 text-likq-obsidian/80 lg:sr-only print:sr-only">
        {label}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** "No file" in any column: quieter than a file or an instruction. */
const Missing = ({ children }: { children: React.ReactNode }) => (
  <span className="text-likq-obsidian/80">{children}</span>
)

const songName = (s: SongRow) => `${s.position}. ${s.title}`

type CellProps = { song: SongRow; t: Dict; since: string | null }

function SoundCell({ song: s, t, since }: CellProps) {
  if (s.is_talk) return <Missing>{t.metaTalk}</Missing>
  if (s.is_live) return <>{t.metaLive}</>
  if (s.is_combined)
    return (
      <>
        <FileLink
          media={s.combined}
          title={songName(s)}
          t={t}
          empty={t.metaNoCombined}
          since={since}
        />
        {s.combined && <span className="block text-xs">{t.combinedFile}</span>}
      </>
    )
  return (
    <FileLink
      media={s.bt}
      title={songName(s)}
      t={t}
      empty={t.metaNoBt}
      since={since}
    />
  )
}

function ScreenCell({
  song: s,
  bandScreen,
  t,
  since
}: CellProps & { bandScreen: Media | null }) {
  if (s.is_combined) return <>{t.inCombined}</>
  if (s.screen_mode === 'none') return <Missing>{t.metaScreenNone}</Missing>
  if (s.screen_mode === 'sections') {
    return (
      <ol className="space-y-2">
        {s.screen_sections.map((x, i) => (
          <li key={i}>
            <span className="block break-words text-xs font-bold">
              {x.cue || t.sectionCue(i + 1)}
            </span>
            <FileLink
              media={x.media}
              title={`${songName(s)} · ${x.cue || t.sectionCue(i + 1)}`}
              t={t}
              empty={t.noScreen}
              since={since}
            />
          </li>
        ))}
      </ol>
    )
  }
  // own with no file, and band, both play the band's main file.
  if (s.screen_mode === 'own' && s.screen)
    return <FileLink media={s.screen} title={songName(s)} t={t} since={since} />
  return bandScreen ? <>{t.metaScreenBand}</> : <Missing>{t.noScreen}</Missing>
}

/** One ZIP of the given files (Chrome/Edge on a computer), or each file in turn elsewhere. */
function ZipButton({
  name,
  entries,
  label,
  Mark = MarkDownload,
  t,
  dark
}: {
  name: string
  entries: ZipEntry[]
  label: (n: number, size: string) => string
  /** Still tells the buttons apart once the label turns into progress. */
  Mark?: typeof MarkDownload
  t: Dict
  dark?: boolean
}) {
  const [state, setState] = useState<
    { files: number; bytes: number } | 'done' | 'error' | null
  >(null)
  const shown = useRef(0)
  if (entries.length === 0) return null
  const busy = typeof state === 'object' && state !== null
  const total = entries.reduce((n, e) => n + (e.media.size ?? 0), 0)

  const run = async () => {
    const zip = zipSupported()
    setState({ files: 0, bytes: 0 })
    try {
      await saveFiles(name, entries, (files, bytes) => {
        // Bytes arrive in small chunks: repaint a few times a second, not per chunk.
        const now = performance.now()
        if (now - shown.current < 250) return
        shown.current = now
        setState({ files, bytes: zip ? bytes : -1 })
      })
      setState('done')
    } catch (e) {
      setState((e as Error)?.name === 'AbortError' ? null : 'error')
    }
  }

  return (
    <button
      type="button"
      onClick={run}
      disabled={busy}
      aria-live="polite"
      className={
        dark
          ? 'inline-flex min-h-11 items-center gap-2 rounded-full border border-white/45 px-5 text-sm font-bold text-white transition-colors duration-300 hover:bg-white hover:text-likq-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-progress disabled:opacity-80'
          : `inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-likq-navy ring-1 ring-inset ring-likq-ink/20 transition-colors duration-300 hover:bg-likq-lavender-pale disabled:cursor-progress disabled:opacity-80 ${focusRing}`
      }
    >
      <Mark className="h-4 w-4 shrink-0" />
      <span className="text-left tabular-nums">
        {busy
          ? t.zipProgress(
              state.files,
              entries.length,
              state.bytes > 0 ? formatBytes(state.bytes) : undefined
            )
          : state === 'done'
            ? t.zipDone
            : state === 'error'
              ? t.zipFail
              : label(entries.length, formatBytes(total))}
      </span>
    </button>
  )
}

/** Said up front, so nobody waits for a ZIP their browser cannot build. */
function ZipHint({ files, t }: { files: number; t: Dict }) {
  const [can, setCan] = useState(true)
  useEffect(() => setCan(zipSupported()), [])
  if (can || files === 0) return null
  return (
    <p className="mt-3 max-w-2xl text-sm text-white/85 print:hidden">
      {t.zipFallback}
    </p>
  )
}

/** The name opens a preview; the size beside it downloads. */
function FileLink({
  media,
  title,
  t,
  empty,
  since
}: {
  media: Media | null
  /** Heads the preview: what this file is for. */
  title: string
  t: Dict
  empty?: string
  since?: string | null
}) {
  const openPreview = useContext(OpenPreview)
  if (!media) return <Missing>{empty}</Missing>
  const kind = previewKind(media)
  const Mark = kind === 'image' ? MarkScreen : MarkPlay
  const isNew = !!since && !!media.uploaded_at && media.uploaded_at > since
  return (
    <>
      {/* The 44px tap areas overhang the line, so the name stays level with its row. */}
      <div className="-my-3 flex items-center gap-2 text-likq-navy print:my-0">
        {kind ? (
          <button
            type="button"
            onClick={() => openPreview({ media, title })}
            aria-label={`${t.preview} ${media.filename}`}
            title={`${t.preview} ${media.filename}`}
            className={`group flex min-w-0 flex-1 items-center gap-1.5 rounded-full py-3 text-left print:py-0 ${focusRing}`}
          >
            <Mark className="h-4 w-4 shrink-0 print:hidden" />
            <span className="truncate font-bold underline-offset-4 group-hover:underline">
              {media.filename}
            </span>
          </button>
        ) : (
          <span className="min-w-0 flex-1 truncate py-3 font-bold print:py-0">
            {media.filename}
          </span>
        )}
        <a
          href={media.download_url ?? media.url}
          aria-label={`${t.download} ${media.filename} ${formatBytes(media.size)}`}
          title={`${t.download} ${media.filename}`}
          className={`-mr-2 flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-xs tabular-nums transition-colors duration-300 hover:bg-likq-lavender-pale print:hidden ${focusRing}`}
        >
          {formatBytes(media.size)}
          <MarkDownload className="h-4 w-4" />
        </a>
      </div>
      {isNew && (
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-800 ring-1 ring-inset ring-red-300">
          <MarkAlert className="h-3.5 w-3.5" />
          {t.newFile}
        </span>
      )}
    </>
  )
}
