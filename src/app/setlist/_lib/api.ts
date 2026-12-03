import { apiClient } from '@/lib/api-client'

export type Status = 'empty' | 'draft' | 'complete' | 'changed'

export type Media = {
  id: string
  filename: string
  content_type: string
  size: number
  url: string
  download_url?: string
  /** Production view only. */
  uploaded_at?: string
}

export type EventInfo = { id: string; name: string; event_date: string | null }

export type BandSummary = {
  id: string
  name: string
  stage_time: string | null
  set_minutes: number | null
  submitted_at: string | null
  content_updated_at: string | null
  song_count: number
  total_sec: number
  status: Status
}

export type ScreenMode = 'own' | 'band' | 'none' | 'sections'

export type SongRow = {
  id: string
  position: number
  title: string
  duration_sec: number | null
  is_live: boolean
  is_combined: boolean
  /** Optional: a gateway older than Talk segments leaves it out. */
  is_talk?: boolean
  screen_mode: ScreenMode
  note: string
  bt: Media | null
  combined: Media | null
  screen: Media | null
  /** Screen by section: from `cue` (a lyric line or a time) play `media`. */
  screen_sections: { cue: string; media: Media | null }[]
}

export type BandDetail = {
  event: EventInfo
  band: {
    id: string
    name: string
    stage_time: string | null
    set_minutes: number | null
    contact_name: string
    contact_phone: string
    mc_intro: string
    production_note: string
    screen: Media | null
    submitted_at: string | null
    content_updated_at: string | null
    status: Status
  }
  songs: SongRow[]
}

export type SaveBody = {
  contact_name: string
  contact_phone: string
  mc_intro: string
  production_note: string
  screen_media_id: string | null
  songs: {
    title: string
    duration_sec: number | null
    is_live: boolean
    is_combined: boolean
    is_talk: boolean
    bt_media_id: string | null
    combined_media_id: string | null
    screen_mode: ScreenMode
    screen_media_id: string | null
    screen_sections: { cue: string; media_id: string | null }[]
    note: string
  }[]
}

export type SaveResult = {
  submitted_at: string | null
  content_updated_at: string | null
  status: Status
}

export type ProductionBand = Omit<BandDetail['band'], 'screen'> & {
  /** Organiser-set free text ("10:20", "17:00-18:00"); empty when none. Production page only. */
  soundcheck?: string
  screen: Media | null
  songs: SongRow[]
}

const data = <T>(p: Promise<{ data: { data: T } }>) => p.then(r => r.data.data)

export const setlistApi = {
  event: (token: string) =>
    data<{ event: EventInfo; bands: BandSummary[] }>(
      apiClient.get(`/setlist/${token}`)
    ),
  band: (token: string, bandId: string) =>
    data<BandDetail>(apiClient.get(`/setlist/${token}/bands/${bandId}`)),
  save: (token: string, bandId: string, body: SaveBody) =>
    data<SaveResult>(apiClient.put(`/setlist/${token}/bands/${bandId}`, body)),
  submit: (token: string, bandId: string) =>
    data<SaveResult>(
      apiClient.post(`/setlist/${token}/bands/${bandId}/submit`)
    ),
  uploadSlot: (
    token: string,
    bandId: string,
    file: { filename: string; content_type: string; size: number }
  ) =>
    data<{
      media_id: string
      upload_url: string
      public_url: string
      filename: string
    }>(apiClient.post(`/setlist/${token}/bands/${bandId}/uploads`, file)),
  production: (token: string) =>
    data<{ event: EventInfo; bands: ProductionBand[] }>(
      apiClient.get(`/setlist/production/${token}`)
    )
}

export const isNotFound = (error: unknown) =>
  (error as { response?: { status?: number } })?.response?.status === 404

/** PUT straight to R2; XHR because fetch still has no upload progress. */
export function putToR2(
  url: string,
  file: File,
  contentType: string,
  onProgress: (fraction: number) => void,
  signal: AbortSignal
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.upload.onprogress = e =>
      e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () =>
      xhr.status < 300 ? resolve() : reject(new Error(`R2 ${xhr.status}`))
    xhr.onerror = () => reject(new Error('network'))
    xhr.onabort = () => reject(new DOMException('aborted', 'AbortError'))
    signal.addEventListener('abort', () => xhr.abort())
    xhr.send(file)
  })
}
