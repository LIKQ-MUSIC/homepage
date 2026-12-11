'use client'

import React, { createContext, useEffect, useRef, useState } from 'react'
import type { Media } from '../_lib/api'
import { formatBytes, previewKind } from '../_lib/format'
import type { Dict } from '../_lib/i18n'
import { focusRing } from './chrome'
import { MarkClose, MarkDownload } from './marks'

export type PreviewItem = { media: Media; title: string }

/** Any file row on the page opens the one preview window through this. */
export const OpenPreview = createContext<(item: PreviewItem) => void>(() => {})

/** Watch, listen to or look at one file without downloading it. */
export function PreviewDialog({
  item: { media, title },
  t,
  onClose
}: {
  item: PreviewItem
  t: Dict
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [problem, setProblem] = useState<'failed' | 'soundOnly' | null>(null)
  const kind = previewKind(media)
  const fail = () => setProblem('failed')

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    const player = dialog?.querySelector<HTMLMediaElement>('video, audio')
    // Otherwise the close button has focus, and Space closes instead of pausing.
    player?.focus()
    // Not `autoPlay`: it waits until the clip could play to the end without a
    // stop, which a slow connection never reaches. A refusal leaves the controls.
    player?.play().catch(() => {})
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // The content covers the whole box, so only the backdrop hits the dialog itself.
      onClick={e => e.target === e.currentTarget && e.currentTarget.close()}
      aria-labelledby="preview-title"
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain rounded-[1.75rem] bg-white p-0 text-likq-obsidian shadow-[0_40px_90px_-30px_rgba(16,6,159,0.6)] backdrop:bg-likq-ink/70 animate-scale-in print:hidden ${
        kind === 'audio' ? 'max-w-lg' : 'max-w-4xl'
      }`}
    >
      <div>
        <div className="flex items-start gap-3 py-4 pl-5 pr-3 md:pl-6">
          <div className="min-w-0 flex-1 pt-2">
            <h2
              id="preview-title"
              className="break-words text-lg font-bold leading-snug text-likq-ink"
            >
              {title}
            </h2>
            <p className="mt-0.5 break-words text-sm">{media.filename}</p>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label={t.close}
            title={t.close}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-likq-ink transition-colors duration-300 hover:bg-likq-lavender-pale ${focusRing}`}
          >
            <MarkClose className="h-5 w-5" />
          </button>
        </div>

        {problem !== 'failed' && kind === 'video' && (
          <video
            src={media.url}
            controls
            playsInline
            onError={fail}
            // A picture format this browser lacks (HEVC) raises no error: the sound plays over black.
            onLoadedMetadata={e =>
              e.currentTarget.videoWidth === 0 && setProblem('soundOnly')
            }
            aria-label={media.filename}
            // The LED wall's shape until the real one is known, so the window does not jump.
            className="block max-h-[calc(100dvh-14rem)] w-full bg-black [aspect-ratio:auto_14/5] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-likq-lavender"
          />
        )}
        {problem !== 'failed' && kind === 'audio' && (
          <audio
            src={media.url}
            controls
            onError={fail}
            aria-label={media.filename}
            className={`block w-full rounded-full px-5 md:px-6 ${focusRing}`}
          />
        )}
        {problem !== 'failed' && kind === 'image' && (
          // eslint-disable-next-line @next/next/no-img-element -- shown as uploaded, not resized
          <img
            src={media.url}
            alt={media.filename}
            onError={fail}
            className="mx-auto max-h-[calc(100dvh-14rem)] min-h-24 bg-likq-lavender-pale"
          />
        )}
        {problem && (
          <p
            role="alert"
            className="bg-likq-lavender-pale px-5 py-4 text-sm leading-relaxed text-likq-ink md:px-6"
          >
            {problem === 'failed' ? t.cantPreview : t.soundOnly}
          </p>
        )}

        <div className="flex justify-end px-5 py-4 md:px-6">
          <a
            href={media.download_url ?? media.url}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold tabular-nums text-likq-navy ring-1 ring-inset ring-likq-ink/20 transition-colors duration-300 hover:bg-likq-lavender-pale ${focusRing}`}
          >
            <MarkDownload className="h-4 w-4" />
            {t.download} · {formatBytes(media.size)}
          </a>
        </div>
      </div>
    </dialog>
  )
}
