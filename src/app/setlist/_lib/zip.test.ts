import type { Media, ProductionBand, SongRow } from './api'
import { bandEntries, onlyKind } from './zip'

jest.mock('client-zip', () => ({ downloadZip: jest.fn() }))

const file = (filename: string): Media => ({
  id: filename,
  filename,
  content_type: '',
  size: 1,
  url: ''
})
const song = (position: number, s: Partial<SongRow>): SongRow => ({
  id: String(position),
  position,
  title: `S${position}`,
  duration_sec: null,
  is_live: false,
  is_combined: false,
  screen_mode: 'band',
  note: '',
  bt: null,
  combined: null,
  screen: null,
  screen_sections: [],
  ...s
})

test('sound and screen downloads split a band, and a combined file is in both', () => {
  const all = bandEntries(
    {
      screen: file('main.png'),
      songs: [
        song(1, {
          bt: file('a.wav'),
          screen_mode: 'own',
          screen: file('a.mp4')
        }),
        song(2, { is_combined: true, combined: file('b.mp4') }),
        song(3, {
          is_live: true,
          screen_mode: 'sections',
          screen_sections: [{ cue: 'hook', media: file('c.jpg') }]
        })
      ]
    } as unknown as ProductionBand,
    'F'
  )
  const paths = (kind: 'sound' | 'screen') =>
    onlyKind(all, kind).map(e => e.path)

  expect(all).toHaveLength(5)
  expect(paths('sound')).toEqual(['F/01 S1 - BT.wav', 'F/02 S2 - Combined.mp4'])
  expect(paths('screen')).toEqual([
    'F/00 Band main screen.png',
    'F/01 S1 - Screen.mp4',
    'F/02 S2 - Combined.mp4',
    'F/03 S3 - Part 1 (hook).jpg'
  ])
})
