// Cyberpunk circuits: HUD dials, circuit traces, chamfered corner brackets and data bars,
// in the style of the user's own "Engage" artwork. Everything is drawn from seeded random
// numbers, so a design stays the same every frame and changes only when the seed changes.
// Lines are drawn sharp onto an offscreen canvas, then laid down twice: once blurred for the
// neon glow and once sharp. That keeps the glow cheap however many lines there are.
import type { Layer } from './project.svelte'

export const CIRCUIT_TYPES = [
  { value: 'frame', label: 'Circuit frame' },
  { value: 'corners', label: 'Corner brackets' },
  { value: 'dial', label: 'HUD dial' },
  { value: 'traces', label: 'Circuit traces' },
  { value: 'bar', label: 'Data bar' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])
const TAU = Math.PI * 2

type P = [number, number]

function rng(seed: number): () => number {
  let a = (Math.floor(seed * 9973) ^ 0x9e3779b9) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Everything a drawing function needs. */
interface Pen {
  ctx: CanvasRenderingContext2D
  r: () => number
  T: number
  alive: boolean
  lw: number // the thinnest line
  base: number // min(w, h)
  color: string
  accent: string
  detail: number
}

function line(p: Pen, pts: P[], width = 1, color = p.color): void {
  const { ctx } = p
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.strokeStyle = color
  ctx.lineWidth = p.lw * width
  ctx.stroke()
}

/** A node: a ring with a dot, where a trace ends. */
function node(p: Pen, x: number, y: number, size = 1): void {
  const { ctx } = p
  ctx.beginPath()
  ctx.arc(x, y, p.lw * 4.5 * size, 0, TAU)
  ctx.strokeStyle = p.color
  ctx.lineWidth = p.lw * 1.4
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, p.lw * 1.8 * size, 0, TAU)
  ctx.fillStyle = p.accent
  ctx.fill()
}

/** A light travelling along a trace, when the circuits are alive. */
function packet(p: Pen, pts: P[], phase: number, speed = 1): void {
  if (!p.alive) return
  let total = 0
  const lens: number[] = []
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    lens.push(l)
    total += l
  }
  if (total <= 0) return
  // Travel the trace, then rest a moment before the next one.
  const cycle = total * 1.6
  let d = (p.T * p.base * 0.25 * speed + phase * cycle) % cycle
  if (d > total) return
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i]) {
      const f = d / lens[i]
      const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f
      const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f
      p.ctx.beginPath()
      p.ctx.arc(x, y, p.lw * 2.2, 0, TAU)
      p.ctx.fillStyle = p.accent
      p.ctx.fill()
      return
    }
    d -= lens[i]
  }
}

function arrow(p: Pen, x: number, y: number, ang: number): void {
  const a = p.lw * 5
  line(p, [
    [x - Math.cos(ang - 0.6) * a, y - Math.sin(ang - 0.6) * a],
    [x, y],
    [x - Math.cos(ang + 0.6) * a, y - Math.sin(ang + 0.6) * a]
  ])
}

/** Small blocks of data, some of them blinking when alive. */
function block(p: Pen, x: number, y: number, w: number, h: number): void {
  const phase = p.r()
  const blink = p.r() < 0.3
  if (p.alive && blink && Math.sin(p.T * 3 + phase * 40) > 0.4) return
  p.ctx.fillStyle = p.r() < 0.2 ? p.accent : p.color
  p.ctx.fillRect(x, y, w, h)
}

// ---- HUD dial ---------------------------------------------------------------------

function dial(p: Pen, cx: number, cy: number, R: number): void {
  const { ctx, r } = p
  const rings = Math.round(5 + p.detail * 7)
  const room = ((R * 0.7) / rings) * 0.85
  for (let i = 0; i < rings; i++) {
    const rad = R * (0.3 + (0.7 * (i + 0.5)) / rings)
    const kind = r()
    const dir = r() < 0.5 ? -1 : 1
    const spin = p.alive ? (0.08 + r() * 0.4) * dir : 0
    const rot = r() * TAU + p.T * spin
    // From hairlines to bold bands that fill the ring, like the original artwork.
    const width = Math.max(p.lw, [0.12, 0.2, 0.35, 0.6, 0.85, 1][Math.floor(r() * 6)] * room)
    ctx.globalAlpha = r() < 0.25 ? 0.55 : 1
    if (kind < 0.6) {
      // Arcs of different lengths.
      const arcs = 2 + Math.floor(r() * 5)
      for (let k = 0; k < arcs; k++) {
        const a0 = rot + r() * TAU
        ctx.beginPath()
        ctx.arc(cx, cy, rad, a0, a0 + 0.15 + r() * 1.3)
        ctx.strokeStyle = p.color
        ctx.lineWidth = width
        ctx.stroke()
      }
    } else if (kind < 0.85) {
      // A run of ticks, like a gauge.
      const span = 0.8 + r() * 2.8
      const count = Math.max(4, Math.floor((span * rad) / (p.lw * 4)))
      const len = Math.min(room, p.lw * 5)
      ctx.beginPath()
      for (let k = 0; k <= count; k++) {
        const a = rot + (k / count) * span
        ctx.moveTo(cx + Math.cos(a) * (rad - len / 2), cy + Math.sin(a) * (rad - len / 2))
        ctx.lineTo(cx + Math.cos(a) * (rad + len / 2), cy + Math.sin(a) * (rad + len / 2))
      }
      ctx.strokeStyle = p.color
      ctx.lineWidth = p.lw
      ctx.stroke()
    } else {
      // A thin dashed ring all the way round.
      ctx.save()
      ctx.setLineDash([p.lw * (4 + r() * 10), p.lw * (3 + r() * 6)])
      ctx.lineDashOffset = -rot * rad
      ctx.beginPath()
      ctx.arc(cx, cy, rad, 0, TAU)
      ctx.strokeStyle = p.color
      ctx.lineWidth = p.lw
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.globalAlpha = 1
  // The core: a thick accent ring with a gap, and a line out to a node.
  const coreR = R * 0.17
  const a0 = p.alive ? -p.T * 0.6 : -0.9
  ctx.beginPath()
  ctx.arc(cx, cy, coreR, a0, a0 + TAU * 0.82)
  ctx.strokeStyle = p.accent
  ctx.lineWidth = coreR * 0.55
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, p.lw * 3, 0, TAU)
  ctx.fillStyle = p.accent
  ctx.fill()
  const out: P[] = [
    [cx, cy],
    [cx + R * 0.75, cy],
    [cx + R * 0.95, cy - R * 0.12],
    [cx + R * 1.25, cy - R * 0.12]
  ]
  line(p, out)
  node(p, out[3][0], out[3][1])
  packet(p, out, r())
}

// ---- Traces -----------------------------------------------------------------------

const DIRS: P[] = [
  [1, 0],
  [Math.SQRT1_2, Math.SQRT1_2],
  [0, 1],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-1, 0],
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [0, -1],
  [Math.SQRT1_2, -Math.SQRT1_2]
]

/** A trace that runs in straight lines and turns by 45°, staying inside the box. */
function trace(
  p: Pen,
  x: number,
  y: number,
  dir: number,
  box: [number, number, number, number]
): P[] {
  const { r } = p
  const pts: P[] = [[x, y]]
  const segs = 2 + Math.floor(r() * 4)
  for (let s = 0; s < segs; s++) {
    // Diagonals are short jogs; straight runs are longer.
    const len = p.base * (dir % 2 ? 0.02 + r() * 0.05 : 0.04 + r() * 0.16)
    x = Math.min(box[2], Math.max(box[0], x + DIRS[dir][0] * len))
    y = Math.min(box[3], Math.max(box[1], y + DIRS[dir][1] * len))
    pts.push([x, y])
    dir = (dir + (r() < 0.5 ? 1 : 7)) % 8
  }
  return pts
}

function ending(p: Pen, pts: P[]): void {
  const [x, y] = pts[pts.length - 1]
  const [px, py] = pts[pts.length - 2]
  const kind = p.r()
  if (kind < 0.5) node(p, x, y, 0.7 + p.r() * 0.6)
  else if (kind < 0.75) arrow(p, x, y, Math.atan2(y - py, x - px))
  else {
    // A little chain of circles: o o o
    const ang = Math.atan2(y - py, x - px)
    for (let k = 1; k <= 3; k++) {
      p.ctx.beginPath()
      p.ctx.arc(
        x + Math.cos(ang) * p.lw * 7 * k,
        y + Math.sin(ang) * p.lw * 7 * k,
        p.lw * 2.6,
        0,
        TAU
      )
      p.ctx.strokeStyle = p.color
      p.ctx.lineWidth = p.lw
      p.ctx.stroke()
    }
  }
}

function traces(p: Pen, w: number, h: number): void {
  const { r } = p
  const m = p.base * 0.06
  const box: [number, number, number, number] = [m, m, w - m, h - m]
  const hubs = 2 + Math.round(p.detail * 4)
  for (let i = 0; i < hubs; i++) {
    const hx = w * (0.15 + 0.7 * r())
    const hy = h * (0.15 + 0.7 * r())
    const k = 3 + Math.floor(r() * 4)
    for (let j = 0; j < k; j++) {
      const dir = r() < 0.65 ? Math.floor(r() * 4) * 2 : Math.floor(r() * 8)
      const pts = trace(p, hx, hy, dir, box)
      const bus = r() < 0.35 ? 2 + Math.floor(r() * 2) : 1
      const nx = -DIRS[dir][1] * p.lw * 4
      const ny = DIRS[dir][0] * p.lw * 4
      for (let b = 0; b < bus; b++) {
        const shifted = pts.map(([x, y]) => [x + nx * b, y + ny * b] as P)
        line(p, shifted, b === 0 && r() < 0.3 ? 2 : 1)
        packet(p, shifted, r(), 0.6 + r())
      }
      ending(p, pts)
    }
    node(p, hx, hy, 1.6)
  }
}

// ---- Corner brackets and data bars -------------------------------------------------

/** One corner, drawn with the corner at (0, 0) and the inside toward +x, +y. */
function corner(p: Pen): void {
  const { r, base } = p
  const lines = 4 + Math.floor(r() * 4)
  const gap = p.lw * 4.2
  let maxD = 0
  for (let k = 0; k < lines; k++) {
    const d = k * gap + (k > 0 ? r() * gap : 0)
    maxD = d
    const c = base * (0.03 + r() * 0.03) + d * 0.4
    const lh = base * (0.12 + r() * 0.28) * (1 - k * 0.12)
    const lv = base * (0.1 + r() * 0.22) * (1 - k * 0.12)
    const pts: P[] = [
      [d + lh, d],
      [d + c, d],
      [d, d + c],
      [d, d + lv]
    ]
    if (k === 0) {
      // The outer line steps down at 45° and runs on, like a cable.
      const st = base * 0.015
      pts.unshift([d + lh + st + base * (0.05 + r() * 0.15), d + st], [d + lh + st, d + st])
    }
    line(p, pts, k === 1 ? 4 : r() < 0.3 ? 2.5 : 1)
    packet(p, pts, r(), 0.5)
    if (r() < 0.35) node(p, pts[0][0] + p.lw * 6, pts[0][1], 0.7)
  }
  // Data blocks along the top, and ticks down the side.
  const blocks = 2 + Math.floor(r() * 4)
  let bx = base * 0.08
  for (let i = 0; i < blocks; i++) {
    const bw = base * (0.008 + r() * 0.03)
    block(p, bx, maxD + gap * 1.2, bw, p.lw * 3)
    bx += bw + p.lw * (2 + r() * 6)
  }
  const ticks = 4 + Math.floor(r() * 10)
  const tx = maxD + gap * 1.6
  for (let i = 0; i < ticks; i++) {
    const ty = base * 0.08 + i * p.lw * 3.5
    line(p, [
      [tx, ty],
      [tx + p.lw * (2 + (i % 3) * 2), ty]
    ])
  }
}

/** A data bar: stacked lines with jogs and blocks, centered on (0, 0), W wide. */
function bar(p: Pen, W: number): void {
  const { r } = p
  const rows = 3 + Math.round(p.detail * 4)
  const gapY = p.lw * 5.5
  for (let j = 0; j < rows; j++) {
    const y = (j - rows / 2) * gapY
    const x0 = -W / 2 + r() * W * 0.3
    const x1 = W / 2 - r() * W * 0.3
    const pts: P[] = [[x0, y]]
    if (r() < 0.4) {
      // A 45° jog part way along.
      const xj = x0 + (x1 - x0) * (0.3 + r() * 0.4)
      const st = gapY * (r() < 0.5 ? 1 : -1)
      pts.push([xj, y], [xj + Math.abs(st), y + st], [x1, y + st])
    } else pts.push([x1, y])
    line(p, pts, r() < 0.3 ? 3.5 : r() < 0.3 ? 2 : 1)
    packet(p, pts, r(), 0.8)
    if (r() < 0.3) arrow(p, pts[pts.length - 1][0] + p.lw * 6, pts[pts.length - 1][1], 0)
    if (r() < 0.6)
      block(p, x0 + r() * (x1 - x0) * 0.8, y - p.lw * 2, W * (0.03 + r() * 0.08), p.lw * 4)
  }
}

function frame(p: Pen, w: number, h: number, margin: number, withBars: boolean): void {
  const { ctx } = p
  const m = p.base * margin
  const spots: [number, number, number, number][] = [
    [m, m, 1, 1],
    [w - m, m, -1, 1],
    [m, h - m, 1, -1],
    [w - m, h - m, -1, -1]
  ]
  for (const [x, y, sx, sy] of spots) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(sx, sy)
    corner(p)
    ctx.restore()
  }
  if (!withBars) return
  // Data bars along the top and bottom edges, off center.
  ctx.save()
  ctx.translate(w * (0.3 + p.r() * 0.15), m + p.lw * 12)
  bar(p, w * 0.32)
  ctx.restore()
  ctx.save()
  ctx.translate(w * (0.55 + p.r() * 0.15), h - m - p.lw * 12)
  bar(p, w * 0.3)
  ctx.restore()
}

// ---- Layer -----------------------------------------------------------------------

let scratch: HTMLCanvasElement | OffscreenCanvas | null = null

function scratchFor(w: number, h: number): CanvasRenderingContext2D {
  if (!scratch || scratch.width !== w || scratch.height !== h) {
    scratch =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(w, h)
        : Object.assign(document.createElement('canvas'), { width: w, height: h })
  }
  const c = scratch.getContext('2d') as CanvasRenderingContext2D
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, w, h)
  return c
}

export function drawCircuit(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  const g = scratchFor(W, H)
  g.lineCap = 'butt'
  g.lineJoin = 'miter'
  const base = Math.min(w, h)
  const p: Pen = {
    ctx: g,
    r: rng(n(layer, 'seed') || 1),
    T: t * (n(layer, 'speed') || 1),
    alive: s(layer, 'motion') !== 'static',
    lw: Math.max(0.7, (n(layer, 'thickness') || 0.3) * base * 0.004),
    base,
    color: s(layer, 'color'),
    accent: s(layer, 'color2'),
    detail: Number.isFinite(n(layer, 'detail')) ? n(layer, 'detail') : 0.5
  }
  const type = s(layer, 'circuit')
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  const size = n(layer, 'size')
  switch (type) {
    case 'dial':
      dial(p, cx, cy, base * 0.4 * size)
      break
    case 'traces':
      traces(p, w, h)
      break
    case 'bar':
      g.translate(cx, cy)
      bar(p, w * 0.8 * size)
      break
    case 'corners':
      frame(p, w, h, n(layer, 'margin'), false)
      break
    default:
      frame(p, w, h, n(layer, 'margin'), true)
  }
  const glow = n(layer, 'glow') * (1 + (n(layer, 'pulse') || 0) * env)
  ctx.save()
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation
  const alpha = n(layer, 'opacity')
  if (s(layer, 'style') !== 'ink' && glow > 0) {
    ctx.globalAlpha = alpha * Math.min(1, glow)
    ctx.filter = `blur(${Math.max(1, base * 0.006)}px)`
    ctx.drawImage(scratch as CanvasImageSource, 0, 0, w, h)
    ctx.drawImage(scratch as CanvasImageSource, 0, 0, w, h)
    ctx.filter = 'none'
  }
  ctx.globalAlpha = alpha
  ctx.drawImage(scratch as CanvasImageSource, 0, 0, w, h)
  ctx.restore()
}

export function circuitBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const type = s(layer, 'circuit')
  const base = Math.min(w, h)
  if (type === 'dial') {
    const R = base * 0.4 * n(layer, 'size')
    return { x: n(layer, 'x') * w - R, y: n(layer, 'y') * h - R, w: R * 2.3, h: R * 2 }
  }
  if (type === 'bar') {
    const W = w * 0.8 * n(layer, 'size')
    return { x: n(layer, 'x') * w - W / 2, y: n(layer, 'y') * h - base * 0.05, w: W, h: base * 0.1 }
  }
  return { x: 0, y: 0, w, h }
}
