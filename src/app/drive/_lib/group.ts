import type { Activity, Band, DriveFile } from './api'

/** "owner" and "link" are stored as codes; people see words. */
export const actorName = (actor: string) =>
  actor === 'owner' ? 'LIKQ' : actor === 'link' ? 'คนที่มีลิงก์' : actor

export const bandLabel = (b: Band) =>
  [b.stage_time?.slice(0, 5), b.name].filter(Boolean).join(' ')

export type Filter = 'all' | 'starred' | 'unsorted' | { band: string }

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
