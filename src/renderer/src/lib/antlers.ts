// Antlers drawn with math: a curved main beam with tines (points) branching off it,
// mirrored left and right. Thick at the base and tapering to the tips. They can grow in.
import type { Layer } from './project.svelte'
import { drawMesh, merge, mesh, polyline, tube, viewFor, type V3 } from './wire3d'

export const ANTLER_TYPES = [
  { value: 'deer', label: 'Deer' },
  { value: 'elk', label: 'Elk' },
  { value: 'moose', label: 'Moose (palm)' },
  { value: 'fractal', label: 'Wild (fractal)' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])
const DEG = Math.PI / 180

type Pt = [number, number]

/** One piece of antler: a curved line that tapers, appearing between `start` and `end` of growth. */
interface Branch {
  pts: Pt[]
  w0: number
  w1: number
  start: number
  end: number
  /** 0 = base of the antler, 1 = tips; picks the color along the two-color blend. */
  c0: number
  c1: number
}

/** A palm (moose): a filled outline that grows in. */
interface Palm {
  pts: Pt[]
  start: number
  end: number
}

function rng(seed: number): () => number {
  let x = Math.floor(seed * 9973) | 0 || 1
  return () => {
    x = (x * 1664525 + 1013904223) | 0
    return ((x >>> 0) % 100000) / 100000
  }
}

/**
 * A curved line from `from`, heading at `a0` (degrees from straight up, + = outward) and
 * turning to `a1` by the end.
 */
function curve(from: Pt, len: number, a0: number, a1: number, steps = 20): Pt[] {
  const pts: Pt[] = [from]
  let [x, y] = from
  for (let i = 1; i <= steps; i++) {
    const a = (a0 + ((a1 - a0) * (i - 0.5)) / steps) * DEG
    x += Math.sin(a) * (len / steps)
    y -= Math.cos(a) * (len / steps)
    pts.push([x, y])
  }
  return pts
}

function at(pts: Pt[], f: number): Pt {
  const i = Math.min(pts.length - 1, Math.max(0, Math.round(f * (pts.length - 1))))
  return pts[i]
}

/** The right-hand antler, base at (0, 0), in units of the layer's radius. */
function build(type: string, wild: number, seed: number): { branches: Branch[]; palms: Palm[] } {
  const r = rng(seed)
  const j = (amount: number): number => (r() - 0.5) * 2 * amount * wild
  const branches: Branch[] = []
  const palms: Palm[] = []
  const beam = (len: number, a0: number, a1: number, w0: number, grow: number): Pt[] => {
    const pts = curve([0, 0], len * (1 + j(0.15)), a0 + j(10), a1 + j(12))
    branches.push({ pts, w0, w1: w0 * 0.35, start: 0, end: grow, c0: 0, c1: 0.7 })
    return pts
  }
  const tine = (
    main: Pt[],
    f: number,
    len: number,
    a0: number,
    a1: number,
    w: number,
    grow: number
  ): void => {
    const pts = curve(at(main, f), len * (1 + j(0.25)), a0 + j(12), a1 + j(12), 12)
    const start = f * grow
    branches.push({ pts, w0: w, w1: w * 0.2, start, end: start + 0.35, c0: f * 0.7, c1: 1 })
  }

  switch (type) {
    case 'deer': {
      // Out to the side, then curving up and in; points stand up off the beam.
      const main = beam(1.25, 75, -15, 0.1, 0.65)
      tine(main, 0.12, 0.28, 10, 0, 0.05, 0.65) // brow tine
      tine(main, 0.38, 0.55, -5, -12, 0.065, 0.65)
      tine(main, 0.6, 0.5, -10, -18, 0.06, 0.65)
      tine(main, 0.8, 0.38, -18, -25, 0.05, 0.65)
      break
    }
    case 'elk': {
      // A long beam sweeping up and back, with six long points.
      const main = beam(1.75, 28, 55, 0.11, 0.6)
      tine(main, 0.08, 0.5, 80, 55, 0.06, 0.6) // brow
      tine(main, 0.16, 0.45, 70, 45, 0.055, 0.6) // bez
      tine(main, 0.4, 0.55, -5, -20, 0.055, 0.6)
      tine(main, 0.58, 0.6, 0, -18, 0.05, 0.6)
      tine(main, 0.74, 0.5, 5, -12, 0.045, 0.6)
      tine(main, 0.88, 0.35, 15, -5, 0.04, 0.6)
      break
    }
    case 'moose': {
      // A short beam out to the side, then a broad flat palm rising up and out, edged with
      // rounded points, like an open hand.
      const main = beam(0.34, 88, 80, 0.13, 0.3)
      const [bx, by] = main[main.length - 1]
      tine(main, 0.5, 0.3, 112, 128, 0.05, 0.3) // brow points, out and down
      const from = 105 // out and a little down
      const to = -5 // straight up, a little in
      const spikes = 5
      const pts: Pt[] = [
        [bx - 0.12, by + 0.04],
        [bx - 0.1, by - 0.08]
      ]
      const polar = (deg: number, r: number): Pt => [
        bx + Math.sin(deg * DEG) * r,
        by - Math.cos(deg * DEG) * r
      ]
      for (let k = 0; k <= spikes; k++) {
        const f = k / spikes
        const deg = to + (from - to) * f
        const body = 0.58 + 0.14 * Math.sin(f * Math.PI) + j(0.04)
        // Valley, rounded point, valley: drawn with curves so the points look like fingers.
        pts.push(polar(deg - 7, body))
        pts.push(polar(deg, body + 0.2 + j(0.06)))
        pts.push(polar(deg + 7, body))
      }
      pts.push([bx + 0.05, by + 0.1])
      palms.push({ pts, start: 0.2, end: 0.85 })
      break
    }
    default: {
      // Wild: every branch splits in two, a little unevenly, like coral or a fantasy stag.
      const split = (from: Pt, len: number, a: number, w: number, d: number, t0: number): void => {
        const turn = j(14) + (r() - 0.5) * 10
        const pts = curve(from, len, a, a + turn, 10)
        const t1 = t0 + 0.16
        branches.push({ pts, w0: w, w1: w * 0.62, start: t0, end: t1, c0: d / 6, c1: (d + 1) / 6 })
        if (d >= 5) return
        const end = pts[pts.length - 1]
        const fork = 24 + r() * 14
        split(end, len * (0.72 + j(0.12)), a + turn - fork * 0.6, w * 0.65, d + 1, t1)
        split(end, len * (0.62 + j(0.12)), a + turn + fork, w * 0.6, d + 1, t1)
      }
      split([0, 0], 0.5, 35, 0.1, 0, 0)
    }
  }
  return { branches, palms }
}

// ---- Drawing ---------------------------------------------------------------------

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function colorAt(layer: Layer, f: number, T: number): string {
  if (s(layer, 'colors') === 'rainbow') return `hsl(${(f * 300 + T * 30) % 360}, 95%, 62%)`
  const a = rgb(s(layer, 'color'))
  const b = rgb(s(layer, 'color2'))
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

const cache = new Map<string, ReturnType<typeof build>>()

export function drawAntlers(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  const motion = s(layer, 'motion')
  const type = s(layer, 'antler')
  const base = Math.min(w, h)
  const R = ((n(layer, 'size') * base) / 2) * (1 + (n(layer, 'pulse') || 0) * 0.3 * env)
  const neon = s(layer, 'style') === 'neon'
  const glow = n(layer, 'glow')
  const thick = (n(layer, 'thickness') || 0.5) * 2

  const key = `${type}:${n(layer, 'wild')}:${n(layer, 'seed')}`
  let shape = cache.get(key)
  if (!shape) {
    if (cache.size > 16) cache.clear()
    shape = build(type, n(layer, 'wild'), n(layer, 'seed') || 1)
    cache.set(key, shape)
  }

  // Grow in over about 4 s, hold, then grow again.
  const grown = motion === 'grow' ? Math.min(1, ((T * 0.22) % 1.5) / 1) : 1

  if (s(layer, 'style') === 'wire') {
    drawWireAntlers(ctx, layer, w, h, T, env, shape, grown)
    return
  }

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.translate(n(layer, 'x') * w, n(layer, 'y') * h)
  ctx.rotate(((n(layer, 'rotation') || 0) * Math.PI) / 180)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (const side of [1, -1]) {
    ctx.save()
    // The two antlers sit a little apart, below the middle, and sway in opposite directions.
    ctx.translate(side * R * 0.14, R * 0.55)
    if (motion === 'sway') ctx.rotate(side * Math.sin(T * 0.9) * 0.04)
    ctx.scale(side * R, R)

    for (const p of shape.palms) {
      const g = Math.min(1, Math.max(0, (grown - p.start) / (p.end - p.start)))
      if (g <= 0) continue
      ctx.save()
      const [ox, oy] = p.pts[0]
      ctx.translate(ox, oy)
      ctx.scale(g, g)
      ctx.translate(-ox, -oy)
      // Corners first (two points), then valley-tip-valley triples, then one closing point.
      ctx.beginPath()
      ctx.moveTo(p.pts[0][0], p.pts[0][1])
      ctx.lineTo(p.pts[1][0], p.pts[1][1])
      for (let i = 2; i + 2 < p.pts.length; i += 3) {
        const [v1, tip, v2] = [p.pts[i], p.pts[i + 1], p.pts[i + 2]]
        ctx.lineTo(v1[0], v1[1])
        ctx.quadraticCurveTo(
          tip[0] * 2 - (v1[0] + v2[0]) / 2,
          tip[1] * 2 - (v1[1] + v2[1]) / 2,
          v2[0],
          v2[1]
        )
      }
      const end = p.pts[p.pts.length - 1]
      ctx.lineTo(end[0], end[1])
      ctx.closePath()
      const c = colorAt(layer, 0.75, T)
      ctx.shadowColor = c
      ctx.shadowBlur = R * 0.12 * glow
      if (neon) {
        ctx.strokeStyle = c
        ctx.lineWidth = (0.025 * thick) / 1
        ctx.stroke()
      } else {
        const grad = ctx.createLinearGradient(ox, oy, ox + 0.5, oy - 0.8)
        grad.addColorStop(0, colorAt(layer, 0.3, T))
        grad.addColorStop(1, colorAt(layer, 1, T))
        ctx.fillStyle = grad
        ctx.fill()
      }
      ctx.restore()
    }

    for (const b of shape.branches) {
      const g = Math.min(1, Math.max(0, (grown - b.start) / (b.end - b.start)))
      if (g <= 0) continue
      const last = Math.max(1, Math.round((b.pts.length - 1) * g))
      const pts = b.pts.slice(0, last + 1)
      // One tapered shape per branch: both sides of the line, thick at the base, thin at the tip.
      const left: Pt[] = []
      const right: Pt[] = []
      pts.forEach((p, i) => {
        const q = pts[Math.min(pts.length - 1, i + 1)]
        const o = pts[Math.max(0, i - 1)]
        const dx = q[0] - o[0]
        const dy = q[1] - o[1]
        const len = Math.hypot(dx, dy) || 1
        const f = i / (b.pts.length - 1)
        const half = ((b.w0 + (b.w1 - b.w0) * f) * thick * (neon ? 0.45 : 1)) / 2
        left.push([p[0] - (dy / len) * half, p[1] + (dx / len) * half])
        right.push([p[0] + (dy / len) * half, p[1] - (dx / len) * half])
      })
      ctx.beginPath()
      left.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1])
      ctx.closePath()
      const [x0, y0] = pts[0]
      const [x1, y1] = pts[pts.length - 1]
      const grad = ctx.createLinearGradient(x0, y0, x1, y1)
      const cStart = colorAt(layer, b.c0, T)
      const cEnd = colorAt(layer, b.c0 + (b.c1 - b.c0) * g, T)
      grad.addColorStop(0, cStart)
      grad.addColorStop(1, cEnd)
      ctx.fillStyle = grad
      ctx.shadowColor = cEnd
      ctx.shadowBlur = R * (neon ? 0.1 : 0.03) * glow
      ctx.fill()
      if (neon && glow > 0.15) {
        // A bright core down the middle, like a neon tube.
        ctx.beginPath()
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.shadowBlur = 0
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'
        ctx.lineWidth = 0.008 * thick
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  ctx.shadowBlur = 0
}

/**
 * 3D wireframe antlers: every branch becomes a tube, curving a little toward you, and the
 * pair turns in space.
 */
function drawWireAntlers(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  T: number,
  env: number,
  shape: ReturnType<typeof build>,
  grown: number
): void {
  const thick = (n(layer, 'thickness') || 0.5) * 2
  const m = mesh()
  const to3d = (side: number, [x, y]: Pt): V3 => {
    const d = Math.min(1, Math.hypot(x, y) / 1.3)
    return [side * (0.14 + x), -(0.55 + y), 0.35 * Math.sin((d * Math.PI) / 2)]
  }
  for (const side of [1, -1]) {
    for (const b of shape.branches) {
      const g = Math.min(1, Math.max(0, (grown - b.start) / (b.end - b.start)))
      if (g <= 0) continue
      const last = Math.max(1, Math.round((b.pts.length - 1) * g))
      const path = b.pts.slice(0, last + 1).map((p) => to3d(side, p))
      const full = b.pts.length - 1
      merge(
        m,
        tube(path, (f) => ((b.w0 + (b.w1 - b.w0) * ((f * last) / full)) * thick) / 2, 6, 2)
      )
    }
    for (const p of shape.palms) {
      const g = Math.min(1, Math.max(0, (grown - p.start) / (p.end - p.start)))
      if (g <= 0) continue
      const [ox, oy] = p.pts[0]
      const pts = p.pts.map(([x, y]) => to3d(side, [ox + (x - ox) * g, oy + (y - oy) * g]))
      polyline(m, pts, true)
      // Lines across the palm, from its root out to every point.
      for (let i = 3; i < pts.length - 1; i += 3) polyline(m, [pts[1], pts[i]])
    }
  }
  const motion = s(layer, 'motion')
  const view = viewFor(layer, w, h, T, env, 1)
  // A three-quarter view shows the depth; sway and grow turn gently, spin goes all the way round.
  view.yaw = motion === 'spin' ? T * 0.5 : motion === 'static' ? 0.45 : 0.45 * Math.sin(T * 0.5)
  view.pitch = 0.12
  view.roll = 0
  view.cy = n(layer, 'y') * h
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation
  drawMesh(ctx, m, view)
}

export function antlerBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const hw = R * 1.6
  return { x: n(layer, 'x') * w - hw, y: n(layer, 'y') * h - R * 1.25, w: hw * 2, h: R * 1.95 }
}
