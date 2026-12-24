import { exifTakenAt } from './exif'

/**
 * sha256 of the size and the first 8 MB, hex. Enough to spot the same file
 * dropped twice without reading a 2 GB video into memory.
 */
export async function fingerprint(file: Blob) {
  const head = new Uint8Array(
    await file.slice(0, 8 * 1024 * 1024).arrayBuffer()
  )
  const size = new TextEncoder().encode(`${file.size}:`)
  const buf = new Uint8Array(size.length + head.length)
  buf.set(size)
  buf.set(head, size.length)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buf))
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
}

// Short side: fills a square grid tile on a 3x phone. The long side is capped for panoramas.
const THUMB_SHORT = 360
const THUMB_LONG = 1080
const PREVIEW_EDGE = 2048

/** Draws `src` scaled to fit `edge` and encodes it; WebP where the browser can, JPEG otherwise. */
async function encode(
  src: CanvasImageSource,
  w: number,
  h: number,
  edge: number,
  short = Infinity,
  quality = 0.82
) {
  const scale = Math.min(1, edge / Math.max(w, h), short / Math.min(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  const as = (type: string, q: number) =>
    new Promise<Blob | null>(r => canvas.toBlob(r, type, q))
  const webp = await as('image/webp', quality)
  // Safari before 17 has no WebP encoder and hands back a PNG instead.
  const blob = webp?.type === 'image/webp' ? webp : await as('image/jpeg', 0.85)
  return blob && { blob, canvas }
}

async function fromImage(file: Blob) {
  // Honours the EXIF rotation; Chrome cannot decode HEIC and throws here.
  const bmp = await createImageBitmap(file)
  try {
    const big =
      Math.max(bmp.width, bmp.height) > PREVIEW_EDGE ||
      file.size > 1.5 * 1024 * 1024
    // A small original is its own view; only a big one gets a screen-size copy.
    const preview = big
      ? await encode(bmp, bmp.width, bmp.height, PREVIEW_EDGE)
      : null
    const src = preview?.canvas ?? bmp
    const thumb = await encode(src, src.width, src.height, THUMB_LONG, THUMB_SHORT, 0.7)
    return { thumb: thumb?.blob ?? null, preview: preview?.blob ?? null }
  } finally {
    bmp.close()
  }
}

/** One frame a second in (or mid-clip for a short one). Null when this browser cannot decode the video. */
function fromVideo(file: Blob) {
  return new Promise<Blob | null>(resolve => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    const done = (b: Blob | null) => {
      clearTimeout(timer)
      v.removeAttribute('src')
      v.load()
      URL.revokeObjectURL(url)
      resolve(b)
    }
    const timer = setTimeout(() => done(null), 10_000)
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(1, (v.duration || 2) / 2)
    }
    v.onseeked = async () => {
      // HEVC in Chrome: sound decodes, picture does not.
      if (!v.videoWidth) return done(null)
      done(
        (await encode(v, v.videoWidth, v.videoHeight, THUMB_LONG, THUMB_SHORT, 0.7))?.blob ?? null
      )
    }
    v.onerror = () => done(null)
    v.src = url
  })
}

export type Derived = {
  thumb: Blob | null
  preview: Blob | null
  takenAt: string | null
}

/** Everything the browser makes from a file before it goes up. Never throws: a file without extras still uploads. */
export async function derive(file: Blob, type: string): Promise<Derived> {
  const none: Derived = { thumb: null, preview: null, takenAt: null }
  try {
    if (type.startsWith('video/'))
      return { ...none, thumb: await fromVideo(file) }
    if (!type.startsWith('image/')) return none
    const takenAt =
      type === 'image/jpeg'
        ? exifTakenAt(await file.slice(0, 256 * 1024).arrayBuffer())
        : null
    try {
      return { ...(await fromImage(file)), takenAt }
    } catch {
      return { ...none, takenAt }
    }
  } catch {
    return none
  }
}
