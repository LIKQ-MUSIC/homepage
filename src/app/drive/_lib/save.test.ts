// The ZIP writer is browser ESM; these tests only cover what goes in it.
jest.mock('client-zip', () => ({}))

import type { DriveFile } from './api'
import { ahead, entries, parts, totalBytes } from './save'

const f = (name: string, size: number, preview = true) =>
  ({
    name,
    size,
    taken_at: null,
    created_at: '2026-12-13T12:00:00Z',
    preview_url: preview ? `p/${name}` : null,
    download_url: `d/${name}`
  }) as DriveFile

describe('entries', () => {
  it('takes previews for social, originals otherwise, and keeps same names apart', () => {
    const list = [f('A.JPG', 9e6), f('A.JPG', 8e6), f('clip.mp4', 5e7, false)]
    expect(entries(list, 'social').map(e => [e.path, e.url])).toEqual([
      ['A.webp', 'p/A.JPG'],
      ['A (2).webp', 'p/A.JPG'],
      ['clip.mp4', 'd/clip.mp4']
    ])
    expect(entries(list, 'original').map(e => e.path)).toEqual([
      'A.JPG',
      'A (2).JPG',
      'clip.mp4'
    ])
    expect(totalBytes(entries(list, 'original'))).toBe(9e6 + 8e6 + 5e7)
  })
})

describe('parts', () => {
  const e = (bytes: number) => ({ path: '', url: '', bytes, at: '' })
  it('cuts runs at the byte limit and never leaves a part empty', () => {
    expect(parts([e(4), e(4), e(4), e(9), e(1)], 8).map(p => p.map(x => x.bytes))).toEqual([
      [4, 4],
      [4],
      [9],
      [1]
    ])
    expect(parts([], 8)).toEqual([])
  })
})

describe('ahead', () => {
  const list = (n: number, bytes: number) =>
    Array.from({ length: n }, (_, i) => ({ path: `${i}`, url: '', bytes, at: '' }))
  it('fills the lanes, stays within the memory limit, and never stalls on a big file', () => {
    expect(ahead(list(100, 1), 0, 1000)).toBe(32)
    expect(ahead(list(100, 10), 0, 45)).toBe(4)
    expect(ahead(list(3, 500), 1, 45)).toBe(1)
    expect(ahead(list(3, 1), 2, 1000)).toBe(1)
  })
})
