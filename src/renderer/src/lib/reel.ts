// "Make reel": turn a finished project (usually a 16:9 music video) into a TikTok/Reel
// (9:16), laid out as well as it can be, ready to tweak by hand.
//
// Most effects are sized from the canvas's short side, which is 1080 px in both
// orientations, so they keep their size. What changes is where things sit:
// - left to right, each layer keeps its place across the frame (so nothing starts off-canvas)
// - top to bottom, each layer keeps its distance from the middle, in pixels, so the
//   picture stays together as a band across the middle of the tall frame
// - sizes measured from the canvas width or height (free images, shapes) are converted so
//   they keep their size in pixels, and anything too wide for the frame is shrunk to fit.
// Erased areas and paint move with their layers.
import {
  FORMATS,
  PROJECT_TYPES,
  project,
  setProjectType,
  sizeKeys,
  type Layer
} from './project.svelte'
import { layerBox } from './render'
import { masks, paints, touched } from './masks'

type Pt = { x: number; y: number }
/** How one layer's content moved, in canvas pixels: a point p goes to to + f * (p - from). */
type Move = { from: Pt; to: Pt; f: number }

/** Room left at the sides when something has to be shrunk to fit the width. */
const MARGIN = 0.04

/** Switch the open project to a TikTok/Reel and lay its layers out for the tall frame. */
export function convertToReel(): void {
  const old = FORMATS[project.format]
  const next = FORMATS[PROJECT_TYPES.reel.format]
  const W0 = old.width
  const H0 = old.height
  const W = next.width
  const H = next.height

  // Full-frame layers (no position) shrink or grow around the middle of the picture.
  const middle = { from: { x: W0 / 2, y: H0 / 2 }, to: { x: W / 2, y: H / 2 } }
  const fitWidth: Move = { ...middle, f: W / W0 }
  const cover: Move = { ...middle, f: Math.max(W / W0, H / H0) }

  const moves = new Map<string, Move>()
  for (const layer of project.layers) {
    const placed = typeof layer.props.x === 'number' && typeof layer.props.y === 'number'
    moves.set(layer.id, placed ? relayout(layer, W0, H0, W, H) : cover)
  }

  // Erased areas of non-media layers and paint on blank layers are canvas-sized sheets.
  // (A media layer's erased areas belong to the picture itself, so they already move with it.)
  for (const layer of project.layers) {
    const mask = layer.kind !== 'media' ? masks.get(layer.id) : undefined
    if (mask) {
      masks.set(layer.id, remap(mask, moves.get(layer.id)!, W0, W, H, true))
      touched.add(layer.id)
    }
    const sheet = paints.get(layer.id)
    if (sheet) {
      // Paint is a drawing over the whole picture: keep all of it, scaled to the width.
      paints.set(layer.id, remap(sheet, fitWidth, W0, W, H, false))
      touched.add(layer.id)
    }
  }

  setProjectType('reel')
  project.maskVersion++
}

/** Move and resize one positioned layer for the new frame. Returns how its content moved. */
function relayout(layer: Layer, W0: number, H0: number, W: number, H: number): Move {
  const p = layer.props
  const from = { x: Number(p.x) * W0, y: Number(p.y) * H0 }

  // Keep sizes in pixels. Free images are sized from the height; shapes from width and height.
  if (layer.kind === 'media' && p.fit === 'free') p.scale = (Number(p.scale) * H0) / H
  if (layer.kind === 'shape') {
    p.w = (Number(p.w) * W0) / W
    p.h = (Number(p.h) * H0) / H
  }

  // Same place across; same distance from the middle, top to bottom.
  p.y = clamp01(0.5 + ((Number(p.y) - 0.5) * H0) / H)

  // Too wide for the frame: shrink it to fit. Layers that span the frame exactly (lyrics
  // across the screen, landscapes, frames) already reshape themselves to the new frame.
  let f = 1
  const box = layerBox(layer, W, H)
  const spansFrame = !!box && Math.abs(box.x) < 0.5 && Math.abs(box.w - W) < 0.5
  if (box && !spansFrame && box.w > W * (1 - MARGIN)) {
    f = (W * (1 - MARGIN)) / box.w
    for (const k of sizeKeys(layer)) {
      if (typeof p[k] === 'number') p[k] = Number(p[k]) * f
    }
  }

  // Slide it back inside the frame if it hangs off a side.
  const fitted = layerBox(layer, W, H)
  if (fitted && fitted.w <= W) {
    if (fitted.x < 0) p.x = Number(p.x) - fitted.x / W
    else if (fitted.x + fitted.w > W) p.x = Number(p.x) - (fitted.x + fitted.w - W) / W
  }

  for (const k of ['x', 'y', 'scale', 'w', 'h', 'size', 'spread']) {
    if (typeof p[k] === 'number') p[k] = Math.round(Number(p[k]) * 10000) / 10000
  }
  return { from, to: { x: Number(p.x) * W, y: Number(p.y) * H }, f }
}

/**
 * Redraw a canvas-sized sheet (erased areas or paint) for the new frame, moved the way its
 * layer moved. Outside the old picture, a mask is left visible (white) and paint is empty.
 */
function remap(
  sheet: HTMLCanvasElement,
  move: Move,
  W0: number,
  W: number,
  H: number,
  isMask: boolean
): HTMLCanvasElement {
  // Keep the sheet's own resolution (masks can be stored smaller than the canvas).
  const k = sheet.width / W0
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(W * k))
  out.height = Math.max(1, Math.round(H * k))
  const ctx = out.getContext('2d')!
  const dx = (move.to.x - move.f * move.from.x) * k
  const dy = (move.to.y - move.f * move.from.y) * k
  const dw = sheet.width * move.f
  const dh = sheet.height * move.f
  if (isMask) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.clearRect(dx, dy, dw, dh)
  }
  ctx.drawImage(sheet, dx, dy, dw, dh)
  return out
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}
