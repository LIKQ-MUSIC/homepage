import type { Activity, Band, DriveFile } from './api'
import {
  applyFilter,
  bandMatches,
  bandSlug,
  byStage,
  filterFromParam,
  filterParam,
  groupActivity,
  sections,
  summarize
} from './group'

const band = (id: string, stage_time: string): Band => ({
  id,
  name: id.toUpperCase(),
  stage_time,
  set_minutes: 30
})
const file = (id: string, band_id: string | null, starred = false) =>
  ({ id, band_id, starred }) as DriveFile

describe('sections', () => {
  const bands = [
    band('a', '13:00:00'),
    band('b', '13:30:00'),
    band('c', '14:00:00')
  ]

  it('keeps running order, drops empty bands and puts unsorted last', () => {
    const files = [
      file('1', 'b'),
      file('2', null),
      file('3', 'a'),
      file('4', 'b')
    ]
    expect(
      sections(files, bands).map(s => [s.key, s.files.map(f => f.id)])
    ).toEqual([
      ['a', ['3']],
      ['b', ['1', '4']],
      ['unsorted', ['2']]
    ])
  })

  it('treats a file whose band left the event as unsorted', () => {
    expect(sections([file('1', 'gone')], bands).map(s => s.key)).toEqual([
      'unsorted'
    ])
  })
})

describe('applyFilter', () => {
  const files = [file('1', 'a', true), file('2', null), file('3', 'b')]
  it('filters by star, band and unsorted', () => {
    expect(applyFilter(files, 'starred').map(f => f.id)).toEqual(['1'])
    expect(applyFilter(files, 'unsorted').map(f => f.id)).toEqual(['2'])
    expect(applyFilter(files, { band: 'b' }).map(f => f.id)).toEqual(['3'])
    expect(applyFilter(files, 'all')).toHaveLength(3)
  })
})

describe('groupActivity', () => {
  const row = (
    id: string,
    actor: string,
    action: string,
    at: string,
    detail = '',
    filename: string | null = 'x.jpg'
  ): Activity => ({
    id,
    actor,
    action,
    detail,
    created_at: at,
    file_id: null,
    filename
  })

  it('merges one person doing one thing in a burst and sums counts', () => {
    const g = groupActivity([
      row('1', 'cam@x.com', 'upload', '2026-12-13T07:10:00Z', '', 'c.jpg'),
      row('2', 'cam@x.com', 'upload', '2026-12-13T07:05:00Z', '', 'b.jpg'),
      row('3', 'cam@x.com', 'upload', '2026-12-13T07:00:00Z', '', 'a.jpg'),
      row('4', 'link', 'delete', '2026-12-13T06:59:00Z', '3', null)
    ])
    expect(g.map(x => [x.actor, x.action, x.count, x.filename])).toEqual([
      ['cam@x.com', 'upload', 3, null],
      ['link', 'delete', 3, null]
    ])
  })

  it('slides the window so a long upload stays one entry', () => {
    const rows = Array.from({ length: 5 }, (_, i) =>
      row(
        String(i),
        'cam@x.com',
        'upload',
        new Date(
          Date.UTC(2026, 11, 13, 8, 0) - i * 10 * 60 * 1000
        ).toISOString()
      )
    )
    expect(groupActivity(rows).map(x => x.count)).toEqual([5])
  })

  it('names the file when exactly one was touched', () => {
    expect(
      groupActivity([
        row('1', 'owner', 'star', '2026-12-13T07:10:00Z', '1', 'a.jpg')
      ])[0].filename
    ).toBe('a.jpg')
  })

  it('splits bursts further apart than the window and never merges share rows', () => {
    const g = groupActivity([
      row('1', 'owner', 'upload', '2026-12-13T09:00:00Z'),
      row('2', 'owner', 'upload', '2026-12-13T07:00:00Z'),
      row('3', 'owner', 'share', '2026-12-13T06:59:00Z', 'edit:a@x.com'),
      row('4', 'owner', 'share', '2026-12-13T06:58:00Z', 'edit:b@x.com')
    ])
    expect(g).toHaveLength(4)
  })
})

describe('band links and search', () => {
  const named = (id: string, name: string, stage_time: string | null): Band => ({
    id,
    name,
    stage_time,
    set_minutes: 30
  })
  const bands = [
    named('x1', 'Stang Kanlaya', '14:47:00'),
    named('x2', 'SUNJI', '14:26:00'),
    named('x3', '30Days2Goodbye Project', '13:19:00'),
    named('x4', 'Noyja', null)
  ]

  it('slugs names for links and reads them back, ids too', () => {
    expect(bandSlug('30Days2Goodbye Project')).toBe('30days2goodbye-project')
    expect(bandSlug(' 2nd Dimension ')).toBe('2nd-dimension')
    expect(filterParam({ band: 'x1' }, bands)).toBe('stang-kanlaya')
    expect(filterFromParam('stang-kanlaya', bands)).toEqual({ band: 'x1' })
    expect(filterFromParam('Stang Kanlaya', bands)).toEqual({ band: 'x1' })
    expect(filterFromParam('x2', bands)).toEqual({ band: 'x2' })
    expect(filterFromParam('unsorted', bands)).toBe('unsorted')
    expect(filterFromParam('nobody', bands)).toBe('all')
    expect(filterFromParam(null, bands)).toBe('all')
    expect(filterParam('all', bands)).toBeNull()
  })

  it('matches parts of a name whatever the case or spacing', () => {
    const hit = (q: string) => bands.filter(b => bandMatches(b, q)).map(b => b.id)
    expect(hit('stang')).toEqual(['x1'])
    expect(hit('STANGKAN')).toEqual(['x1'])
    expect(hit('30 days')).toEqual(['x3'])
    expect(hit('')).toHaveLength(4)
  })

  it('orders bands by the time they played, untimed last', () => {
    expect(byStage(bands).map(b => b.id)).toEqual(['x3', 'x2', 'x1', 'x4'])
  })
})

describe('summarize', () => {
  it('counts the folder like the server does, a band that left counting as unsorted', () => {
    const f = (id: string, band_id: string | null, starred = false) =>
      ({ id, band_id, starred, size: 5, thumb_url: `t${id}` }) as DriveFile
    const bands = [band('a', '13:00:00'), band('b', '14:00:00')]
    const s = summarize([f('1', 'a'), f('2', 'a', true), f('3', 'a'), f('4', 'gone'), f('5', null)], bands)
    expect(s).toMatchObject({ count: 5, bytes: 25, starred: 1, unsorted: 2 })
    expect(s.bands).toEqual([
      { id: 'a', count: 3, bytes: 15, cover_url: 't2' },
      { id: 'b', count: 0, bytes: 0, cover_url: null }
    ])
  })
})
