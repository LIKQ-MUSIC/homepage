import type { Band } from './api'

const squash = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '')

/**
 * The band a photographer's folder is named after: "KIMYORA", "03 Stang",
 * "Xmas/2nd Dimension/RAW". The deepest folder that names a band wins; null
 * when none does, so the photo falls back to its capture time.
 */
export function bandFromPath(
  path: string,
  bands: Pick<Band, 'id' | 'name'>[]
): string | null {
  const names = bands.map(b => ({ id: b.id, key: squash(b.name) }))
  const folders = path.split('/').slice(0, -1).map(squash).filter(Boolean)
  for (const seg of folders.reverse()) {
    // Folder holds the whole band name ("01kimyora"); the longest name wins a tie.
    const whole = names
      .filter(n => n.key && seg.includes(n.key))
      .sort((a, b) => b.key.length - a.key.length)[0]
    if (whole) return whole.id
    // Folder is a short form of one band ("stang" for Stang Kanlaya).
    const part = names.filter(n => seg.length >= 3 && n.key.includes(seg))
    if (part.length === 1) return part[0].id
  }
  return null
}

type Entry = {
  isFile: boolean
  isDirectory: boolean
  name: string
  fullPath: string
  file?: (ok: (f: File) => void, fail: (e: unknown) => void) => void
  createReader?: () => {
    readEntries: (ok: (e: Entry[]) => void, fail: (e: unknown) => void) => void
  }
}

/**
 * Every file in what was dropped, folders walked all the way down, with each
 * file's path ("Xmas/KIMYORA/DSC_0001.jpg"). Hidden files (.DS_Store) are
 * skipped. Call it inside the drop handler: the items die with the event.
 */
export function filesFromDrop(
  dt: DataTransfer
): Promise<{ file: File; path: string }[]> {
  const roots = Array.from(dt.items)
    .filter(i => i.kind === 'file')
    .map(i => i.webkitGetAsEntry() as Entry | null)
  // Some browsers give no entries; plain files are still there.
  if (!roots.length || roots.some(r => !r))
    return Promise.resolve(
      Array.from(dt.files).map(file => ({ file, path: file.name }))
    )

  const out: { file: File; path: string }[] = []
  const walk = async (e: Entry): Promise<void> => {
    if (e.name.startsWith('.')) return
    if (e.isFile && e.file) {
      const file = await new Promise<File>((ok, fail) => e.file!(ok, fail))
      out.push({ file, path: e.fullPath.replace(/^\//, '') })
      return
    }
    if (!e.isDirectory || !e.createReader) return
    const reader = e.createReader()
    // readEntries hands back a batch at a time (100 in Chrome) until empty.
    for (;;) {
      const batch = await new Promise<Entry[]>((ok, fail) =>
        reader.readEntries(ok, fail)
      )
      if (!batch.length) break
      for (const child of batch) await walk(child)
    }
  }
  return Promise.all((roots as Entry[]).map(walk)).then(() => out)
}
