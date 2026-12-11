import type { Media } from './api'
import type { Lang } from './i18n'

/** 225 -> "3:45" */
export function formatDuration(sec: number) {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Lenient length entry for a phone keypad: "3:40", "3.40", "340" and "3" (minutes)
 * all work. Returns null for anything that is not a plausible song length.
 */
export function parseDuration(text: string): number | null {
  const v = text.trim()
  if (!v) return null
  let min: number
  let sec: number
  const parts = v.split(/[:.,]/)
  if (
    parts.length === 2 &&
    /^\d{1,2}$/.test(parts[0]) &&
    /^\d{1,2}$/.test(parts[1])
  ) {
    min = Number(parts[0])
    // "3.4" means 3:40, the way people type it
    sec = parts[1].length === 1 ? Number(parts[1]) * 10 : Number(parts[1])
  } else if (/^\d{3,4}$/.test(v)) {
    min = Number(v.slice(0, -2))
    sec = Number(v.slice(-2))
  } else if (/^\d{1,2}$/.test(v)) {
    min = Number(v)
    sec = 0
  } else {
    return null
  }
  if (sec > 59) return null
  const total = min * 60 + sec
  return total > 0 && total <= 3600 ? total : null
}

/** "18:20:00" -> "18:20" */
export const stageTime = (t: string | null) => (t ? t.slice(0, 5) : null)

export function formatStamp(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bangkok'
  }).format(new Date(iso))
}

export function formatBytes(n: number) {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

const TYPES: Record<string, string> = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic'
}

const typeByName = (name: string): string | undefined =>
  TYPES[name.split('.').pop()?.toLowerCase() ?? '']

/** Some phones hand over an empty `file.type`; the extension is the fallback. */
export const contentTypeOf = (file: File) =>
  file.type || typeByName(file.name) || 'application/octet-stream'

/** How the page can show a file; null when it can only be downloaded. */
export function previewKind(m: Pick<Media, 'filename' | 'content_type'>) {
  const type = typeByName(m.filename) ?? m.content_type
  return (/^(audio|video|image)\//.exec(type)?.[1] ?? null) as
    | 'audio'
    | 'video'
    | 'image'
    | null
}

/** "2026-12-20" -> "20 ธ.ค. 2569" / "20 Dec 2026", read as a calendar day (no zone shift). */
export function formatDate(day: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(`${day}T00:00:00Z`))
}
