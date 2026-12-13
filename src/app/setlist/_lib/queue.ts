import type { Media, ProductionBand, SongRow } from './api'

/** One row of the player: a track with sound, or a cue marker (live song, Talk, missing file). */
export type QueueItem = {
  key: string
  band: ProductionBand
  bandIndex: number
  song: SongRow
  /** What plays: the BT, or the combined file's own sound track. Null for a marker. */
  media: Media | null
}

/** The whole day in running order. Talks stay in as markers so the crew sees the gaps. */
export function buildQueue(bands: ProductionBand[]): QueueItem[] {
  return bands.flatMap((band, bandIndex) =>
    band.songs.map(song => ({
      key: song.id,
      band,
      bandIndex,
      song,
      media:
        song.is_talk || song.is_live
          ? null
          : song.is_combined
            ? song.combined
            : song.bt
    }))
  )
}

export const nextPlayable = (q: QueueItem[], from: number) => {
  for (let i = from + 1; i < q.length; i++) if (q[i].media) return i
  return -1
}

export const prevPlayable = (q: QueueItem[], from: number) => {
  for (let i = from - 1; i >= 0; i--) if (q[i].media) return i
  return -1
}

/**
 * Where the cue goes when a track ends. Playing on only runs into the very next row
 * of the same band: a live song, a Talk or the next band means people on stage, so
 * the player stops there with the next track cued for the operator's own GO.
 */
export function afterEnd(q: QueueItem[], i: number, auto: boolean) {
  const next = q[i + 1]
  if (auto && next?.media && next.band.id === q[i].band.id) {
    return { cue: i + 1, play: true }
  }
  const n = nextPlayable(q, i)
  return { cue: n === -1 ? i : n, play: false }
}
