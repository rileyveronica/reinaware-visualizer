// Flowers drawn with math: petals are Bézier shapes placed by angle (and the golden angle for
// roses and sunflower seeds). Soft (filled) or Neon (glowing outlines), one flower or a field.
import type { Layer } from './project.svelte'

export const FLOWER_TYPES = [
  { value: 'rose', label: 'Rose' },
  { value: 'daisy', label: 'Daisy' },
  { value: 'sunflower', label: 'Sunflower' },
  { value: 'lotus', label: 'Lotus' },
  { value: 'tulip', label: 'Tulip' },
  { value: 'cherry', label: 'Cherry blossom' },
  { value: 'lily', label: 'Lily' },
  { value: 'poppy', label: 'Poppy' }
] as const

/** Side-view flowers have a base (and stem) instead of a center. */
export const SIDE_VIEW = ['lotus', 'tulip']

const GOLDEN = Math.PI * (3 - Math.sqrt(5)) // 137.5°, the angle between sunflower seeds

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

type Tip = 'round' | 'point' | 'notch'

// ---- Colors ----------------------------------------------------------------------

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

/** Mix a color toward white (amount > 0) or black (amount < 0). */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const a = Math.abs(amount)
  const [r, g, b] = rgb(hex).map((c) => Math.round(c + (target - c) * a))
  return `rgb(${r},${g},${b})`
}

function hueColor(i: number, count: number, T: number): string {
  return `hsl(${((i / count) * 360 + T * 30) % 360}, 95%, 62%)`
}

// ---- Drawing helpers -------------------------------------------------------------

interface Paint {
  ctx: CanvasRenderingContext2D
  neon: boolean
  glow: number
  /** Overall size, for line widths and glow. */
  R: number
}

/** A petal pointing up (−y) from the origin, `L` long and about `W` wide on each side. */
function petalPath(ctx: CanvasRenderingContext2D, L: number, W: number, tip: Tip): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  if (tip === 'round') {
    ctx.bezierCurveTo(W * 1.25, -L * 0.15, W * 1.15, -L * 1.0, 0, -L)
    ctx.bezierCurveTo(-W * 1.15, -L * 1.0, -W * 1.25, -L * 0.15, 0, 0)
  } else if (tip === 'point') {
    ctx.bezierCurveTo(W * 1.3, -L * 0.3, W * 0.7, -L * 0.8, 0, -L)
    ctx.bezierCurveTo(-W * 0.7, -L * 0.8, -W * 1.3, -L * 0.3, 0, 0)
  } else {
    ctx.bezierCurveTo(W * 1.3, -L * 0.2, W * 1.15, -L * 0.95, W * 0.3, -L)
    ctx.lineTo(0, -L * 0.87)
    ctx.lineTo(-W * 0.3, -L)
    ctx.bezierCurveTo(-W * 1.15, -L * 0.95, -W * 1.3, -L * 0.2, 0, 0)
  }
  ctx.closePath()
}

/** Fill (soft) or outline (neon) the current path. `base` colors the inner end of a petal. */
function paintPath(p: Paint, color: string, base: string, L: number): void {
  const { ctx } = p
  if (p.neon) {
    ctx.fillStyle = color
    ctx.globalAlpha *= 0.12
    ctx.fill()
    ctx.globalAlpha /= 0.12
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1, p.R * 0.022)
    ctx.shadowColor = color
    ctx.shadowBlur = p.R * 0.25 * p.glow
    ctx.stroke()
    ctx.shadowBlur = 0
    if (p.glow > 0.15) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = Math.max(0.5, p.R * 0.007)
      ctx.stroke()
    }
    return
  }
  const g = ctx.createLinearGradient(0, 0, 0, -L)
  g.addColorStop(0, base)
  g.addColorStop(1, color)
  ctx.fillStyle = g
  ctx.shadowColor = color
  ctx.shadowBlur = p.R * 0.12 * p.glow
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = Math.max(0.5, p.R * 0.008)
  ctx.stroke()
}

function petal(
  p: Paint,
  angle: number,
  L: number,
  W: number,
  tip: Tip,
  color: string,
  base: string,
  from = 0
): void {
  const { ctx } = p
  ctx.save()
  ctx.rotate(angle)
  ctx.translate(0, -from)
  petalPath(ctx, L, W, tip)
  paintPath(p, color, base, L)
  ctx.restore()
}

function disc(p: Paint, r: number, color: string): void {
  const { ctx } = p
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  if (p.neon) {
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(1, p.R * 0.02)
    ctx.shadowColor = color
    ctx.shadowBlur = p.R * 0.2 * p.glow
    ctx.stroke()
    ctx.shadowBlur = 0
    return
  }
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r)
  g.addColorStop(0, shade(color, 0.35))
  g.addColorStop(1, shade(color, -0.35))
  ctx.fillStyle = g
  ctx.fill()
}

/** Seeds or pollen on a golden-angle spiral, like a real sunflower head. */
function seeds(p: Paint, r: number, count: number, color: string, open: number): void {
  const { ctx } = p
  ctx.fillStyle = p.neon ? color : shade(color, -0.45)
  if (p.neon) {
    ctx.shadowColor = color
    ctx.shadowBlur = p.R * 0.05 * p.glow
  }
  const dot = (r / Math.sqrt(count)) * 0.55
  for (let k = 1; k <= count; k++) {
    const rr = r * Math.sqrt(k / count) * 0.95
    const a = k * GOLDEN + open * 0.4
    ctx.beginPath()
    ctx.arc(rr * Math.cos(a), rr * Math.sin(a), dot * (0.6 + 0.4 * (rr / r)), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0
}

/** Thin lines out from the center with a dot on each end (stamens). */
function stamens(p: Paint, count: number, len: number, color: string, angle0 = 0): void {
  const { ctx } = p
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(0.7, p.R * 0.008)
  ctx.shadowColor = color
  ctx.shadowBlur = p.R * 0.06 * p.glow
  for (let i = 0; i < count; i++) {
    const a = angle0 + (i / count) * Math.PI * 2 + 0.3 * Math.sin(i * 7.1)
    const l = len * (0.75 + 0.25 * Math.sin(i * 3.3) ** 2)
    const x = Math.sin(a) * l
    const y = -Math.cos(a) * l
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(x, y)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, p.R * 0.025, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0
}

function leaf(p: Paint, angle: number, L: number, color: string): void {
  petal(p, angle, L, L * 0.2, 'point', color, shade(color, -0.4))
}

// ---- One flower ------------------------------------------------------------------

interface Look {
  type: string
  petals: number
  color: string
  inner: string
  center: string
  leafColor: string
  rainbow: boolean
  T: number
}

/** Draw one flower at the origin with overall radius R. `open` is 0 (bud) to 1 (fully open). */
function flower(p: Paint, look: Look, open: number): void {
  const { ctx, R } = p
  const { type, color, inner, center, T } = look
  const pc = (i: number, count: number): string => (look.rainbow ? hueColor(i, count, T) : color)
  const grow = 0.25 + 0.75 * open

  switch (type) {
    case 'daisy': {
      const N = Math.max(8, Math.round(look.petals))
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < N; i++) {
          const a = ((i + row * 0.5) / N) * Math.PI * 2
          const L = R * (row ? 0.88 : 0.96) * grow
          petal(p, a, L, R * 0.075, 'round', pc(i, N), inner, R * 0.12)
        }
      }
      disc(p, R * 0.24, center)
      if (!p.neon) seeds(p, R * 0.22, 60, center, open)
      break
    }
    case 'sunflower': {
      const N = Math.max(10, Math.round(look.petals))
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < N; i++) {
          const a = ((i + row * 0.5) / N) * Math.PI * 2
          const L = R * (row ? 0.5 : 0.56) * grow
          petal(p, a, L, R * 0.1, 'point', pc(i, N), inner, R * 0.4)
        }
      }
      disc(p, R * 0.44, center)
      seeds(p, R * 0.42, 220, p.neon ? color : center, open)
      break
    }
    case 'rose': {
      // Petals on a golden-angle spiral, big ones outside, tight ones in the middle.
      const K = Math.max(12, Math.round(look.petals * 1.5))
      for (let k = K - 1; k >= 0; k--) {
        const f = (k + 1) / K
        const a = k * GOLDEN + T * 0.05
        const L = R * (0.18 + 0.82 * Math.sqrt(f)) * (0.55 + 0.45 * open)
        const c = look.rainbow ? hueColor(k, K, T) : shade(color, -0.45 * (1 - f))
        petal(p, a, L, L * 0.62, 'round', c, shade(inner, -0.2 * (1 - f)))
      }
      break
    }
    case 'cherry': {
      for (let i = 0; i < 5; i++) {
        petal(p, (i / 5) * Math.PI * 2, R * 0.92 * grow, R * 0.4 * grow, 'notch', pc(i, 5), inner)
      }
      stamens(p, 14, R * 0.36 * grow, center)
      break
    }
    case 'poppy': {
      const N = 5
      for (let i = 0; i < N; i++) {
        petal(
          p,
          (i / N) * Math.PI * 2 + 0.3,
          R * 0.95 * grow,
          R * 0.55 * grow,
          'round',
          pc(i, N),
          inner
        )
      }
      disc(p, R * 0.18, center)
      stamens(p, 22, R * 0.3 * grow, center)
      break
    }
    case 'lily': {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 3; i++) {
          const a = ((i + row * 0.5) / 3) * Math.PI * 2
          petal(
            p,
            a,
            R * (row ? 0.9 : 1) * grow,
            R * (row ? 0.17 : 0.2),
            'point',
            pc(i + row * 3, 6),
            inner
          )
          if (!p.neon) {
            // A darker stripe down the middle of each petal.
            ctx.save()
            ctx.rotate(a)
            ctx.strokeStyle = shade(inner, -0.25)
            ctx.lineWidth = R * 0.015
            ctx.beginPath()
            ctx.moveTo(0, -R * 0.08)
            ctx.lineTo(0, -R * 0.6 * grow)
            ctx.stroke()
            ctx.restore()
          }
        }
      }
      stamens(p, 6, R * 0.55 * grow, center, Math.PI / 6)
      break
    }
    case 'lotus': {
      // Seen from the side: petals fan up from a base below the middle.
      ctx.save()
      ctx.translate(0, R * 0.45)
      leaf(p, -Math.PI / 2 + 0.12, R * 0.95, look.leafColor)
      leaf(p, Math.PI / 2 - 0.12, R * 0.95, look.leafColor)
      const spread = 0.15 + 0.85 * open
      const back = [-1.05, -0.55, 0.55, 1.05]
      const front = [-0.62, -0.3, 0, 0.3, 0.62]
      back.forEach((a, i) =>
        petal(
          p,
          a * spread,
          R * 0.82,
          R * 0.2,
          'point',
          look.rainbow ? pc(i, 9) : shade(color, -0.25),
          inner
        )
      )
      front.forEach((a, i) =>
        petal(p, a * spread, R * 0.95, R * 0.24, 'point', pc(i + 4, 9), inner)
      )
      ctx.restore()
      break
    }
    case 'tulip': {
      // Stem and leaves, then a cup of three petals.
      ctx.save()
      ctx.translate(0, -R * 0.2)
      ctx.strokeStyle = look.leafColor
      ctx.lineWidth = R * 0.05
      ctx.lineCap = 'round'
      ctx.shadowColor = look.leafColor
      ctx.shadowBlur = p.neon ? R * 0.15 * p.glow : 0
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.quadraticCurveTo(R * 0.06, R * 0.6, 0, R * 1.15)
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.save()
      ctx.translate(0, R * 1.1)
      leaf(p, -0.45, R * 0.8, look.leafColor)
      leaf(p, 0.55, R * 0.65, look.leafColor)
      ctx.restore()
      const tilt = 0.1 + 0.35 * open
      petal(p, 0, R * 0.68, R * 0.27, 'round', look.rainbow ? pc(0, 3) : shade(color, -0.3), inner)
      petal(p, -tilt, R * 0.66, R * 0.24, 'round', pc(1, 3), inner)
      petal(p, tilt, R * 0.66, R * 0.24, 'round', pc(2, 3), inner)
      ctx.restore()
      break
    }
  }
}

// ---- The layer -------------------------------------------------------------------

/** Small repeatable random numbers, so a field of flowers looks the same every frame. */
function rand(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return x - Math.floor(x)
}

export function drawFlowers(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const base = Math.min(w, h)
  const T = t * (n(layer, 'speed') || 1)
  const motion = s(layer, 'motion')
  const type = s(layer, 'flower')
  const side = SIDE_VIEW.includes(type)
  const count = Math.max(1, Math.round(n(layer, 'count') || 1))
  const spread = n(layer, 'spread') || 0
  const R0 = (n(layer, 'size') * base) / 2
  const pulse = 1 + (n(layer, 'pulse') || 0) * 0.3 * env
  const look: Look = {
    type,
    petals: n(layer, 'petals') || 16,
    color: s(layer, 'color'),
    inner: s(layer, 'color2'),
    center: s(layer, 'centerColor'),
    leafColor: s(layer, 'leafColor'),
    rainbow: s(layer, 'colors') === 'rainbow',
    T
  }

  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.lineJoin = 'round'
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  const rot = ((n(layer, 'rotation') || 0) * Math.PI) / 180

  for (let i = 0; i < count; i++) {
    const phase = count > 1 ? rand(i, 3) * Math.PI * 2 : 0
    const R = R0 * pulse * (count > 1 ? 0.55 + 0.45 * rand(i, 4) : 1)
    let open = 1
    if (motion === 'bloom') open = 0.5 + 0.5 * Math.sin(T * 0.8 + phase)
    let angle = rot + (count > 1 && !side ? rand(i, 5) * Math.PI * 2 : 0)
    if (motion === 'spin' && !side) angle += T * 0.4 * (i % 2 ? -1 : 1)
    if (motion === 'sway' || (motion === 'spin' && side)) angle += Math.sin(T * 1.1 + phase) * 0.14

    ctx.save()
    ctx.globalAlpha = n(layer, 'opacity')
    const dx = count > 1 ? (rand(i, 1) - 0.5) * spread * w : 0
    const dy = count > 1 ? (rand(i, 2) - 0.5) * spread * h : 0
    ctx.translate(cx + dx, cy + dy)
    ctx.rotate(angle)
    flower({ ctx, neon: s(layer, 'style') === 'neon', glow: n(layer, 'glow'), R }, look, open)
    ctx.restore()
  }
}

/** The area the layer covers, for selecting and moving it on the canvas. */
export function flowerBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const base = Math.min(w, h)
  const R = (n(layer, 'size') * base) / 2
  const count = Math.max(1, Math.round(n(layer, 'count') || 1))
  const spread = count > 1 ? n(layer, 'spread') || 0 : 0
  const hw = R * 1.1 + (spread * w) / 2
  const hh = R * 1.1 + (spread * h) / 2
  return { x: n(layer, 'x') * w - hw, y: n(layer, 'y') * h - hh, w: hw * 2, h: hh * 2 }
}
