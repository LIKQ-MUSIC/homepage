import type { Activity, Band, DriveFile, Summary } from './api'

/** "owner" and "link" are stored as codes; people see words. */
export const actorName = (actor: string) =>
  actor === 'owner' ? 'LIKQ' : actor === 'link' ? 'คนที่มีลิงก์' : actor

export const bandLabel = (b: Band) =>
  [b.stage_time?.slice(0, 5), b.name].filter(Boolean).join(' ')

export type Filter = 'all' | 'starred' | 'unsorted' | { band: string }

/** The readable part of a band link: "30Days2Goodbye Project" -> "30days2goodbye-project". */
export const bandSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9\u0E00-\u0E7F]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** A ?band= value: the slug people share, or the id older links carry. */
export const findBand = (bands: Band[], value: string) =>
  bands.find(b => b.id === value) ??
  bands.find(b => bandSlug(b.name) === bandSlug(value))

// Case, spaces and dashes never decide a match: "stang", "Stang Kan" and "stangkanlaya" all find Stang Kanlaya.
const squash = (s: string) => s.toLowerCase().replace(/[\s\-_.·]+/g, '')
export const bandMatches = (b: Band, query: string) =>
  squash(b.name).includes(squash(query))

/** The order they really played, so a list read top to bottom follows the day. Bands without a time go last. */
export const byStage = (bands: Band[]) =>
  [...bands].sort((a, b) =>
    a.stage_time && b.stage_time
      ? a.stage_time.localeCompare(b.stage_time)
      : Number(!a.stage_time) - Number(!b.stage_time)
  )

/** Folder data a filter is written as in the URL. */
export const filterParam = (f: Filter, bands: Band[]) => {
  if (f === 'all') return null
  if (typeof f === 'string') return f
  const b = bands.find(x => x.id === f.band)
  return b ? bandSlug(b.name) : f.band
}

export const filterFromParam = (value: string | null, bands: Band[]): Filter => {
  if (!value) return 'all'
  if (value === 'starred' || value === 'unsorted') return value
  const b = findBand(bands, value)
  return b ? { band: b.id } : 'all'
}

export function applyFilter(files: DriveFile[], filter: Filter) {
  if (filter === 'all') return files
  if (filter === 'starred') return files.filter(f => f.starred)
  if (filter === 'unsorted') return files.filter(f => !f.band_id)
  return files.filter(f => f.band_id === filter.band)
}

export type Section = { key: string; band: Band | null; files: DriveFile[] }

/**
 * Files under their band in running order, then the ones no set claimed.
 * Bands without files are left out; a file whose band left the event counts as unsorted.
 */
export function sections(files: DriveFile[], bands: Band[]): Section[] {
  const known = new Set(bands.map(b => b.id))
  const out: Section[] = bands
    .map(b => ({
      key: b.id,
      band: b,
      files: files.filter(f => f.band_id === b.id)
    }))
    .filter(s => s.files.length > 0)
  const rest = files.filter(f => !f.band_id || !known.has(f.band_id))
  if (rest.length) out.push({ key: 'unsorted', band: null, files: rest })
  return out
}

export type ActivityGroup = {
  key: string
  actor: string
  action: string
  /** Files touched, summed over the merged rows. */
  count: number
  /** Named when the group is about exactly one file. */
  filename: string | null
  /** Newest row's time. */
  at: string
  /** Oldest merged row's time: the window slides back from here. */
  since: string
}

// Rows of one person doing one thing this close together read as one event ("uploaded 48 files").
const MERGE_MS = 15 * 60 * 1000

/** Newest first, as the API sends them. Settings rows (share, link) never merge. */
export function groupActivity(rows: Activity[]): ActivityGroup[] {
  const out: ActivityGroup[] = []
  for (const r of rows) {
    const n = /^\d+$/.test(r.detail) ? Number(r.detail) : 1
    const last = out[out.length - 1]
    const mergeable = !['share', 'unshare', 'link'].includes(r.action)
    if (
      last &&
      mergeable &&
      last.actor === r.actor &&
      last.action === r.action &&
      Date.parse(last.since) - Date.parse(r.created_at) < MERGE_MS
    ) {
      last.count += n
      last.filename = null
      last.since = r.created_at
      continue
    }
    out.push({
      key: r.id,
      actor: r.actor,
      action: r.action,
      count: n,
      filename: n === 1 ? r.filename : null,
      at: r.created_at,
      since: r.created_at
    })
  }
  return out
}

/** The folder totals an older server leaves out, worked out from the files it sent (all of them). */
export function summarize(files: DriveFile[], bands: Band[]): Summary {
  const known = new Set(bands.map(b => b.id))
  return {
    count: files.length,
    bytes: files.reduce((n, f) => n + f.size, 0),
    starred: files.filter(f => f.starred).length,
    unsorted: files.filter(f => !f.band_id || !known.has(f.band_id)).length,
    bands: bands.map(b => {
      const own = files.filter(f => f.band_id === b.id)
      return {
        id: b.id,
        count: own.length,
        bytes: own.reduce((n, f) => n + f.size, 0),
        cover_url: own[Math.floor(own.length / 2)]?.thumb_url ?? null
      }
    })
  }
}
