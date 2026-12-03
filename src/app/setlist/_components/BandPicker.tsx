'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import React from 'react'
import { isNotFound, setlistApi } from '../_lib/api'
import { formatDate, formatDuration, stageTime } from '../_lib/format'
import { useLang } from '../_lib/i18n'
import {
  HeaderLane,
  LangSwitch,
  Notice,
  StatusBadge,
  focusRing
} from './chrome'
import { MarkChevron } from './marks'

/** The page the group-chat link opens: every band in running order, tap yours. */
export function BandPicker({ token }: { token: string }) {
  const { lang, t } = useLang()
  const query = useQuery({
    queryKey: ['setlist-event', token],
    queryFn: () => setlistApi.event(token),
    retry: (n, e) => !isNotFound(e) && n < 2,
    // Back from a band page: show the cached list at once, then its fresh statuses.
    refetchOnMount: 'always'
  })

  if (query.isError) {
    return (
      <Notice
        title={isNotFound(query.error) ? t.notFound : t.loadError}
        hint={isNotFound(query.error) ? t.notFoundHint : undefined}
      />
    )
  }

  const data = query.data
  const done = data?.bands.filter(b => b.status === 'complete').length ?? 0

  return (
    <div className="pb-16">
      <HeaderLane>
        <div className="flex justify-end">
          <LangSwitch />
        </div>
        {data ? (
          <>
            <h1 className="font-nunito font-light leading-[1.14] tracking-[-0.01em] mt-3 text-4xl">
              {data.event.name}
            </h1>
            <p className="mt-2 text-sm text-white/90">
              {[
                data.event.event_date &&
                  formatDate(data.event.event_date, lang),
                data.bands.length > 0 && t.doneCount(done, data.bands.length)
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </>
        ) : (
          <div className="mt-3 h-20 animate-pulse rounded-2xl bg-white/10 motion-reduce:animate-none" />
        )}
      </HeaderLane>

      <main className="mx-auto w-full max-w-2xl px-4 pt-6 md:px-8">
        <h2 className="text-2xl font-bold text-likq-ink">{t.pickTitle}</h2>
        <p className="mt-1 leading-relaxed">{t.pickHint}</p>

        {!data ? (
          <div className="mt-5 space-y-2.5" aria-busy>
            {[0, 1, 2, 3, 4].map(i => (
              <div
                key={i}
                className="h-[4.5rem] animate-pulse rounded-[1.5rem] bg-white shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)] motion-reduce:animate-none"
              />
            ))}
          </div>
        ) : data.bands.length === 0 ? (
          <p className="mt-8 rounded-[1.5rem] bg-white px-5 py-8 text-center shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)]">
            {t.emptyEvent}
          </p>
        ) : (
          <ul className="mt-5 space-y-2.5">
            {data.bands.map(b => (
              <li key={b.id}>
                <Link
                  href={`/setlist/${token}/${b.id}`}
                  className={`group flex min-h-[4.5rem] items-center gap-4 rounded-[1.5rem] bg-white px-4 py-3 shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)] transition-shadow duration-300 hover:shadow-[inset_0_0_0_2px_#10069F] ${focusRing}`}
                >
                  <span className="w-12 shrink-0 font-nunito text-lg font-bold tabular-nums text-likq-ink">
                    {stageTime(b.stage_time) ?? ''}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-bold text-likq-ink">
                      {b.name}
                    </span>
                    <span className="block text-sm tabular-nums">
                      {b.song_count > 0
                        ? `${t.songsCount(b.song_count)} · ${formatDuration(b.total_sec)}`
                        : b.set_minutes
                          ? t.minutes(b.set_minutes)
                          : ''}
                    </span>
                  </span>
                  <StatusBadge status={b.status} t={t} />
                  <MarkChevron className="h-5 w-5 shrink-0 -rotate-90 text-likq-ink" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data && data.bands.length > 0 && (
          <p className="mt-6 text-center text-sm">{t.missingBand}</p>
        )}
      </main>
    </div>
  )
}
