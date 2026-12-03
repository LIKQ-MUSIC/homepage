'use client'

import React from 'react'
import { formatDuration } from '../_lib/format'
import type { Dict } from '../_lib/i18n'

// Beam ramp from blue-violet to the pale glow; the deepest stops vanish on the ink lane.
const RAMP = ['#5766E0', '#9B6BE8', '#C075E4', '#E0C4F2']

type Seg = { key: string; sec: number; label: string }

/**
 * The set as a beam of light filling toward the band's slot. Each segment is a
 * song (tap to open it); the white tick is the slot length; anything past it is
 * hatched red.
 */
export function BeamMeter({
  songs,
  slotSec,
  onPick,
  t
}: {
  songs: Seg[]
  slotSec: number | null
  onPick?: (key: string) => void
  t: Dict
}) {
  const total = songs.reduce((s, x) => s + x.sec, 0)
  const scale = Math.max(total, slotSec ?? 0) || 1
  const over = slotSec ? total - slotSec : 0

  return (
    <div>
      <div
        className="relative flex h-3.5 gap-0.5 rounded-full bg-white/15"
        role="img"
        aria-label={`${t.meterLabel}: ${slotSec ? t.meterOf(formatDuration(total), formatDuration(slotSec)) : t.meterTotal(formatDuration(total))}`}
      >
        {songs.map((s, i) =>
          s.sec > 0 ? (
            <button
              key={s.key}
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => onPick?.(s.key)}
              title={`${s.label} ${formatDuration(s.sec)}`}
              className="relative h-full before:absolute before:inset-x-0 before:-inset-y-4 before:content-[''] first:rounded-l-full last:rounded-r-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
              style={{
                width: `${(s.sec / scale) * 100}%`,
                background: RAMP[i % RAMP.length]
              }}
            />
          ) : null
        )}
        {slotSec && over > 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 rounded-r-full"
            style={{
              left: `${(slotSec / scale) * 100}%`,
              background:
                'repeating-linear-gradient(135deg, #F87171 0 4px, rgba(248,113,113,0.35) 4px 8px)'
            }}
          />
        )}
        {slotSec && (
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-1 -top-1 w-0.5 rounded-full bg-white"
            style={{ left: `calc(${(slotSec / scale) * 100}% - 1px)` }}
          />
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm tabular-nums text-white/90">
        <span>
          {slotSec
            ? t.meterOf(formatDuration(total), formatDuration(slotSec))
            : t.meterTotal(formatDuration(total))}
        </span>
        {slotSec &&
          (over > 0 ? (
            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800">
              {t.over(formatDuration(over))}
            </span>
          ) : (
            <span>{t.left(formatDuration(-over))}</span>
          ))}
      </div>
    </div>
  )
}
