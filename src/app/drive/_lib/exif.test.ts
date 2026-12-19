import { exifTakenAt } from './exif'

/**
 * A minimal JPEG head: SOI, then APP1 "Exif" holding a TIFF block with IFD0
 * pointing at an Exif IFD that carries the given ASCII tags.
 */
function jpeg(
  tags: { tag: number; value: string }[],
  { littleEndian = true, inIfd0 = false } = {}
) {
  const tiff: number[] = []
  const u16 = (n: number) =>
    littleEndian ? [n & 0xff, n >> 8] : [n >> 8, n & 0xff]
  const u32 = (n: number) =>
    littleEndian
      ? [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24]
      : [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
  const ifd = (
    list: { tag: number; type: number; count: number; value: number[] }[],
    at: number
  ) => {
    // Header, entries, next-IFD pointer, then out-of-line values.
    let data = at + 2 + list.length * 12 + 4
    const head: number[] = [...u16(list.length)]
    const tail: number[] = []
    for (const e of list) {
      head.push(...u16(e.tag), ...u16(e.type), ...u32(e.count))
      if (e.value.length <= 4)
        head.push(...e.value, ...Array(4 - e.value.length).fill(0))
      else {
        head.push(...u32(data))
        tail.push(...e.value)
        data += e.value.length
      }
    }
    return [...head, ...u32(0), ...tail]
  }
  const ascii = (s: string) => [...s].map(c => c.charCodeAt(0)).concat(0)
  const asciiTags = tags.map(t => ({
    tag: t.tag,
    type: 2,
    count: t.value.length + 1,
    value: ascii(t.value)
  }))

  tiff.push(
    ...(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d]),
    ...u16(42),
    ...u32(8)
  )
  if (inIfd0) {
    tiff.push(...ifd(asciiTags, 8))
  } else {
    // IFD0 holds one entry (the Exif pointer): 2 + 12 + 4 bytes.
    const exifAt = 8 + 18
    tiff.push(
      ...ifd([{ tag: 0x8769, type: 4, count: 1, value: u32(exifAt) }], 8),
      ...ifd(asciiTags, exifAt)
    )
  }
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
  const len = app1.length + 2
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe1,
    len >> 8,
    len & 0xff,
    ...app1,
    0xff,
    0xda
  ]).buffer
}

describe('exifTakenAt', () => {
  it('reads DateTimeOriginal as Bangkok time when the camera has no zone', () => {
    expect(
      exifTakenAt(jpeg([{ tag: 0x9003, value: '2026:12:13 13:10:05' }]))
    ).toBe('2026-12-13T13:10:05+07:00')
  })

  it('uses OffsetTimeOriginal when present', () => {
    expect(
      exifTakenAt(
        jpeg([
          { tag: 0x9003, value: '2026:12:13 06:10:05' },
          { tag: 0x9011, value: '+00:00' }
        ])
      )
    ).toBe('2026-12-13T06:10:05+00:00')
  })

  it('reads big-endian (Motorola) blocks', () => {
    expect(
      exifTakenAt(
        jpeg([{ tag: 0x9003, value: '2026:12:13 13:10:05' }], {
          littleEndian: false
        })
      )
    ).toBe('2026-12-13T13:10:05+07:00')
  })

  it('falls back to IFD0 DateTime', () => {
    expect(
      exifTakenAt(
        jpeg([{ tag: 0x0132, value: '2026:12:13 14:00:00' }], { inIfd0: true })
      )
    ).toBe('2026-12-13T14:00:00+07:00')
  })

  it('returns null for non-JPEG, no EXIF, or a cut-off block', () => {
    expect(
      exifTakenAt(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)
    ).toBeNull()
    expect(
      exifTakenAt(new Uint8Array([0xff, 0xd8, 0xff, 0xda]).buffer)
    ).toBeNull()
    expect(
      exifTakenAt(
        jpeg([{ tag: 0x9003, value: '2026:12:13 13:10:05' }]).slice(0, 30)
      )
    ).toBeNull()
  })

  it('ignores a blank date', () => {
    expect(
      exifTakenAt(jpeg([{ tag: 0x9003, value: '    :  :     :  :  ' }]))
    ).toBeNull()
  })
})
