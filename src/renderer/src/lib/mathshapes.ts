// "Math shapes": Desmos-style curves (ellipse flowers, roses, spirographs, Lissajous,
// star polygons, heart curves) drawn as neon lines, repeated around a center and animated.
import type { Layer } from './project.svelte'

type Pt = [number, number]

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a
}

const n = (l: Layer, k: string): number => Number(l.props[k])

/**
 * Points of one copy of the curve, roughly inside the unit circle.
 * `shape` (0..1) changes the curve's character; `k` is the petal / lobe count.
 */
export function curve(type: string, k: number, shape: number, phase: number): Pt[] {
  const pts: Pt[] = []
  const add = (x: number, y: number): number => pts.push([x, y])
  switch (type) {
    case 'flower': {
      // One petal: an ellipse with one end at the center (like the Desmos drawing).
      const b = 0.06 + shape * 0.34
      for (let i = 0; i <= 160; i++) {
        const s = (i / 160) * Math.PI * 2
        add(0.5 + 0.5 * Math.cos(s), b * Math.sin(s))
      }
      break
    }
    case 'rose': {
      // r = cos(kθ), with an inner wobble controlled by `shape`.
      const steps = 900
      for (let i = 0; i <= steps; i++) {
        const th = (i / steps) * Math.PI * 2
        const r = Math.cos(k * th) * (1 - shape * 0.4) + shape * 0.4 * Math.cos(3 * k * th + phase)
        add(r * Math.cos(th), r * Math.sin(th))
      }
      break
    }
    case 'spiro': {
      // Hypotrochoid: a circle rolling inside another, with a pen at distance d.
      const p = k + 2
      const q = Math.max(1, Math.min(p - 1, 1 + Math.round(shape * (p - 2))))
      const r = q / p
      const d = r * (0.6 + 0.6 * shape)
      const turns = q / gcd(p, q)
      const steps = Math.ceil(400 * turns)
      const max = 1 - r + d
      for (let i = 0; i <= steps; i++) {
        const s = (i / steps) * Math.PI * 2 * turns
        const x = (1 - r) * Math.cos(s) + d * Math.cos(((1 - r) / r) * s + phase)
        const y = (1 - r) * Math.sin(s) - d * Math.sin(((1 - r) / r) * s + phase)
        add(x / max, y / max)
      }
      break
    }
    case 'lissajous': {
      const a = k
      const b = k + 1
      const delta = shape * Math.PI + phase
      for (let i = 0; i <= 1200; i++) {
        const s = (i / 1200) * Math.PI * 2
        add(Math.sin(a * s + delta), Math.sin(b * s))
      }
      break
    }
    case 'star': {
      // Star polygon {p/m}: connect every m-th point of p.
      const p = k + 4
      const m = Math.max(2, Math.min(Math.floor((p - 1) / 2), 2 + Math.round(shape * 3)))
      const loops = gcd(p, m)
      for (let start = 0; start < loops; start++) {
        for (let i = 0; i <= p / loops; i++) {
          const a = -Math.PI / 2 + ((start + i * m) * Math.PI * 2) / p + phase * 0.2
          add(Math.cos(a), Math.sin(a))
        }
        if (start < loops - 1) pts.push([NaN, NaN]) // pen up
      }
      break
    }
    case 'polygon': {
      // Regular polygon with k sides. `shape` stretches it (0.5 = even; more = wider).
      const sides = Math.max(3, k)
      const sx = 0.5 + shape
      const sy = 1.5 - shape
      const m = Math.max(sx, sy)
      // Even-sided shapes sit flat (square, hexagon, octagon); odd ones point up.
      const a0 = -Math.PI / 2 + (sides % 2 === 0 ? Math.PI / sides : 0)
      for (let i = 0; i <= sides; i++) {
        const a = a0 + (i * Math.PI * 2) / sides
        add((Math.cos(a) * sx) / m, (Math.sin(a) * sy) / m)
      }
      break
    }
    case 'starburst': {
      // Outline star with k points. `shape` sets how deep the points are.
      const points = Math.max(3, k)
      const inner = 0.75 - shape * 0.55
      for (let i = 0; i <= points * 2; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / points
        const r = i % 2 === 0 ? 1 : inner
        add(Math.cos(a) * r, Math.sin(a) * r)
      }
      break
    }
    case 'heart': {
      // Classic heart curve, sized to the unit circle.
      for (let i = 0; i <= 300; i++) {
        const s = (i / 300) * Math.PI * 2
        const x = 16 * Math.sin(s) ** 3
        const y = 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s)
        add(x / 17, -y / 17)
      }
      break
    }
    default:
      sacred(type, k, pts)
  }
  return pts
}

// ---- Sacred geometry ----------------------------------------------------------------
// Classic compass-and-ruler patterns, each drawn as one path (NaN = lift the pen) that
// fits inside the unit circle, so they spin, pulse, tunnel and "draw" like other curves.

export const SACRED = [
  'seed',
  'flowerlife',
  'fruit',
  'metatron',
  'vesica',
  'merkaba',
  'torus',
  'sriyantra',
  'treeoflife',
  'golden'
] as const

const UP: Pt = [NaN, NaN]

function circle(pts: Pt[], cx: number, cy: number, r: number, steps = 96): void {
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 - Math.PI / 2
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  pts.push(UP)
}

function line(pts: Pt[], a: Pt, b: Pt): void {
  pts.push(a, b, UP)
}

function poly(pts: Pt[], corners: Pt[]): void {
  pts.push(...corners, corners[0], UP)
}

/** Points on a hexagonal grid, within `reach` of the center. */
function hexGrid(step: number, reach: number): Pt[] {
  const out: Pt[] = []
  const n = Math.ceil(reach / step) + 1
  for (let a = -n; a <= n; a++) {
    for (let b = -n; b <= n; b++) {
      const x = (a + b / 2) * step
      const y = ((b * Math.sqrt(3)) / 2) * step
      if (Math.hypot(x, y) <= reach + 1e-6) out.push([x, y])
    }
  }
  return out
}

/** The 13 circle centers of the Fruit of Life (and Metatron's Cube). */
function fruitCenters(r: number): Pt[] {
  const out: Pt[] = [[0, 0]]
  for (const d of [2 * r, 4 * r]) {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3
      out.push([Math.cos(a) * d, Math.sin(a) * d])
    }
  }
  return out
}

function sacred(type: string, k: number, pts: Pt[]): void {
  switch (type) {
    case 'seed': {
      // Seed of Life: seven overlapping circles inside a ring.
      const r = 0.5
      for (const [x, y] of hexGrid(r, r)) circle(pts, x, y, r)
      circle(pts, 0, 0, 1)
      break
    }
    case 'flowerlife': {
      // Flower of Life: 19 overlapping circles inside two rings.
      const r = 1 / 3
      for (const [x, y] of hexGrid(r, 2 * r)) circle(pts, x, y, r)
      circle(pts, 0, 0, 1)
      circle(pts, 0, 0, 0.97)
      break
    }
    case 'fruit': {
      // Fruit of Life: 13 circles that just touch.
      const r = 0.2
      for (const [x, y] of fruitCenters(r)) circle(pts, x, y, r * 0.98)
      break
    }
    case 'metatron': {
      // Metatron's Cube: the Fruit of Life with every center joined to every other.
      const r = 0.2
      const c = fruitCenters(r)
      for (const [x, y] of c) circle(pts, x, y, r * 0.98, 64)
      for (let i = 0; i < c.length; i++)
        for (let j = i + 1; j < c.length; j++) line(pts, c[i], c[j])
      break
    }
    case 'vesica': {
      // Vesica Piscis: two circles through each other's centers, with the lens's diamond.
      const r = 0.6
      const d = r / 2
      circle(pts, -d, 0, r)
      circle(pts, d, 0, r)
      const h = Math.sqrt(r * r - d * d)
      poly(pts, [
        [0, -h],
        [d, 0],
        [0, h],
        [-d, 0]
      ])
      line(pts, [0, -h], [0, h])
      line(pts, [-d - r, 0], [d + r, 0])
      break
    }
    case 'merkaba': {
      // Merkaba (star tetrahedron) seen from above: a hexagram with its inner edges.
      const tri = (rot: number): Pt[] =>
        [0, 1, 2].map((i) => {
          const a = rot + (i * Math.PI * 2) / 3
          return [Math.cos(a), Math.sin(a)] as Pt
        })
      const up = tri(-Math.PI / 2)
      const down = tri(Math.PI / 2)
      poly(pts, up)
      poly(pts, down)
      const hex: Pt[] = [0, 1, 2, 3, 4, 5].map((i) => {
        const a = -Math.PI / 2 + Math.PI / 6 + (i * Math.PI) / 3
        return [Math.cos(a) * 0.577, Math.sin(a) * 0.577] as Pt
      })
      poly(pts, hex)
      for (const p of [...up, ...down]) line(pts, [0, 0], p)
      circle(pts, 0, 0, 1)
      break
    }
    case 'torus': {
      // Torus: circles turned around the center. More petals = more circles.
      const count = Math.max(6, k * 3)
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2
        circle(pts, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.5, 72)
      }
      break
    }
    case 'sriyantra': {
      // Sri Yantra (simplified): nine interlocking triangles, lotus petals and a square gate.
      const gate = 0.72
      poly(pts, [
        [-gate, -gate],
        [gate, -gate],
        [gate, gate],
        [-gate, gate]
      ])
      circle(pts, 0, 0, 0.69)
      circle(pts, 0, 0, 0.66)
      // Lotus petals: 16 outer, 8 inner.
      for (const [count, r0, r1] of [
        [16, 0.5, 0.64],
        [8, 0.4, 0.5]
      ]) {
        for (let i = 0; i < count; i++) {
          const a0 = (i / count) * Math.PI * 2
          const a1 = ((i + 1) / count) * Math.PI * 2
          for (let s = 0; s <= 12; s++) {
            const f = s / 12
            const a = a0 + (a1 - a0) * f
            const r = r0 + (r1 - r0) * Math.sin(f * Math.PI) ** 0.7
            pts.push([Math.cos(a) * r, Math.sin(a) * r])
          }
          pts.push(UP)
        }
      }
      circle(pts, 0, 0, 0.5)
      circle(pts, 0, 0, 0.4)
      // Triangles: [base y, apex y] inside a circle of radius 0.4 (y down = negative up).
      const R = 0.4
      const tris: [number, number][] = [
        [0.3, -1],
        [0.55, -0.62],
        [0.75, -0.3],
        [0.15, -0.1],
        [-0.3, 1],
        [-0.5, 0.75],
        [-0.68, 0.45],
        [-0.1, 0.22],
        [-0.82, 0.05]
      ]
      for (const [b, apex] of tris) {
        const half = Math.min(Math.sqrt(Math.max(0, 1 - b * b)), Math.abs(apex - b) * 0.9)
        poly(pts, [
          [-half * R, b * R],
          [half * R, b * R],
          [0, apex * R]
        ])
      }
      circle(pts, 0, 0, 0.015, 16)
      break
    }
    case 'treeoflife': {
      // Tree of Life: ten spheres joined by 22 paths.
      const s = 0.55
      const node: Pt[] = [
        [0, 0],
        [1, 0.58],
        [-1, 0.58],
        [1, 1.73],
        [-1, 1.73],
        [0, 2.31],
        [1, 2.89],
        [-1, 2.89],
        [0, 3.46],
        [0, 4.62]
      ].map(([x, y]) => [(x * s) / 1.4, ((y - 2.31) * s) / 1.4] as Pt)
      const paths = [
        [0, 1],
        [0, 2],
        [0, 5],
        [1, 2],
        [1, 3],
        [1, 5],
        [2, 4],
        [2, 5],
        [3, 4],
        [3, 5],
        [3, 6],
        [4, 5],
        [4, 7],
        [5, 6],
        [5, 7],
        [5, 8],
        [6, 7],
        [6, 8],
        [6, 9],
        [7, 8],
        [7, 9],
        [8, 9]
      ]
      const r = 0.11
      for (const [i, j] of paths) {
        const [ax, ay] = node[i]
        const [bx, by] = node[j]
        const len = Math.hypot(bx - ax, by - ay)
        const ux = (bx - ax) / len
        const uy = (by - ay) / len
        line(pts, [ax + ux * r, ay + uy * r], [bx - ux * r, by - uy * r])
      }
      for (const [x, y] of node) circle(pts, x, y, r, 48)
      break
    }
    case 'golden': {
      // Golden spiral: squares cut from a golden rectangle, with the spiral through them.
      const phi = (1 + Math.sqrt(5)) / 2
      const fit = 2 / Math.hypot(phi, 1)
      const P = (x: number, y: number): Pt => [(x - phi / 2) * fit, (y - 0.5) * fit]
      let x = 0
      let y = 0
      let w = phi
      let h = 1
      const arcs: Pt[] = []
      for (let i = 0; i < 10; i++) {
        let sq: [number, number, number]
        let center: [number, number]
        let a0: number
        const dir = i % 4
        if (dir === 0) {
          const s = h
          sq = [x, y, s]
          center = [x + s, y + s]
          a0 = Math.PI
          x += s
          w -= s
        } else if (dir === 1) {
          const s = w
          sq = [x, y, s]
          center = [x, y + s]
          a0 = Math.PI * 1.5
          y += s
          h -= s
        } else if (dir === 2) {
          const s = h
          sq = [x + w - s, y, s]
          center = [x + w - s, y]
          a0 = 0
          w -= s
        } else {
          const s = w
          sq = [x, y + h - s, s]
          center = [x + s, y + h - s]
          a0 = Math.PI / 2
          h -= s
        }
        const [sx, sy, s] = sq
        poly(pts, [P(sx, sy), P(sx + s, sy), P(sx + s, sy + s), P(sx, sy + s)])
        for (let j = 0; j <= 24; j++) {
          const a = a0 + (j / 24) * (Math.PI / 2)
          arcs.push(P(center[0] + Math.cos(a) * s, center[1] + Math.sin(a) * s))
        }
      }
      pts.push(...arcs, UP)
      break
    }
  }
}

/** Draw a math shape layer. `env` is the beat envelope (0..1). */
export function drawMathShape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const base = Math.min(w, h)
  const T = t * n(layer, 'speed')
  const motion = String(layer.props.motion)
  const copies = Math.max(1, Math.round(n(layer, 'copies')))
  const k = Math.max(1, Math.round(n(layer, 'petals')))
  let shape = n(layer, 'shape')
  let phase = 0
  if (motion === 'morph') {
    shape = 0.5 + 0.5 * Math.sin(T * 0.5) * Math.max(0.3, shape)
    phase = T * 0.6
  }
  const pulse = 1 + n(layer, 'pulse') * 0.3 * env
  const radius = (n(layer, 'size') * base) / 2
  const spin = motion === 'spin' ? T * 0.6 : motion === 'morph' ? T * 0.15 : 0
  const type = String(layer.props.curve)
  // A flower petal starts at the center, so spread copies around a full turn.
  // Other curves are symmetric, so copies only need to fill part of a turn.
  const spread =
    type === 'flower' || type === 'heart' ? Math.PI * 2 : (Math.PI * 2) / (type === 'rose' ? k : 1)
  const pts = curve(type, k, shape, phase)
  const glow = n(layer, 'glow')
  const width = Math.max(1, n(layer, 'thickness') * base * 0.012)

  ctx.translate(n(layer, 'x') * w, n(layer, 'y') * h)
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = String(layer.props.blend || 'screen') as GlobalCompositeOperation
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const lay = String(layer.props.layout || 'ring')
  const opacity = n(layer, 'opacity')

  for (let i = 0; i < copies; i++) {
    let scale = radius * pulse
    let angle = spin + (i * spread) / copies
    let offset = 0 // distance pushed out from the center, after rotating
    ctx.globalAlpha = opacity
    if (lay === 'nested') {
      // Copies inside each other, smallest in the middle.
      scale *= (i + 1) / copies
      angle = spin * (i % 2 === 0 ? 1 : -1)
    } else if (lay === 'tunnel') {
      // Copies grow out from the center forever, like flying through them.
      const f = (i / copies + T * 0.12) % 1
      scale *= 1.5 * f ** 1.6
      // Twist turns each frame a little more than the one inside it.
      angle = spin + (n(layer, 'twist') || 0) * f * Math.PI
      ctx.globalAlpha = opacity * Math.min(1, f * 5) * Math.min(1, (1 - f) * 6)
    } else if (lay === 'spiral') {
      const f = (i + 1) / copies
      angle = spin + i * 0.62
      offset = radius * pulse * (0.12 + 0.88 * f)
      scale *= 0.2 * (0.35 + 0.65 * f)
    } else if (type === 'heart' && copies > 1) {
      scale *= 0.45
      offset = radius * pulse * 0.55
    }
    if (motion === 'bloom') scale *= 0.55 + 0.45 * Math.sin(T * 1.2 - (i / copies) * Math.PI * 2)

    // Draw-on: each copy traces itself in, one after another, then the cycle repeats.
    let visible = pts.length
    if (motion === 'draw') {
      const cycle = (T * 0.25) % 1.5
      const local = Math.min(1, Math.max(0, cycle * copies * 0.8 - i * 0.8 + 0.3))
      visible = Math.floor(pts.length * local)
      if (visible < 2) continue
    }

    const color = colorFor(layer, i, copies, T)
    ctx.save()
    ctx.rotate(angle)
    if (offset) ctx.translate(0, -offset)
    ctx.beginPath()
    let penDown = false
    for (let j = 0; j < visible; j++) {
      const [x, y] = pts[j]
      if (Number.isNaN(x)) {
        penDown = false
        continue
      }
      if (!penDown) ctx.moveTo(x * scale, y * scale)
      else ctx.lineTo(x * scale, y * scale)
      penDown = true
    }
    // Neon: a soft colored glow, then a bright thin core.
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.shadowColor = color
    ctx.shadowBlur = base * 0.03 * glow * (1 + env * n(layer, 'pulse'))
    ctx.stroke()
    if (glow > 0.15) {
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = width * 0.35
      ctx.stroke()
    }
    ctx.restore()
  }
}

function colorFor(layer: Layer, i: number, copies: number, T: number): string {
  const mode = String(layer.props.colors)
  if (mode === 'rainbow') {
    const hue = (i / copies) * 360 + T * 30
    return `hsl(${hue % 360}, 100%, 62%)`
  }
  if (mode === 'two') return i % 2 === 0 ? String(layer.props.color) : String(layer.props.color2)
  return String(layer.props.color)
}
