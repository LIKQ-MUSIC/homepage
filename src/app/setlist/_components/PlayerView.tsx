'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore
} from 'react'
import { isNotFound, setlistApi, type Media } from '../_lib/api'
import { formatBytes, formatDate, formatDuration, stageTime } from '../_lib/format'
import { useLang, type Dict } from '../_lib/i18n'
import {
  enableOfflinePage,
  keepStorage,
  offlineSupported,
  removeTracks,
  saveTrack,
  savedUrls,
  storageEstimate,
  trackSrc
} from '../_lib/offline'
import {
  afterEnd,
  buildQueue,
  nextPlayable,
  prevPlayable,
  type QueueItem
} from '../_lib/queue'
import { LangSwitch, Notice } from './chrome'
import {
  MarkAlert,
  MarkBack,
  MarkClose,
  MarkDownload,
  MarkMic,
  MarkNext,
  MarkOffline,
  MarkPause,
  MarkPlay,
  MarkPrev,
  MarkSaved
} from './marks'

const ring =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
const pill = `inline-flex min-h-11 items-center gap-2 rounded-full border border-white/45 px-5 text-sm font-bold text-white transition-colors duration-300 hover:bg-white hover:text-likq-ink disabled:pointer-events-none disabled:opacity-60 ${ring}`

const subscribeOnline = (fn: () => void) => {
  window.addEventListener('online', fn)
  window.addEventListener('offline', fn)
  return () => {
    window.removeEventListener('online', fn)
    window.removeEventListener('offline', fn)
  }
}
const useOnline = () =>
  useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)

/** The sound desk's player: every track of the day in running order, saved to the laptop for a venue without internet. */
export function PlayerView({ token }: { token: string }) {
  const { lang, t } = useLang()
  const query = useQuery({
    queryKey: ['setlist-production', token],
    queryFn: () => setlistApi.production(token),
    retry: (n, e) => !isNotFound(e) && n < 2,
    refetchInterval: 60_000,
    // Still asks while offline, so the offline worker can answer from its copy.
    networkMode: 'offlineFirst'
  })
  const data = query.data
  const queue = useMemo(() => buildQueue(data?.bands ?? []), [data])
  const online = useOnline()
  const store = useSavedTracks(t)
  const player = usePlayer(queue, t, online, data?.event.name ?? '')

  const shellSaved = useRef(false)
  useEffect(() => {
    if (!data || shellSaved.current) return
    shellSaved.current = true
    enableOfflinePage(`/setlist/production/${token}`).catch(() => {})
  }, [data, token])

  if (query.isError && !data) {
    return (
      <Notice
        title={isNotFound(query.error) ? t.notFound : t.loadError}
        hint={isNotFound(query.error) ? t.notFoundHint : undefined}
      />
    )
  }

  const tracks = queue.flatMap(i => (i.media ? [i.media] : []))
  const savedCount = tracks.filter(m => store.saved.has(m.url)).length

  return (
    <div className="min-h-dvh bg-likq-ink pb-56 text-white selection:bg-likq-beam6 selection:text-likq-ink">
      <header>
        <div className="mx-auto w-full max-w-5xl px-5 pb-7 pt-4 md:px-8">
          <div className="flex items-center justify-between gap-3">
            <Link
              href={`/setlist/production/${token}`}
              className={`-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-sm font-bold text-white/90 transition-colors duration-300 hover:text-white ${ring}`}
            >
              <MarkBack className="h-4 w-4" />
              {t.playerBack}
            </Link>
            <LangSwitch />
          </div>
          <h1 className="mt-3 font-nunito text-4xl font-light leading-[1.14] tracking-[-0.01em]">
            {t.playerTitle}
          </h1>
          {data ? (
            <>
              <p className="mt-2 text-sm text-white/90">
                {[
                  data.event.name,
                  data.event.event_date && formatDate(data.event.event_date, lang),
                  t.playerSummary(tracks.length, savedCount)
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {offlineSupported() && (
                <SaveControls
                  tracks={tracks}
                  store={store}
                  t={t}
                  big
                  doneLabel={t.savedAll}
                  saveLabel={t.saveAll}
                  removeLabel={t.removeAll}
                />
              )}
              {store.estimate && (
                <p className="mt-3 text-sm text-white/85">
                  {t.storage(formatBytes(store.estimate.used), formatBytes(store.estimate.free))}
                </p>
              )}
              {store.notice && (
                <p role="alert" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-likq-beam6">
                  <MarkAlert className="h-4 w-4 shrink-0" />
                  {store.notice}
                </p>
              )}
            </>
          ) : (
            <div className="mt-3 h-16 animate-pulse rounded-2xl bg-white/10 motion-reduce:animate-none" />
          )}
          {!online && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-likq-beam6 px-4 py-2 text-sm font-bold text-likq-ink">
              <MarkOffline className="h-4 w-4 shrink-0" />
              {t.offlineNow}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl space-y-4 px-4 pt-6 md:px-8">
        {(data?.bands ?? []).map((band, bi) => {
          const rows = queue.filter(i => i.bandIndex === bi)
          const bandTracks = rows.flatMap(i => (i.media ? [i.media] : []))
          let n = 0
          return (
            <section
              key={band.id}
              aria-labelledby={`band-${band.id}`}
              className="rounded-[1.75rem] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)] md:p-5"
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
                {stageTime(band.stage_time) && (
                  <span className="font-nunito text-2xl tabular-nums text-white/90">
                    {stageTime(band.stage_time)}
                  </span>
                )}
                <h2 id={`band-${band.id}`} className="min-w-0 font-nunito text-2xl font-light">
                  {band.name}
                </h2>
                {offlineSupported() && bandTracks.length > 0 && (
                  <div className="ml-auto">
                    <SaveControls
                      tracks={bandTracks}
                      store={store}
                      t={t}
                      doneLabel={t.savedBand}
                      saveLabel={t.saveBand}
                      removeLabel={t.removeBand(band.name)}
                    />
                  </div>
                )}
              </div>
              {rows.length === 0 ? (
                <p className="mt-2 px-1 text-sm text-white/85">{t.noSongs}</p>
              ) : (
                <ol className="mt-3 space-y-1">
                  {rows.map(item => {
                    if (!item.song.is_talk) n++
                    return (
                      <TrackRow
                        key={item.key}
                        item={item}
                        number={item.song.is_talk ? null : n}
                        player={player}
                        store={store}
                        online={online}
                        t={t}
                      />
                    )
                  })}
                </ol>
              )}
            </section>
          )
        })}
      </main>

      <Transport player={player} t={t} />
    </div>
  )
}

/* ---------- saving to the device ---------- */

type Store = ReturnType<typeof useSavedTracks>

function useSavedTracks(t: Dict) {
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<Record<string, number>>({})
  const [queued, setQueued] = useState<string[]>([])
  const [failed, setFailed] = useState<Set<string>>(new Set())
  const [estimate, setEstimate] = useState<{ used: number; free: number } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const pending = useRef<Media[]>([])
  const running = useRef(false)
  const abort = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    setSaved(await savedUrls())
    setEstimate(await storageEstimate())
  }, [])
  useEffect(() => {
    refresh().catch(() => {})
  }, [refresh])

  const pump = useCallback(async () => {
    if (running.current) return
    running.current = true
    while (pending.current.length) {
      const m = pending.current[0]
      const ctl = new AbortController()
      abort.current = ctl
      let last = -1
      try {
        await saveTrack(
          m.url,
          m.size,
          m.content_type,
          f => {
            const pct = Math.floor(f * 100)
            if (pct !== last) {
              last = pct
              setProgress(p => ({ ...p, [m.url]: f }))
            }
          },
          ctl.signal
        )
        setSaved(s => new Set(s).add(m.url))
      } catch {
        if (ctl.signal.aborted) break
        setFailed(s => new Set(s).add(m.url))
      } finally {
        setProgress(({ [m.url]: _, ...rest }) => rest)
      }
      pending.current.shift()
      setQueued(pending.current.map(x => x.url))
    }
    running.current = false
    setEstimate(await storageEstimate())
  }, [])

  const save = useCallback(
    async (medias: Media[]) => {
      setNotice(null)
      const known = new Set(pending.current.map(m => m.url))
      const current = await savedUrls()
      const todo = medias.filter(m => !current.has(m.url) && !known.has(m.url))
      if (!todo.length) return
      const est = await storageEstimate()
      const need = todo.reduce((a, m) => a + m.size, 0)
      if (est && need > est.free) {
        setNotice(t.noSpace(formatBytes(need), formatBytes(est.free)))
        return
      }
      keepStorage()
      setFailed(s => {
        const next = new Set(s)
        todo.forEach(m => next.delete(m.url))
        return next
      })
      pending.current.push(...todo)
      setQueued(pending.current.map(x => x.url))
      pump()
    },
    [pump, t]
  )

  const stop = useCallback(() => {
    pending.current = []
    abort.current?.abort()
    setQueued([])
  }, [])

  const remove = useCallback(
    async (urls: string[]) => {
      await removeTracks(urls)
      await refresh()
    },
    [refresh]
  )

  return { saved, progress, queued, failed, estimate, notice, save, stop, remove }
}

function SaveControls({
  tracks,
  store,
  t,
  big,
  saveLabel,
  doneLabel,
  removeLabel
}: {
  tracks: Media[]
  store: Store
  t: Dict
  big?: boolean
  saveLabel: (size: string) => string
  doneLabel: string
  removeLabel: string
}) {
  const savedHere = tracks.filter(m => store.saved.has(m.url))
  const busy = tracks.some(m => store.queued.includes(m.url))
  const left = tracks.filter(m => !store.saved.has(m.url))
  const size = formatBytes(left.reduce((a, m) => a + m.size, 0))
  const wrap = big ? 'mt-5 flex flex-wrap items-center gap-3' : 'flex flex-wrap items-center justify-end gap-2'

  return (
    <div className={wrap}>
      {busy ? (
        <>
          <span className="inline-flex min-h-11 items-center gap-2 text-sm font-bold tabular-nums">
            <Spinner />
            {t.savingTracks(savedHere.length, tracks.length)}
          </span>
          <button type="button" onClick={store.stop} className={pill}>
            <MarkClose className="h-4 w-4" />
            {t.stopSaving}
          </button>
        </>
      ) : left.length === 0 ? (
        <span className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-likq-beam6">
          <MarkSaved className="h-5 w-5" />
          {doneLabel}
        </span>
      ) : (
        <button type="button" onClick={() => store.save(left)} className={pill}>
          <MarkDownload className="h-4 w-4" />
          {saveLabel(size)}
        </button>
      )}
      {savedHere.length > 0 && !busy && (
        <button
          type="button"
          onClick={() => store.remove(savedHere.map(m => m.url))}
          aria-label={removeLabel}
          title={removeLabel}
          className={`inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-white/85 underline-offset-4 transition-colors duration-300 hover:text-white hover:underline ${ring}`}
        >
          {big ? removeLabel : t.removeBandShort}
        </button>
      )}
    </div>
  )
}

const Spinner = () => (
  <span
    aria-hidden
    className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white motion-reduce:animate-none"
  />
)

/* ---------- one row ---------- */

function TrackRow({
  item,
  number,
  player,
  store,
  online,
  t
}: {
  item: QueueItem
  number: number | null
  player: Player
  store: Store
  online: boolean
  t: Dict
}) {
  const { song, media } = item
  const isCue = player.cueKey === item.key
  const playingHere = isCue && player.playing
  const saved = !!media && store.saved.has(media.url)
  const unreachable = !!media && !online && !saved
  const title = song.title || (song.is_talk ? t.talk : '')

  const kind = song.is_talk
    ? t.talk
    : song.is_live
      ? t.metaLive
      : !media
        ? t.noSound
        : song.is_combined
          ? t.metaCombined
          : t.metaBt

  return (
    <li
      className={`grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-2xl px-1.5 py-1.5 transition-colors duration-300 sm:grid-cols-[2.75rem_1.25rem_minmax(0,1fr)_3rem_9.5rem] ${
        isCue ? 'bg-white/10 shadow-[inset_0_0_0_1px_rgba(224,196,242,0.6)]' : ''
      }`}
    >
      {media ? (
        <button
          type="button"
          disabled={unreachable}
          aria-label={playingHere ? t.pause : t.playTrack(title)}
          onClick={() => (playingHere ? player.pause() : player.cue(item.key, true))}
          className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-300 disabled:opacity-40 ${ring} ${
            isCue
              ? 'bg-white text-likq-ink'
              : 'text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)] hover:bg-white hover:text-likq-ink'
          }`}
        >
          {playingHere ? <MarkPause className="h-5 w-5" /> : <MarkPlay className="h-5 w-5" />}
        </button>
      ) : (
        <span className="flex h-11 w-11 items-center justify-center text-white/85">
          {song.is_live && <MarkMic className="h-5 w-5" />}
        </span>
      )}
      <span className="hidden text-right text-sm tabular-nums text-white/85 sm:block">
        {number ?? ''}
      </span>
      <div className="min-w-0">
        <p className={`truncate ${media ? 'font-bold text-white' : 'text-white/85'}`}>{title}</p>
        <p className="text-xs text-white/85">
          {kind}
          {isCue && (
            <span className="font-bold text-likq-beam6"> · {playingHere ? t.nowPlaying : t.cued}</span>
          )}
        </p>
      </div>
      <span className="hidden text-right text-sm tabular-nums text-white/85 sm:block">
        {song.duration_sec ? formatDuration(song.duration_sec) : ''}
      </span>
      <div className="flex justify-end">
        {media && offlineSupported() && (
          <SaveCell media={media} title={title} store={store} online={online} t={t} />
        )}
      </div>
    </li>
  )
}

function SaveCell({
  media,
  title,
  store,
  online,
  t
}: {
  media: Media
  title: string
  store: Store
  online: boolean
  t: Dict
}) {
  const f = store.progress[media.url]
  if (store.saved.has(media.url)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-likq-beam6">
        <MarkSaved className="h-5 w-5" />
        {t.savedOne}
      </span>
    )
  }
  if (f !== undefined || store.queued.includes(media.url)) {
    const pct = Math.round((f ?? 0) * 100)
    return (
      <span className="inline-flex items-center gap-2 text-sm tabular-nums text-white/90">
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/15">
          <span
            className="block h-full rounded-full bg-likq-beam6 transition-[width] duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </span>
        <span className="w-9 text-right">{pct}%</span>
      </span>
    )
  }
  if (!online) return <span className="text-sm text-white/85">{t.needsNet}</span>
  const failed = store.failed.has(media.url)
  return (
    <button
      type="button"
      onClick={() => store.save([media])}
      aria-label={failed ? t.trackSaveFail : t.saveOne(title)}
      title={failed ? t.trackSaveFail : t.saveOne(title)}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold transition-colors duration-300 hover:bg-white hover:text-likq-ink ${ring} ${
        failed ? 'text-likq-beam6' : 'text-white/90'
      }`}
    >
      {failed ? <MarkAlert className="h-4 w-4" /> : <MarkDownload className="h-4 w-4" />}
      <span className="tabular-nums">{failed ? t.retry : formatBytes(media.size)}</span>
    </button>
  )
}

/* ---------- playback ---------- */

type Player = ReturnType<typeof usePlayer>

const AUTO_KEY = 'likq-setlist-auto'

function usePlayer(queue: QueueItem[], t: Dict, online: boolean, eventName: string) {
  const el = useRef<HTMLVideoElement | null>(null)
  const [cueKey, setCueKey] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [auto, setAutoState] = useState(false)
  const loaded = useRef<{ key: string; src: string; local: boolean } | null>(null)
  const seq = useRef(0)

  useEffect(() => setAutoState(localStorage.getItem(AUTO_KEY) === '1'), [])
  const setAuto = (v: boolean) => {
    localStorage.setItem(AUTO_KEY, v ? '1' : '0')
    setAutoState(v)
  }

  const index = queue.findIndex(i => i.key === cueKey)
  const item = index >= 0 ? queue[index] : null

  const load = useCallback(
    async (next: QueueItem, play: boolean) => {
      const v = el.current
      if (!v || !next.media) return
      const mine = ++seq.current
      setError(null)
      const { src, local } = await trackSrc(next.media.url)
      if (mine !== seq.current) {
        if (local) URL.revokeObjectURL(src)
        return
      }
      if (loaded.current?.local) URL.revokeObjectURL(loaded.current.src)
      loaded.current = { key: next.key, src, local }
      setTime(0)
      setDuration(next.song.duration_sec ?? 0)
      v.src = src
      v.load()
      if (play) await v.play().catch(() => {})
    },
    []
  )

  const cue = useCallback(
    (key: string, play: boolean) => {
      const next = queue.find(i => i.key === key)
      if (!next?.media) return
      setCueKey(key)
      load(next, play)
    },
    [queue, load]
  )

  const pause = useCallback(() => el.current?.pause(), [])

  const toggle = useCallback(() => {
    const v = el.current
    if (!v) return
    if (!item) {
      const first = nextPlayable(queue, -1)
      if (first !== -1) cue(queue[first].key, true)
      return
    }
    if (!v.paused) return v.pause()
    if (loaded.current?.key !== item.key) return void load(item, true)
    v.play().catch(() => {})
  }, [item, queue, cue, load])

  const step = useCallback(
    (dir: 1 | -1) => {
      const v = el.current
      if (dir === -1 && v && v.currentTime > 3) {
        v.currentTime = 0
        return
      }
      const i = dir === 1 ? nextPlayable(queue, index) : prevPlayable(queue, index)
      if (i !== -1) cue(queue[i].key, !!v && !v.paused)
    },
    [queue, index, cue]
  )

  const seek = (sec: number) => {
    if (el.current) el.current.currentTime = sec
  }

  // Media element events.
  const latest = useRef({ queue, index, auto, online })
  latest.current = { queue, index, auto, online }
  useEffect(() => {
    const v = el.current
    if (!v) return
    const onTime = () => setTime(v.currentTime)
    const onDur = () => Number.isFinite(v.duration) && setDuration(v.duration)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onEnded = () => {
      const { queue: q, index: i, auto: a } = latest.current
      if (i < 0) return
      const r = afterEnd(q, i, a)
      if (r.cue === i) {
        v.currentTime = 0
        return
      }
      setCueKey(q[r.cue].key)
      load(q[r.cue], r.play)
    }
    const onError = () => {
      if (!v.getAttribute('src')) return
      setPlaying(false)
      setError(!latest.current.online && !loaded.current?.local ? t.playErrorOffline : t.playError)
    }
    v.addEventListener('timeupdate', onTime)
    v.addEventListener('durationchange', onDur)
    v.addEventListener('play', onPlay)
    v.addEventListener('pause', onPause)
    v.addEventListener('ended', onEnded)
    v.addEventListener('error', onError)
    return () => {
      v.removeEventListener('timeupdate', onTime)
      v.removeEventListener('durationchange', onDur)
      v.removeEventListener('play', onPlay)
      v.removeEventListener('pause', onPause)
      v.removeEventListener('ended', onEnded)
      v.removeEventListener('error', onError)
    }
  }, [load, t])

  // Space plays and pauses from anywhere on the page, except while typing.
  const keys = useRef({ toggle })
  keys.current = { toggle }
  useEffect(() => {
    const typing = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement &&
      (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) &&
      (e.target as HTMLInputElement).type !== 'range'
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || typing(e)) return
      e.preventDefault()
      keys.current.toggle()
    }
    // A focused button would also click itself on keyup.
    const up = (e: KeyboardEvent) => e.code === 'Space' && !typing(e) && e.preventDefault()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // Laptop media keys and the lock screen.
  const steps = useRef(step)
  steps.current = step
  useEffect(() => {
    const ms = navigator.mediaSession
    if (!ms || !item) return
    ms.metadata = new MediaMetadata({
      title: item.song.title,
      artist: item.band.name,
      album: eventName
    })
  }, [item, eventName])
  useEffect(() => {
    const ms = navigator.mediaSession
    if (!ms) return
    ms.setActionHandler('play', () => keys.current.toggle())
    ms.setActionHandler('pause', () => el.current?.pause())
    ms.setActionHandler('nexttrack', () => steps.current(1))
    ms.setActionHandler('previoustrack', () => steps.current(-1))
  }, [])

  useEffect(
    () => () => {
      if (loaded.current?.local) URL.revokeObjectURL(loaded.current.src)
    },
    []
  )

  return { el, cueKey, item, playing, time, duration, error, auto, setAuto, cue, pause, toggle, step, seek }
}

/* ---------- transport ---------- */

function Transport({ player: p, t }: { player: Player; t: Dict }) {
  const left = Math.max(0, p.duration - p.time)
  const pct = p.duration ? Math.min(100, (p.time / p.duration) * 100) : 0

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 bg-likq-navy-deep shadow-[0_-1px_0_rgba(255,255,255,0.15),0_-18px_40px_-24px_rgba(6,3,60,0.85)]">
      <video ref={p.el} playsInline preload="auto" className="hidden" />
      <div className="mx-auto w-full max-w-5xl px-5 pb-4 pt-3 md:px-8">
        <div className="flex items-end gap-4">
          <span className="w-12 pb-0.5 text-sm tabular-nums text-white/90">{formatDuration(p.time)}</span>
          <div className="relative flex-1 py-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-white rounded-full">
            <div className="h-2 overflow-hidden rounded-full bg-white/15">
              {/* The track's progress is the beam filling toward its end. */}
              <div
                className="h-full rounded-full bg-gradient-to-r from-likq-beam3 to-likq-beam6"
                style={{ width: `${pct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={p.duration || 0}
              step={0.1}
              value={Math.min(p.time, p.duration || 0)}
              disabled={!p.item}
              onChange={e => p.seek(Number(e.target.value))}
              aria-label={t.seek}
              aria-valuetext={`${formatDuration(p.time)} / ${formatDuration(p.duration)}`}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
            />
          </div>
          <span className="text-right" aria-label={`${t.remaining} ${formatDuration(left)}`}>
            <span className="block text-xs text-white/85">{t.remaining}</span>
            <span className="block font-nunito text-3xl leading-none tabular-nums">
              -{formatDuration(left)}
            </span>
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="min-w-0" aria-live="polite">
            {p.item ? (
              <>
                <p className="truncate text-sm text-white/85">{p.item.band.name}</p>
                <p className="truncate font-bold">{p.item.song.title}</p>
              </>
            ) : (
              <p className="text-sm text-white/85">{t.pickTrack}</p>
            )}
            {p.error && (
              <p role="alert" className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-likq-beam6">
                <MarkAlert className="h-4 w-4 shrink-0" />
                {p.error}
              </p>
            )}
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => p.step(-1)}
                aria-label={t.prevTrack}
                className={`flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors duration-300 hover:bg-white/10 ${ring}`}
              >
                <MarkPrev className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={p.toggle}
                aria-label={p.playing ? t.pause : t.play}
                className={`flex h-14 w-14 items-center justify-center rounded-full bg-white text-likq-ink transition-transform duration-300 hover:-translate-y-0.5 active:translate-y-0 ${ring}`}
              >
                {p.playing ? <MarkPause className="h-6 w-6" /> : <MarkPlay className="h-6 w-6 translate-x-px" />}
              </button>
              <button
                type="button"
                onClick={() => p.step(1)}
                aria-label={t.nextTrack}
                className={`flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors duration-300 hover:bg-white/10 ${ring}`}
              >
                <MarkNext className="h-5 w-5" />
              </button>
            </div>
            <span className="hidden text-xs text-white/85 lg:block">{t.spaceHint}</span>
          </div>

          <div className="flex flex-col items-start gap-1 md:items-end">
            <span id="when-ends" className="text-xs text-white/85">{t.whenEnds}</span>
            <div role="group" aria-labelledby="when-ends" className="flex rounded-full p-0.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)]">
              {([false, true] as const).map(v => (
                <button
                  key={String(v)}
                  type="button"
                  aria-pressed={p.auto === v}
                  onClick={() => p.setAuto(v)}
                  className={`min-h-11 rounded-full px-4 text-sm font-bold transition-colors duration-300 ${ring} ${
                    p.auto === v ? 'bg-white text-likq-ink' : 'text-white/90 hover:text-white'
                  }`}
                >
                  {v ? t.modeAuto : t.modeStop}
                </button>
              ))}
            </div>
            {p.auto && <span className="max-w-xs text-xs text-white/85 md:text-right">{t.autoHint}</span>}
          </div>
        </div>
      </div>
    </div>
  )
}
