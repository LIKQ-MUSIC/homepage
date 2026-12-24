import { apiClient } from '@/lib/api-client'

export type Role = 'view' | 'edit'

export type DriveFile = {
  id: string
  name: string
  content_type: string
  size: number
  taken_at: string | null
  band_id: string | null
  starred: boolean
  /** "owner", "link", or the email of the person it was shared with. */
  uploaded_by: string
  created_at: string
  deleted_at: string | null
  deleted_by: string | null
  thumb_url: string | null
  preview_url: string | null
  /** Null for types the browser should never open inline (html, zip…). */
  view_url: string | null
  download_url: string
}

export type Band = {
  id: string
  name: string
  stage_time: string | null
  set_minutes: number | null
}

/** Totals for the whole folder, whichever view was loaded. */
export type Summary = {
  count: number
  bytes: number
  starred: number
  unsorted: number
  bands: { id: string; count: number; bytes: number; cover_url: string | null }[]
}

export type Folder = {
  folder: { id: string; name: string }
  access: { role: Role; actor: string; is_owner: boolean }
  event: { id: string; name: string; event_date: string | null } | null
  bands: Band[]
  /** Only the files of the view asked for. */
  files: DriveFile[]
  /** Missing from older servers: work it out from files then. */
  summary?: Summary
  trash_count: number
  trash_days: number
}

export type Activity = {
  id: string
  actor: string
  action: string
  detail: string
  created_at: string
  file_id: string | null
  filename: string | null
}

type Slot = { media_id: string; upload_url: string }
export type Slots =
  | { duplicate: true; file_id: string }
  | { duplicate: false; file: Slot; thumb: Slot | null; preview: Slot | null }

const data = <T>(p: Promise<{ data: { data: T } }>) => p.then(r => r.data.data)

export const driveApi = {
  /** band: a band id or slug, "all", "starred", "unsorted", or "none" for the counts only. */
  folder: (token: string, band?: string) =>
    data<Folder>(
      apiClient.get(`/drive/${token}`, { params: band ? { band } : undefined })
    ),
  trash: (token: string) =>
    data<{ files: DriveFile[]; trash_days: number }>(
      apiClient.get(`/drive/${token}/trash`)
    ),
  activity: (token: string) =>
    data<{ activity: Activity[] }>(apiClient.get(`/drive/${token}/activity`)),
  slots: (
    token: string,
    body: {
      filename: string
      content_type: string
      size: number
      fingerprint: string
      thumb?: { content_type: string; size: number }
      preview?: { content_type: string; size: number }
    }
  ) => data<Slots>(apiClient.post(`/drive/${token}/uploads`, body)),
  register: (
    token: string,
    body: {
      media_id: string
      thumb_media_id: string | null
      preview_media_id: string | null
      taken_at: string | null
      fingerprint: string
      band_id: string | null
    }
  ) => data<DriveFile>(apiClient.post(`/drive/${token}/files`, body)),
  update: (
    token: string,
    body: { ids: string[]; starred?: boolean; band_id?: string | null }
  ) =>
    data<{ updated: number }>(apiClient.patch(`/drive/${token}/files`, body)),
  remove: (token: string, ids: string[]) =>
    data<{ updated: number }>(
      apiClient.post(`/drive/${token}/files/delete`, { ids })
    ),
  restore: (token: string, ids: string[]) =>
    data<{ updated: number }>(
      apiClient.post(`/drive/${token}/files/restore`, { ids })
    )
}

export const isNotFound = (error: unknown) =>
  (error as { response?: { status?: number } })?.response?.status === 404
