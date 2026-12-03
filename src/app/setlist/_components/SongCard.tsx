'use client'

import React, { useEffect, useId, useState } from 'react'
import type { Media } from '../_lib/api'
import { formatDuration, parseDuration } from '../_lib/format'
import type { Dict } from '../_lib/i18n'
import { FileField } from './FileField'
import { focusRing, inputClass, labelClass } from './chrome'
import { MarkBin, MarkChevron, MarkDown, MarkUp } from './marks'

export type SongDraft = {
  key: string
  title: string
  durationText: string
  is_live: boolean
  bt: Media | null
  screen: Media | null
  note: string
}

export const songReady = (s: SongDraft) =>
  !!s.title.trim() &&
  parseDuration(s.durationText) !== null &&
  (s.is_live || !!s.bt)

/** A song is a card: collapsed it reads like a line of the run sheet, open it is the whole brief for that song. */
export function SongCard({
  anchorId,
  song,
  index,
  count,
  open,
  onToggle,
  onChange,
  onMove,
  onRemove,
  bandScreen,
  token,
  bandId,
  onBusy,
  t
}: {
  anchorId: string
  song: SongDraft
  index: number
  count: number
  open: boolean
  onToggle: () => void
  onChange: (patch: Partial<SongDraft>) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
  bandScreen: Media | null
  token: string
  bandId: string
  onBusy: (busy: boolean) => void
  t: Dict
}) {
  const id = useId()
  const [ownScreen, setOwnScreen] = useState(!!song.screen)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const sec = parseDuration(song.durationText)
  const ready = songReady(song)
  const durationInvalid = song.durationText.trim() !== '' && sec === null

  useEffect(() => {
    if (!confirmRemove) return
    const timer = setTimeout(() => setConfirmRemove(false), 3000)
    return () => clearTimeout(timer)
  }, [confirmRemove])

  const meta = [
    sec !== null ? formatDuration(sec) : null,
    song.is_live ? t.metaLive : song.bt ? t.metaBt : t.metaNoBt,
    song.screen ? t.metaScreenOwn : bandScreen ? t.metaScreenBand : null
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <li
      id={anchorId}
      className={`scroll-mt-4 rounded-[1.5rem] bg-white transition-shadow duration-300 ${
        open
          ? 'shadow-[inset_0_0_0_2px_#10069F,0_10px_36px_-20px_rgba(16,6,159,0.4)]'
          : 'shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)]'
      }`}
    >
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={onToggle}
          className={`flex min-h-16 w-full items-center gap-3 rounded-[1.5rem] px-4 py-3 text-left ${focusRing}`}
        >
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-nunito text-sm font-extrabold tabular-nums ${
              open
                ? 'bg-likq-ink text-white'
                : 'bg-likq-lavender-pale text-likq-ink'
            }`}
          >
            {index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={`block truncate font-bold ${song.title.trim() ? 'text-likq-ink' : 'text-likq-obsidian/70'}`}
            >
              {song.title.trim() || t.untitled}
            </span>
            <span className="block truncate text-sm">
              {open ? t.editing : meta || t.songN(index + 1)}
            </span>
          </span>
          {!open && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                ready
                  ? 'bg-likq-beam6 text-likq-ink'
                  : 'text-likq-obsidian ring-1 ring-inset ring-likq-ink/20'
              }`}
            >
              {ready ? t.ready : t.incomplete}
            </span>
          )}
          <MarkChevron
            className={`h-5 w-5 shrink-0 text-likq-ink transition-transform duration-300 motion-reduce:transition-none ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      </h3>

      {/* Hidden, not unmounted: closing a card must not cancel its upload. */}
      <div id={`${id}-body`} hidden={!open} className="space-y-4 px-4 pb-4">
        <div>
          <label htmlFor={`${id}-title`} className={labelClass}>
            {t.title}
          </label>
          <input
            id={`${id}-title`}
            data-song-title={song.key}
            className={inputClass}
            value={song.title}
            maxLength={200}
            autoComplete="off"
            onChange={e => onChange({ title: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-[6.5rem_1fr] gap-3">
          <div>
            <label htmlFor={`${id}-dur`} className={labelClass}>
              {t.duration}
            </label>
            <input
              id={`${id}-dur`}
              className={`${inputClass} tabular-nums ${durationInvalid ? '!border-red-600' : ''}`}
              inputMode="decimal"
              placeholder="3.40"
              value={song.durationText}
              aria-invalid={durationInvalid}
              aria-describedby={durationInvalid ? `${id}-dur-err` : undefined}
              onChange={e => onChange({ durationText: e.target.value })}
              onBlur={() =>
                sec !== null && onChange({ durationText: formatDuration(sec) })
              }
            />
          </div>
          <fieldset>
            <legend className={labelClass}>{t.mode}</legend>
            <div className="flex rounded-[14px] p-1 ring-1 ring-inset ring-likq-ink/25">
              {[
                { live: false, label: t.bt },
                { live: true, label: t.live }
              ].map(o => (
                <label
                  key={String(o.live)}
                  className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-[10px] px-2 text-center text-sm transition-colors duration-300 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-likq-ink ${
                    song.is_live === o.live
                      ? 'bg-likq-ink font-bold text-white'
                      : 'text-likq-ink'
                  }`}
                >
                  <input
                    type="radio"
                    name={`${id}-mode`}
                    className="sr-only"
                    checked={song.is_live === o.live}
                    onChange={() => onChange({ is_live: o.live })}
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        {durationInvalid && (
          <p
            id={`${id}-dur-err`}
            className="-mt-2 text-sm font-bold text-red-700"
          >
            {t.durationBad}
          </p>
        )}

        <div hidden={song.is_live}>
          <p className={labelClass}>{t.btFile}</p>
          <FileField
            token={token}
            bandId={bandId}
            kind="bt"
            value={song.bt}
            onChange={bt => onChange({ bt })}
            onBusy={onBusy}
            t={t}
          />
        </div>

        <div>
          <p className={labelClass}>{t.screenFile}</p>
          {ownScreen || song.screen ? (
            <>
              <FileField
                token={token}
                bandId={bandId}
                kind="screen"
                value={song.screen}
                onChange={screen => onChange({ screen })}
                onBusy={onBusy}
                t={t}
              />
              <button
                type="button"
                onClick={() => {
                  setOwnScreen(false)
                  onChange({ screen: null })
                }}
                className={`mt-1 min-h-9 text-sm text-likq-navy underline underline-offset-4 ${focusRing}`}
              >
                {t.backToBand}
              </button>
            </>
          ) : (
            <div className="rounded-[14px] bg-likq-lavender-pale px-3.5 py-3 text-sm">
              <p className="truncate">
                {bandScreen ? (
                  <>
                    {t.useBandScreen}:{' '}
                    <span className="font-bold text-likq-ink">
                      {bandScreen.filename}
                    </span>
                  </>
                ) : (
                  t.noScreen
                )}
              </p>
              <button
                type="button"
                onClick={() => setOwnScreen(true)}
                className={`mt-1 min-h-9 text-likq-navy underline underline-offset-4 ${focusRing}`}
              >
                {t.ownScreen}
              </button>
            </div>
          )}
        </div>

        <div>
          <label htmlFor={`${id}-note`} className={labelClass}>
            {t.note}
          </label>
          <textarea
            id={`${id}-note`}
            className={`${inputClass} min-h-20 resize-y leading-relaxed`}
            value={song.note}
            maxLength={1000}
            placeholder={t.notePh}
            onChange={e => onChange({ note: e.target.value })}
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
          <IconButton
            label={t.moveUp}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <MarkUp className="h-5 w-5" />
          </IconButton>
          <IconButton
            label={t.moveDown}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <MarkDown className="h-5 w-5" />
          </IconButton>
          <button
            type="button"
            onClick={() =>
              confirmRemove ? onRemove() : setConfirmRemove(true)
            }
            className={`ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition-colors duration-300 ${focusRing} ${
              confirmRemove
                ? 'bg-red-700 text-white'
                : 'text-red-700 hover:bg-red-50'
            }`}
          >
            <MarkBin className="h-4 w-4" />
            {confirmRemove ? t.removeConfirm : t.remove}
          </button>
        </div>
      </div>
    </li>
  )
}

function IconButton({
  label,
  disabled,
  onClick,
  children
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-11 w-11 place-items-center rounded-full text-likq-ink ring-1 ring-inset ring-likq-ink/20 transition-colors duration-300 hover:bg-likq-lavender-pale disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${focusRing}`}
    >
      {children}
    </button>
  )
}
