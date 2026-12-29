// Full-screen fly-throughs that fill any frame (16:9, 9:16, 1:1) and can loop seamlessly:
//
// - Spiral tunnels: a checkerboard (or stripes, rings, a web) wrapped around a tube and
//   seen from inside, so it rushes toward you. Drawn in log-polar space: a cell at
//   (u, v) sits at radius e^u and angle v + twist·u, which keeps the checkers square at
//   every depth and turns them into spirals when twisted.
// - 3D fly-throughs: neon boxes, diamonds and beams streaming past, or a grid corridor
//   (the detailed ones are in gridcorridor.ts). Laser beams are plain lines; stars, hearts
//   and spaceships start as far-off dots and take shape as they come closer.
// - Kaleidoscopes: shards, petals, orbs, lasers or stars drifting out from the middle.
//
// Any scene can be mirrored (4-way, or a 6, 8 or 12 piece kaleidoscope): the scene is
// drawn once off screen, then one wedge of it is copied around the center, flipping every
// other copy like the mirrors in a real kaleidoscope.
//
// Looping: with Loop set to a length (say 8 s), every moving part goes round a whole
// number of times in that length, so the end matches the start exactly.
import { GRID_DESIGNS, PERIOD, drawGridCorridor } from './gridcorridor'
import { drawInBox } from './placebox'
import type { Layer } from './project.svelte'
import { rand } from './random'
import { cruiser } from './wire3d'

export const FLY_SCENES = [
  { value: 'checker', label: 'Checkered spiral', group: 'spiral' },
  { value: 'arms', label: 'Spiral arms', group: 'spiral' },
  { value: 'rings', label: 'Hypno rings', group: 'spiral' },
  { value: 'web', label: 'Web tunnel', group: 'spiral' },
  { value: 'boxes', label: 'Neon boxes', group: '3d' },
  { value: 'diamonds', label: 'Diamonds', group: '3d' },
  { value: 'beams', label: 'Light beams', group: '3d' },
  { value: 'laserbeams', label: 'Laser beams', group: '3d' },
  { value: 'flystars', label: 'Dots to stars', group: '3d' },
  { value: 'flyhearts', label: 'Dots to hearts', group: '3d' },
  { value: 'flyships', label: 'Spaceships', group: '3d' },
  { value: 'corridor', label: 'Grid corridor', group: '3d' },
  { value: 'gallery', label: 'Neon gallery', group: '3d' },
  { value: 'lattice', label: 'Lattice hall', group: '3d' },
  { value: 'honeycomb', label: 'Honeycomb hall', group: '3d' },
  { value: 'nested', label: 'Nested frames', group: '3d' },
  { value: 'canyon', label: 'Block canyon', group: '3d' },
  { value: 'cross', label: 'Cross hall', group: '3d' },
  { value: 'prism', label: 'Twisting prism', group: '3d' },
  { value: 'shards', label: 'Crystal shards', group: 'kaleido' },
  { value: 'petals', label: 'Petals', group: 'kaleido' },
  { value: 'orbs', label: 'Orbs', group: 'kaleido' },
  { value: 'lasers', label: 'Laser lines', group: 'kaleido' },
  { value: 'stars', label: 'Stars', group: 'kaleido' }
] as const

export const TUNNEL_SHAPES = [
  { value: 'round', label: 'Round' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'square', label: 'Square' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'star', label: 'Star' }
] as const

export function sceneGroup(scene: string): 'spiral' | '3d' | 'kaleido' {
  return FLY_SCENES.find((s) => s.value === scene)?.group ?? 'spiral'
}

const n = (l: Layer, k: string): number => Number(l.props[k]) || 0
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')
const TAU = Math.PI * 2

// ---- Helpers ---------------------------------------------------------------------

const frac = (x: number): number => x - Math.floor(x)

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * How far something has moved at time t, going `rate` per second. When looping, the
 * total over one loop is rounded to whole `period`s, so the loop's end matches its start.
 */
function moved(t: number, loop: number, rate: number, period: number): number {
  if (!(loop > 0)) return t * rate
  if (rate === 0) return 0
  const turns = Math.sign(rate) * Math.max(1, Math.round(Math.abs(rate * loop) / period))
  const p = (((t % loop) + loop) % loop) / loop
  return p * turns * period
}

/** Radius of the tunnel's cross-section at angle a (1 at the corners or tips). */
function shapeRadius(shape: string, a: number): number {
  if (shape === 'star') {
    const seg = TAU / 5
    const x = frac((a + Math.PI / 2) / seg)
    return 0.55 + 0.45 * Math.abs(x * 2 - 1)
  }
  const sides = shape === 'triangle' ? 3 : shape === 'square' ? 4 : shape === 'hexagon' ? 6 : 0
  if (!sides) return 1
  // Square sits flat, the triangle points up.
  const rot = shape === 'square' ? Math.PI / 4 : shape === 'triangle' ? -Math.PI / 2 : 0
  const seg = TAU / sides
  const x = ((((a - rot) % seg) + seg) % seg) - seg / 2
  return Math.cos(Math.PI / sides) / Math.cos(x)
}

function minShapeRadius(shape: string): number {
  if (shape === 'star') return 0.55
  if (shape === 'triangle') return Math.cos(Math.PI / 3)
  if (shape === 'square') return Math.cos(Math.PI / 4)
  if (shape === 'hexagon') return Math.cos(Math.PI / 6)
  return 1
}

/** One color per item: alternating two colors, a rainbow hue, or a single color. */
type Palette = (index: number, depth: number) => string

function palette(layer: Layer, hueShift: number): Palette {
  const mode = s(layer, 'colors')
  const c1 = s(layer, 'color')
  const c2 = s(layer, 'color2')
  if (mode === 'rainbow') {
    return (_i, depth) => `hsl(${Math.round((depth * 260 + hueShift) % 360)}, 95%, 62%)`
  }
  if (mode === 'one') return () => c1
  return (i) => (i % 2 === 0 ? c1 : c2)
}

/**
 * Paths grouped by color and depth, so each group is filled and stroked once: drawing
 * glow (shadowBlur) per group instead of per shape keeps full-screen scenes quick.
 */
class Batch {
  private groups = new Map<string, { color: string; alpha: number; fill: Path2D; line: Path2D }>()

  get(color: string, alpha: number): { fill: Path2D; line: Path2D } {
    const a = Math.round(alpha * 8) / 8
    const key = `${color}|${a}`
    let g = this.groups.get(key)
    if (!g) {
      g = { color, alpha: a, fill: new Path2D(), line: new Path2D() }
      this.groups.set(key, g)
    }
    return g
  }

  draw(
    ctx: CanvasRenderingContext2D,
    o: {
      base: number
      fillAlpha: number
      lineWidth: number
      glow: number
      solid: boolean
      outline: string
      /** Long lines all over the frame: layered lines glow the same and draw much faster. */
      layered?: boolean
    }
  ): void {
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const g of this.groups.values()) {
      if (g.alpha <= 0) continue
      if (o.solid && !o.layered) {
        ctx.globalAlpha = o.base * g.alpha
        ctx.fillStyle = g.color
        ctx.fill(g.fill)
        if (o.lineWidth > 0) {
          ctx.strokeStyle = o.outline
          ctx.lineWidth = o.lineWidth
          ctx.stroke(g.line)
        }
        continue
      }
      if (o.fillAlpha > 0) {
        ctx.globalAlpha = o.base * g.alpha * o.fillAlpha
        ctx.fillStyle = g.color
        ctx.fill(g.fill)
      }
      ctx.strokeStyle = g.color
      if (o.layered && o.glow > 0) {
        // Wider and wider faint lines that add up to a blurred one (a bell curve).
        const spread = o.glow / 2
        const peak = Math.min(1, o.lineWidth / (spread * Math.sqrt(TAU)))
        for (const [wide, part] of [
          [4, 0.21],
          [3, 0.29],
          [2, 0.24],
          [1, 0.22]
        ]) {
          ctx.globalAlpha = o.base * g.alpha * peak * part
          ctx.lineWidth = o.lineWidth + spread * wide
          ctx.stroke(g.line)
        }
      }
      ctx.globalAlpha = o.base * g.alpha
      ctx.lineWidth = o.lineWidth
      if (o.layered) {
        ctx.stroke(g.line)
        continue
      }
      ctx.shadowColor = g.color
      ctx.shadowBlur = o.glow
      ctx.stroke(g.line)
      ctx.shadowBlur = 0
    }
    ctx.globalAlpha = o.base
  }
}

interface Scene {
  /** The layer's opacity, when drawing straight onto the frame (1 when mirrored). */
  base: number
  w: number
  h: number
  cx: number
  cy: number
  t: number
  loop: number
  speed: number
  solid: boolean
  paint: Palette
  /** The angle shapes are spread over: one mirror wedge when mirrored, so none are wasted. */
  wedge: number
}

// ---- Spiral tunnels ----------------------------------------------------------------

function drawSpiral(layer: Layer, sc: Scene): Batch {
  const style = s(layer, 'scene')
  const shape = s(layer, 'shape') || 'round'
  const twist = n(layer, 'twist')
  // An even number of slices around, so checkers line up all the way round.
  const S = 2 * Math.round(4 + n(layer, 'count') * 12)
  const dv = TAU / S
  const du = dv * (style === 'rings' ? 0.9 : 1)
  // One "unit" of travel moves the pattern out by two rings (one checker pair).
  const travel = moved(sc.t, sc.loop, sc.speed * 0.55, 1)
  const off = travel * 2 * du
  let sv = moved(sc.t, sc.loop, n(layer, 'spin') * 0.6, 1) * 2 * dv
  if (style === 'arms') sv += travel * 2 * dv

  const reach = Math.hypot(sc.w, sc.h) / 2
  const umin = Math.log(Math.max(1, Math.min(sc.w, sc.h) * 0.004))
  const umax = Math.log(reach / minShapeRadius(shape)) + du
  const kFirst = Math.floor((umin - off) / du)
  const kLast = Math.ceil((umax - off) / du)

  const at = (u: number, v: number): [number, number] => {
    const a = v + sv + twist * u
    const r = Math.exp(u) * shapeRadius(shape, a)
    return [sc.cx + Math.cos(a) * r, sc.cy + Math.sin(a) * r]
  }
  // Points along a ring edge (constant u) or a slice edge (constant v).
  const SUB = shape === 'round' ? 3 : 6
  const edgeV = (p: Path2D, u: number, v0: number, v1: number, first: boolean): void => {
    for (let i = 0; i <= SUB; i++) {
      const [x, y] = at(u, v0 + ((v1 - v0) * i) / SUB)
      if (first && i === 0) p.moveTo(x, y)
      else p.lineTo(x, y)
    }
  }
  const edgeU = (p: Path2D, v: number, u0: number, u1: number, first: boolean): void => {
    const steps = twist ? 3 : 1
    for (let i = 0; i <= steps; i++) {
      const [x, y] = at(u0 + ((u1 - u0) * i) / steps, v)
      if (first && i === 0) p.moveTo(x, y)
      else p.lineTo(x, y)
    }
  }

  const batch = new Batch()
  const ringLines = style === 'checker' || style === 'rings' || style === 'web'
  const sliceLines = style === 'checker' || style === 'arms' || style === 'web'
  for (let k = kFirst; k <= kLast; k++) {
    const u0 = k * du + off
    const u1 = u0 + du
    // 0 in the far middle, 1 at the screen's edge.
    const depth = Math.min(1, Math.max(0, (u0 - umin) / (umax - umin)))
    const alpha = sc.solid ? 1 : 0.15 + 0.85 * depth
    for (let j = 0; j < S; j++) {
      // The web fills every cell in one color; the others alternate.
      const parity =
        style === 'web'
          ? 0
          : style === 'checker'
            ? (((j + k) % 2) + 2) % 2
            : style === 'arms'
              ? j % 2
              : ((k % 2) + 2) % 2
      // Solid look: the second color is the background, so only one parity is drawn.
      if ((sc.solid || s(layer, 'colors') === 'one') && parity === 1) continue
      const color = sc.paint(parity, depth)
      const g = batch.get(color, alpha)
      const v0 = j * dv
      const v1 = v0 + dv
      edgeV(g.fill, u0, v0, v1, true)
      edgeU(g.fill, v1, u0, u1, false)
      edgeV(g.fill, u1, v1, v0, false)
      edgeU(g.fill, v0, u1, u0, false)
      g.fill.closePath()
    }
    // Solid looks keep the web's lines (drawn in the outline color) so it stays a web.
    if (sc.solid && style !== 'web') continue
    // The glowing lines between cells.
    const line = batch.get(sc.paint(0, depth), alpha).line
    if (ringLines) {
      for (let j = 0; j < S; j++) edgeV(line, u1, j * dv, (j + 1) * dv, j === 0)
      line.closePath()
    }
    if (sliceLines) for (let j = 0; j < S; j++) edgeU(line, j * dv, u0, u1, true)
  }
  return batch
}

// ---- 3D fly-throughs ---------------------------------------------------------------

type V3 = [number, number, number]

const CUBE: V3[] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1]
]
const CUBE_FACES = [
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7]
]
const CUBE_EDGES = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7]
]
const OCTA: V3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1.4],
  [0, 0, -1.4]
]
const OCTA_FACES = [
  [0, 2, 4],
  [2, 1, 4],
  [1, 3, 4],
  [3, 0, 4],
  [0, 2, 5],
  [2, 1, 5],
  [1, 3, 5],
  [3, 0, 5]
]
const OCTA_EDGES = [
  [0, 2],
  [2, 1],
  [1, 3],
  [3, 0],
  [0, 4],
  [1, 4],
  [2, 4],
  [3, 4],
  [0, 5],
  [1, 5],
  [2, 5],
  [3, 5]
]

const Z_NEAR = 0.3
const Z_FAR = 9

function drawObjects(layer: Layer, sc: Scene): Batch {
  const scene = s(layer, 'scene')
  const f = Math.min(sc.w, sc.h) * 0.8
  // Spread matches the frame's shape, so tall and wide frames are both filled.
  const wx = sc.w / 2 / f
  const wy = sc.h / 2 / f
  const count = Math.round(24 + n(layer, 'count') * 90)
  const travel = moved(sc.t, sc.loop, sc.speed * 0.12, 1)
  const spin = moved(sc.t, sc.loop, n(layer, 'spin') * 0.15, 1) * TAU
  const model = scene === 'diamonds' ? OCTA : CUBE
  const faces = scene === 'diamonds' ? OCTA_FACES : CUBE_FACES
  const edges = scene === 'diamonds' ? OCTA_EDGES : CUBE_EDGES
  // Beams are long and thin, pointing down the tunnel.
  const scale: V3 = scene === 'beams' ? [0.12, 0.12, 5] : [1, 1, 1]

  const items = []
  for (let i = 0; i < count; i++) {
    const z = Z_NEAR + (Z_FAR - Z_NEAR) * frac(rand(i, 3) - travel)
    // Kept out of the very middle, so there's always a way through.
    const a = rand(i, 1) * TAU
    const r = 0.45 + rand(i, 2) * 1.4
    items.push({ i, z, x: Math.cos(a) * r * wx, y: Math.sin(a) * r * wy })
  }
  items.sort((p, q) => q.z - p.z)

  const batch = new Batch()
  for (const it of items) {
    const size = (0.08 + rand(it.i, 4) * 0.16) * Math.min(wx, wy) * 1.6
    const roll = rand(it.i, 5) * TAU + spin * (rand(it.i, 6) < 0.5 ? 1 : -1)
    const cr = Math.cos(roll)
    const sr = Math.sin(roll)
    const pts: [number, number][] = []
    let behind = false
    for (const [vx, vy, vz] of model) {
      const lx = vx * size * scale[0]
      const ly = vy * size * scale[1]
      const z = it.z + vz * size * scale[2]
      if (z < 0.05) behind = true
      const x = it.x + lx * cr - ly * sr
      const y = it.y + lx * sr + ly * cr
      pts.push([sc.cx + (x / z) * f, sc.cy + (y / z) * f])
    }
    if (behind) continue
    const depth = 1 - (it.z - Z_NEAR) / (Z_FAR - Z_NEAR)
    // Fade in from the haze, and out just before passing the camera.
    const alpha = smooth(0, 0.25, depth) * (1 - smooth(0.9, 1, depth))
    const g = batch.get(sc.paint(it.i, depth), alpha)
    for (const face of faces) {
      face.forEach((v, k) => (k ? g.fill.lineTo(...pts[v]) : g.fill.moveTo(...pts[v])))
      g.fill.closePath()
    }
    for (const [p, q] of edges) {
      g.line.moveTo(...pts[p])
      g.line.lineTo(...pts[q])
    }
  }
  return batch
}

/** Scenes made of flat lines and shapes coming out of the middle (see drawFlyers). */
const FLYERS = ['laserbeams', 'flystars', 'flyhearts', 'flyships']

/** A dot (m = 0) that opens into a five-pointed star (m = 1), one unit in radius. */
function starShape(m: number): [number, number][] {
  return Array.from({ length: 20 }, (_, k) => {
    const a = (k / 20) * TAU - Math.PI / 2
    // Tips every 4th point, notches halfway between, and straight sides in between.
    const step = k % 4
    const notch = 0.42
    // Where the straight line from tip to notch crosses the angle in between.
    const mid = (notch * Math.sin(TAU / 10)) / ((1 + notch) * Math.sin(TAU / 20))
    const r = step === 0 ? 1 : step === 2 ? notch : mid
    const R = 0.6 + (r - 0.6) * m
    return [Math.cos(a) * R, Math.sin(a) * R]
  })
}

/** A dot (m = 0) that grows into a heart (m = 1), about one unit in radius. */
function heartShape(m: number): [number, number][] {
  const N = 72
  return Array.from({ length: N }, (_, k) => {
    // From the notch at the top, around the right side and back.
    const a = (k / N) * TAU
    const hx = Math.sin(a) ** 3
    const hy =
      -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16
    const dx = Math.sin(a) * 0.6
    const dy = -Math.cos(a) * 0.6
    return [dx + (hx - dx) * m, dy + (hy - dy) * m]
  })
}

/** The Cruiser spaceship's points and lines, and the panels that fill its silhouette. */
let shipModel: { v: V3[]; edges: [number, number][]; faces: number[][] } | undefined
function ship(): NonNullable<typeof shipModel> {
  if (shipModel) return shipModel
  const m = cruiser()
  const faces: number[][] = []
  // The hull: nine rings of six points. Then each side's wing (and nozzles), and the fin.
  for (let r = 0; r < 8; r++)
    for (let k = 0; k < 6; k++) {
      const next = (k + 1) % 6
      faces.push([r * 6 + k, r * 6 + next, (r + 1) * 6 + next, (r + 1) * 6 + k])
    }
  for (const first of [54, 78, 102]) faces.push([first, first + 1, first + 2, first + 3])
  shipModel = { v: m.v, edges: m.e, faces }
  return shipModel
}

/**
 * Laser beams, stars, hearts and spaceships: they come out of the same far-off middle as
 * the light beams. The shapes start as dots and take form as they grow.
 */
function drawFlyers(layer: Layer, sc: Scene): Batch {
  const scene = s(layer, 'scene')
  const f = Math.min(sc.w, sc.h) * 0.8
  const wx = sc.w / 2 / f
  const wy = sc.h / 2 / f
  const px = Math.min(sc.w, sc.h)
  const amount = n(layer, 'count')
  // Spaceships are detailed, so there are fewer of them.
  const count = Math.round(
    scene === 'laserbeams'
      ? 24 + amount * 130
      : scene === 'flyships'
        ? 8 + amount * 40
        : 12 + amount * 80
  )
  const travel = moved(sc.t, sc.loop, sc.speed * 0.12, 1)
  const spin = moved(sc.t, sc.loop, n(layer, 'spin') * 0.15, 1) * TAU
  const near = 0.2
  const hole = scene === 'laserbeams' ? 0 : px * 0.07
  const far = scene === 'laserbeams' ? Z_FAR : 12
  // Lines stop just outside the frame: glow on lines that run far past it is slow to draw.
  const edge = (Math.hypot(sc.w, sc.h) / 2) * 1.1

  const items = []
  for (let i = 0; i < count; i++) {
    const a = rand(i, 1) * TAU
    const r = 0.3 + rand(i, 2) * 1.4
    const p = frac(rand(i, 3) - travel)
    items.push({
      i,
      // Shapes start on a small circle, so the middle they come from stays clear.
      hx: Math.cos(a) * hole,
      hy: Math.sin(a) * hole,
      p,
      // A few more close by than far off, so they don't bunch up in the middle.
      z: near + (far - near) * p ** 1.4,
      x: Math.cos(a) * r * wx,
      y: Math.sin(a) * r * wy
    })
  }
  items.sort((p, q) => q.z - p.z)

  const batch = new Batch()
  for (const it of items) {
    const { i, x, y, z, hx, hy } = it
    // Each one has its own color (twelve hues in Rainbow, so the glow stays quick to draw).
    const color = sc.paint(i, (Math.floor(rand(i, 7) * 12) / 12) * (360 / 260))
    const turn = spin * (rand(i, 6) < 0.5 ? 1 : -1)

    if (scene === 'laserbeams') {
      const long = 1.2 + rand(i, 4) * 2.6
      // It travels until its far end has gone past too, so no line ever blinks out.
      const tail = 0.05 + (far - 0.05) * it.p
      const head = Math.max(0.05, tail - long)
      // Turning the lines around the middle keeps them pointing out of it.
      const c = Math.cos(spin)
      const sn = Math.sin(spin)
      const X = x * c - y * sn
      const Y = x * sn + y * c
      const line = batch.get(color, 1 - smooth(0.75, 1, it.p)).line
      const out = Math.hypot(X, Y) * f
      if (out / tail > edge) continue
      const end = Math.min(1 / head, edge / out) * f
      line.moveTo(sc.cx + (X / tail) * f, sc.cy + (Y / tail) * f)
      line.lineTo(sc.cx + X * end, sc.cy + Y * end)
      continue
    }

    const depth = 1 - it.p
    const alpha = smooth(0, 0.12, depth) * (1 - smooth(0.965, 1, depth))
    const big = scene === 'flyships' ? 1.7 : 0.85
    const size = (0.07 + rand(i, 4) * 0.09) * Math.min(wx, wy) * 1.6 * big
    const X = sc.cx + hx + (x / z) * f
    const Y = sc.cy + hy + (y / z) * f
    const r = (size / z) * f
    // Well outside the frame: nothing to draw.
    if (Math.abs(X - sc.cx) > sc.w / 2 + r * 3 || Math.abs(Y - sc.cy) > sc.h / 2 + r * 3) continue
    // 0: still a dot. 1: fully a star, heart or ship.
    const form = smooth(0.01, 0.034, r / px)
    const g = batch.get(color, alpha)

    if (scene === 'flyships' && form > 0) {
      const bank = (rand(i, 5) - 0.5) * 0.9 + turn
      const c = Math.cos(bank)
      const sn = Math.sin(bank)
      const { v, edges, faces } = ship()
      const pts: [number, number][] = []
      let behind = false
      for (const [vx, vy, vz] of v) {
        // Nose first, toward you. The model's up is the screen's down, so it's flipped.
        const Z = z - vz * size
        if (Z < 0.05) behind = true
        const lx = vx * size
        const ly = -vy * size
        pts.push([
          sc.cx + hx + ((x + lx * c - ly * sn) / Z) * f,
          sc.cy + hy + ((y + lx * sn + ly * c) / Z) * f
        ])
      }
      if (behind) continue
      const shape = batch.get(color, alpha * form)
      for (const face of faces) {
        // All the same way round, or overlapping panels would cancel out.
        let area = 0
        face.forEach((a, k) => {
          const b = face[(k + 1) % face.length]
          area += pts[a][0] * pts[b][1] - pts[b][0] * pts[a][1]
        })
        const order = area < 0 ? [...face].reverse() : face
        order.forEach((a, k) => (k ? shape.fill.lineTo(...pts[a]) : shape.fill.moveTo(...pts[a])))
        shape.fill.closePath()
      }
      for (const [a, b] of edges) {
        shape.line.moveTo(...pts[a])
        shape.line.lineTo(...pts[b])
      }
      if (form >= 1) continue
    }

    // Never smaller than a dot you can see.
    const R = Math.max(r * (0.45 + 0.55 * form), px * 0.0018)
    if (scene === 'flyships') {
      const dot = batch.get(color, alpha * (1 - form))
      for (const path of [dot.fill, dot.line]) {
        path.moveTo(X + R * 0.5, Y)
        path.arc(X, Y, R * 0.5, 0, TAU)
      }
      continue
    }
    const heart = scene === 'flyhearts'
    // Hearts stay upright with a little tilt; stars point every way.
    const rot = (heart ? (rand(i, 5) - 0.5) * 0.7 : rand(i, 5) * TAU) + turn
    const c = Math.cos(rot)
    const sn = Math.sin(rot)
    const corners = heart ? heartShape(form) : starShape(form)
    for (const path of [g.fill, g.line]) {
      corners.forEach(([qx, qy], k) => {
        const sx = X + (qx * c - qy * sn) * R
        const sy = Y + (qx * sn + qy * c) * R
        if (k) path.lineTo(sx, sy)
        else path.moveTo(sx, sy)
      })
      path.closePath()
    }
  }
  return batch
}

function drawCorridor(layer: Layer, sc: Scene): Batch {
  const f = Math.min(sc.w, sc.h) * 0.8
  // Walls sit at the frame's edges one unit away, so the corridor fills any frame.
  const wx = sc.w / 2 / f
  const wy = sc.h / 2 / f
  const gap = 0.5
  const travel = moved(sc.t, sc.loop, sc.speed * 0.9, 1)
  const lines = 3 + Math.round(n(layer, 'count') * 9)
  const p = (x: number, y: number, z: number): [number, number] => [
    sc.cx + (x / z) * f,
    sc.cy + (y / z) * f
  ]
  const batch = new Batch()
  const rings = Math.ceil((Z_FAR - Z_NEAR) / gap)
  for (let k = rings; k >= 0; k--) {
    const z = Z_NEAR + (k + 1 - frac(travel)) * gap
    if (z > Z_FAR) continue
    const depth = 1 - (z - Z_NEAR) / (Z_FAR - Z_NEAR)
    const alpha = smooth(0, 0.3, depth)
    const index = k + Math.floor(travel)
    const g = batch.get(sc.paint(index, depth), alpha)
    const [x0, y0] = p(-wx, -wy, z)
    const [x1, y1] = p(wx, wy, z)
    g.line.rect(x0, y0, x1 - x0, y1 - y0)
    // Every other section of wall gets a soft panel, like the floor of a dance hall.
    if (index % 2 === 0) {
      const [a0, b0] = p(-wx, -wy, z + gap)
      const [a1, b1] = p(wx, wy, z + gap)
      g.fill.rect(x0, y0, x1 - x0, y1 - y0)
      g.fill.rect(a1, b1, a0 - a1, b0 - b1)
    }
  }
  // Lines running down the walls, toward the vanishing point.
  const g = batch.get(sc.paint(0, 0.6), 0.7)
  for (let i = 0; i <= lines; i++) {
    const fx = -wx + (2 * wx * i) / lines
    const fy = -wy + (2 * wy * i) / lines
    for (const [x, y] of [
      [fx, -wy],
      [fx, wy],
      [-wx, fy],
      [wx, fy]
    ]) {
      g.line.moveTo(...p(x, y, Z_NEAR))
      g.line.lineTo(...p(x, y, Z_FAR))
    }
  }
  return batch
}

// ---- Kaleidoscope sources ----------------------------------------------------------

function drawDrift(layer: Layer, sc: Scene): Batch {
  const scene = s(layer, 'scene')
  const count = Math.round(16 + n(layer, 'count') * 70)
  const travel = moved(sc.t, sc.loop, sc.speed * 0.2, 1)
  const turn = moved(sc.t, sc.loop, n(layer, 'spin') * 0.1, 1) * TAU
  const reach = Math.hypot(sc.w, sc.h) / 2
  const base = Math.min(sc.w, sc.h)
  const batch = new Batch()
  for (let i = 0; i < count; i++) {
    // Each item drifts out from the middle and grows, then starts again.
    const q = frac(rand(i, 2) + travel)
    // Mirrored, the whole kaleidoscope turns instead (see drawFlyThrough).
    const a = rand(i, 1) * sc.wedge + (sc.wedge < TAU ? 0 : turn)
    const rr = q ** 1.5 * reach * 1.1
    const x = sc.cx + Math.cos(a) * rr
    const y = sc.cy + Math.sin(a) * rr
    const size = (0.02 + 0.13 * q) * base * (0.6 + 0.8 * rand(i, 3))
    const rot = rand(i, 4) * TAU + travel * TAU * (rand(i, 5) < 0.5 ? 1 : -1)
    const alpha = smooth(0, 0.12, q)
    const g = batch.get(sc.paint(i, q), alpha)
    const c = Math.cos(rot)
    const sn = Math.sin(rot)
    const pt = (px: number, py: number): [number, number] => [
      x + px * c - py * sn,
      y + px * sn + py * c
    ]
    const poly = (corners: [number, number][]): void => {
      corners.forEach(([px, py], k) => {
        const [X, Y] = pt(px, py)
        if (k) {
          g.fill.lineTo(X, Y)
          g.line.lineTo(X, Y)
        } else {
          g.fill.moveTo(X, Y)
          g.line.moveTo(X, Y)
        }
      })
      g.fill.closePath()
      g.line.closePath()
    }
    if (scene === 'shards') {
      poly([
        [size, 0],
        [-size * (0.3 + rand(i, 6) * 0.5), size * (0.3 + rand(i, 7) * 0.6)],
        [-size * (0.2 + rand(i, 8) * 0.5), -size * (0.3 + rand(i, 9) * 0.6)]
      ])
    } else if (scene === 'petals') {
      // Pointing out from the middle, like a flower opening.
      const pa = a
      g.fill.ellipse(x, y, size, size * 0.32, pa, 0, TAU)
      g.line.moveTo(x + Math.cos(pa) * size, y + Math.sin(pa) * size)
      g.line.ellipse(x, y, size, size * 0.32, pa, 0, TAU)
    } else if (scene === 'orbs') {
      g.fill.moveTo(x + size * 0.6, y)
      g.fill.arc(x, y, size * 0.6, 0, TAU)
      g.line.moveTo(x + size * 0.6, y)
      g.line.arc(x, y, size * 0.6, 0, TAU)
      g.line.moveTo(x + size * 0.9, y)
      g.line.arc(x, y, size * 0.9, 0, TAU)
    } else if (scene === 'lasers') {
      // A long, thin beam pointing out from the middle, pointed at both ends so it can
      // be filled like the other shapes.
      const ca = Math.cos(a - rot)
      const sa = Math.sin(a - rot)
      const L = size * 1.5
      const W = size * 0.1
      poly([
        [ca * L, sa * L],
        [-sa * W, ca * W],
        [-ca * L, -sa * L],
        [sa * W, -ca * W]
      ])
    } else {
      const star: [number, number][] = []
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? size * 0.42 : size
        const ang = (k / 10) * TAU - Math.PI / 2
        star.push([Math.cos(ang) * r, Math.sin(ang) * r])
      }
      poly(star)
    }
  }
  return batch
}

// ---- Mirrors -----------------------------------------------------------------------

const scratch = new Map<string, HTMLCanvasElement>()

/** A reusable off-screen canvas of this size (the editor and thumbnails use different sizes). */
function offscreen(w: number, h: number): HTMLCanvasElement {
  const key = `${w}x${h}`
  let c = scratch.get(key)
  if (!c) {
    if (scratch.size > 4) scratch.clear()
    c = document.createElement('canvas')
    c.width = w
    c.height = h
    scratch.set(key, c)
  }
  return c
}

/**
 * Copy one wedge of `src` (around its center sx, sy) around (cx, cy), flipping every
 * other copy, and turning the whole thing by `turn`.
 */
function mirror(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  pieces: number,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  turn: number
): void {
  const seg = TAU / pieces
  const R = Math.hypot(src.width, src.height)
  for (let k = 0; k < pieces; k++) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(turn)
    if (k % 2) {
      ctx.rotate((k + 1) * seg)
      ctx.scale(1, -1)
    } else {
      ctx.rotate(k * seg)
    }
    ctx.beginPath()
    ctx.moveTo(0, 0)
    // A hair wider than the wedge, so no seams show between copies.
    ctx.arc(0, 0, R, -0.004, seg + 0.004)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(src, -sx, -sy)
    ctx.restore()
  }
}

/**
 * Turns per second for a grid corridor's Spin (-3 to 3): barely moving at 0.1, a turn every
 * 17 seconds at 1 and every 3 seconds at 3. It isn't rounded to fit the loop: a whole turn
 * per loop is the slowest that could repeat exactly, and that is already fast.
 */
function gridSpin(spin: number): number {
  return Math.sign(spin) * 0.3 * (Math.abs(spin) / 3) ** 1.5
}

// ---- Drawing -----------------------------------------------------------------------

function drawScene(ctx: CanvasRenderingContext2D, layer: Layer, sc: Scene): void {
  const base = Math.min(sc.w, sc.h)
  const group = sceneGroup(s(layer, 'scene'))
  // Fill at 0 (neon look) is lines only: no background or haze, so layers behind show
  // through everywhere but the lines.
  const wireframe = !sc.solid && n(layer, 'fill') <= 0
  const bgAlpha = wireframe ? 0 : n(layer, 'bgOpacity')

  // The background: the second color in the solid (duotone) look.
  if (sc.solid) {
    ctx.fillStyle = s(layer, 'colors') === 'two' ? s(layer, 'color2') : s(layer, 'bg')
    ctx.globalAlpha = sc.base * bgAlpha
    ctx.fillRect(0, 0, sc.w, sc.h)
  } else if (bgAlpha > 0) {
    ctx.fillStyle = s(layer, 'bg')
    ctx.globalAlpha = sc.base * bgAlpha
    ctx.fillRect(0, 0, sc.w, sc.h)
  }
  ctx.globalAlpha = sc.base

  if (GRID_DESIGNS[s(layer, 'scene')]) {
    drawGridCorridor(ctx, {
      design: s(layer, 'scene'),
      w: sc.w,
      h: sc.h,
      base: sc.base,
      travel: moved(sc.t, sc.loop, sc.speed * 0.7, PERIOD),
      spin: sc.t * gridSpin(n(layer, 'spin')) * TAU,
      paint: sc.paint,
      bg: s(layer, 'bg'),
      outline: s(layer, 'colors') === 'two' ? s(layer, 'color2') : s(layer, 'bg'),
      fill: n(layer, 'fill'),
      count: n(layer, 'count'),
      thickness: n(layer, 'thickness'),
      glow: n(layer, 'glow'),
      solid: sc.solid,
      mirrored: n(layer, 'mirror') >= 2
    })
    drawHaze(ctx, layer, sc, wireframe)
    return
  }

  const batch =
    group === 'spiral'
      ? drawSpiral(layer, sc)
      : s(layer, 'scene') === 'corridor'
        ? drawCorridor(layer, sc)
        : FLYERS.includes(s(layer, 'scene'))
          ? drawFlyers(layer, sc)
          : group === '3d'
            ? drawObjects(layer, sc)
            : drawDrift(layer, sc)

  const glow = n(layer, 'glow')
  batch.draw(ctx, {
    base: sc.base,
    fillAlpha: n(layer, 'fill'),
    lineWidth: Math.max(0.6, n(layer, 'thickness') * base * 0.006),
    glow: sc.solid ? 0 : base * 0.02 * glow,
    solid: sc.solid,
    outline: s(layer, 'colors') === 'two' ? s(layer, 'color2') : s(layer, 'bg'),
    layered: s(layer, 'scene') === 'laserbeams'
  })

  drawHaze(ctx, layer, sc, wireframe)
}

/** Haze in the distance (the middle), so far things fade into it. */
function drawHaze(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  sc: Scene,
  wireframe: boolean
): void {
  const fog = wireframe ? 0 : n(layer, 'fog')
  if (fog > 0) {
    const r = Math.hypot(sc.w, sc.h) / 2
    const g = ctx.createRadialGradient(sc.cx, sc.cy, 0, sc.cx, sc.cy, r * 0.6)
    const color = s(layer, 'fogColor')
    g.addColorStop(0, hexA(color, fog))
    g.addColorStop(0.35, hexA(color, fog * 0.5))
    g.addColorStop(1, hexA(color, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, sc.w, sc.h)
  }
}

function hexA(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`
}

export function drawFlyThrough(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  frameW: number,
  frameH: number,
  t: number
): void {
  drawInBox(ctx, layer, frameW, frameH, (w, h) => drawPlaced(ctx, layer, w, h, t))
}

function drawPlaced(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const loop = n(layer, 'loop')
  const speed = n(layer, 'speed')
  const hueShift = moved(t, loop, speed * 30, 360)
  const pieces = n(layer, 'mirror')
  const opacity = n(layer, 'opacity')
  const sc: Scene = {
    base: pieces >= 2 ? 1 : opacity,
    w,
    h,
    cx: w / 2,
    cy: h / 2,
    t,
    loop,
    speed,
    solid: s(layer, 'look') === 'solid',
    paint: palette(layer, hueShift),
    wedge: TAU
  }
  ctx.globalAlpha = opacity
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation

  if (pieces >= 2) {
    // Kaleidoscopes spread their shapes over one wedge and turn as a whole, so they're
    // drawn on a square big enough to reach the frame's corners at any angle.
    const turning = sceneGroup(s(layer, 'scene')) === 'kaleido'
    if (turning) {
      const D = Math.ceil(Math.hypot(w, h))
      Object.assign(sc, { w: D, h: D, cx: D / 2, cy: D / 2, wedge: TAU / pieces })
    }
    const off = offscreen(sc.w, sc.h)
    const o = off.getContext('2d')!
    o.setTransform(1, 0, 0, 1, 0, 0)
    o.globalCompositeOperation = 'source-over'
    o.globalAlpha = 1
    o.clearRect(0, 0, sc.w, sc.h)
    drawScene(o, layer, sc)
    // Turning by two wedges looks the same, so a loop can end on a whole number of those.
    const turn = turning ? moved(t, loop, n(layer, 'spin') * 0.1 * TAU, (2 * TAU) / pieces) : 0
    mirror(ctx, off, pieces, w / 2, h / 2, sc.cx, sc.cy, turn)
    return
  }

  drawScene(ctx, layer, sc)
}
