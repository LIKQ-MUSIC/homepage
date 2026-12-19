/**
 * When a JPEG was taken, from its EXIF block: DateTimeOriginal (or the plain
 * DateTime), with OffsetTimeOriginal when the camera wrote one. Cameras
 * without a zone are read as Bangkok time, where the shows happen.
 * Returns an ISO string with offset, or null when there is no usable date.
 * Only the head of the file is needed: EXIF sits before the image data.
 */
export function exifTakenAt(head: ArrayBuffer): string | null {
  try {
    const v = new DataView(head)
    if (v.getUint16(0) !== 0xffd8) return null
    let p = 2
    while (p + 4 <= v.byteLength) {
      const marker = v.getUint16(p)
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null
      const len = v.getUint16(p + 2)
      // APP1 starting "Exif\0\0"; the TIFF header follows those six bytes.
      if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966)
        return readTiff(v, p + 10)
      p += 2 + len
    }
    return null
  } catch {
    // A cut-off or malformed block reads past the buffer: treat as no date.
    return null
  }
}

type Entry = { count: number; at: number }

function readTiff(v: DataView, t: number): string | null {
  const le = v.getUint16(t) === 0x4949
  const u16 = (o: number) => v.getUint16(t + o, le)
  const u32 = (o: number) => v.getUint32(t + o, le)
  const entries = (ifd: number) => {
    const out = new Map<number, Entry>()
    const n = u16(ifd)
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12
      out.set(u16(e), { count: u32(e + 4), at: e + 8 })
    }
    return out
  }
  // ASCII values longer than four bytes sit at an offset; shorter ones inline.
  const text = (e: Entry | undefined) => {
    if (!e) return ''
    const from = e.count > 4 ? u32(e.at) : e.at
    let s = ''
    for (let i = 0; i < e.count; i++) {
      const c = v.getUint8(t + from + i)
      if (!c) break
      s += String.fromCharCode(c)
    }
    return s
  }

  const ifd0 = entries(u32(4))
  const exifIfd = ifd0.get(0x8769)
  const exif = exifIfd ? entries(u32(exifIfd.at)) : new Map<number, Entry>()
  const date = text(exif.get(0x9003)) || text(ifd0.get(0x0132))
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(date)
  if (!m) return null
  const offset = text(exif.get(0x9011))
  const zone = /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '+07:00'
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${zone}`
}
