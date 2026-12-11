import { downloadZip } from 'client-zip'
import type { Media, ProductionBand } from './api'
import { stageTime } from './format'

type Kind = 'sound' | 'screen'
/** No `kind`: one file carries both sound and picture. */
export type ZipEntry = { path: string; media: Media; kind?: Kind }

/** The files one crew needs. A combined file belongs to both. */
export const onlyKind = (entries: ZipEntry[], kind: Kind) =>
  entries.filter(e => !e.kind || e.kind === kind)

export const clean = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
const ext = (name: string) =>
  /\.[A-Za-z0-9]{1,8}$/.exec(name)?.[0].toLowerCase() ?? ''
const pad = (n: number) => String(n).padStart(2, '0')

/** The band's folder name, so folders sort in running order: "01 1300 Band". */
export const bandFolder = (b: ProductionBand, i: number) =>
  [pad(i + 1), stageTime(b.stage_time)?.replace(':', ''), clean(b.name)]
    .filter(Boolean)
    .join(' ')

/**
 * Every file the crew needs for a band, named by song position so a folder
 * reads like the run sheet: "02 Jingle Bell Rock - BT.wav". Only the files the
 * chosen sound and screen use, the same ones the production table links.
 */
export function bandEntries(b: ProductionBand, folder: string): ZipEntry[] {
  const out: ZipEntry[] = []
  const add = (name: string, m: Media | null | undefined, kind?: Kind) => {
    if (m)
      out.push({
        path: `${folder}/${clean(name)}${ext(m.filename)}`,
        media: m,
        kind
      })
  }
  add('00 Band main screen', b.screen, 'screen')
  for (const s of b.songs) {
    const head = `${pad(s.position)} ${clean(s.title) || (s.is_talk ? 'Talk' : 'Song')}`
    if (s.is_combined) {
      add(`${head} - Combined`, s.combined)
      continue
    }
    if (!s.is_live && !s.is_talk) add(`${head} - BT`, s.bt, 'sound')
    if (s.screen_mode === 'own') add(`${head} - Screen`, s.screen, 'screen')
    if (s.screen_mode === 'sections')
      s.screen_sections.forEach((x, i) =>
        add(
          `${head} - Part ${i + 1}${x.cue ? ` (${clean(x.cue).slice(0, 40)})` : ''}`,
          x.media,
          'screen'
        )
      )
  }
  return out
}

export const zipSupported = () =>
  typeof window !== 'undefined' && 'showSaveFilePicker' in window

/**
 * Chrome and Edge on a computer: stream one ZIP straight to a file the user
 * picks, so its size is never held in memory. Elsewhere (Safari, Firefox,
 * phones) there is no way to write a stream to disk: download file by file.
 * Throws AbortError when the user cancels the save dialog.
 */
export async function saveFiles(
  zipName: string,
  entries: ZipEntry[],
  onProgress: (files: number, bytes: number) => void
) {
  if (!zipSupported()) {
    for (const [i, e] of entries.entries()) {
      const a = document.createElement('a')
      a.href = e.media.download_url ?? e.media.url
      document.body.append(a)
      a.click()
      a.remove()
      onProgress(i + 1, 0)
      // Browsers drop downloads fired in the same instant.
      await new Promise(r => setTimeout(r, 900))
    }
    return
  }
  const picker = (
    window as unknown as {
      showSaveFilePicker: (o: object) => Promise<FileSystemFileHandle>
    }
  ).showSaveFilePicker
  const handle = await picker({
    suggestedName: zipName,
    types: [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }]
  })
  let files = 0
  let bytes = 0
  async function* inputs() {
    for (const e of entries) {
      const res = await fetch(e.media.url)
      if (!res.ok) throw new Error(`${res.status} ${e.path}`)
      onProgress(++files, bytes)
      yield {
        name: e.path,
        input: res,
        lastModified: e.media.uploaded_at
          ? new Date(e.media.uploaded_at)
          : undefined
      }
    }
  }
  const count = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, c) {
      bytes += chunk.byteLength
      onProgress(files, bytes)
      c.enqueue(chunk)
    }
  })
  // pipeTo closes the file on success and aborts it (no half ZIP left) on failure.
  await downloadZip(inputs())
    .body!.pipeThrough(count)
    .pipeTo(await handle.createWritable())
}
