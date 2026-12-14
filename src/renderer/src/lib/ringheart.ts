// A heart with two rings around it, like a hand-drawn tattoo heart: the rings pass behind
// the heart's top and cross in front of it at the bottom. Black ink outlines, flat color
// with a soft shine, a beating heart and gently swaying rings.
import type { Layer } from './project.svelte'
import { heartPath } from './hearts'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

interface Ring {
  /** Tilt in radians: positive leans down to the right. */
  tilt: number
  /** Width and height of the ring, in heart units. */
  a: number
  b: number
  cx: number
  cy: number
}

/** The two rings at time T: they sway in opposite directions, and breathe a little. */
function ringsAt(T: number, sway: number): Ring[] {
  const wob = Math.sin(T * 1.2) * 0.07 * sway
  const breathe = Math.sin(T * 1.7) * 0.04 * sway
  return [
    { tilt: 0.58 + wob, a: 1.22, b: 0.34 + breathe, cx: 0, cy: 0.22 },
    { tilt: -0.58 + wob * 0.8, a: 1.22, b: 0.34 - breathe, cx: 0, cy: 0.22 }
  ]
}

function ringPath(ctx: CanvasRenderingContext2D, r: Ring, R: number): void {
  ctx.beginPath()
  ctx.ellipse(r.cx * R, r.cy * R, r.a * R, r.b * R, r.tilt, 0, Math.PI * 2)
}

/** The half of the frame on the front side of a ring (below its long axis). */
function frontHalf(ctx: CanvasRenderingContext2D, r: Ring, R: number): void {
  ctx.beginPath()
  ctx.save()
  ctx.translate(r.cx * R, r.cy * R)
  ctx.rotate(r.tilt)
  ctx.rect(-R * 3, 0, R * 6, R * 3)
  ctx.restore()
}

/** A band: a thick black stroke with the color stroked inside it, so it has ink edges. */
function band(
  ctx: CanvasRenderingContext2D,
  r: Ring,
  R: number,
  color: string,
  ink: string,
  inkW: number,
  bandW: number,
  shine: string
): void {
  ringPath(ctx, r, R)
  ctx.strokeStyle = ink
  ctx.lineWidth = bandW + inkW * 2
  ctx.stroke()
  ctx.strokeStyle = color
  ctx.lineWidth = bandW
  ctx.stroke()
  // A thin lighter line along the band, like light catching a metal ring.
  ctx.strokeStyle = shine
  ctx.lineWidth = bandW * 0.15
  ctx.stroke()
}

function lighter(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xffd23f
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) =>
    Math.round(x + (amount > 0 ? 255 - x : x) * amount)
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

export function drawRingHeart(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  const pulse = n(layer, 'pulse') || 0
  const beat = 1 + pulse * 0.3 * env
  // The rings follow the beat less, so the heart seems to thump inside them.
  const ringBeat = 1 + pulse * 0.1 * env
  const R = (n(layer, 'size') * Math.min(w, h)) / 2 / 1.5
  const heart = s(layer, 'heartColor')
  const ringColor = s(layer, 'ringColor')
  const ink = s(layer, 'inkColor')
  const inkW = R * 0.035 * (n(layer, 'ink') || 0)
  const bandW = R * 0.13 * (n(layer, 'thickness') || 1)
  const glow = n(layer, 'glow') + (n(layer, 'glowBeat') || 0) * env
  const motion = s(layer, 'motion')
  const rings = ringsAt(T, motion === 'static' ? 0 : 1)

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.translate(n(layer, 'x') * w, n(layer, 'y') * h)
  ctx.rotate(((n(layer, 'rotation') || 0) * Math.PI) / 180)
  ctx.scale(n(layer, 'stretchX') || 1, n(layer, 'stretchY') || 1)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const ringShine = lighter(ringColor, 0.35)

  const drawRings = (): void => {
    ctx.save()
    ctx.scale(ringBeat, ringBeat)
    ctx.shadowColor = ringColor
    ctx.shadowBlur = R * 0.25 * glow
    for (const r of rings) band(ctx, r, R, ringColor, ink, inkW, bandW, ringShine)
    ctx.restore()
  }

  // 1. The rings, whole: their back halves will be covered by the heart.
  drawRings()

  // 2. The heart, with a soft shine at the top left and an ink outline.
  ctx.save()
  ctx.scale(beat, beat)
  ctx.translate(0, R * 0.12)
  heartPath(ctx, R)
  const g = ctx.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.05, 0, 0, R * 1.3)
  g.addColorStop(0, lighter(heart, 0.35))
  g.addColorStop(0.55, heart)
  g.addColorStop(1, lighter(heart, -0.3))
  ctx.fillStyle = g
  ctx.shadowColor = heart
  ctx.shadowBlur = R * 0.35 * glow
  ctx.fill()
  ctx.shadowBlur = 0
  if (inkW > 0) {
    ctx.strokeStyle = ink
    ctx.lineWidth = inkW * 1.6
    ctx.stroke()
  }
  ctx.restore()

  // 3. The front halves of the rings, over the heart. Each ring's front is clipped to the
  // half below its long axis, so there's no seam where it goes behind.
  ctx.save()
  ctx.scale(ringBeat, ringBeat)
  rings.forEach((r, i) => {
    ctx.save()
    frontHalf(ctx, r, R)
    ctx.clip()
    ctx.shadowColor = ringColor
    ctx.shadowBlur = i === 0 ? R * 0.15 * glow : 0
    band(ctx, r, R, ringColor, ink, inkW, bandW, ringShine)
    ctx.restore()
  })
  ctx.restore()
  ctx.shadowBlur = 0
}

export function ringHeartBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const R = (n(layer, 'size') * Math.min(w, h)) / 2 / 1.5
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  return { x: cx - R * 1.2, y: cy - R * 0.8, w: R * 2.4, h: R * 1.98 }
}
