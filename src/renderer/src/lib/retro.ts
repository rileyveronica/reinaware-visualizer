// Retro looks. The TV frames follow the funky grey-and-black test design: rounded screens
// with a rounded window, set off-center as if seen in 3D, with the inside wall of the
// window showing in a bright color on the far sides. Flower power: flat 60s daisies.
import type { Layer } from './project.svelte'
import { rand } from './random'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

export const RETRO_TYPES = [
  { label: 'TV frames', value: 'frames' },
  { label: 'Flower power', value: 'flowers' }
]

/** Designs you place and size yourself (the others cover the whole frame). */
export function retroIsPlaced(layer: Layer): boolean {
  return s(layer, 'design') === 'frames' && s(layer, 'layout') === 'one'
}

const clamp = (v: number): number => Math.max(-1, Math.min(1, v))

// ---- TV frames -----------------------------------------------------------------------

interface Frame {
  cx: number
  cy: number
  fw: number
  fh: number
  /** An old TV: thick top and bottom, no wall showing. */
  tv: boolean
}

/** Where the frames go, as in the test design: four corners and a TV in the middle. */
function framesOf(layer: Layer, w: number, h: number, T: number, still: boolean): Frame[] {
  const layout = s(layer, 'layout')
  const base = Math.min(w, h) * (n(layer, 'size') || 1)
  const bob = (i: number): number => (still ? 0 : Math.sin(T * 0.9 + i * 1.7))
  if (layout === 'one') {
    const fw = base * 0.6
    return [{ cx: n(layer, 'x') * w, cy: n(layer, 'y') * h, fw, fh: fw * 0.68, tv: false }]
  }
  const fw = base * 0.37
  const corners: Frame[] = [
    [0.23, 0.295],
    [0.77, 0.295],
    [0.232, 0.706],
    [0.77, 0.705]
  ].map(([x, y], i) => ({
    cx: x * w,
    cy: y * h + bob(i) * fw * 0.03,
    fw,
    fh: fw * 0.68,
    tv: false
  }))
  if (layout === 'four') return corners
  return [
    ...corners,
    { cx: w / 2, cy: h / 2 + bob(4) * fw * 0.03, fw: fw * 0.97, fh: fw * 0.84, tv: true }
  ]
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)))
}

/**
 * One frame. (vx, vy) is the point the frames are seen from: the window shifts toward it,
 * leaving the frame thick on the far sides, where the window's inside wall shows.
 */
function drawFrame(
  ctx: CanvasRenderingContext2D,
  f: Frame,
  vx: number,
  vy: number,
  reachX: number,
  reachY: number,
  color: string,
  wall: string
): void {
  const { cx, cy, fw, fh } = f
  const x0 = cx - fw / 2
  const y0 = cy - fh / 2
  const thin = fw * 0.032
  let left: number, right: number, top: number, bottom: number, dx: number, dy: number
  if (f.tv) {
    left = right = thin
    top = bottom = fh * 0.2
    dx = dy = 0
  } else {
    dx = clamp((cx - vx) / reachX)
    dy = clamp((cy - vy) / reachY)
    const thickX = fw * 0.14
    const thickY = fh * 0.2
    left = thin + (thickX - thin) * Math.max(0, -dx)
    right = thin + (thickX - thin) * Math.max(0, dx)
    top = thin + (thickY - thin) * Math.max(0, -dy)
    bottom = thin + (thickY - thin) * Math.max(0, dy)
  }
  const win = { x: x0 + left, y: y0 + top, w: fw - left - right, h: fh - top - bottom }
  const rOut = fw * 0.04
  const rIn = fw * 0.045

  // The frame with its window cut out, so what's under the layer shows through.
  ctx.beginPath()
  roundRect(ctx, x0, y0, fw, fh, rOut)
  roundRect(ctx, win.x, win.y, win.w, win.h, rIn)
  ctx.fillStyle = color
  ctx.fill('evenodd')

  // The window's inside wall on the far sides.
  if (dx || dy) {
    const band = fw * 0.06
    ctx.save()
    ctx.beginPath()
    roundRect(ctx, win.x, win.y, win.w, win.h, rIn)
    ctx.clip()
    ctx.fillStyle = wall
    const bx = band * Math.abs(dx)
    const by = band * Math.abs(dy)
    if (dx < 0) ctx.fillRect(win.x, win.y, bx, win.h)
    if (dx > 0) ctx.fillRect(win.x + win.w - bx, win.y, bx, win.h)
    if (dy < 0) ctx.fillRect(win.x, win.y, win.w, by)
    if (dy > 0) ctx.fillRect(win.x, win.y + win.h - by, win.w, by)
    ctx.restore()
  }
}

function drawFrames(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  T: number,
  still: boolean,
  beat: number
): void {
  // The viewpoint drifts in a slow circle, so the walls swing like a 3D wobble.
  const swing = still ? 0 : Math.min(w, h) * 0.12
  const vx = w / 2 + Math.cos(T * 0.5) * swing
  const vy = h / 2 + Math.sin(T * 0.5) * swing * 0.6
  for (const f of framesOf(layer, w, h, T, still)) {
    const one = s(layer, 'layout') === 'one'
    // One frame near the middle has nothing to lean away from: draw it as a TV.
    const tv = f.tv || (one && Math.hypot(f.cx - w / 2, f.cy - h / 2) < Math.min(w, h) * 0.08)
    ctx.save()
    ctx.translate(f.cx, f.cy)
    ctx.scale(beat, beat)
    ctx.translate(-f.cx, -f.cy)
    drawFrame(ctx, { ...f, tv }, vx, vy, w * 0.22, h * 0.2, s(layer, 'color'), s(layer, 'color2'))
    ctx.restore()
  }
}

// ---- Flower power --------------------------------------------------------------------

function drawFlowers(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  T: number,
  beat: number
): void {
  const count = Math.max(1, Math.round(n(layer, 'count') || 14))
  const seed = n(layer, 'seed') || 1
  const R = Math.min(w, h) * 0.12 * (n(layer, 'size') || 1)
  const palette = [s(layer, 'color'), s(layer, 'color2'), s(layer, 'color3'), '#ffffff']
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed, i, k)
    const u = R * (0.4 + r(1) * 0.8)
    const pace = 0.6 + r(2) * 0.8
    // Floating up slowly, swaying, and coming back in at the bottom.
    const x = r(3) * w + Math.sin(T * 0.5 * pace + r(4) * 6) * u * 0.6
    const span = h + u * 3
    const y = h + u * 1.5 - ((((r(5) * span + T * pace * h * 0.04) % span) + span) % span)
    const spin = (r(6) < 0.5 ? -1 : 1) * T * 0.4 * pace + r(7) * 6
    const pi = Math.floor(r(8) * palette.length)
    const petal = palette[pi]
    const middle = palette[(pi + 1) % 3]
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(spin)
    ctx.scale(beat, beat)
    ctx.fillStyle = petal
    ctx.beginPath()
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2
      ctx.moveTo(Math.cos(a) * u * 0.62 + u * 0.48, Math.sin(a) * u * 0.62)
      ctx.arc(Math.cos(a) * u * 0.62, Math.sin(a) * u * 0.62, u * 0.48, 0, Math.PI * 2)
    }
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, u * 0.38, 0, Math.PI * 2)
    ctx.fillStyle = middle
    ctx.fill()
    ctx.restore()
  }
}

// ---- The layer -----------------------------------------------------------------------

export function drawRetro(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const still = s(layer, 'motion') === 'static'
  const T = still ? 0 : t * (n(layer, 'speed') || 1)
  const beat = 1 + (n(layer, 'pulse') || 0) * 0.15 * env
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  if (s(layer, 'design') === 'flowers') drawFlowers(ctx, layer, w, h, T, beat)
  else drawFrames(ctx, layer, w, h, T, still, beat)
}

export function retroBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  if (!retroIsPlaced(layer)) return { x: 0, y: 0, w, h }
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  const fw = Math.min(w, h) * (n(layer, 'size') || 1) * 0.6
  const fh = fw * 0.68
  return { x: cx - fw / 2, y: cy - fh / 2, w: fw, h: fh }
}
