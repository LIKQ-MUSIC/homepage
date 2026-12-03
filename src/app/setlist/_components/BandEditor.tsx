'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import {
  isNotFound,
  setlistApi,
  type BandDetail,
  type Media,
  type SaveBody,
  type Status
} from '../_lib/api'
import {
  formatDuration,
  formatStamp,
  parseDuration,
  stageTime
} from '../_lib/format'
import { useLang, type Dict } from '../_lib/i18n'
import { BeamMeter } from './BeamMeter'
import { FileField } from './FileField'
import { SongCard, newKey, songReady, type SongDraft } from './SongCard'
import {
  HeaderLane,
  LangSwitch,
  Notice,
  focusRing,
  inputClass,
  labelClass
} from './chrome'
import { MarkBack, MarkCheck, MarkChevron, MarkMic, MarkPlus } from './marks'

type Draft = {
  contact_name: string
  contact_phone: string
  mc_intro: string
  production_note: string
  screen: Media | null
  songs: SongDraft[]
}

type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

const addButtonClass = `flex min-h-14 w-full items-center justify-center gap-2 rounded-[1.5rem] px-3 font-bold text-likq-ink ring-1 ring-inset ring-likq-ink/30 transition-colors duration-300 hover:bg-white ${focusRing}`

function toDraft(d: BandDetail): Draft {
  return {
    contact_name: d.band.contact_name,
    contact_phone: d.band.contact_phone,
    mc_intro: d.band.mc_intro,
    production_note: d.band.production_note ?? '',
    screen: d.band.screen,
    songs: d.songs.map(s => ({
      key: s.id,
      title: s.title,
      durationText: s.duration_sec ? formatDuration(s.duration_sec) : '',
      // A gateway older than the modes leaves these out: read them as BT and own screen.
      sound: s.is_talk
        ? 'talk'
        : s.is_live
          ? 'live'
          : s.is_combined
            ? 'combined'
            : 'bt',
      bt: s.bt,
      combined: s.combined ?? null,
      screenMode: s.screen_mode ?? 'own',
      screen: s.screen,
      sections: (s.screen_sections ?? []).map(x => ({
        key: newKey(),
        cue: x.cue,
        media: x.media
      })),
      note: s.note
    }))
  }
}

function toBody(d: Draft): SaveBody {
  return {
    contact_name: d.contact_name,
    contact_phone: d.contact_phone,
    mc_intro: d.mc_intro,
    production_note: d.production_note,
    screen_media_id: d.screen?.id ?? null,
    songs: d.songs.map(s => ({
      title: s.title,
      duration_sec: parseDuration(s.durationText),
      is_live: s.sound === 'live',
      is_combined: s.sound === 'combined',
      is_talk: s.sound === 'talk',
      bt_media_id: s.sound === 'bt' ? (s.bt?.id ?? null) : null,
      combined_media_id:
        s.sound === 'combined' ? (s.combined?.id ?? null) : null,
      screen_mode: s.screenMode,
      screen_media_id: s.screenMode === 'own' ? (s.screen?.id ?? null) : null,
      screen_sections:
        s.screenMode === 'sections'
          ? s.sections.map(x => ({ cue: x.cue, media_id: x.media?.id ?? null }))
          : [],
      note: s.note
    }))
  }
}

export function BandEditor({
  token,
  bandId
}: {
  token: string
  bandId: string
}) {
  const { lang, t } = useLang()
  const query = useQuery({
    queryKey: ['setlist-band', token, bandId],
    queryFn: () => setlistApi.band(token, bandId),
    retry: (n, e) => !isNotFound(e) && n < 2,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    // Forget the copy on leave: coming back (back button, band list) must seed from the server, not the first visit.
    gcTime: 0
  })

  const [draft, setDraft] = useState<Draft | null>(null)
  const draftRef = useRef<Draft | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [server, setServer] = useState<{
    submitted_at: string | null
    content_updated_at: string | null
    status: Status
  } | null>(null)
  const [busyCount, setBusyCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(false)

  const version = useRef(0)
  const savedVersion = useRef(0)
  const inflight = useRef<Promise<boolean> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Seed the editable draft once; afterwards the page owns it and the server only confirms.
  useEffect(() => {
    if (!query.data || draftRef.current) return
    const d = toDraft(query.data)
    draftRef.current = d
    setDraft(d)
    setServer(query.data.band)
    const firstOpen = !d.mc_intro.trim()
      ? 'band'
      : (d.songs.find(s => !songReady(s))?.key ?? null)
    setOpenKey(firstOpen)
  }, [query.data])

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current)
    while (inflight.current) await inflight.current
    if (!draftRef.current || savedVersion.current === version.current)
      return true
    const v = version.current
    setSaveState('saving')
    const p = setlistApi
      .save(token, bandId, toBody(draftRef.current))
      .then(res => {
        savedVersion.current = Math.max(savedVersion.current, v)
        setServer(res)
        setSaveState(version.current === v ? 'saved' : 'pending')
        return true
      })
      .catch(() => {
        setSaveState('error')
        // shortcut: retries every 5s forever, even on a 4xx; add backoff if the gateway starts rejecting saves.
        timer.current = setTimeout(() => flush(), 5000)
        return false
      })
      .finally(() => {
        inflight.current = null
      })
    inflight.current = p
    return p
  }, [token, bandId])

  const update = useCallback(
    (fn: (d: Draft) => Draft) => {
      const next = fn(draftRef.current!)
      draftRef.current = next
      setDraft(next)
      version.current++
      setSaveState('pending')
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, 700)
    },
    [flush]
  )

  // Leaving with unsaved edits or a running upload loses work: ask first.
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (busyCount > 0 || savedVersion.current !== version.current) {
        e.preventDefault()
        flush()
      }
    }
    const hide = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('beforeunload', guard)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('beforeunload', guard)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [busyCount, flush])

  // In-app navigation unmounts without beforeunload: send pending edits now, not after the debounce.
  useEffect(() => () => void flush(), [flush])

  // Reorder motion (FLIP): note where each song card sits, reorder, then slide every card from its old place.
  // `follow` keeps the moved card under the finger, so pressing the same arrow again keeps moving that song.
  const flip = useRef<{ tops: Map<string, number>; follow?: string } | null>(
    null
  )
  const [dragKey, setDragKey] = useState<string | null>(null)
  const order = draft?.songs.map(s => s.key).join() ?? ''
  useLayoutEffect(() => {
    const f = flip.current
    flip.current = null
    if (!f) return
    const top = (key: string) =>
      document.getElementById(`card-${key}`)?.getBoundingClientRect().top
    const followed = f.follow ? top(f.follow) : undefined
    if (f.follow && followed !== undefined)
      window.scrollBy(0, followed - f.tops.get(f.follow)!)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const [key, was] of f.tops) {
      const now = top(key)
      if (now === undefined || now === was) continue
      document
        .getElementById(`card-${key}`)!
        .animate(
          [{ transform: `translateY(${was - now}px)` }, { transform: 'none' }],
          { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
        )
    }
  }, [order])

  const onBusy = useCallback(
    (busy: boolean) => setBusyCount(n => n + (busy ? 1 : -1)),
    []
  )

  if (query.isError) {
    return (
      <Notice
        title={isNotFound(query.error) ? t.notFound : t.loadError}
        hint={isNotFound(query.error) ? t.notFoundHint : undefined}
        action={
          !isNotFound(query.error) && (
            <button
              type="button"
              onClick={() => query.refetch()}
              className={pillSolid}
            >
              {t.retry}
            </button>
          )
        }
      />
    )
  }
  if (!query.data || !draft) return <EditorSkeleton />

  const { event, band } = query.data
  const songs = draft.songs
  const incomplete = songs.filter(s => !songReady(s))
  const status = server?.status ?? band.status
  const slotSec = band.set_minutes ? band.set_minutes * 60 : null

  const setSong = (key: string, patch: Partial<SongDraft>) =>
    update(d => ({
      ...d,
      songs: d.songs.map(s => (s.key === key ? { ...s, ...patch } : s))
    }))

  const moveSongTo = (key: string, to: number, follow?: boolean) => {
    // The ref, not this render's list: drag events can fire again before React re-renders.
    const cur = draftRef.current!.songs
    const from = cur.findIndex(s => s.key === key)
    if (from < 0 || to < 0 || to >= cur.length || from === to) return
    flip.current = {
      tops: new Map(
        cur.map(s => [
          s.key,
          document.getElementById(`card-${s.key}`)?.getBoundingClientRect()
            .top ?? 0
        ])
      ),
      follow: follow ? key : undefined
    }
    update(d => {
      const next = [...d.songs]
      next.splice(to, 0, ...next.splice(from, 1))
      return { ...d, songs: next }
    })
  }

  const addSong = (talk = false) => {
    const key = newKey()
    update(d => ({
      ...d,
      songs: [
        ...d.songs,
        {
          key,
          title: '',
          durationText: '',
          sound: talk ? 'talk' : 'bt',
          bt: null,
          combined: null,
          screenMode: 'own',
          screen: null,
          sections: [],
          note: ''
        }
      ]
    }))
    setOpenKey(key)
    // A talk's name is optional, so start it at the length.
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLInputElement>(
          talk ? `[data-song-dur="${key}"]` : `[data-song-title="${key}"]`
        )
        ?.focus()
    )
  }

  const openAndScroll = (key: string) => {
    setOpenKey(key)
    requestAnimationFrame(() =>
      document
        .getElementById(`card-${key}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    )
  }

  async function submit() {
    setSubmitError(false)
    setSubmitting(true)
    try {
      // Everything typed so far must be on the server before production is told it is final.
      while (savedVersion.current !== version.current) {
        if (!(await flush())) throw new Error('save')
      }
      setServer(await setlistApi.submit(token, bandId))
    } catch {
      setSubmitError(true)
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit =
    songs.length > 0 &&
    incomplete.length === 0 &&
    busyCount === 0 &&
    !submitting
  const sent = status === 'complete'

  return (
    <div className="pb-40">
      <HeaderLane>
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/setlist/${token}`}
            onClick={e => busyCount > 0 && e.preventDefault()}
            className="-ml-2 inline-flex min-h-11 min-w-0 items-center gap-1 rounded-full px-2 text-sm text-white/90 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            <MarkBack className="h-4 w-4 shrink-0" />
            <span className="truncate">{event.name}</span>
          </Link>
          <LangSwitch />
        </div>
        <h1 className="font-nunito font-light leading-[1.14] tracking-[-0.01em] mt-4 text-4xl">
          {band.name}
        </h1>
        <p className="mt-1 text-sm text-white/90">
          {[
            stageTime(band.stage_time) &&
              t.stageAt(stageTime(band.stage_time)!),
            band.set_minutes && t.minutes(band.set_minutes)
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <div className="mt-5">
          <BeamMeter
            t={t}
            slotSec={slotSec}
            onPick={openAndScroll}
            songs={songs.map((s, i) => ({
              key: s.key,
              sec: parseDuration(s.durationText) ?? 0,
              label: s.title || t.songN(i + 1)
            }))}
          />
        </div>
      </HeaderLane>

      <main className="mx-auto w-full max-w-2xl px-4 pt-4 md:px-8">
        <ul className="space-y-2.5">
          <BandInfoCard
            draft={draft}
            open={openKey === 'band'}
            onToggle={() => setOpenKey(openKey === 'band' ? null : 'band')}
            onChange={patch => update(d => ({ ...d, ...patch }))}
            token={token}
            bandId={bandId}
            onBusy={onBusy}
            t={t}
          />
          {songs.map((s, i) => (
            <SongCard
              key={s.key}
              anchorId={`card-${s.key}`}
              song={s}
              index={i}
              count={songs.length}
              open={openKey === s.key}
              onToggle={() => setOpenKey(openKey === s.key ? null : s.key)}
              onChange={patch => setSong(s.key, patch)}
              onMove={dir => moveSongTo(s.key, i + dir, true)}
              dragging={dragKey === s.key}
              onDragStart={() => setDragKey(s.key)}
              onDragEnd={() => setDragKey(null)}
              onDragOver={e => {
                if (!dragKey) return
                e.preventDefault()
                const from = songs.findIndex(x => x.key === dragKey)
                const r = e.currentTarget.getBoundingClientRect()
                const mid = r.top + r.height / 2
                // Swap only once the pointer passes the card's middle, so tall cards don't flip back and forth.
                if (
                  (from < i && e.clientY > mid) ||
                  (from > i && e.clientY < mid)
                )
                  moveSongTo(dragKey, i)
              }}
              onRemove={() =>
                update(d => ({
                  ...d,
                  songs: d.songs.filter(x => x.key !== s.key)
                }))
              }
              bandScreen={draft.screen}
              token={token}
              bandId={bandId}
              onBusy={onBusy}
              t={t}
            />
          ))}
        </ul>
        {songs.length < 30 && (
          <div
            className={`mt-2.5 grid gap-2.5 ${songs.length > 0 ? 'grid-cols-2' : ''}`}
          >
            <button
              type="button"
              onClick={() => addSong()}
              className={addButtonClass}
            >
              <MarkPlus className="h-5 w-5 shrink-0" />
              {songs.length === 0 ? t.firstSong : t.addSong}
            </button>
            {songs.length > 0 && (
              <button
                type="button"
                onClick={() => addSong(true)}
                className={addButtonClass}
              >
                <MarkPlus className="h-5 w-5 shrink-0" />
                {t.addTalk}
              </button>
            )}
          </div>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 bg-white shadow-[0_-10px_30px_-18px_rgba(16,6,159,0.5)]">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:px-8">
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            <SaveLine state={saveState} server={server} lang={lang} t={t} />
            <p className="truncate">
              {submitError ? (
                <span className="font-bold text-red-700">{t.submitFail}</span>
              ) : busyCount > 0 ? (
                t.waitUploads
              ) : status === 'changed' ? (
                <span className="font-bold text-red-800">{t.changedHint}</span>
              ) : sent && server?.submitted_at ? (
                t.sentAt(formatStamp(server.submitted_at, lang))
              ) : songs.length === 0 ? (
                t.noSongs
              ) : incomplete.length > 0 ? (
                <button
                  type="button"
                  onClick={() => openAndScroll(incomplete[0].key)}
                  className={`inline-flex min-h-11 items-center text-likq-navy underline underline-offset-4 ${focusRing}`}
                >
                  {t.missingSongs(incomplete.length)}
                </button>
              ) : (
                t.notSent
              )}
            </p>
          </div>
          {sent ? (
            <span className="inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-likq-beam6 px-4 text-sm font-bold text-likq-ink">
              <MarkCheck className="h-4 w-4" />
              {t.status.complete}
            </span>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              className={`${pillSolid} shrink-0 disabled:cursor-not-allowed disabled:bg-likq-ink/25 disabled:shadow-none`}
            >
              {submitting
                ? t.saving
                : status === 'changed'
                  ? t.resubmit
                  : t.submit}
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}

const pillSolid =
  'inline-flex min-h-12 items-center justify-center rounded-full bg-likq-ink px-5 text-sm font-bold text-white shadow-[0_10px_30px_-18px_rgba(16,6,159,0.9)] transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-likq-ink'

function SaveLine({
  state,
  server,
  lang,
  t
}: {
  state: SaveState
  server: { content_updated_at: string | null } | null
  lang: 'th' | 'en'
  t: Dict
}) {
  if (state === 'error')
    return <p className="font-bold text-red-700">{t.saveFail}</p>
  if (state === 'pending' || state === 'saving')
    return <p className="font-bold text-likq-ink">{t.saving}</p>
  if (server?.content_updated_at)
    return (
      <p className="font-bold text-likq-ink">
        {t.saved(formatStamp(server.content_updated_at, lang))}
      </p>
    )
  return null
}

function BandInfoCard({
  draft,
  open,
  onToggle,
  onChange,
  token,
  bandId,
  onBusy,
  t
}: {
  draft: Draft
  open: boolean
  onToggle: () => void
  onChange: (patch: Partial<Draft>) => void
  token: string
  bandId: string
  onBusy: (busy: boolean) => void
  t: Dict
}) {
  const id = useId()
  const summary = [draft.contact_name, draft.screen?.filename]
    .filter(Boolean)
    .join(' · ')
  return (
    <li
      className={`rounded-[1.5rem] bg-white transition-shadow duration-300 ${
        open
          ? 'shadow-[inset_0_0_0_2px_#10069F,0_10px_36px_-20px_rgba(16,6,159,0.4)]'
          : 'shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)]'
      }`}
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={onToggle}
          className={`flex min-h-16 w-full items-center gap-3 rounded-[1.5rem] px-4 py-3 text-left ${focusRing}`}
        >
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
              open
                ? 'bg-likq-ink text-white'
                : 'bg-likq-lavender-pale text-likq-ink'
            }`}
          >
            <MarkMic className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-likq-ink">{t.bandInfo}</span>
            <span className="block truncate text-sm">
              {draft.mc_intro.trim()
                ? summary || draft.mc_intro
                : t.bandInfoMissing}
            </span>
          </span>
          {!open && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                draft.mc_intro.trim()
                  ? 'bg-likq-beam6 text-likq-ink'
                  : 'text-likq-obsidian ring-1 ring-inset ring-likq-ink/20'
              }`}
            >
              {draft.mc_intro.trim() ? t.ready : t.incomplete}
            </span>
          )}
          <MarkChevron
            className={`h-5 w-5 shrink-0 text-likq-ink transition-transform duration-300 motion-reduce:transition-none ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      </h2>
      <div id={`${id}-body`} hidden={!open} className="space-y-4 px-4 pb-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-name`} className={labelClass}>
              {t.contactName}
            </label>
            <input
              id={`${id}-name`}
              className={inputClass}
              value={draft.contact_name}
              maxLength={100}
              autoComplete="name"
              onChange={e => onChange({ contact_name: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`${id}-phone`} className={labelClass}>
              {t.contactPhone}
            </label>
            <input
              id={`${id}-phone`}
              className={`${inputClass} tabular-nums`}
              value={draft.contact_phone}
              maxLength={40}
              type="tel"
              autoComplete="tel"
              onChange={e => onChange({ contact_phone: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-mc`} className={labelClass}>
            {t.mcIntro}
          </label>
          <textarea
            id={`${id}-mc`}
            className={`${inputClass} min-h-28 resize-y leading-relaxed [field-sizing:content]`}
            value={draft.mc_intro}
            maxLength={2000}
            placeholder={t.mcHint}
            onChange={e => onChange({ mc_intro: e.target.value })}
          />
        </div>
        <div>
          <p className={labelClass}>{t.bandScreen}</p>
          <FileField
            token={token}
            bandId={bandId}
            kind="screen"
            value={draft.screen}
            onChange={screen => onChange({ screen })}
            onBusy={onBusy}
            t={t}
          />
          <p className="mt-1.5 text-sm">{t.bandScreenHint}</p>
        </div>
        <div>
          <label htmlFor={`${id}-note`} className={labelClass}>
            {t.note}
          </label>
          <textarea
            id={`${id}-note`}
            className={`${inputClass} min-h-24 resize-y leading-relaxed [field-sizing:content]`}
            value={draft.production_note}
            maxLength={2000}
            placeholder={t.bandNotePh}
            onChange={e => onChange({ production_note: e.target.value })}
          />
        </div>
      </div>
    </li>
  )
}

function EditorSkeleton() {
  return (
    <div aria-busy className="animate-pulse motion-reduce:animate-none">
      <div className="h-56 bg-gradient-to-b from-likq-ink to-likq-navy-deep" />
      <div className="mx-auto max-w-2xl space-y-2.5 px-4 pt-4">
        {[0, 1, 2, 3].map(i => (
          <div
            key={i}
            className="h-16 rounded-[1.5rem] bg-white shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)]"
          />
        ))}
      </div>
    </div>
  )
}
