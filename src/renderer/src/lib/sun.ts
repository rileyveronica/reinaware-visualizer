// A big glowing synthwave sun: two colors top to bottom, with stripes across the lower
// half. Its own layer, made to sit behind a landscape, whose ground hides the bottom of it.
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

function rgba(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`
}

/** How far the sun's middle sits above the horizon, in radiuses, so it looks half set. */
const ABOVE = 0.35

export interface SunLook {
  cx: number
  cy: number
  r: number
  top: string
  bottom: string
  /** 0: none, 1: glowing in the bottom color, 2: gaps that show what's behind the sun. */
  stripes: number
  /** Strength of the soft light around it, 0..1. */
  halo: number
}

export function paintSun(ctx: CanvasRenderingContext2D, sun: SunLook): void {
  const { cx, cy, r } = sun
  if (r <= 0) return
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r)
  g.addColorStop(0, sun.top)
  g.addColorStop(1, sun.bottom)
  if (sun.stripes === 1) {
    ctx.fillStyle = sun.bottom
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = g
  if (sun.stripes) {
    // Only the bands between the stripes, which get thicker toward the bottom.
    ctx.save()
    ctx.beginPath()
    let from = cy - r
    for (let i = 0; i < 7; i++) {
      const f = i / 7
      const gap = cy + r * (0.05 + f * 0.95)
      ctx.rect(cx - r, from, r * 2, gap - from)
      from = gap + r * (0.02 + f * 0.07)
    }
    if (from < cy + r) ctx.rect(cx - r, from, r * 2, cy + r - from)
    ctx.clip()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  } else {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  if (sun.halo <= 0) return
  const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.8)
  for (const f of [0, 0.25, 0.5, 0.75, 1])
    halo.addColorStop(f, rgba(sun.bottom, sun.halo * (1 - f) ** 2))
  ctx.fillStyle = halo
  ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4)
}

export function drawSun(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  env: number
): void {
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  paintSun(ctx, {
    cx: n(layer, 'x') * w,
    cy: n(layer, 'y') * h,
    r: ((n(layer, 'size') * Math.min(w, h)) / 2) * (1 + (n(layer, 'pulse') || 0) * 0.3 * env),
    top: s(layer, 'color'),
    bottom: s(layer, 'color2'),
    stripes: n(layer, 'stripes'),
    halo: n(layer, 'glow') * 0.5
  })
}

export function sunBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const r = (n(layer, 'size') * Math.min(w, h)) / 2
  return { x: n(layer, 'x') * w - r, y: n(layer, 'y') * h - r, w: r * 2, h: r * 2 }
}

/** The height (part of the frame) that makes a sun look half set behind a landscape. */
export function sunsetY(sun: Layer, landscape: Layer, w: number, h: number): number {
  const r = (n(sun, 'size') * Math.min(w, h)) / 2
  return n(landscape, 'horizon') - (ABOVE * r) / h
}
