// Cyberpunk circuits: HUD dials, circuit traces, chamfered corner brackets and data bars,
// in the style of the user's own "Engage" artwork. Everything is drawn from seeded random
// numbers, so a design stays the same every frame and changes only when the seed changes.
// Lines are drawn sharp onto an offscreen canvas, then laid down twice: once blurred for the
// neon glow and once sharp. That keeps the glow cheap however many lines there are.
import type { Layer } from './project.svelte'
import { rand, seeded as rng } from './random'

export const CIRCUIT_TYPES = [
  { value: 'frame', label: 'Circuit frame' },
  { value: 'corners', label: 'Corner brackets' },
  { value: 'corner', label: 'Single corner' },
  { value: 'dial', label: 'HUD dial' },
  { value: 'traces', label: 'Circuit traces' },
  { value: 'bar', label: 'Data bar' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])
const TAU = Math.PI * 2

type P = [number, number]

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
  env: number // the beat, 0..1
  /** When set, how far right and down the drawing reaches (used to size a corner's box). */
  reach?: [number, number]
}

function reachTo(p: Pen, x: number, y: number): void {
  if (!p.reach) return
  p.reach[0] = Math.max(p.reach[0], x)
  p.reach[1] = Math.max(p.reach[1], y)
}

function line(p: Pen, pts: P[], width = 1, color = p.color): void {
  const { ctx } = p
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.strokeStyle = color
  ctx.lineWidth = p.lw * width
  ctx.stroke()
  for (const [x, y] of pts) reachTo(p, x + p.lw * width, y + p.lw * width)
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
  reachTo(p, x + p.lw * 5.2 * size, y + p.lw * 5.2 * size)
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

function arrow(p: Pen, x: number, y: number, ang: number, size = 1): void {
  const a = p.lw * 5 * size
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
  reachTo(p, x + w, y + h)
  if (p.alive && blink && Math.sin(p.T * 3 + phase * 40) > 0.4) return
  p.ctx.fillStyle = p.r() < 0.2 ? p.accent : p.color
  p.ctx.fillRect(x, y, w, h)
  reachTo(p, x + w, y + h)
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

export const CORNER_STYLES = [
  { value: 'classic', label: 'Classic' },
  { value: 'chip', label: 'Chip' },
  { value: 'bracket', label: 'HUD bracket' },
  { value: 'stairs', label: 'Data stairs' }
] as const

export const BAR_STYLES = [
  { value: 'data', label: 'Data lines' },
  { value: 'signal', label: 'Signal (bounces to the beat)' },
  { value: 'segments', label: 'Segments' },
  { value: 'pulse', label: 'Heartbeat' }
] as const

/** A corner in the chosen design, corner at (0, 0), inside toward +x, +y. */
function cornerIn(p: Pen, style: string): void {
  if (style === 'chip') chipCorner(p)
  else if (style === 'bracket') bracketCorner(p)
  else if (style === 'stairs') stairsCorner(p)
  else corner(p)
}

/** A filled shape in the accent color, counted in the corner's reach. */
function fillShape(p: Pen, pts: P[], color = p.accent): void {
  const { ctx } = p
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  for (const [x, y] of pts) reachTo(p, x, y)
}

/** Chip: a doubled L around a small microchip, with pins and traces running out to nodes. */
function chipCorner(p: Pen): void {
  const { r, base, lw } = p
  const L = base * (0.24 + r() * 0.1)
  const V = base * (0.18 + r() * 0.08)
  const c = base * 0.03
  const outer: P[] = [
    [L, 0],
    [c, 0],
    [0, c],
    [0, V]
  ]
  line(p, outer, 3)
  packet(p, outer, r(), 0.5)
  const g = lw * 4
  line(p, [
    [L * 0.7, g],
    [c + g * 0.6, g],
    [g, c + g * 0.6],
    [g, V * 0.7]
  ])
  // The chip, with a lit core.
  const cx = base * 0.05
  const cy = base * 0.05
  const S = base * (0.05 + r() * 0.02)
  line(
    p,
    [
      [cx, cy],
      [cx + S, cy],
      [cx + S, cy + S],
      [cx, cy + S],
      [cx, cy]
    ],
    2
  )
  fillShape(p, [
    [cx + S * 0.3, cy + S * 0.3],
    [cx + S * 0.7, cy + S * 0.3],
    [cx + S * 0.7, cy + S * 0.7],
    [cx + S * 0.3, cy + S * 0.7]
  ])
  // Pins on the right and bottom sides, each leading a trace out.
  const pins = 3 + Math.floor(r() * 2)
  for (let i = 0; i < pins; i++) {
    const f = (i + 1) / (pins + 1)
    const py = cy + S * f
    const run = base * (0.04 + r() * 0.12)
    const right: P[] = [
      [cx + S, py],
      [cx + S + run, py],
      [cx + S + run + base * 0.02, py + base * 0.02],
      [cx + S + run + base * (0.04 + r() * 0.06), py + base * 0.02]
    ]
    line(p, right)
    packet(p, right, r(), 0.7)
    node(p, right[3][0], right[3][1], 0.55)
    const px = cx + S * f
    const drop = base * (0.03 + r() * 0.08)
    const down: P[] = [
      [px, cy + S],
      [px, cy + S + drop],
      [px + base * 0.02, cy + S + drop + base * 0.02],
      [px + base * 0.02, cy + S + drop + base * (0.04 + r() * 0.05)]
    ]
    line(p, down)
    node(p, down[3][0], down[3][1], 0.55)
  }
}

/** HUD bracket: a bold angled L, a broken run with an arrow, ticks and a marker triangle. */
function bracketCorner(p: Pen): void {
  const { r, base, lw } = p
  const L = base * (0.16 + r() * 0.08)
  const V = base * (0.16 + r() * 0.08)
  const c = base * 0.035
  line(
    p,
    [
      [L, 0],
      [c, 0],
      [0, c],
      [0, V]
    ],
    5
  )
  // After a gap, thin runs carry on along both edges, ending in arrows.
  const gap = base * 0.015
  const runH = base * (0.06 + r() * 0.12)
  line(p, [
    [L + gap, 0],
    [L + gap + runH, 0]
  ])
  arrow(p, L + gap + runH + lw * 6, 0, 0, 0.8)
  const runV = base * (0.04 + r() * 0.08)
  line(p, [
    [0, V + gap],
    [0, V + gap + runV]
  ])
  arrow(p, 0, V + gap + runV + lw * 6, Math.PI / 2, 0.8)
  // A thinner L inside, and ticks along it.
  const d = lw * 7
  const inner: P[] = [
    [L * 0.8, d],
    [c + d * 0.4, d],
    [d, c + d * 0.4],
    [d, V * 0.8]
  ]
  line(p, inner)
  packet(p, inner, r(), 0.6)
  for (let x = c + d * 1.4, i = 0; x < L * 0.8; x += lw * 5, i++) {
    line(p, [
      [x, d],
      [x, d + lw * (i % 4 === 0 ? 5 : 2.5)]
    ])
  }
  // A marker triangle in the corner, and a few blocks of data.
  const t = d + lw * 3
  fillShape(p, [
    [t, t],
    [t + lw * 7, t],
    [t, t + lw * 7]
  ])
  let bx = t + lw * 12
  for (let i = 0; i < 3; i++) {
    const bw = base * (0.01 + r() * 0.02)
    block(p, bx, t + lw * 1.5, bw, lw * 3)
    bx += bw + lw * 3
  }
}

/** Data stairs: parallel lines that step down from the top edge to the side, like stairs. */
function stairsCorner(p: Pen): void {
  const { r, base, lw } = p
  const count = 4 + Math.floor(r() * 3)
  const gap = lw * 5
  const steps = 2 + Math.floor(r() * 2)
  const stepW = base * (0.01 + r() * 0.006)
  for (let k = 0; k < count; k++) {
    const d = k * gap
    const L = base * (0.24 + r() * 0.14) * (1 - k * 0.08)
    const V = base * (0.18 + r() * 0.1) * (1 - k * 0.08)
    // Start along the top, step diagonally down toward the side, then run down it.
    const pts: P[] = [[d + L, d]]
    let x = d + stepW * (steps * 2 + 1)
    let y = d
    pts.push([x, y])
    for (let i = 0; i < steps; i++) {
      x -= stepW
      y += stepW
      pts.push([x, y])
      x -= stepW
      pts.push([x, y])
    }
    pts.push([d, y + (x - d)], [d, d + V])
    line(p, pts, k === 0 ? 3 : 1, k === 1 ? p.accent : p.color)
    packet(p, pts, r(), 0.6)
    if (k % 2 === 0) node(p, pts[0][0] + lw * 5, pts[0][1], 0.6)
  }
}

/** A bar in the chosen design, centered on (0, 0), W wide. */
function barIn(p: Pen, W: number, style: string): void {
  if (style === 'signal') signalBar(p, W)
  else if (style === 'segments') segmentBar(p, W)
  else if (style === 'pulse') pulseBar(p, W)
  else bar(p, W)
}

/** Signal: a row of level bars, bouncing with the music, on a baseline with end brackets. */
function signalBar(p: Pen, W: number): void {
  const { ctx, base, lw, T } = p
  const count = Math.round(20 + p.detail * 28)
  const H = base * 0.06
  const step = W / count
  for (let i = 0; i < count; i++) {
    const wave = p.alive
      ? 0.5 + 0.5 * Math.sin(T * (2.2 + (i % 5) * 0.37) + i * 1.3)
      : 0.5 + 0.5 * Math.sin(i * 1.3)
    const h = H * (0.12 + 0.88 * wave * (0.55 + 0.45 * p.env))
    ctx.fillStyle = wave > 0.85 ? p.accent : p.color
    ctx.fillRect(-W / 2 + i * step + step * 0.2, H / 2 - h, step * 0.6, h)
  }
  line(p, [
    [-W / 2, H / 2 + lw * 3],
    [W / 2, H / 2 + lw * 3]
  ])
  for (const sx of [-1, 1]) {
    line(p, [
      [(sx * W) / 2 + sx * lw * 6, -H / 2],
      [(sx * W) / 2 + sx * lw * 9, -H / 2],
      [(sx * W) / 2 + sx * lw * 9, H / 2 + lw * 3]
    ])
  }
}

/** Segments: a bracketed strip of blocks lighting up one after another, with an arrow. */
function segmentBar(p: Pen, W: number): void {
  const { ctx, lw, T } = p
  const count = Math.round(10 + p.detail * 14)
  const Hs = lw * 7
  const step = W / count
  const lit = p.alive ? (T * 6) % (count + 4) : count * 0.6
  for (let i = 0; i < count; i++) {
    const x = -W / 2 + i * step + step * 0.15
    if (i < lit) {
      ctx.fillStyle = i > lit - 1.5 ? p.accent : p.color
      ctx.fillRect(x, -Hs / 2, step * 0.7, Hs)
    } else {
      ctx.strokeStyle = p.color
      ctx.lineWidth = lw
      ctx.strokeRect(x, -Hs / 2, step * 0.7, Hs)
    }
  }
  for (const sx of [-1, 1]) {
    const x = (sx * W) / 2 + sx * lw * 4
    line(
      p,
      [
        [x - sx * lw * 4, -Hs],
        [x, -Hs],
        [x, Hs],
        [x - sx * lw * 4, Hs]
      ],
      2
    )
  }
  arrow(p, W / 2 + lw * 14, 0, 0)
  line(p, [
    [-W / 2, -Hs * 1.6],
    [-W / 2 + W * 0.25, -Hs * 1.6]
  ])
}

/** Heartbeat: a line with a pulse spike every so often, the spikes jumping on the beat. */
function pulseBar(p: Pen, W: number): void {
  const { base, T } = p
  const beats = 3
  const H = base * 0.045 * (0.7 + 0.5 * p.env)
  const pts: P[] = [[-W / 2, 0]]
  for (let b = 0; b < beats; b++) {
    const x0 = -W / 2 + (W * (b + 0.35)) / beats
    const u = W / beats / 14
    pts.push(
      [x0, 0],
      [x0 + u, -H * 0.2],
      [x0 + u * 2, 0],
      [x0 + u * 3, 0],
      [x0 + u * 3.6, H * 0.35],
      [x0 + u * 4.4, -H],
      [x0 + u * 5.2, H * 0.6],
      [x0 + u * 6, 0],
      [x0 + u * 8, -H * 0.25],
      [x0 + u * 9.5, 0]
    )
  }
  pts.push([W / 2, 0])
  line(p, pts, 2)
  // A bright dot runs along the line, like a heart monitor drawing it.
  if (p.alive) {
    const f = (T * 0.35) % 1
    const x = -W / 2 + W * f
    let y = 0
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] >= x) {
        const [ax, ay] = pts[i - 1]
        const [bx, by] = pts[i]
        y = ay + ((by - ay) * (x - ax)) / Math.max(1e-6, bx - ax)
        break
      }
    }
    node(p, x, y, 0.6)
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

function frame(
  p: Pen,
  w: number,
  h: number,
  margin: number,
  withBars: boolean,
  style = 'classic'
): void {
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
    cornerIn(p, style)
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

// ---- Building pieces ------------------------------------------------------------------
// Small single parts to build your own circuit: each sits at the layer's x/y, is U across
// from its center to its edge, and can be rotated, resized, copied and pasted.

export const CIRCUIT_PIECES = [
  { value: 'trace', label: 'Trace (one bend)' },
  { value: 'bus', label: 'Bus (parallel traces)' },
  { value: 'node', label: 'Node' },
  { value: 'chain', label: 'Circle chain' },
  { value: 'reticle', label: 'Target reticle' },
  { value: 'radar', label: 'Radar sweep' },
  { value: 'chip', label: 'Microchip' },
  { value: 'hexgrid', label: 'Hexagon cluster' },
  { value: 'barcode', label: 'Barcode strip' },
  { value: 'scope', label: 'Oscilloscope' },
  { value: 'loading', label: 'Loading bar' },
  { value: 'binary', label: 'Binary code' },
  { value: 'ruler', label: 'Tick ruler' },
  { value: 'blocks', label: 'Data blocks' }
] as const

const PIECES = new Set<string>(CIRCUIT_PIECES.map((c) => c.value))

/** Half the width and height of each piece, in units of U, before it is rotated. */
const EXTENT: Record<string, [number, number]> = {
  trace: [1.3, 0.35],
  bus: [1.12, 0.4],
  node: [0.35, 0.35],
  chain: [1, 0.25],
  reticle: [1, 1],
  radar: [1, 1],
  chip: [0.85, 0.85],
  hexgrid: [1, 1],
  barcode: [1, 0.32],
  scope: [1, 0.6],
  loading: [1, 0.16],
  binary: [0.7, 1],
  ruler: [1, 0.2],
  blocks: [1, 0.12]
}

function circle(p: Pen, x: number, y: number, r: number, width = 1, color = p.color): void {
  p.ctx.beginPath()
  p.ctx.arc(x, y, r, 0, TAU)
  p.ctx.strokeStyle = color
  p.ctx.lineWidth = p.lw * width
  p.ctx.stroke()
}

/** The path of a trace: a run, a 45° bend, another run. `shift` moves it sideways for a bus. */
function tracePath(U: number, bend: number, shift: number): P[] {
  const d = U * 0.4 * bend
  // Lines on the inside of the bend turn earlier, so the gap between them stays even.
  const xb = -U * 0.1 + shift * Math.tan(Math.PI / 8) * bend
  const pts: P[] = [
    [-U, shift],
    [xb, shift],
    [xb + Math.abs(d), shift - d],
    [U, shift - d]
  ]
  // Center it up and down.
  return pts.map(([x, y]) => [x, y + d / 2] as P)
}

function traceEnds(p: Pen, pts: P[], ends: string, U: number, scale = 1): void {
  const [x, y] = pts[pts.length - 1]
  const [px, py] = pts[pts.length - 2]
  const ang = Math.atan2(y - py, x - px)
  // Ends grow with the piece, so a big trace still has a clear node.
  const k = Math.max(1, U / (p.lw * 24)) * scale
  const r = p.lw * 4.5 * k
  if (ends === 'node' || ends === 'both') node(p, x + Math.cos(ang) * r, y, k)
  if (ends === 'both') node(p, pts[0][0] - r, pts[0][1], k)
  if (ends === 'arrow') arrow(p, x, y, ang, k * 1.4)
  if (ends === 'chain') {
    for (let i = 1; i <= 3; i++) circle(p, x + p.lw * 7 * k * i, y, p.lw * 2.6 * k, 1.3)
  }
}

function piece(p: Pen, type: string, U: number, layer: Layer): void {
  const { ctx, r, T, lw } = p
  const bend = { up: 1, down: -1 }[s(layer, 'bend')] ?? 0
  const ends = s(layer, 'ends') || 'node'
  switch (type) {
    case 'trace': {
      const pts = tracePath(U, bend, 0)
      line(p, pts, 2)
      packet(p, pts, 0.2, 0.8)
      traceEnds(p, pts, ends, U)
      break
    }
    case 'bus': {
      const count = Math.max(2, Math.round(n(layer, 'lines') || 3))
      const gap = lw * 5
      for (let k = 0; k < count; k++) {
        const pts = tracePath(U, bend, (k - (count - 1) / 2) * gap)
        line(p, pts, k === 0 ? 2.5 : 1)
        packet(p, pts, k * 0.27, 0.8)
        // Small ends on a bus, so the lines' nodes don't overlap.
        traceEnds(p, pts, ends, p.lw * 24, 0.5)
      }
      break
    }
    case 'node': {
      node(p, 0, 0, U / (lw * 14))
      // A dashed ring around it, turning slowly.
      ctx.save()
      ctx.setLineDash([lw * 3, lw * 3])
      ctx.lineDashOffset = p.alive ? -T * lw * 8 : 0
      circle(p, 0, 0, U * 0.33)
      ctx.restore()
      break
    }
    case 'chain': {
      line(p, [
        [-U, 0],
        [-U * 0.45, 0]
      ])
      for (let k = 0; k < 4; k++) {
        const x = -U * 0.3 + k * U * 0.4
        const lit = p.alive && Math.floor(T * 3) % 4 === k
        circle(p, x, 0, U * 0.13, 1.4, lit ? p.accent : p.color)
      }
      break
    }
    case 'reticle': {
      const spin = p.alive ? T * 0.3 : 0
      circle(p, 0, 0, U * 0.78, 1.5)
      ctx.save()
      ctx.setLineDash([lw * 4, lw * 4])
      circle(p, 0, 0, U * 0.32)
      ctx.restore()
      // Crosshairs with a gap in the middle.
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2
        line(p, [
          [Math.cos(a) * U * 0.42, Math.sin(a) * U * 0.42],
          [Math.cos(a) * U * 0.98, Math.sin(a) * U * 0.98]
        ])
      }
      // Ticks around the ring.
      ctx.beginPath()
      for (let k = 0; k < 24; k++) {
        const a = spin + (k / 24) * TAU
        const l = k % 6 === 0 ? 0.12 : 0.06
        ctx.moveTo(Math.cos(a) * U * 0.78, Math.sin(a) * U * 0.78)
        ctx.lineTo(Math.cos(a) * U * (0.78 - l), Math.sin(a) * U * (0.78 - l))
      }
      ctx.strokeStyle = p.color
      ctx.lineWidth = lw
      ctx.stroke()
      // Corner brackets.
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1]
      ]) {
        line(p, [
          [sx * U * 0.95, sy * U * 0.7],
          [sx * U * 0.95, sy * U * 0.95],
          [sx * U * 0.7, sy * U * 0.95]
        ])
      }
      ctx.beginPath()
      ctx.arc(0, 0, lw * 2.5 * (1 + p.env * 0.6), 0, TAU)
      ctx.fillStyle = p.accent
      ctx.fill()
      break
    }
    case 'radar': {
      for (const k of [1, 0.66, 0.33]) circle(p, 0, 0, U * k, k === 1 ? 1.5 : 1)
      line(p, [
        [-U, 0],
        [U, 0]
      ])
      line(p, [
        [0, -U],
        [0, U]
      ])
      const a = p.alive ? T * 1.4 : -0.6
      // The sweep: a fan of lines fading behind the beam.
      for (let k = 0; k < 18; k++) {
        ctx.globalAlpha = (1 - k / 18) * 0.7
        const b = a - k * 0.035
        line(
          p,
          [
            [0, 0],
            [Math.cos(b) * U, Math.sin(b) * U]
          ],
          k === 0 ? 2 : 1,
          k === 0 ? p.accent : p.color
        )
      }
      ctx.globalAlpha = 1
      // Blips glow when the beam passes, then fade.
      for (let k = 0; k < 6; k++) {
        const ba = r() * TAU
        const br = (0.25 + r() * 0.65) * U
        const since = ((((a - ba) % TAU) + TAU) % TAU) / TAU
        ctx.globalAlpha = p.alive ? Math.max(0, 1 - since * 1.6) : 0.8
        ctx.beginPath()
        ctx.arc(Math.cos(ba) * br, Math.sin(ba) * br, lw * 2.5, 0, TAU)
        ctx.fillStyle = p.accent
        ctx.fill()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'chip': {
      const b = U * 0.55
      ctx.strokeStyle = p.color
      ctx.lineWidth = lw * 1.6
      ctx.strokeRect(-b, -b, b * 2, b * 2)
      ctx.lineWidth = lw
      ctx.strokeRect(-b * 0.55, -b * 0.55, b * 1.1, b * 1.1)
      const pins = 6
      for (let side = 0; side < 4; side++) {
        ctx.save()
        ctx.rotate((side * Math.PI) / 2)
        for (let k = 0; k < pins; k++) {
          const y = -b + ((k + 0.5) / pins) * b * 2
          line(
            p,
            [
              [b, y],
              [U * 0.85, y]
            ],
            2
          )
        }
        ctx.restore()
      }
      ctx.beginPath()
      ctx.arc(-b * 0.72, -b * 0.72, lw * 2.2, 0, TAU)
      ctx.fillStyle = p.accent
      ctx.fill()
      // The die inside, lit on the beat.
      ctx.globalAlpha = 0.25 + 0.6 * p.env
      ctx.fillStyle = p.accent
      ctx.fillRect(-b * 0.3, -b * 0.3, b * 0.6, b * 0.6)
      ctx.globalAlpha = 1
      break
    }
    case 'hexgrid': {
      const hr = U * 0.22
      const cells: P[] = []
      for (let q = -2; q <= 2; q++) {
        for (let rr = -2; rr <= 2; rr++) {
          if (Math.abs(q + rr) > 2) continue
          cells.push([hr * 1.5 * q, hr * Math.sqrt(3) * (rr + q / 2)])
        }
      }
      for (const [x, y] of cells) {
        const phase = r()
        const lit = phase < 0.25 && (!p.alive || Math.sin(T * 2 + phase * 60) > 0)
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU
          const px = x + Math.cos(a) * hr * 0.92
          const py = y + Math.sin(a) * hr * 0.92
          if (k === 0) ctx.moveTo(px, py)
          else ctx.lineTo(px, py)
        }
        ctx.closePath()
        if (lit) {
          ctx.globalAlpha = 0.6
          ctx.fillStyle = p.accent
          ctx.fill()
          ctx.globalAlpha = 1
        }
        ctx.strokeStyle = p.color
        ctx.lineWidth = lw
        ctx.stroke()
      }
      break
    }
    case 'barcode': {
      let x = -U
      while (x < U) {
        const bw = lw * (1 + Math.floor(r() * 4))
        if (r() < 0.6) {
          ctx.fillStyle = p.color
          ctx.fillRect(x, -U * 0.25, bw, U * 0.5)
        }
        x += bw + lw * (1 + Math.floor(r() * 2))
      }
      if (p.alive) {
        const sx = -U + ((T * 0.5) % 1) * U * 2
        line(
          p,
          [
            [sx, -U * 0.32],
            [sx, U * 0.32]
          ],
          2,
          p.accent
        )
      }
      break
    }
    case 'scope': {
      const hh = U * 0.55
      ctx.strokeStyle = p.color
      ctx.lineWidth = lw * 1.4
      ctx.strokeRect(-U, -hh, U * 2, hh * 2)
      ctx.globalAlpha = 0.35
      ctx.beginPath()
      for (let k = 1; k < 8; k++) {
        const x = -U + (k / 8) * U * 2
        ctx.moveTo(x, -hh)
        ctx.lineTo(x, hh)
      }
      for (let k = 1; k < 4; k++) {
        const y = -hh + (k / 4) * hh * 2
        ctx.moveTo(-U, y)
        ctx.lineTo(U, y)
      }
      ctx.lineWidth = lw * 0.7
      ctx.stroke()
      ctx.globalAlpha = 1
      // The wave grows on the beat.
      const amp = hh * (0.35 + 0.45 * p.env)
      ctx.beginPath()
      for (let k = 0; k <= 80; k++) {
        const f = k / 80
        const x = -U + f * U * 2
        const y = Math.sin(f * 14 + T * 4) * amp * 0.8 + Math.sin(f * 37 - T * 7) * amp * 0.2
        if (k === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = p.accent
      ctx.lineWidth = lw * 1.6
      ctx.stroke()
      break
    }
    case 'loading': {
      const hh = U * 0.12
      ctx.strokeStyle = p.color
      ctx.lineWidth = lw * 1.4
      ctx.strokeRect(-U, -hh, U * 2, hh * 2)
      const segs = 14
      const filled = p.alive ? Math.floor(((T * 0.25 + 0.6) % 1.15) * segs) : Math.round(segs * 0.7)
      const sw = (U * 2 - lw * 6) / segs
      for (let k = 0; k < Math.min(segs, filled); k++) {
        ctx.fillStyle = k === filled - 1 ? p.accent : p.color
        ctx.fillRect(-U + lw * 3 + k * sw, -hh + lw * 3, sw - lw * 2, hh * 2 - lw * 6)
      }
      break
    }
    case 'binary': {
      const cols = 6
      const rows = 12
      const fs = U * 0.15
      ctx.font = `600 ${fs}px ui-monospace, Menlo, monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const seed = r() * 1000
      for (let c = 0; c < cols; c++) {
        const speed = 2 + ((c * 7 + seed) % 5)
        const shift = p.alive ? Math.floor(T * speed) : 0
        for (let k = 0; k < rows; k++) {
          const bit = rand(k - shift, c, seed) > 0.5 ? '1' : '0'
          ctx.globalAlpha = 0.35 + 0.65 * (k / rows)
          ctx.fillStyle = rand(k - shift, c, seed + 1) > 0.88 ? p.accent : p.color
          ctx.fillText(
            bit,
            -U * 0.6 + (c / (cols - 1)) * U * 1.2,
            -U * 0.92 + (k / (rows - 1)) * U * 1.84
          )
        }
      }
      ctx.globalAlpha = 1
      break
    }
    case 'ruler': {
      line(
        p,
        [
          [-U, U * 0.12],
          [U, U * 0.12]
        ],
        1.4
      )
      ctx.beginPath()
      const ticks = 40
      for (let k = 0; k <= ticks; k++) {
        const x = -U + (k / ticks) * U * 2
        const l = k % 10 === 0 ? 0.3 : k % 5 === 0 ? 0.2 : 0.1
        ctx.moveTo(x, U * 0.12)
        ctx.lineTo(x, U * (0.12 - l))
      }
      ctx.strokeStyle = p.color
      ctx.lineWidth = lw
      ctx.stroke()
      if (p.alive) {
        const x = -U + ((Math.sin(T * 0.7) + 1) / 2) * U * 2
        line(
          p,
          [
            [x, -U * 0.2],
            [x, U * 0.16]
          ],
          2,
          p.accent
        )
      }
      break
    }
    case 'blocks': {
      let x = -U
      while (x < U) {
        const bw = Math.min(U - x, U * (0.05 + r() * 0.25))
        block(p, x, -U * 0.08, bw, U * 0.16)
        x += bw + U * (0.03 + r() * 0.06)
      }
      break
    }
  }
}

/** Which way a single corner opens: top left opens right and down, and so on. */
const CORNER_SIDES: Record<string, [number, number]> = {
  tl: [1, 1],
  tr: [-1, 1],
  bl: [1, -1],
  br: [-1, -1]
}

const reachCache = new Map<string, [number, number]>()
let tinyCanvas: HTMLCanvasElement | null = null

/** How far a single corner's drawing reaches right and down (before its size), in pixels. */
function cornerReach(layer: Layer, base: number): [number, number] {
  const seed = n(layer, 'seed') || 1
  const thickness = n(layer, 'thickness') || 0.3
  const style = s(layer, 'cornerStyle')
  const key = `${style}:${seed}:${thickness}:${Math.round(base)}`
  let reach = reachCache.get(key)
  if (!reach) {
    if (reachCache.size > 32) reachCache.clear()
    // Draw it once, unseen, with the same random numbers, and note where it reaches.
    tinyCanvas ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    const tiny = tinyCanvas.getContext('2d')!
    const p: Pen = {
      ctx: tiny,
      r: rng(seed),
      T: 0,
      alive: false,
      lw: Math.max(0.7, thickness * base * 0.004),
      base,
      color: '#fff',
      accent: '#fff',
      detail: 0.5,
      env: 0,
      reach: [0, 0]
    }
    cornerIn(p, style)
    reach = [p.reach![0] + base * 0.01, p.reach![1] + base * 0.01]
    reachCache.set(key, reach)
  }
  return reach
}

/** Pieces, dials and bars can be turned; frames and traces fill the whole canvas. */
export function canRotate(layer: Layer): boolean {
  const t = s(layer, 'circuit')
  return PIECES.has(t) || t === 'dial' || t === 'bar'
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

/**
 * A circuit, drawn once: its sharp lines and its glow, each cut to the part of the frame
 * the circuit covers. Circuits stand still, so every frame reuses these.
 */
interface Drawn {
  key: string
  x: number
  y: number
  sharp: HTMLCanvasElement
  glow: HTMLCanvasElement | null
}
const drawnCache = new Map<string, Drawn>()

export function drawCircuit(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number
): void {
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  const key = `${W}x${H}|${JSON.stringify(layer.props)}`
  let d = drawnCache.get(layer.id)
  if (!d || d.key !== key) {
    if (drawnCache.size > 64) drawnCache.clear()
    d = drawOnce(layer, w, h, W, H, key)
    drawnCache.set(layer.id, d)
  }
  const glow = n(layer, 'glow')
  ctx.save()
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation
  const alpha = n(layer, 'opacity')
  if (d.glow && glow > 0) {
    ctx.globalAlpha = alpha * Math.min(1, glow)
    ctx.drawImage(d.glow, d.x, d.y)
    ctx.drawImage(d.glow, d.x, d.y)
  }
  ctx.globalAlpha = alpha
  ctx.drawImage(d.sharp, d.x, d.y)
  ctx.restore()
}

/** Draw the circuit's lines onto the scratch canvas, then keep its part, sharp and glowing. */
function drawOnce(layer: Layer, w: number, h: number, W: number, H: number, key: string): Drawn {
  const g = scratchFor(W, H)
  g.lineCap = 'butt'
  g.lineJoin = 'miter'
  const base = Math.min(w, h)
  const p: Pen = {
    ctx: g,
    r: rng(n(layer, 'seed') || 1),
    // Still: no travelling lights, blinking or spinning (they twinkled, and cost a redraw
    // every frame).
    T: 0,
    alive: false,
    lw: Math.max(0.7, (n(layer, 'thickness') || 0.3) * base * 0.004),
    base,
    color: s(layer, 'color'),
    accent: s(layer, 'color2'),
    detail: Number.isFinite(n(layer, 'detail')) ? n(layer, 'detail') : 0.5,
    env: 0
  }
  const type = s(layer, 'circuit')
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  const size = n(layer, 'size')
  const rot = ((n(layer, 'rotation') || 0) * Math.PI) / 180
  if (PIECES.has(type)) {
    g.translate(cx, cy)
    g.rotate(rot)
    piece(p, type, base * 0.25 * size, layer)
  } else
    switch (type) {
      case 'dial':
        g.translate(cx, cy)
        g.rotate(rot)
        dial(p, 0, 0, base * 0.4 * size)
        break
      case 'traces':
        traces(p, w, h)
        break
      case 'bar':
        g.translate(cx, cy)
        g.rotate(rot)
        barIn(p, w * 0.8 * size, s(layer, 'barStyle'))
        break
      case 'corners':
        frame(p, w, h, n(layer, 'margin'), false, s(layer, 'cornerStyle'))
        break
      case 'corner': {
        // One corner bracket, its outer point at the layer's x/y, so it can be lined up
        // exactly with a picture's corner.
        const [sx, sy] = CORNER_SIDES[s(layer, 'corner')] ?? [1, 1]
        g.translate(cx, cy)
        g.scale(sx * size, sy * size)
        cornerIn(p, s(layer, 'cornerStyle'))
        break
      }
      default:
        frame(p, w, h, n(layer, 'margin'), true, s(layer, 'cornerStyle'))
    }
  // Keep only the part the circuit covers, with room for the glow to spread.
  const blur = Math.max(1, base * 0.006)
  const pad = Math.ceil(blur * 3) + 2
  // A turned bar or dial can reach past its (unturned) box: keep the whole frame for those.
  const t = s(layer, 'circuit')
  const turned = (t === 'bar' || t === 'dial') && (n(layer, 'rotation') || 0) % 360 !== 0
  const b = turned ? { x: 0, y: 0, w, h } : circuitBox(layer, w, h)
  const x0 = Math.max(0, Math.floor(b.x - pad))
  const y0 = Math.max(0, Math.floor(b.y - pad))
  const x1 = Math.min(W, Math.ceil(b.x + b.w + pad))
  const y1 = Math.min(H, Math.ceil(b.y + b.h + pad))
  const rw = Math.max(1, x1 - x0)
  const rh = Math.max(1, y1 - y0)
  const cut = (filter: string): HTMLCanvasElement => {
    const c = Object.assign(document.createElement('canvas'), { width: rw, height: rh })
    const cc = c.getContext('2d')!
    cc.filter = filter
    cc.drawImage(scratch as CanvasImageSource, x0, y0, rw, rh, 0, 0, rw, rh)
    return c
  }
  return {
    key,
    x: x0,
    y: y0,
    sharp: cut('none'),
    glow: s(layer, 'style') !== 'ink' ? cut(`blur(${blur}px)`) : null
  }
}

export function circuitBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const type = s(layer, 'circuit')
  const base = Math.min(w, h)
  if (PIECES.has(type)) {
    const U = base * 0.25 * n(layer, 'size')
    const [ex, ey] = EXTENT[type] ?? [1, 1]
    const a = ((n(layer, 'rotation') || 0) * Math.PI) / 180
    const pad = base * 0.015
    const dx = Math.abs(Math.cos(a)) * ex * U + Math.abs(Math.sin(a)) * ey * U + pad
    const dy = Math.abs(Math.sin(a)) * ex * U + Math.abs(Math.cos(a)) * ey * U + pad
    const cx = n(layer, 'x') * w
    const cy = n(layer, 'y') * h
    return { x: cx - dx, y: cy - dy, w: dx * 2, h: dy * 2 }
  }
  if (type === 'corner') {
    // From the corner point inward, as far as this corner's lines actually reach.
    const [sx, sy] = CORNER_SIDES[s(layer, 'corner')] ?? [1, 1]
    const size = n(layer, 'size')
    const [rx, ry] = cornerReach(layer, base)
    const bw = rx * size
    const bh = ry * size
    const ax = n(layer, 'x') * w
    const ay = n(layer, 'y') * h
    return { x: sx > 0 ? ax : ax - bw, y: sy > 0 ? ay : ay - bh, w: bw, h: bh }
  }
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
