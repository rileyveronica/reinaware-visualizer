// "Page of drawings": one photo of many small drawings on paper becomes a page for each.
import { clearPaper, dilate } from '../drawing'
import { importFiles } from '../media'
import { project, toast, type Asset } from '../project.svelte'
import { addPictures } from './pages.svelte'

export interface Found {
  /** Where it is on the photo, in the photo's working pixels. */
  x: number
  y: number
  w: number
  h: number
  /** Every pixel that belongs to it carries one of these numbers in `labels`. */
  parts: number[]
}

export interface Scan {
  canvas: HTMLCanvasElement
  labels: Int32Array
  drawings: Found[]
}

/** Longest side the photo is worked on at: sharp enough for each drawing, still quick. */
const WORK = 2400

/** The photo, turned by quarter turns, no bigger than it needs to be. */
export function photoCanvas(img: HTMLImageElement, turns: number): HTMLCanvasElement {
  const k = Math.min(1, WORK / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * k)
  const h = Math.round(img.naturalHeight * k)
  const c = document.createElement('canvas')
  c.width = turns % 2 ? h : w
  c.height = turns % 2 ? w : h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate((turns * Math.PI) / 2)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  return c
}

/** Remove the paper and find each drawing, in reading order. */
export function findDrawings(photo: HTMLCanvasElement, strength: number): Scan {
  const canvas = clearPaper(photo, photo.width, photo.height, strength)
  const { width: w, height: h } = canvas
  const px = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data
  const ink = new Uint8Array(w * h)
  for (let i = 0; i < ink.length; i++) ink[i] = px[i * 4 + 3] > 40 ? 1 : 0
  // Lines this close belong together (a gap in a pen line, an eye beside a nose).
  const near = dilate(ink, w, h, Math.max(3, Math.round(Math.max(w, h) * 0.006)))

  const labels = new Int32Array(w * h)
  const queue = new Int32Array(w * h)
  let found: (Found & { ink: number; edge: boolean })[] = []
  for (let seed = 0; seed < near.length; seed++) {
    if (!near[seed] || labels[seed]) continue
    const id = found.length + 1
    let [x0, y0, x1, y1] = [w, h, -1, -1]
    let count = 0
    let head = 0
    let tail = 0
    queue[tail++] = seed
    labels[seed] = id
    const visit = (j: number): void => {
      if (!near[j] || labels[j]) return
      labels[j] = id
      queue[tail++] = j
    }
    while (head < tail) {
      const i = queue[head++]
      const x = i % w
      const y = (i - x) / w
      if (ink[i]) {
        count++
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
      if (x > 0) visit(i - 1)
      if (x < w - 1) visit(i + 1)
      if (y > 0) visit(i - w)
      if (y < h - 1) visit(i + w)
    }
    const edge = x0 <= 2 || y0 <= 2 || x1 >= w - 3 || y1 >= h - 3
    found.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, parts: [id], ink: count, edge })
  }

  // The table around the paper, and shadows, run off the photo's edge.
  const inside = found.filter((f) => !f.edge)
  if (inside.length) found = inside
  // A drawing inside another one's box is part of it (eyes in a face).
  found.sort((a, b) => b.w * b.h - a.w * a.h)
  const whole: typeof found = []
  for (const f of found) {
    const cx = f.x + f.w / 2
    const cy = f.y + f.h / 2
    const home = whole.find((o) => cx > o.x && cx < o.x + o.w && cy > o.y && cy < o.y + o.h)
    if (!home) {
      whole.push(f)
      continue
    }
    const x1 = Math.max(home.x + home.w, f.x + f.w)
    const y1 = Math.max(home.y + home.h, f.y + f.h)
    home.x = Math.min(home.x, f.x)
    home.y = Math.min(home.y, f.y)
    home.w = x1 - home.x
    home.h = y1 - home.y
    home.ink += f.ink
    home.parts.push(...f.parts)
  }
  // Specks: far smaller than the drawings.
  const biggest = Math.max(0, ...whole.map((f) => Math.max(f.w, f.h)))
  const drawings = whole.filter(
    (f) => Math.max(f.w, f.h) > Math.max(biggest * 0.12, Math.max(w, h) * 0.012)
  )
  return { canvas, labels, drawings: readingOrder(drawings) }
}

/** Row by row, left to right, even when a row isn't quite straight. */
function readingOrder(list: Found[]): Found[] {
  const rows: Found[][] = []
  for (const f of [...list].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const row = rows[rows.length - 1]
    const middle = f.y + f.h / 2
    // In the row if its middle is level with the last one added to it.
    const last = row?.[row.length - 1]
    if (last && middle < last.y + last.h) row.push(f)
    else rows.push([f])
  }
  return rows.flatMap((r) => r.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2)))
}

/** One drawing on its own, cut out of the photo. */
function cutOut(scan: Scan, f: Found): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = f.w
  c.height = f.h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(scan.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h)
  const data = ctx.getImageData(0, 0, f.w, f.h)
  const own = new Set(f.parts)
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++)
      if (!own.has(scan.labels[(f.y + y) * scan.canvas.width + f.x + x]))
        data.data[(y * f.w + x) * 4 + 3] = 0
  ctx.putImageData(data, 0, 0)
  return c
}

/** How bright the ink is, 0 (black) to 255. */
function inkBrightness(c: HTMLCanvasElement): number {
  const px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height)
  let sum = 0
  let n = 0
  for (let i = 0; i < px.data.length; i += 4) {
    if (px.data[i + 3] < 128) continue
    sum += Math.max(px.data[i], px.data[i + 1], px.data[i + 2])
    n++
  }
  return n ? sum / n : 255
}

/** Make a page for each drawing, centered, all at the same scale. */
export async function pagesFromPhoto(scan: Scan, drawings: Found[]): Promise<boolean> {
  const cuts = drawings.map((f) => cutOut(scan, f))
  const files: File[] = []
  for (const [i, c] of cuts.entries()) {
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'))
    if (!blob) return false
    files.push(new File([blob], `Drawing ${i + 1}.png`, { type: 'image/png' }))
  }
  const added = await importFiles(files, { quiet: true })
  if (added.length !== files.length) return false
  for (const a of added) {
    const asset = project.assets.find((x) => x.id === a.id)
    if (asset) asset.cleared = true
  }
  // The biggest drawing takes 70% of the frame; the others keep their size next to it.
  const [fw, fh] = project.format.split(':').map(Number)
  const tallest = Math.max(...cuts.map((c) => c.height))
  const widest = Math.max(...cuts.map((c) => c.width))
  const perPixel = Math.min(0.7 / tallest, (0.7 * (fw / fh)) / widest)
  if (!addPictures(added, (a: Asset) => a.height * perPixel)) return false

  // Black marker can't be seen on black.
  const dark = cuts.reduce((sum, c) => sum + inkBrightness(c), 0) / cuts.length < 110
  const white = dark && project.flip.paper === '#000000'
  if (white) project.flip.paper = '#ffffff'
  toast(
    `Made ${added.length} pages. Press Space to play them.${white ? ' The paper is white now, so dark ink shows: change it under Paper color.' : ''}`
  )
  return true
}
