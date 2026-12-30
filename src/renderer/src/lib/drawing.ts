// Animate a drawing: take a photo of a drawing on paper, remove the paper, then cut its
// parts (a heart, a ring) into their own layers so each one can pulse, float or glow.
//
// Everything here works on the picture's own pixels, at up to WORK_MAX on the long side.
// Cutting a part out of the original goes through its eraser mask, so Undo brings it back.
import { onThisPage } from './flipbook/timing'
import { keys } from './keys'
import {
  addLayer,
  FORMATS,
  layerAsset,
  makeLayer,
  nextLayerName,
  project,
  toast,
  type Asset,
  type Layer
} from './project.svelte'
import { importFiles, mediaElements } from './media'
import { drawTurned, mediaRect, spinPoint, tiltOf, turnsOf } from './render'
import { eraseWith, masks } from './masks'

const WORK_MAX = 2400
/** Added to the name of a picture whose paper was removed. */
const NO_BACKGROUND = '(no background)'

type Pt = { x: number; y: number }

function imageOf(layer: Layer): HTMLImageElement | null {
  const asset = layerAsset(layer)
  const el = asset && mediaElements.get(asset.id)
  return el instanceof HTMLImageElement ? el : null
}

function blankCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** Turn a canvas into a new image in Assets (stored inside the project file when saved). */
async function addImageAsset(canvas: HTMLCanvasElement, name: string): Promise<Asset | undefined> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) return undefined
  const [added] = await importFiles([new File([blob], `${name}.png`, { type: 'image/png' })])
  const asset = project.assets.find((a) => a.id === added?.id)
  if (asset) asset.cleared = true
  return asset
}

// ---- Turn it ---------------------------------------------------------------------------

/** Turn a picture or video a quarter turn: 1 to the right, -1 to the left. It keeps its size. */
export function turnPicture(layer: Layer, by: 1 | -1): void {
  const { width: W, height: H } = FORMATS[project.format]
  const before = mediaRect(layer, W, H)
  layer.props.turn = (turnsOf(layer) + by + 4) % 4
  if (!before || layer.props.fit !== 'free') return
  // Its height is now what its width was. One that fit the frame still fits.
  const inside = before.w <= W + 1 && before.h <= H + 1
  const fits = inside ? Math.min(1, H / before.w, W / before.h) : 1
  layer.props.scale = (before.w * fits) / H
}

// ---- Remove the paper -----------------------------------------------------------------

/** Whether a picture already had its background removed (or was cut out of one that did). */
export function backgroundRemoved(asset: Asset | null | undefined): boolean {
  // (Projects saved before `cleared` only have the name to go by.)
  return !!asset && (!!asset.cleared || asset.name.includes(NO_BACKGROUND))
}

/**
 * Make the paper behind a drawing transparent, keeping the ink. `strength` 0..1: higher
 * removes more (faint marks and shadows too). The paper's color is measured all over the
 * photo, so uneven light doesn't leave gray patches. The layer switches to the new picture;
 * the original stays in Assets.
 */
export async function removeBackground(layer: Layer, strength: number): Promise<void> {
  const img = imageOf(layer)
  const asset = layerAsset(layer)
  if (!img || !asset) {
    toast('Remove background works on picture layers')
    return
  }
  const k = Math.min(1, WORK_MAX / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * k))
  const h = Math.max(1, Math.round(img.naturalHeight * k))
  const canvas = clearPaper(img, w, h, strength)

  const out = await addImageAsset(canvas, `${asset.name} ${NO_BACKGROUND}`)
  if (!out) {
    toast("Couldn't remove the background")
    return
  }
  // Same shape as before, so the layer keeps its place, size and erased areas.
  layer.props.assetId = out.id
  layer.props.blend = 'source-over'
  toast(
    keys(
      'Background removed. Now pick the Select tool (M) and click a part of the drawing to give it its own layer. Not clean? Undo (⌘Z) and try another strength.'
    )
  )
}

/** A copy of a picture, `w` by `h`, with the paper made see-through and the ink kept. */
export function clearPaper(
  source: CanvasImageSource,
  w: number,
  h: number,
  strength: number
): HTMLCanvasElement {
  const canvas = blankCanvas(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, w, h)
  const image = ctx.getImageData(0, 0, w, h)
  const px = image.data
  const bg = paperColor(canvas, w, h)

  // How much darker than the paper (in its darkest channel, so colored ink counts) a pixel
  // must be to count as ink, with a soft ramp so edges stay smooth.
  const t0 = 0.04 + 0.22 * strength
  const t1 = t0 + 0.12
  for (let i = 0; i < px.length; i += 4) {
    let diff = 0
    for (let c = 0; c < 3; c++) {
      const b = bg[i + c]
      const d = (b - px[i + c]) / Math.max(b, 1)
      if (d > diff) diff = d
    }
    const a = smoothstep(t0, t1, diff)
    if (a <= 0) {
      px[i + 3] = 0
      continue
    }
    // The pixel is ink laid over paper: take the paper out, so edges have no white fringe.
    for (let c = 0; c < 3; c++) {
      const ink = (px[i + c] - (1 - a) * bg[i + c]) / a
      px[i + c] = Math.max(0, Math.min(255, ink))
    }
    px[i + 3] = Math.round(a * px[i + 3])
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * The paper's color at every pixel: the brightest nearby color (which skips over ink lines),
 * smoothed. Worked out on a small copy, then scaled back up.
 */
function paperColor(src: HTMLCanvasElement, w: number, h: number): Uint8ClampedArray {
  const step = Math.max(1, Math.round(Math.max(w, h) / 600))
  const sw = Math.max(1, Math.ceil(w / step))
  const sh = Math.max(1, Math.ceil(h / step))
  const small = blankCanvas(sw, sh)
  const sctx = small.getContext('2d', { willReadFrequently: true })!
  sctx.imageSmoothingQuality = 'high'
  sctx.drawImage(src, 0, 0, sw, sh)
  const data = sctx.getImageData(0, 0, sw, sh)
  // Wider than a marker line, so the brightest color nearby is always paper.
  const r = Math.max(2, Math.round(Math.max(sw, sh) * 0.02))
  const channel = new Float32Array(sw * sh)
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < channel.length; i++) channel[i] = data.data[i * 4 + c]
    maxFilter(channel, sw, sh, r)
    boxBlur(channel, sw, sh, r * 2)
    for (let i = 0; i < channel.length; i++) data.data[i * 4 + c] = channel[i]
  }
  sctx.putImageData(data, 0, 0)
  const big = blankCanvas(w, h)
  const bctx = big.getContext('2d', { willReadFrequently: true })!
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(small, 0, 0, w, h)
  return bctx.getImageData(0, 0, w, h).data
}

/** Each value becomes the largest within `r` (a square), in place. */
function maxFilter(a: Float32Array, w: number, h: number, r: number): void {
  const line = new Float32Array(Math.max(w, h))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) line[x] = a[y * w + x]
    for (let x = 0; x < w; x++) {
      let m = 0
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++)
        if (line[i] > m) m = line[i]
      a[y * w + x] = m
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = a[y * w + x]
    for (let y = 0; y < h; y++) {
      let m = 0
      for (let i = Math.max(0, y - r); i <= Math.min(h - 1, y + r); i++)
        if (line[i] > m) m = line[i]
      a[y * w + x] = m
    }
  }
}

/** Average over a square of radius `r`, in place (running sums, so any radius is fast). */
function boxBlur(a: Float32Array, w: number, h: number, r: number): void {
  const line = new Float32Array(Math.max(w, h))
  const pass = (
    n: number,
    get: (i: number) => number,
    set: (i: number, v: number) => void
  ): void => {
    for (let i = 0; i < n; i++) line[i] = get(i)
    let sum = 0
    let count = 0
    for (let i = 0; i < Math.min(n, r + 1); i++) {
      sum += line[i]
      count++
    }
    for (let i = 0; i < n; i++) {
      set(i, sum / count)
      const add = i + r + 1
      const drop = i - r
      if (add < n) {
        sum += line[add]
        count++
      }
      if (drop >= 0) {
        sum -= line[drop]
        count--
      }
    }
  }
  for (let y = 0; y < h; y++)
    pass(
      w,
      (x) => a[y * w + x],
      (x, v) => (a[y * w + x] = v)
    )
  for (let x = 0; x < w; x++)
    pass(
      h,
      (y) => a[y * w + x],
      (y, v) => (a[y * w + x] = v)
    )
}

// ---- Cut parts out --------------------------------------------------------------------

/** A picture layer's pixels as they show now (erased parts removed), at working size. */
interface Work {
  layer: Layer
  w: number
  h: number
  canvas: HTMLCanvasElement
  alpha: Uint8Array
  /** Where the picture is on the canvas, in canvas pixels. */
  rect: { x: number; y: number; w: number; h: number }
}

function workImage(layer: Layer): Work | null {
  const img = imageOf(layer)
  const { width: W, height: H } = FORMATS[project.format]
  const rect = mediaRect(layer, W, H)
  if (!img || !rect) return null
  const k = Math.min(1, WORK_MAX / Math.max(img.naturalWidth, img.naturalHeight))
  // As shown: a picture turned sideways is worked on sideways.
  const turns = turnsOf(layer)
  const [iw, ih] =
    turns % 2 ? [img.naturalHeight, img.naturalWidth] : [img.naturalWidth, img.naturalHeight]
  const w = Math.max(1, Math.round(iw * k))
  const h = Math.max(1, Math.round(ih * k))
  const canvas = blankCanvas(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  drawTurned(ctx, img, turns, 0, 0, w, h)
  const mask = masks.get(layer.id)
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in'
    drawTurned(ctx, mask, turns, 0, 0, w, h)
    ctx.globalCompositeOperation = 'source-over'
  }
  const data = ctx.getImageData(0, 0, w, h).data
  const alpha = new Uint8Array(w * h)
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
  return { layer, w, h, canvas, alpha, rect }
}

/** Canvas pixels to the picture's own pixels. */
function toWork(work: Work, at: Pt): Pt {
  const p = spinPoint(at, work.rect, -tiltOf(work.layer))
  return {
    x: ((p.x - work.rect.x) / work.rect.w) * work.w,
    y: ((p.y - work.rect.y) / work.rect.h) * work.h
  }
}

/** Visible picture (not video) layers under a canvas point, front first, minus `skip`. */
function picturesAt(at: Pt, skip?: Set<string>): Work[] {
  const out: Work[] = []
  const { width: W, height: H } = FORMATS[project.format]
  for (const layer of project.layers) {
    if (skip?.has(layer.id)) continue
    if (!layer.visible || layer.kind !== 'media' || !imageOf(layer)) continue
    if (!onThisPage(layer, project.time)) continue
    const r = mediaRect(layer, W, H)
    if (!r) continue
    const p = spinPoint(at, r, -tiltOf(layer))
    if (p.x < r.x || p.x > r.x + r.w || p.y < r.y || p.y > r.y + r.h) continue
    const work = workImage(layer)
    if (work) out.push(work)
  }
  return out
}

/** Whether the picture has see-through parts (a removed background) to tell parts apart. */
function hasCutout(work: Work): boolean {
  let clear = 0
  for (let i = 0; i < work.alpha.length; i += 7) if (work.alpha[i] < 10) clear++
  return clear > work.alpha.length / 7 / 20
}

const NEED_CUTOUT =
  'Remove the background first (Properties → Remove white background), then click a part'

/**
 * Click: cut out the part of the drawing under the point, with everything joined to it.
 * Tiny gaps in pen lines are bridged. `reach` (canvas px) forgives clicking just beside a line.
 */
export async function pickPart(at: Pt, reach: number): Promise<void> {
  const pictures = picturesAt(at)
  if (!pictures.length) {
    toast('Click on a line of a drawing (a picture layer)')
    return
  }
  let sawCutout = false
  for (const work of pictures) {
    if (!hasCutout(work)) continue
    sawCutout = true
    const { w, h } = work
    const ink = new Uint8Array(w * h)
    for (let i = 0; i < ink.length; i++) ink[i] = work.alpha[i] > 40 ? 1 : 0
    const gap = Math.max(2, Math.round(Math.max(w, h) * 0.004))
    const joined = dilate(ink, w, h, gap)
    const p = toWork(work, at)
    const reachPx = Math.max(gap, (reach / work.rect.w) * w)
    const seed = nearest(joined, w, h, p, reachPx)
    if (seed < 0) continue
    const part = flood(joined, w, h, seed)
    for (let i = 0; i < part.length; i++) if (part[i] && work.alpha[i] === 0) part[i] = 0
    await cut(work, part)
    return
  }
  toast(sawCutout ? 'Click right on a line of the part you want' : NEED_CUTOUT)
}

/**
 * Paint over a part: cut out just the ink under the strokes. For parts that touch or cross
 * others (a ring across a heart). Points and radius in canvas pixels.
 */
export async function pickPainted(points: Pt[], radius: number): Promise<void> {
  if (!points.length) return
  // The picture with the most ink under the strokes.
  const seen = new Set<string>()
  let best: { work: Work; part: Uint8Array; count: number; reach: number } | null = null
  let sawCutout = false
  for (const q of points) {
    // Reading a picture's pixels is the slow part: once per layer, not once per point.
    for (const work of picturesAt(q, seen)) {
      seen.add(work.layer.id)
      if (!hasCutout(work)) continue
      sawCutout = true
      const { w, h } = work
      const brush = blankCanvas(w, h)
      const b = brush.getContext('2d', { willReadFrequently: true })!
      b.strokeStyle = '#fff'
      b.lineCap = 'round'
      b.lineJoin = 'round'
      b.lineWidth = Math.max(1, ((radius * 2) / work.rect.w) * w)
      b.beginPath()
      points.forEach((pt, i) => {
        const p = toWork(work, pt)
        if (i === 0) b.moveTo(p.x, p.y)
        else b.lineTo(p.x, p.y)
      })
      if (points.length === 1) {
        const p = toWork(work, points[0])
        b.lineTo(p.x + 0.01, p.y)
      }
      b.stroke()
      const painted = b.getImageData(0, 0, w, h).data
      const part = new Uint8Array(w * h)
      let count = 0
      for (let i = 0; i < part.length; i++) {
        if (painted[i * 4 + 3] > 0 && work.alpha[i] > 0) {
          part[i] = 1
          if (work.alpha[i] > 40) count++
        }
      }
      if (count && (!best || count > best.count))
        best = { work, part, count, reach: b.lineWidth + 4 }
    }
  }
  if (!best) {
    toast(sawCutout ? 'Paint right over the lines of the part you want' : NEED_CUTOUT)
    return
  }
  // Where the painted part crosses another line (a ring over the heart), the other line
  // keeps its ink too, so it has no gap once the part moves.
  await cut(best.work, best.part, crossings(best.work, best.part, best.reach))
}

/**
 * Pixels of `part` that another line passes straight through: that line's ink (outside the
 * part) continues on both sides, in opposite directions, within `reach`. A pixel that only
 * the part's own line covers has other ink on one side at most, so it isn't kept.
 */
function crossings(work: Work, part: Uint8Array, reach: number): Uint8Array {
  const { w, h, alpha } = work
  const keep = new Uint8Array(w * h)
  const other = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false
    const i = y * w + x
    return alpha[i] > 40 && !part[i]
  }
  const DIRS = 16
  const dirs = Array.from({ length: DIRS }, (_, k) => [
    Math.cos((k / DIRS) * Math.PI * 2),
    Math.sin((k / DIRS) * Math.PI * 2)
  ])
  const steps = Math.ceil(reach)
  const hit = new Uint8Array(DIRS)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!part[i] || alpha[i] <= 40) continue
      for (let k = 0; k < DIRS; k++) {
        hit[k] = 0
        const [dx, dy] = dirs[k]
        for (let s = 1; s <= steps; s++) {
          if (other(Math.round(x + dx * s), Math.round(y + dy * s))) {
            hit[k] = 1
            break
          }
        }
      }
      // Opposite directions (with a little slack for curved lines).
      for (let k = 0; k < DIRS / 2 && !keep[i]; k++) {
        if (!hit[k]) continue
        const o = k + DIRS / 2
        if (hit[o] || hit[(o + 1) % DIRS] || hit[(o + DIRS - 1) % DIRS]) keep[i] = 1
      }
    }
  }
  return keep
}

/** Grow every set pixel into a square of radius `r` (joins pen lines with tiny gaps). */
export function dilate(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const tmp = new Uint8Array(w * h)
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    let count = 0
    for (let x = 0; x < Math.min(w, r + 1); x++) count += src[y * w + x]
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = count > 0 ? 1 : 0
      if (x + r + 1 < w) count += src[y * w + x + r + 1]
      if (x - r >= 0) count -= src[y * w + x - r]
    }
  }
  for (let x = 0; x < w; x++) {
    let count = 0
    for (let y = 0; y < Math.min(h, r + 1); y++) count += tmp[y * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = count > 0 ? 1 : 0
      if (y + r + 1 < h) count += tmp[(y + r + 1) * w + x]
      if (y - r >= 0) count -= tmp[(y - r) * w + x]
    }
  }
  return out
}

/** The set pixel closest to `p` within `reach`, or -1. */
function nearest(set: Uint8Array, w: number, h: number, p: Pt, reach: number): number {
  const cx = Math.round(p.x)
  const cy = Math.round(p.y)
  const r = Math.ceil(reach)
  let best = -1
  let bestD = Infinity
  for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) {
      if (!set[y * w + x]) continue
      const d = (x - cx) ** 2 + (y - cy) ** 2
      if (d < bestD && d <= reach * reach) {
        bestD = d
        best = y * w + x
      }
    }
  }
  return best
}

/** Every set pixel connected to `seed`. */
function flood(set: Uint8Array, w: number, h: number, seed: number): Uint8Array {
  const out = new Uint8Array(w * h)
  const queue = new Int32Array(w * h)
  let head = 0
  let tail = 0
  queue[tail++] = seed
  out[seed] = 1
  while (head < tail) {
    const i = queue[head++]
    const x = i % w
    const y = (i - x) / w
    const next = [
      x > 0 ? i - 1 : -1,
      x < w - 1 ? i + 1 : -1,
      y > 0 ? i - w : -1,
      y < h - 1 ? i + w : -1
    ]
    for (const j of next) {
      if (j >= 0 && set[j] && !out[j]) {
        out[j] = 1
        queue[tail++] = j
      }
    }
  }
  return out
}

/**
 * Move the `part` pixels of a picture into a new layer just above it, in exactly the same
 * place, and take them out of the original (through its eraser mask, so Undo restores it).
 */
async function cut(work: Work, part: Uint8Array, keep?: Uint8Array): Promise<void> {
  const { w, h, layer } = work
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!part[y * w + x]) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) {
    toast('Nothing to cut out there')
    return
  }
  const bw = x1 - x0 + 1
  const bh = y1 - y0 + 1

  // The part's shape, as a stencil the size of the whole picture; and what leaves the
  // original (the same, minus crossings another line keeps).
  const stencilOf = (has: (i: number) => boolean): HTMLCanvasElement => {
    const c = blankCanvas(w, h)
    const cctx = c.getContext('2d')!
    const shape = cctx.createImageData(w, h)
    for (let i = 0; i < part.length; i++) {
      if (!has(i)) continue
      shape.data[i * 4] = 255
      shape.data[i * 4 + 1] = 255
      shape.data[i * 4 + 2] = 255
      shape.data[i * 4 + 3] = 255
    }
    cctx.putImageData(shape, 0, 0)
    return c
  }
  const stencil = stencilOf((i) => part[i] === 1)
  const leaves = keep ? stencilOf((i) => part[i] === 1 && !keep[i]) : stencil

  // The part on its own, cropped to its size.
  const piece = blankCanvas(bw, bh)
  const pctx = piece.getContext('2d')!
  pctx.drawImage(work.canvas, x0, y0, bw, bh, 0, 0, bw, bh)
  pctx.globalCompositeOperation = 'destination-in'
  pctx.drawImage(stencil, x0, y0, bw, bh, 0, 0, bw, bh)

  const name = nextLayerName()
  const asset = await addImageAsset(piece, name)
  const source = layerAsset(layer)
  if (!asset || !source) {
    toast("Couldn't cut that part out")
    return
  }

  // Into a new layer on top, in the same place and size, showing for the same time...
  const { width: W, height: H } = FORMATS[project.format]
  const r = work.rect
  // (A tilted picture's part keeps the tilt, and swings around the picture's middle.)
  const { x: cx, y: cy } = spinPoint(
    { x: r.x + ((x0 + bw / 2) / w) * r.w, y: r.y + ((y0 + bh / 2) / h) * r.h },
    r,
    tiltOf(layer)
  )
  project.selectedId = layer.id
  const created = makeLayer('media', name, {
    ...layer.props,
    assetId: asset.id,
    // The part was cut out the way it's shown, so it's already turned.
    turn: 0,
    fit: 'free',
    cropX: 0.5,
    cropY: 0.5,
    x: cx / W,
    y: cy / H,
    scale: ((bh / h) * r.h) / H
  })
  created.start = layer.start
  created.end = layer.end
  if (layer.clips) created.clips = layer.clips.map((c) => ({ ...c }))
  // In a flipbook each part becomes a page of its own.
  if (project.flipbook) created.page = true
  if (!addLayer(created)) return
  // ...and out of the original.
  const turns = turnsOf(layer)
  let hole = leaves
  if (turns) {
    // The eraser works on the unturned picture: turn the stencil back.
    hole = turns % 2 ? blankCanvas(h, w) : blankCanvas(w, h)
    drawTurned(hole.getContext('2d')!, leaves, 4 - turns, 0, 0, hole.width, hole.height)
  }
  eraseWith(layer.id, source.width, source.height, hole)
  // Cut out of a page: stay on that page, to pick the next part from it.
  project.selectedId = layer.page ? layer.id : created.id
  project.panel = 'Properties'
  if (project.flipbook) {
    toast('Cut out onto a page of its own. Click the next part')
    return
  }
  toast(
    `Cut out as “${name}”. Set it to pulse, float or glow in Properties, then click the next part.`
  )
}
