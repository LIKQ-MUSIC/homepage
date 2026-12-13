import type { Media, ProductionBand, SongRow } from './api'
import { afterEnd, buildQueue, nextPlayable, prevPlayable } from './queue'

const file = (id: string): Media => ({
  id,
  filename: `${id}.wav`,
  content_type: 'audio/wav',
  size: 1,
  url: `https://cdn/${id}`
})
const song = (id: string, kind: 'bt' | 'combined' | 'live' | 'talk' | 'missing'): SongRow => ({
  id,
  position: 0,
  title: id,
  duration_sec: null,
  is_live: kind === 'live',
  is_combined: kind === 'combined',
  is_talk: kind === 'talk',
  screen_mode: 'none',
  note: '',
  bt: kind === 'bt' ? file(id) : null,
  combined: kind === 'combined' ? file(id) : null,
  screen: null,
  screen_sections: []
})
const band = (id: string, songs: SongRow[]) => ({ id, name: id, songs }) as unknown as ProductionBand

// A: bt, combined, live, bt · B: talk, bt, missing
const q = buildQueue([
  band('A', [song('a1', 'bt'), song('a2', 'combined'), song('a3', 'live'), song('a4', 'bt')]),
  band('B', [song('b1', 'talk'), song('b2', 'bt'), song('b3', 'missing')])
])

test('a combined file plays its own sound; live, talk and missing rows are markers', () => {
  expect(q.map(i => i.media?.id ?? null)).toEqual(['a1', 'a2', null, 'a4', null, 'b2', null])
})

test('next and previous skip markers', () => {
  expect(nextPlayable(q, 1)).toBe(3)
  expect(prevPlayable(q, 5)).toBe(3)
  expect(nextPlayable(q, 5)).toBe(-1)
  expect(prevPlayable(q, 0)).toBe(-1)
})

test('play on runs into the next track of the same band only', () => {
  expect(afterEnd(q, 0, true)).toEqual({ cue: 1, play: true })
  // a live song is next: stop, cue the track after it
  expect(afterEnd(q, 1, true)).toEqual({ cue: 3, play: false })
  // next band: stop, cue its first track
  expect(afterEnd(q, 3, true)).toEqual({ cue: 5, play: false })
})

test('stop after each cues the next track without playing; the last track stays cued', () => {
  expect(afterEnd(q, 0, false)).toEqual({ cue: 1, play: false })
  expect(afterEnd(q, 5, false)).toEqual({ cue: 5, play: false })
})
