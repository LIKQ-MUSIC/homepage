// The ZIP writer is browser ESM; these tests only cover what goes in it.
jest.mock('client-zip', () => ({}))

import type { DriveFile } from './api'
import { entries, parts, pool, totalBytes } from './save'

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

describe('pool', () => {
  const list = (n: number, bytes: number) =>
    Array.from({ length: n }, (_, i) => ({ path: `${i}`, url: '', bytes, at: '' }))
  const run = async (l: ReturnType<typeof list>, limit: number, ms = (_: number) => 1) => {
    let now = 0
    let most = 0
    const order: string[] = []
    const load = async (e: { path: string }) => {
      most = Math.max(most, ++now)
      await new Promise(r => setTimeout(r, ms(+e.path)))
      now--
    }
    for await (const { entry } of pool(l, limit, load)) order.push(entry.path)
    return { most, order }
  }
  it('fills the lanes, stays within the memory limit, and never stalls on a big file', async () => {
    expect((await run(list(100, 1), 1000)).most).toBe(32)
    expect((await run(list(20, 10), 45)).most).toBe(4)
    expect(await run(list(3, 500), 45)).toEqual({ most: 1, order: ['0', '1', '2'] })
  })
  it('hands over what has landed while a slow file is still on its way, and loses none', async () => {
    const { order } = await run(list(40, 1), 1000, i => (i === 0 ? 80 : 1))
    expect(order[0]).not.toBe('0')
    expect(new Set(order).size).toBe(40)
  })
  it('passes a failure on', async () => {
    const all = async () => {
      for await (const _ of pool(list(3, 1), 10, () => Promise.reject(new Error('500')))) void _
    }
    await expect(all()).rejects.toThrow('500')
  })
})
