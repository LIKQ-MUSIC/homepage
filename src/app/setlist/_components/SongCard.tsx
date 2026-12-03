'use client'

import React, { useEffect, useId, useState } from 'react'
import type { Media, ScreenMode } from '../_lib/api'
import { formatDuration, parseDuration } from '../_lib/format'
import type { Dict } from '../_lib/i18n'
import { FileField } from './FileField'
import { focusRing, inputClass, labelClass } from './chrome'
import {
  MarkBin,
  MarkChevron,
  MarkDown,
  MarkGrip,
  MarkPlus,
  MarkUp
} from './marks'

/** `talk` is a Talk segment: no sound file, just a length, a screen and a note. */
export type Sound = 'bt' | 'combined' | 'live' | 'talk'

export type SectionDraft = { key: string; cue: string; media: Media | null }

export type SongDraft = {
  key: string
  title: string
  durationText: string
  sound: Sound
  bt: Media | null
  combined: Media | null
  screenMode: ScreenMode
  screen: Media | null
  sections: SectionDraft[]
  note: string
}

const MAX_SECTIONS = 20

let seq = 0
/** Client-side keys for list items that have no id yet. */
export const newKey = () => `k${Date.now().toString(36)}${(seq++).toString(36)}`

// Only the sound decides "ready": the screen is optional, an empty upload falls back to the band's file.
export const songReady = (s: SongDraft) =>
  parseDuration(s.durationText) !== null &&
  (s.sound === 'talk' ||
    (!!s.title.trim() &&
      (s.sound === 'live' || !!(s.sound === 'combined' ? s.combined : s.bt))))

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
  dragging,
  onDragStart,
  onDragEnd,
  onDragOver,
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
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onDragOver: (e: React.DragEvent<HTMLLIElement>) => void
  onRemove: () => void
  bandScreen: Media | null
  token: string
  bandId: string
  onBusy: (busy: boolean) => void
  t: Dict
}) {
  const id = useId()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const sec = parseDuration(song.durationText)
  const ready = songReady(song)
  const durationInvalid = song.durationText.trim() !== '' && sec === null

  useEffect(() => {
    if (!confirmRemove) return
    const timer = setTimeout(() => setConfirmRemove(false), 3000)
    return () => clearTimeout(timer)
  }, [confirmRemove])

  const talk = song.sound === 'talk'
  const soundMeta = talk
    ? null
    : song.sound === 'live'
      ? t.metaLive
      : song.sound === 'combined'
        ? song.combined
          ? t.metaCombined
          : t.metaNoCombined
        : song.bt
          ? t.metaBt
          : t.metaNoBt
  const screenMeta =
    song.sound === 'combined'
      ? null
      : song.screenMode === 'none'
        ? t.metaScreenNone
        : song.screenMode === 'sections'
          ? t.metaSections(song.sections.length)
          : song.screenMode === 'own' && song.screen
            ? t.metaScreenOwn
            : bandScreen
              ? t.metaScreenBand
              : null
  const meta = [
    sec !== null ? formatDuration(sec) : null,
    soundMeta,
    screenMeta
  ]
    .filter(Boolean)
    .join(' · ')

  const setSection = (key: string, patch: Partial<SectionDraft>) =>
    onChange({
      sections: song.sections.map(x => (x.key === key ? { ...x, ...patch } : x))
    })
  const addSection = () => {
    const key = newKey()
    onChange({ sections: [...song.sections, { key, cue: '', media: null }] })
    requestAnimationFrame(() =>
      document.getElementById(`${id}-cue-${key}`)?.focus()
    )
  }
  const setScreenMode = (screenMode: ScreenMode) =>
    onChange(
      screenMode === 'sections' && song.sections.length === 0
        ? { screenMode, sections: [{ key: newKey(), cue: '', media: null }] }
        : { screenMode }
    )

  return (
    <li
      id={anchorId}
      onDragOver={onDragOver}
      onDrop={e =>
        e.dataTransfer.types.includes('application/x-setlist-song') &&
        e.preventDefault()
      }
      className={`scroll-mt-4 rounded-[1.5rem] bg-white transition-[box-shadow,opacity] duration-300 ${dragging ? 'opacity-40' : ''} ${
        open
          ? 'shadow-[inset_0_0_0_2px_#10069F,0_10px_36px_-20px_rgba(16,6,159,0.4)]'
          : 'shadow-[inset_0_0_0_1px_rgba(16,6,159,0.12)]'
      }`}
    >
      <div className="flex items-center">
        {/* Mouse only: touch has no native drag, it reorders with the arrows. */}
        {count > 1 && (
          <span
            draggable
            aria-hidden
            title={t.dragToMove}
            onDragStart={e => {
              const li = e.currentTarget.closest('li')!
              const r = li.getBoundingClientRect()
              // A private type, so a drop on a text box never pastes anything.
              e.dataTransfer.setData('application/x-setlist-song', song.key)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setDragImage(
                li,
                e.clientX - r.left,
                e.clientY - r.top
              )
              onDragStart()
            }}
            onDragEnd={onDragEnd}
            className="-mr-2 hidden h-11 w-8 shrink-0 cursor-grab place-items-center text-likq-ink/45 hover:text-likq-ink active:cursor-grabbing [@media(hover:hover)_and_(pointer:fine)]:grid"
          >
            <MarkGrip className="h-5 w-5" />
          </span>
        )}
        <h3 className="min-w-0 flex-1">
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
                {song.title.trim() || (talk ? t.talk : t.untitled)}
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
        {/* Outside the toggle (no nested buttons), so reordering never needs the card open. */}
        {count > 1 && (
          <div className="flex shrink-0 gap-1 pr-3">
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
          </div>
        )}
      </div>

      {/* Hidden, not unmounted: closing a card must not cancel its upload. */}
      <div id={`${id}-body`} hidden={!open} className="space-y-4 px-4 pb-4">
        <div className="grid grid-cols-[1fr_6.5rem] gap-3">
          <div className="min-w-0">
            <label htmlFor={`${id}-title`} className={labelClass}>
              {talk ? t.talkTitle : t.title}
            </label>
            <input
              id={`${id}-title`}
              data-song-title={song.key}
              className={inputClass}
              placeholder={talk ? t.talk : undefined}
              value={song.title}
              maxLength={200}
              autoComplete="off"
              onChange={e => onChange({ title: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor={`${id}-dur`} className={labelClass}>
              {t.duration}
            </label>
            <input
              id={`${id}-dur`}
              data-song-dur={song.key}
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
        </div>
        {durationInvalid && (
          <p
            id={`${id}-dur-err`}
            className="-mt-2 text-sm font-bold text-red-700"
          >
            {t.durationBad}
          </p>
        )}

        {!talk && (
          <Choice
            name={`${id}-sound`}
            legend={t.mode}
            value={song.sound}
            onChange={sound => onChange({ sound })}
            options={[
              { value: 'bt', label: t.bt },
              { value: 'combined', label: t.combined },
              { value: 'live', label: t.live }
            ]}
          />
        )}

        {/* Every file field stays mounted while its mode is off: switching must not cancel an upload. */}
        <div hidden={song.sound !== 'bt'}>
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

        <div hidden={song.sound !== 'combined'}>
          <p className={labelClass}>{t.combinedFile}</p>
          <p className="-mt-1 mb-2 text-sm">{t.combinedHint}</p>
          <FileField
            token={token}
            bandId={bandId}
            kind="combined"
            value={song.combined}
            onChange={combined => onChange({ combined })}
            onBusy={onBusy}
            t={t}
          />
        </div>

        <div hidden={song.sound === 'combined'}>
          <Choice
            name={`${id}-screen`}
            legend={t.screenFile}
            value={song.screenMode}
            onChange={setScreenMode}
            options={[
              { value: 'own', label: t.screenOwn },
              { value: 'sections', label: t.screenSections },
              { value: 'band', label: t.screenBand },
              { value: 'none', label: t.screenNone }
            ]}
          />

          <div hidden={song.screenMode !== 'own'} className="mt-3">
            <FileField
              token={token}
              bandId={bandId}
              kind="screen"
              value={song.screen}
              onChange={screen => onChange({ screen })}
              onBusy={onBusy}
              t={t}
            />
            {!song.screen && bandScreen && (
              <p className="mt-1.5 break-words text-sm">
                {t.screenFallback(bandScreen.filename)}
              </p>
            )}
          </div>

          <div
            hidden={song.screenMode !== 'band'}
            className="mt-3 rounded-[14px] bg-likq-lavender-pale px-3.5 py-3 text-sm"
          >
            {bandScreen ? (
              <p className="truncate">
                {t.useBandScreen}:{' '}
                <span className="font-bold text-likq-ink">
                  {bandScreen.filename}
                </span>
              </p>
            ) : (
              <p>{t.screenBandMissing}</p>
            )}
          </div>

          <div hidden={song.screenMode !== 'sections'} className="mt-3">
            <ol className="space-y-5">
              {song.sections.map((x, i) => (
                <li key={x.key}>
                  <label htmlFor={`${id}-cue-${x.key}`} className={labelClass}>
                    {t.sectionCue(i + 1)}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id={`${id}-cue-${x.key}`}
                      className={inputClass}
                      value={x.cue}
                      maxLength={200}
                      autoComplete="off"
                      placeholder={i === 0 ? t.sectionFirstPh : t.sectionCuePh}
                      onChange={e => setSection(x.key, { cue: e.target.value })}
                    />
                    {song.sections.length > 1 && (
                      <IconButton
                        label={t.removeSection(i + 1)}
                        onClick={() =>
                          onChange({
                            sections: song.sections.filter(y => y.key !== x.key)
                          })
                        }
                      >
                        <MarkBin className="h-5 w-5" />
                      </IconButton>
                    )}
                  </div>
                  <div className="mt-2">
                    <FileField
                      token={token}
                      bandId={bandId}
                      kind="screen"
                      value={x.media}
                      onChange={media => setSection(x.key, { media })}
                      onBusy={onBusy}
                      t={t}
                    />
                  </div>
                </li>
              ))}
            </ol>
            {song.sections.length < MAX_SECTIONS && (
              <button
                type="button"
                onClick={addSection}
                className={`mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-likq-ink ring-1 ring-inset ring-likq-ink/25 transition-colors duration-300 hover:bg-likq-lavender-pale ${focusRing}`}
              >
                <MarkPlus className="h-4 w-4" />
                {t.addSection}
              </button>
            )}
          </div>
        </div>

        <div>
          <label htmlFor={`${id}-note`} className={labelClass}>
            {t.note}
          </label>
          <textarea
            id={`${id}-note`}
            className={`${inputClass} min-h-20 resize-y leading-relaxed [field-sizing:content]`}
            value={song.note}
            maxLength={1000}
            placeholder={talk ? t.talkNotePh : t.notePh}
            onChange={e => onChange({ note: e.target.value })}
          />
        </div>

        <div className="flex items-center gap-2 pt-1">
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
            {confirmRemove ? t.removeConfirm : talk ? t.removeTalk : t.remove}
          </button>
        </div>
      </div>
    </li>
  )
}

/** A small set of exclusive options drawn as one segmented control. */
function Choice<T extends string>({
  name,
  legend,
  value,
  options,
  onChange
}: {
  name: string
  legend: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <fieldset>
      <legend className={labelClass}>{legend}</legend>
      <div
        className={`grid gap-1 rounded-[14px] p-1 ring-1 ring-inset ring-likq-ink/25 ${
          options.length === 4 ? 'grid-cols-2' : 'grid-cols-3'
        }`}
      >
        {options.map(o => (
          <label
            key={o.value}
            className={`flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] px-2 text-center text-sm transition-colors duration-300 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-likq-ink ${
              value === o.value
                ? 'bg-likq-ink font-bold text-white'
                : 'text-likq-ink hover:bg-likq-lavender-pale'
            }`}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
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
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-likq-ink ring-1 ring-inset ring-likq-ink/20 transition-colors duration-300 hover:bg-likq-lavender-pale disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${focusRing}`}
    >
      {children}
    </button>
  )
}
