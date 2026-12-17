// Neon sea creatures: jellyfish, fish and sharks, drawn as glowing line art like a neon
// sign (a colored glow with a bright core). One you place and move, or a school or swarm
// that swims across the frame and comes back around.
//
// Fish and sharks face right in their own drawing; Direction mirrors them. Tails wag by
// narrowing and widening, as if swinging toward and away from you. Jellyfish pump their
// bell (steadily or on the beat) and trail wavy tentacles.
import type { Layer } from './project.svelte'
import { rand } from './random'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

export const SEA_TYPES = [
  { label: 'Jellyfish', value: 'jellyfish' },
  { label: 'Fish', value: 'fish' },
  { label: 'Shark', value: 'shark' }
]

/** The neon colors a mixed school picks from. */
const MIX = ['#ff2fa6', '#3ff0ff', '#9b5cff', '#ffd23f', '#3ddc97', '#ff7a1a']

interface Body {
  x: number
  y: number
  /** Half the creature's length (fish, shark) or its bell's radius (jellyfish), in pixels. */
  u: number
  phase: number
  color: string
  accent: string
}

/** Whether the layer covers the whole frame (a school, or one swimming across). */
export function seaFillsFrame(layer: Layer): boolean {
  return (n(layer, 'count') || 1) > 1 || s(layer, 'motion') === 'swim'
}

const wrap = (v: number, lo: number, hi: number): number => {
  const span = hi - lo
  return lo + ((((v - lo) % span) + span) % span)
}

/** Where each creature is at time T (in pixels), and its size and colors. */
function bodies(layer: Layer, w: number, h: number, T: number): Body[] {
  const jelly = s(layer, 'creature') === 'jellyfish'
  const count = Math.max(1, Math.round(n(layer, 'count') || 1))
  const motion = s(layer, 'motion')
  const dir = s(layer, 'direction') === 'left' ? -1 : 1
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const seed = n(layer, 'seed') || 1
  const mix = s(layer, 'colors') === 'mix' && count > 1
  const out: Body[] = []
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed, i, k)
    const single = count === 1
    const u = R * (single ? 1 : 0.5 + r(1) * 0.6)
    const pace = single ? 1 : 0.75 + r(2) * 0.5
    const phase = r(3) * Math.PI * 2
    // A school spreads over the frame: fish in lanes down it, jellyfish in columns across.
    const spread = (0.1 + 0.8 * ((i + r(4)) / count)) * (jelly ? w : h)
    let x = single ? n(layer, 'x') * w : jelly ? spread : r(5) * w
    let y = single ? n(layer, 'y') * h : jelly ? r(5) * h : spread
    if (motion === 'swim') {
      if (jelly) {
        // Rise, slowly, and come back in at the bottom.
        y = wrap(y - (h / 14) * pace * T, -u * 1.6, h + u * 3)
        x += Math.sin(T * 0.4 + phase) * u * 0.3
      } else {
        // Across the frame in about 12 seconds (sharks take longer), then around again.
        const shark = s(layer, 'creature') === 'shark'
        const v = (w / (shark ? 18 : 12)) * pace
        x = wrap(x + dir * v * T, -u * 1.7, w + u * 1.7)
        y += Math.sin(T * 0.7 + phase) * u * 0.15
      }
    } else if (motion === 'float') {
      x += Math.sin(T * 0.5 + phase) * u * 0.15
      y += Math.sin(T * 0.8 + phase * 1.3) * u * 0.12
    }
    const pick = Math.floor(r(6) * MIX.length)
    out.push({
      x,
      y,
      u,
      phase,
      color: mix ? MIX[pick] : s(layer, 'color'),
      accent: mix ? MIX[(pick + 2) % MIX.length] : s(layer, 'color2')
    })
  }
  return out
}

/** A color mixed toward white, for the bright core of a neon line. */
function hot(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xffffff
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) =>
    Math.round(x + (255 - x) * amount)
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

interface Pen {
  ctx: CanvasRenderingContext2D
  /** Line width, in pixels. */
  lw: number
  /** Glow blur, in pixels. */
  glow: number
  /** How strongly shapes are filled (0 = lines only). */
  fill: number
}

/** Stroke the current path as neon: a glow in `color`, then a bright core. */
function neon(pen: Pen, color: string, width = 1, fill = false): void {
  const { ctx } = pen
  if (fill && pen.fill > 0) {
    ctx.save()
    ctx.globalAlpha *= pen.fill * 0.35
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
  }
  ctx.shadowColor = color
  ctx.shadowBlur = pen.glow
  ctx.strokeStyle = color
  ctx.lineWidth = pen.lw * width
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = hot(color, 0.65)
  ctx.lineWidth = pen.lw * width * 0.35
  ctx.stroke()
}

// ---- Fish ----------------------------------------------------------------------------

function drawFish(pen: Pen, b: Body, T: number): void {
  const { ctx } = pen
  const u = b.u
  const P = (x: number, y: number): [number, number] => [x * u, y * u]
  const wag = 0.55 + 0.45 * Math.cos(T * 6 + b.phase)
  const tl = 0.42 * wag
  const flutter = Math.sin(T * 3 + b.phase) * 0.05

  ctx.beginPath()
  ctx.moveTo(...P(1, 0.02))
  ctx.bezierCurveTo(...P(0.75, -0.5), ...P(-0.2, -0.5), ...P(-0.6, -0.08))
  ctx.quadraticCurveTo(...P(-0.6 - tl * 0.6, -0.2), ...P(-0.6 - tl, -0.42))
  ctx.quadraticCurveTo(...P(-0.6 - tl * 0.45, -0.1), ...P(-0.6 - tl * 0.55, 0))
  ctx.quadraticCurveTo(...P(-0.6 - tl * 0.45, 0.1), ...P(-0.6 - tl, 0.42))
  ctx.quadraticCurveTo(...P(-0.6 - tl * 0.6, 0.2), ...P(-0.6, 0.08))
  ctx.bezierCurveTo(...P(-0.2, 0.45), ...P(0.7, 0.42), ...P(1, 0.02))
  ctx.closePath()
  neon(pen, b.color, 1, true)

  // Fins: on top, underneath and the little one at the side.
  ctx.beginPath()
  ctx.moveTo(...P(0.25, -0.36))
  ctx.quadraticCurveTo(...P(0, -0.75 + flutter), ...P(-0.35, -0.3))
  ctx.moveTo(...P(-0.12, 0.33))
  ctx.quadraticCurveTo(...P(-0.3, 0.55 - flutter), ...P(-0.42, 0.22))
  ctx.moveTo(...P(0.35, 0.1))
  ctx.quadraticCurveTo(...P(0.22 + flutter, 0.34), ...P(0.1, 0.12))
  neon(pen, b.color, 0.8)

  // Gill, stripes and eye in the accent color.
  ctx.beginPath()
  ctx.moveTo(...P(0.55, -0.28))
  ctx.quadraticCurveTo(...P(0.42, 0), ...P(0.55, 0.27))
  ctx.moveTo(...P(0.15, -0.4))
  ctx.quadraticCurveTo(...P(0.05, 0), ...P(0.15, 0.38))
  ctx.moveTo(...P(-0.15, -0.36))
  ctx.quadraticCurveTo(...P(-0.25, 0), ...P(-0.15, 0.33))
  neon(pen, b.accent, 0.7)
  ctx.beginPath()
  ctx.arc(0.72 * u, -0.08 * u, 0.07 * u, 0, Math.PI * 2)
  neon(pen, b.accent, 0.8)
}

// ---- Shark ---------------------------------------------------------------------------

function drawShark(pen: Pen, b: Body, T: number): void {
  const { ctx } = pen
  const u = b.u
  const P = (x: number, y: number): [number, number] => [x * u, y * u]
  const k = 0.55 + 0.45 * Math.cos(T * 3 + b.phase)
  const flap = Math.sin(T * 1.5 + b.phase) * 0.04

  ctx.beginPath()
  ctx.moveTo(...P(1, 0))
  ctx.bezierCurveTo(...P(0.8, -0.2), ...P(0.3, -0.27), ...P(-0.2, -0.17))
  ctx.bezierCurveTo(...P(-0.45, -0.12), ...P(-0.65, -0.06), ...P(-0.72, -0.04))
  // A crescent tail, the top half longer.
  ctx.quadraticCurveTo(...P(-0.72 - 0.2 * k, -0.25), ...P(-0.72 - 0.38 * k, -0.5))
  ctx.quadraticCurveTo(...P(-0.72 - 0.16 * k, -0.15), ...P(-0.72 - 0.12 * k, 0))
  ctx.quadraticCurveTo(...P(-0.72 - 0.2 * k, 0.12), ...P(-0.72 - 0.3 * k, 0.28))
  ctx.quadraticCurveTo(...P(-0.72 - 0.08 * k, 0.12), ...P(-0.72, 0.04))
  ctx.bezierCurveTo(...P(-0.5, 0.1), ...P(-0.1, 0.24), ...P(0.3, 0.2))
  ctx.bezierCurveTo(...P(0.6, 0.17), ...P(0.85, 0.1), ...P(1, 0))
  ctx.closePath()
  neon(pen, b.color, 1, true)

  // The tall fin on its back, the side fin, and the two small fins near the tail.
  ctx.beginPath()
  ctx.moveTo(...P(0.2, -0.24))
  ctx.quadraticCurveTo(...P(0, -0.35), ...P(-0.12, -0.62))
  ctx.quadraticCurveTo(...P(-0.1, -0.35), ...P(-0.24, -0.16))
  ctx.moveTo(...P(0.35, 0.18))
  ctx.quadraticCurveTo(...P(0.2, 0.35), ...P(0, 0.5 + flap))
  ctx.quadraticCurveTo(...P(0.15, 0.3), ...P(0.12, 0.21))
  ctx.moveTo(...P(-0.47, -0.11))
  ctx.lineTo(...P(-0.55, -0.21))
  ctx.lineTo(...P(-0.58, -0.08))
  ctx.moveTo(...P(-0.47, 0.11))
  ctx.lineTo(...P(-0.55, 0.19))
  ctx.lineTo(...P(-0.6, 0.07))
  neon(pen, b.color, 0.85)

  // Gill slits, mouth, the line along its side, and the eye.
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const x = 0.5 - i * 0.06
    ctx.moveTo(...P(x, -0.09))
    ctx.quadraticCurveTo(...P(x - 0.03, 0.02), ...P(x, 0.13))
  }
  ctx.moveTo(...P(0.8, 0.09))
  ctx.quadraticCurveTo(...P(0.7, 0.14), ...P(0.6, 0.12))
  ctx.moveTo(...P(0.6, -0.03))
  ctx.bezierCurveTo(...P(0.2, 0.01), ...P(-0.3, -0.01), ...P(-0.68, 0))
  neon(pen, b.accent, 0.6)
  ctx.beginPath()
  ctx.arc(0.78 * u, -0.05 * u, 0.035 * u, 0, Math.PI * 2)
  neon(pen, b.accent, 0.8)
}

// ---- Jellyfish -----------------------------------------------------------------------

function drawJelly(pen: Pen, b: Body, T: number, pump: number): void {
  const { ctx } = pen
  const u = b.u
  // Squeezing the bell makes it narrower and taller.
  const bw = u * (1 - 0.16 * pump)
  const bh = u * 0.95 * (1 + 0.18 * pump)

  // Tentacles first, so the bell sits over them.
  ctx.beginPath()
  const strands = 9
  for (let i = 0; i < strands; i++) {
    const x0 = (-0.9 + (1.8 * i) / (strands - 1)) * bw
    const len = u * (2.1 + 0.7 * rand(b.phase, i)) * (1 - 0.1 * pump)
    for (let j = 0; j <= 24; j++) {
      const t = j / 24
      const x = x0 * (1 - 0.3 * t) + Math.sin(t * 7 - T * 2.2 + i * 1.3 + b.phase) * u * 0.18 * t
      const y = u * 0.05 + t * len
      if (j === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
  neon(pen, b.color, 0.45)

  // Mouth arms: wavy ribbons from the middle, in the accent color.
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const x0 = (i - 1.5) * u * 0.12
    for (const side of [-1, 1]) {
      for (let j = 0; j <= 20; j++) {
        const t = j / 20
        const x =
          x0 +
          Math.sin(t * 5 - T * 1.8 + i * 1.7 + b.phase) * u * 0.22 * t +
          side * u * 0.045 * (1 - t)
        const y = u * 0.05 + t * u * 1.35 * (1 - 0.08 * pump)
        if (j === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
    }
  }
  neon(pen, b.accent, 0.5)

  // The bell: a dome with a scalloped rim.
  ctx.beginPath()
  ctx.moveTo(-bw, 0)
  ctx.bezierCurveTo(-bw, -bh * 1.33, bw, -bh * 1.33, bw, 0)
  const scallops = 8
  for (let i = 0; i < scallops; i++) {
    const xa = bw - (2 * bw * (i + 0.5)) / scallops
    const xb = bw - (2 * bw * (i + 1)) / scallops
    ctx.quadraticCurveTo(xa, u * 0.14, xb, 0)
  }
  ctx.closePath()
  neon(pen, b.color, 1, true)

  // Inside the bell: a smaller dome and four loops.
  ctx.beginPath()
  ctx.moveTo(-bw * 0.6, -u * 0.02)
  ctx.bezierCurveTo(-bw * 0.6, -bh * 0.85, bw * 0.6, -bh * 0.85, bw * 0.6, -u * 0.02)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * bw * 0.28
    ctx.moveTo(x + u * 0.11, -bh * 0.38)
    ctx.ellipse(x, -bh * 0.38, u * 0.11, u * 0.07, 0, 0, Math.PI * 2)
  }
  neon(pen, b.accent, 0.55)
}

// ---- The layer -----------------------------------------------------------------------

export function drawSea(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const creature = s(layer, 'creature')
  const motion = s(layer, 'motion')
  const T = motion === 'static' ? 0 : t * (n(layer, 'speed') || 1)
  const beat = 1 + (n(layer, 'pulse') || 0) * 0.3 * env
  const glow = n(layer, 'glow') + (n(layer, 'glowBeat') || 0) * env
  const flip = s(layer, 'direction') === 'left' && creature !== 'jellyfish'

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  for (const b of bodies(layer, w, h, T)) {
    ctx.save()
    ctx.translate(b.x, b.y)
    ctx.scale(beat * (flip ? -1 : 1), beat)
    const pen: Pen = {
      ctx,
      lw: Math.max(1, b.u * 0.035 * (n(layer, 'thickness') || 1)),
      glow: b.u * 0.35 * glow,
      fill: n(layer, 'fill') || 0
    }
    if (creature === 'jellyfish') {
      // The bell squeezes in a quick pulse, steadily or on the beat.
      const steady = Math.pow(Math.max(0, Math.sin(T * 1.6 + b.phase)), 2)
      const pump = motion === 'static' ? 0 : s(layer, 'pump') === 'beat' ? env : steady
      ctx.translate(0, -pump * b.u * 0.12)
      drawJelly(pen, b, T, pump)
    } else if (creature === 'shark') {
      ctx.rotate(Math.sin(T * 0.6 + b.phase) * 0.03)
      drawShark(pen, b, T)
    } else {
      ctx.rotate(Math.sin(T * 1.5 + b.phase) * 0.05)
      drawFish(pen, b, T)
    }
    ctx.restore()
  }
}

/** The box to drag: the frame for a school, or around the one creature. */
export function seaBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  if (seaFillsFrame(layer)) return { x: 0, y: 0, w, h }
  const u = (n(layer, 'size') * Math.min(w, h)) / 2
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  if (s(layer, 'creature') === 'jellyfish') {
    return { x: cx - u * 1.2, y: cy - u * 1.45, w: u * 2.4, h: u * 4.4 }
  }
  return { x: cx - u * 1.45, y: cy - u * 0.8, w: u * 2.9, h: u * 1.6 }
}
