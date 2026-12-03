'use client'

import React from 'react'
import { setLang, useLang, type Dict } from '../_lib/i18n'
import type { Status } from '../_lib/api'
import { MarkAlert, MarkCheck } from './marks'

/** TH / EN switch. Lives on the dark header lane. */
export function LangSwitch() {
  const { lang, t } = useLang()
  return (
    <div
      role="group"
      aria-label={t.langName}
      className="flex shrink-0 rounded-full p-0.5 ring-1 ring-inset ring-white/35"
    >
      {(['th', 'en'] as const).map(l => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-11 min-w-11 rounded-full px-3 text-xs font-bold uppercase transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            lang === l
              ? 'bg-white text-likq-ink'
              : 'text-white/90 hover:text-white'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** The ink lane every setlist screen opens with. */
export function HeaderLane({
  children,
  wide
}: {
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <header className="bg-gradient-to-b from-likq-ink to-likq-navy-deep text-white print:bg-none print:text-likq-ink">
      <div
        className={`mx-auto w-full px-5 pb-6 pt-4 md:px-8 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}
      >
        {children}
      </div>
    </header>
  )
}

const statusStyle: Record<Status, string> = {
  empty: 'bg-white text-likq-obsidian ring-1 ring-inset ring-likq-ink/20',
  draft: 'bg-likq-lavender-pale text-likq-ink',
  complete: 'bg-likq-ink text-white',
  changed: 'bg-red-50 text-red-800 ring-1 ring-inset ring-red-300'
}

export function StatusBadge({ status, t }: { status: Status; t: Dict }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${statusStyle[status]}`}
    >
      {status === 'complete' && <MarkCheck className="h-3.5 w-3.5" />}
      {status === 'changed' && <MarkAlert className="h-3.5 w-3.5" />}
      {t.status[status]}
    </span>
  )
}

export function Notice({
  title,
  hint,
  action
}: {
  title: string
  hint?: string
  action?: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-md px-5 py-20 text-center">
      <h1 className="text-2xl font-bold text-likq-ink">{title}</h1>
      {hint && <p className="mt-3 leading-relaxed">{hint}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-likq-ink'

export const inputClass =
  'w-full rounded-[14px] border border-likq-ink/25 bg-white px-3.5 py-2.5 text-base text-likq-obsidian caret-likq-ink placeholder:text-likq-obsidian/60 transition-colors duration-300 focus:border-likq-ink focus:outline-none focus:ring-2 focus:ring-likq-ink/15'

export const labelClass = 'mb-1.5 block text-sm font-bold text-likq-ink'
