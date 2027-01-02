// A small 3D wireframe engine: meshes are points joined by edges, turned in 3D, seen in
// perspective, and drawn as neon lines that glow up close and fade into the distance.
// Also the models: a low-poly skull, spaceships, balloons and airships, all built with math.
import type { Layer } from './project.svelte'

export type V3 = [number, number, number]

export interface Mesh {
  v: V3[]
  e: [number, number][]
}

export function mesh(): Mesh {
  return { v: [], e: [] }
}

/** Add a point; returns its index. */
function pt(m: Mesh, p: V3): number {
  m.v.push(p)
  return m.v.length - 1
}

function edge(m: Mesh, a: number, b: number): void {
  m.e.push([a, b])
}

/** A line through several points (closed joins the last back to the first). */
export function polyline(m: Mesh, pts: V3[], closed = false): number[] {
  const ids = pts.map((p) => pt(m, p))
  for (let i = 1; i < ids.length; i++) edge(m, ids[i - 1], ids[i])
  if (closed && ids.length > 2) edge(m, ids[ids.length - 1], ids[0])
  return ids
}

export function merge(into: Mesh, add: Mesh): void {
  const off = into.v.length
  into.v.push(...add.v)
  for (const [a, b] of add.e) into.e.push([a + off, b + off])
}

/**
 * A tube around a 3D path: a ring of `sides` points every few steps, joined along the
 * length. `radius(f)` gives the thickness at fraction f (0 at the start, 1 at the end).
 */
export function tube(path: V3[], radius: (f: number) => number, sides = 6, every = 2): Mesh {
  const m = mesh()
  let prev: number[] | null = null
  for (let i = 0; i < path.length; i += every) {
    const idx = Math.min(i, path.length - 1)
    const p = path[idx]
    const q = path[Math.min(path.length - 1, idx + 1)]
    const o = path[Math.max(0, idx - 1)]
    // Direction along the path, and two directions across it.
    let d: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]
    const dl = Math.hypot(...d) || 1
    d = [d[0] / dl, d[1] / dl, d[2] / dl]
    const up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    let a = cross(d, up)
    const al = Math.hypot(...a) || 1
    a = [a[0] / al, a[1] / al, a[2] / al]
    const b = cross(d, a)
    const r = radius(idx / Math.max(1, path.length - 1))
    const ring: number[] = []
    for (let k = 0; k < sides; k++) {
      const t = (k / sides) * Math.PI * 2
      const c = Math.cos(t) * r
      const s = Math.sin(t) * r
      ring.push(
        pt(m, [p[0] + a[0] * c + b[0] * s, p[1] + a[1] * c + b[1] * s, p[2] + a[2] * c + b[2] * s])
      )
    }
    for (let k = 0; k < sides; k++) edge(m, ring[k], ring[(k + 1) % sides])
    if (prev) for (let k = 0; k < sides; k++) edge(m, prev[k], ring[k])
    prev = ring
    if (idx === path.length - 1) break
  }
  // A point at the tip.
  if (prev) {
    const tip = pt(m, path[path.length - 1])
    for (const k of prev) edge(m, k, tip)
  }
  return m
}

function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/**
 * A surface turned around the vertical axis (like a vase on a potter's wheel), from a profile
 * of [radius, height] pairs. `sides` lines go around; every profile point makes a ring.
 */
export function lathe(profile: [number, number][], sides: number, sx = 1, sz = 1): Mesh {
  const m = mesh()
  const rings: number[][] = []
  for (const [r, y] of profile) {
    const ring: number[] = []
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2
      ring.push(pt(m, [Math.cos(a) * r * sx, y, Math.sin(a) * r * sz]))
    }
    rings.push(ring)
  }
  rings.forEach((ring, i) => {
    for (let k = 0; k < sides; k++) {
      if (profile[i][0] > 1e-6) edge(m, ring[k], ring[(k + 1) % sides])
      if (i > 0) edge(m, rings[i - 1][k], ring[k])
    }
  })
  return m
}

// ---- Drawing ---------------------------------------------------------------------

export interface View {
  /** Center on screen, and how many pixels one model unit is. */
  cx: number
  cy: number
  scale: number
  yaw: number
  pitch: number
  roll: number
  /** Line width in pixels, glow 0..1. */
  width: number
  glow: number
  /** Color for the near side and the far side (they blend with depth), or rainbow. */
  near: string
  far: string
  rainbow: boolean
  hue: number
  /** 0: far lines as bright as near ones; 1: far lines fade almost away. */
  fade: number
}

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

/** Turn a point: yaw (around the vertical), pitch (tip forward/back), roll (tilt sideways). */
function turn(p: V3, v: View): V3 {
  let [x, y, z] = p
  const cy = Math.cos(v.yaw)
  const sy = Math.sin(v.yaw)
  ;[x, z] = [x * cy + z * sy, -x * sy + z * cy]
  const cp = Math.cos(v.pitch)
  const sp = Math.sin(v.pitch)
  ;[y, z] = [y * cp - z * sp, y * sp + z * cp]
  const cr = Math.cos(v.roll)
  const sr = Math.sin(v.roll)
  ;[x, y] = [x * cr - y * sr, x * sr + y * cr]
  return [x, y, z]
}

const BANDS = 6

/**
 * Draw a mesh. Edges are sorted into a few depth bands, far to near; each band is one neon
 * stroke, so even big meshes stay fast.
 */
export function drawMesh(ctx: CanvasRenderingContext2D, m: Mesh, v: View): void {
  const camera = 4 // distance of the eye from the middle, in model units
  const proj: [number, number, number][] = m.v.map((p) => {
    const [x, y, z] = turn(p, v)
    const k = camera / (camera - z)
    // Screen y goes down, model y goes up.
    return [v.cx + x * k * v.scale, v.cy - y * k * v.scale, z]
  })
  let zmin = Infinity
  let zmax = -Infinity
  for (const p of proj) {
    zmin = Math.min(zmin, p[2])
    zmax = Math.max(zmax, p[2])
  }
  const span = zmax - zmin || 1
  const bands: number[][] = Array.from({ length: BANDS }, () => [])
  m.e.forEach(([a, b], i) => {
    const z = (proj[a][2] + proj[b][2]) / 2
    const band = Math.min(BANDS - 1, Math.floor(((z - zmin) / span) * BANDS))
    bands[band].push(i)
  })
  const near = rgb(v.near)
  const far = rgb(v.far)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const alpha = ctx.globalAlpha
  for (let bnd = 0; bnd < BANDS; bnd++) {
    if (!bands[bnd].length) continue
    const f = (bnd + 0.5) / BANDS // 0 far .. 1 near
    const color = v.rainbow
      ? `hsl(${(v.hue + f * 160) % 360}, 95%, ${55 + f * 10}%)`
      : `rgb(${far.map((c, i) => Math.round(c + (near[i] - c) * f)).join(',')})`
    ctx.beginPath()
    for (const i of bands[bnd]) {
      const [a, b] = m.e[i]
      ctx.moveTo(proj[a][0], proj[a][1])
      ctx.lineTo(proj[b][0], proj[b][1])
    }
    ctx.globalAlpha = alpha * (1 - v.fade * 0.85 * (1 - f))
    ctx.strokeStyle = color
    ctx.lineWidth = v.width * (0.6 + 0.5 * f)
    ctx.shadowColor = color
    ctx.shadowBlur = v.scale * 0.08 * v.glow
    ctx.stroke()
    if (v.glow > 0.15 && f > 0.5) {
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = Math.max(0.5, v.width * 0.3)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = alpha
  ctx.shadowBlur = 0
}

// ---- Skull -----------------------------------------------------------------------

/** A ring of points in 3D: center, radii across (rx) and up (ry), facing +z (forward). */
function ring(c: V3, rx: number, ry: number, steps: number, zBulge = 0): V3[] {
  const out: V3[] = []
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    out.push([c[0] + Math.cos(a) * rx, c[1] + Math.sin(a) * ry, c[2] + zBulge * Math.sin(a) ** 2])
  }
  return out
}

/** A low-poly skull, about 2 units tall, facing +z. */
export function skull(): Mesh {
  const m = mesh()
  // Cranium and face: a sphere grid, squeezed and shaped. φ from top (0) to chin (π).
  const LAT = 9
  const LON = 16
  const grid: number[][] = []
  for (let i = 0; i <= LAT; i++) {
    const phi = (i / LAT) * Math.PI * 0.82 // stop above the chin; the jaw is separate
    const row: number[] = []
    for (let k = 0; k < LON; k++) {
      const th = (k / LON) * Math.PI * 2
      let x = Math.sin(phi) * Math.cos(th)
      let y = Math.cos(phi)
      let z = Math.sin(phi) * Math.sin(th)
      x *= 0.78
      y *= 0.95
      z *= 0.98
      if (y < 0) {
        // Below the brow: the face narrows, the back of the skull tucks in.
        x *= 1 - 0.35 * -y
        if (z < 0) z *= 1 - 0.45 * -y
        else z *= 1 - 0.1 * -y
      }
      row.push(pt(m, [x, y + 0.2, z]))
    }
    grid.push(row)
  }
  for (let i = 0; i <= LAT; i++) {
    for (let k = 0; k < LON; k++) {
      edge(m, grid[i][k], grid[i][(k + 1) % LON])
      if (i > 0) {
        edge(m, grid[i - 1][k], grid[i][k])
        // Diagonals make the low-poly triangle look.
        if ((i + k) % 2 === 0) edge(m, grid[i - 1][k], grid[i][(k + 1) % LON])
      }
    }
  }
  // Eye sockets: a rim, and a smaller ring set back inside, joined like a funnel.
  for (const side of [-1, 1]) {
    const rim = ring([side * 0.3, 0.02, 0.82], 0.2, 0.17, 10)
    const deep = ring([side * 0.28, 0.0, 0.55], 0.1, 0.08, 10)
    const r1 = polyline(m, rim, true)
    const r2 = polyline(m, deep, true)
    r1.forEach((id, i) => edge(m, id, r2[i]))
    // Cheekbone: an arc from under the eye back toward the ear.
    polyline(m, [
      [side * 0.42, -0.18, 0.72],
      [side * 0.6, -0.2, 0.45],
      [side * 0.66, -0.12, 0.15]
    ])
  }
  // Nose: an upside-down heart-shaped hole.
  const nose = polyline(
    m,
    [
      [0, -0.12, 0.92],
      [-0.08, -0.22, 0.9],
      [-0.1, -0.33, 0.86],
      [-0.04, -0.38, 0.88],
      [0, -0.34, 0.9],
      [0.04, -0.38, 0.88],
      [0.1, -0.33, 0.86],
      [0.08, -0.22, 0.9]
    ],
    true
  )
  const noseBack = pt(m, [0, -0.28, 0.6])
  for (const id of nose) edge(m, id, noseBack)
  // Upper teeth along an arc.
  const TEETH = 10
  const upper: V3[] = []
  for (let i = 0; i <= TEETH; i++) {
    const a = (-0.5 + i / TEETH) * Math.PI * 0.75
    upper.push([Math.sin(a) * 0.36, -0.5, 0.55 + Math.cos(a) * 0.3])
  }
  polyline(m, upper)
  polyline(
    m,
    upper.map(([x, y, z]) => [x * 0.97, y - 0.1, z * 0.99])
  )
  for (const [x, y, z] of upper)
    polyline(m, [
      [x, y, z],
      [x * 0.97, y - 0.1, z * 0.99]
    ])
  // Jaw: a U-shaped bone with the lower teeth, rising at the back to meet the skull.
  const jaw = (dy: number, inset: number): V3[] => {
    const out: V3[] = [[-0.55 + inset, -0.15, 0.05]]
    for (let i = 0; i <= 12; i++) {
      const a = (-0.5 + i / 12) * Math.PI
      out.push([Math.sin(a) * (0.46 - inset), -0.72 + dy, 0.35 + Math.cos(a) * (0.45 - inset)])
    }
    out.push([0.55 - inset, -0.15, 0.05])
    return out
  }
  const j1 = polyline(m, jaw(0, 0))
  const j2 = polyline(m, jaw(-0.1, 0.03))
  j1.forEach((id, i) => {
    if (i % 2 === 0) edge(m, id, j2[i])
  })
  const lowerTeeth: V3[] = []
  for (let i = 0; i <= TEETH; i++) {
    const a = (-0.5 + i / TEETH) * Math.PI * 0.7
    lowerTeeth.push([Math.sin(a) * 0.34, -0.62, 0.53 + Math.cos(a) * 0.28])
  }
  polyline(m, lowerTeeth)
  for (const [x, y, z] of lowerTeeth)
    polyline(m, [
      [x, y, z],
      [x, y - 0.08, z]
    ])
  return m
}

// ---- Heads -----------------------------------------------------------------------

interface HeadShape {
  b: number // half the height
  a: (y: number) => number // half the width at height y
  c: (y: number) => number // half the depth at height y
  bump: (x: number, y: number) => number // face features, pushed out of the front
}

const gauss = (d: number, w: number): number => Math.exp(-((d / w) ** 2))

/** A point on the head's surface, seen from the front at (x, y). */
function surface(h: HeadShape, x: number, y: number, lift = 0.012): V3 {
  const sp2 = Math.max(0, 1 - (y / h.b) ** 2)
  const z = h.c(y) * Math.sqrt(Math.max(0, sp2 - (x / h.a(y)) ** 2))
  return [x, y, z + h.bump(x, y) + lift]
}

/** A head as a latitude–longitude grid, with the face features pushed out of the front. */
function headGrid(m: Mesh, h: HeadShape, LAT: number, LON: number, diagonals: boolean): void {
  const grid: number[][] = []
  for (let i = 0; i <= LAT; i++) {
    const phi = (i / LAT) * Math.PI
    const y = h.b * Math.cos(phi)
    const row: number[] = []
    for (let k = 0; k < LON; k++) {
      const th = (k / LON) * Math.PI * 2
      const x = h.a(y) * Math.sin(phi) * Math.cos(th)
      const zc = h.c(y) * Math.sin(phi) * Math.sin(th)
      const front = zc > 0 ? Math.min(1, zc / (h.c(y) * 0.4 + 1e-6)) : 0
      row.push(pt(m, [x, y, zc + h.bump(x, y) * front]))
    }
    grid.push(row)
  }
  for (let i = 0; i <= LAT; i++) {
    for (let k = 0; k < LON; k++) {
      // The top and bottom rows are all one point, so they need no ring.
      if (i > 0 && i < LAT) edge(m, grid[i][k], grid[i][(k + 1) % LON])
      if (i > 0) {
        edge(m, grid[i - 1][k], grid[i][k])
        if (diagonals && i > 1 && i < LAT && (i + k) % 2 === 0) {
          edge(m, grid[i - 1][k], grid[i][(k + 1) % LON])
        }
      }
    }
  }
}

/** An almond (eye shape) on the face, tilted by `slant`. */
function almond(
  h: HeadShape,
  cx: number,
  cy: number,
  w: number,
  ht: number,
  slant: number,
  steps = 16
): V3[] {
  const out: V3[] = []
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2
    // Pointed at both ends: the height shrinks toward the corners.
    const ex = Math.cos(t) * w
    const ey = Math.sin(t) * ht * (1 - 0.35 * Math.cos(t) ** 2)
    const x = cx + ex * Math.cos(slant) - ey * Math.sin(slant)
    const y = cy + ex * Math.sin(slant) + ey * Math.cos(slant)
    out.push(surface(h, x, y))
  }
  return out
}

function neck(m: Mesh, r: number, top: number, bottom: number): void {
  merge(
    m,
    lathe(
      [
        [r, top],
        [r * 0.95, (top + bottom) / 2],
        [r * 1.05, bottom]
      ],
      10
    )
  )
}

/** The classic gray alien: a huge domed head, a narrow chin, big slanted eyes. */
export function grayAlien(): Mesh {
  const m = mesh()
  const below = (y: number): number => Math.min(1, Math.max(0, (-y - 0.1) / 0.95))
  const h: HeadShape = {
    b: 1.05,
    a: (y) => 0.82 * (1 - 0.72 * below(y) ** 1.2),
    c: (y) => 0.88 * (1 - 0.45 * below(y)),
    bump: (x, y) => -0.07 * gauss(Math.abs(x) - 0.3, 0.2) * gauss(y + 0.18, 0.16)
  }
  headGrid(m, h, 10, 16, true)
  for (const side of [-1, 1]) {
    // Big eyes: an outer rim and a smaller one set in, joined like the skull's sockets.
    const rim = polyline(m, almond(h, side * 0.32, -0.16, 0.27, 0.14, side * 0.42), true)
    const inner = polyline(
      m,
      almond(h, side * 0.32, -0.16, 0.17, 0.07, side * 0.42).map(
        ([x, y, z]) => [x, y, z - 0.06] as V3
      ),
      true
    )
    rim.forEach((id, i) => edge(m, id, inner[i]))
    // A second rim just outside makes the eyes read boldly through the grid.
    polyline(m, almond(h, side * 0.32, -0.16, 0.29, 0.155, side * 0.42), true)
    polyline(
      m,
      almond(h, side * 0.32, -0.16, 0.09, 0.035, side * 0.42).map(
        ([x, y, z]) => [x, y, z - 0.08] as V3
      ),
      true
    )
    // Nose slits.
    polyline(m, [surface(h, side * 0.035, -0.5), surface(h, side * 0.05, -0.55)])
  }
  // A small, thin mouth.
  polyline(
    m,
    [-0.09, -0.045, 0, 0.045, 0.09].map((x) => surface(h, x, -0.7 + Math.abs(x) * 0.15))
  )
  neck(m, 0.14, -0.85, -1.55)
  // Move it up so the whole thing sits in the middle.
  m.v = m.v.map(([x, y, z]) => [x, y + 0.25, z] as V3)
  return m
}

/** A generic female face: an oval head with soft features, almond eyes and long hair. */
export function femaleFace(): Mesh {
  const m = mesh()
  const below = (y: number): number => Math.min(1, Math.max(0, (-y - 0.15) / 0.85))
  const h: HeadShape = {
    b: 1,
    a: (y) => 0.7 * (1 - 0.55 * below(y) ** 1.4),
    c: (y) => 0.85 * (1 - 0.3 * below(y)),
    bump: (x, y) => {
      const ax = Math.abs(x)
      // Nose: a ridge growing toward the tip.
      const ridge = Math.max(0, Math.min(1, (0.02 - y) / 0.4))
      const nose = 0.16 * gauss(x, 0.055) * ridge * gauss(y + 0.36, 0.2)
      const brow = 0.04 * gauss(ax - 0.27, 0.16) * gauss(y - 0.06, 0.06)
      const eyes = -0.05 * gauss(ax - 0.27, 0.12) * gauss(y + 0.1, 0.08)
      const cheeks = 0.05 * gauss(ax - 0.33, 0.14) * gauss(y + 0.33, 0.14)
      const lips = 0.06 * gauss(x, 0.16) * gauss(y + 0.6, 0.07)
      const chin = 0.04 * gauss(x, 0.14) * gauss(y + 0.86, 0.08)
      return nose + brow + eyes + cheeks + lips + chin
    }
  }
  headGrid(m, h, 16, 22, false)
  for (const side of [-1, 1]) {
    const cx = side * 0.27
    polyline(m, almond(h, cx, -0.1, 0.13, 0.055, side * 0.08), true)
    // Iris, and a lid crease above the eye.
    polyline(
      m,
      ring([0, 0, 0], 0.045, 0.045, 12).map(([x, y]) => surface(h, cx + x, -0.1 + y, 0.02)),
      true
    )
    polyline(
      m,
      [-0.13, -0.06, 0, 0.06, 0.13].map((dx) =>
        surface(h, cx + dx, -0.04 - (dx / 0.13) ** 2 * 0.035)
      )
    )
    // Eyebrow arch.
    polyline(
      m,
      [-0.15, -0.07, 0.02, 0.1, 0.17].map((dx) =>
        surface(h, cx + side * dx, 0.07 + 0.04 * Math.cos((dx / 0.17) * 1.3), 0.02)
      )
    )
    // A few lashes at the outer corner.
    for (const k of [0, 1, 2]) {
      const base = surface(h, cx + side * (0.1 + k * 0.012), -0.075 + k * 0.006)
      polyline(m, [base, [base[0] + side * 0.05, base[1] + 0.03 - k * 0.012, base[2] + 0.01]])
    }
    // Side of the nose, from the bridge down to the nostril.
    polyline(
      m,
      [-0.08, -0.16, -0.24, -0.31, -0.36].map((y, i) => surface(h, side * (0.035 + i * 0.007), y))
    )
    // Nostril.
    polyline(m, [
      surface(h, side * 0.02, -0.41),
      surface(h, side * 0.06, -0.4),
      surface(h, side * 0.07, -0.36)
    ])
  }
  // Lips: the upper with its cupid's bow, the lower full, and the line between.
  const xs = [-0.16, -0.11, -0.05, 0, 0.05, 0.11, 0.16]
  const bow = [0, 0.035, 0.05, 0.035, 0.05, 0.035, 0]
  polyline(
    m,
    xs.map((x, i) => surface(h, x, -0.6 + bow[i], 0.02))
  )
  polyline(
    m,
    xs.map((x) => surface(h, x, -0.6 - 0.06 * Math.cos((x / 0.16) * (Math.PI / 2)), 0.02))
  )
  polyline(
    m,
    xs.map((x) => surface(h, x, -0.6 + 0.005 * Math.cos((x / 0.16) * 2), 0.03))
  )
  // Long hair: strands from the parting, over the head, falling past the chin.
  const strands = 15
  for (const side of [-1, 1]) {
    for (let j = 0; j < strands; j++) {
      const f = j / (strands - 1)
      // Angle around the head: from beside the face to the back.
      const th = side > 0 ? 1.05 - f * 2.75 : Math.PI - 1.05 + f * 2.75
      const path: V3[] = []
      for (let i = 1; i <= 9; i++) {
        const phi = (i / 9) * Math.PI * 0.62
        const y = h.b * Math.cos(phi)
        path.push([
          h.a(y) * Math.sin(phi) * Math.cos(th) * 1.07 + side * 0.02,
          y * 1.04,
          h.c(y) * Math.sin(phi) * Math.sin(th) * 1.07
        ])
      }
      // Then the hair falls, swaying out a little.
      const [lx, ly, lz] = path[path.length - 1]
      for (let i = 1; i <= 7; i++) {
        const g = i / 7
        path.push([
          lx + side * (0.08 * g + 0.04 * Math.sin(g * Math.PI * 1.5 + j)),
          ly - g * 1.2,
          lz * (1 - 0.25 * g)
        ])
      }
      polyline(m, path)
    }
  }
  neck(m, 0.26, -0.75, -1.45)
  m.v = m.v.map(([x, y, z]) => [x, y + 0.2, z] as V3)
  return m
}

// ---- Spaceships ------------------------------------------------------------------

/** A flying saucer: a lens-shaped hull with a dome, landing lights and a soft beam ring. */
export function saucer(): Mesh {
  const m = lathe(
    [
      [0, 0.55],
      [0.18, 0.53],
      [0.3, 0.45],
      [0.36, 0.3],
      [0.42, 0.18],
      [0.85, 0.08],
      [1.1, 0],
      [0.85, -0.1],
      [0.5, -0.2],
      [0.3, -0.24],
      [0, -0.25]
    ],
    24
  )
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const c: V3 = [Math.cos(a) * 0.95, -0.06, Math.sin(a) * 0.95]
    const light = ring([0, 0, 0], 0.05, 0.05, 6).map(
      ([x, y]) => [c[0] + x * Math.sin(a), c[1] + y, c[2] - x * Math.cos(a)] as V3
    )
    polyline(m, light, true)
  }
  merge(
    m,
    lathe(
      [
        [0.35, -0.4],
        [0.6, -0.75],
        [0.9, -1.1]
      ],
      16
    )
  )
  return m
}

/** A sleek delta-wing starfighter, nose forward (+z): a slim body, swept wings, a tail fin. */
export function delta(): Mesh {
  const body = lathe(
    [
      [0, 1.35],
      [0.07, 1.1],
      [0.14, 0.7],
      [0.19, 0.2],
      [0.2, -0.4],
      [0.17, -0.85],
      [0.12, -0.95]
    ],
    8
  )
  // The lathe stands up; lay it along z and flatten it a little.
  body.v = body.v.map(([x, y, z]) => [x, z * 0.6, y] as V3)
  const m = mesh()
  merge(m, body)
  for (const side of [-1, 1]) {
    // Swept wing: root along the body, tip far out and back.
    const front: V3 = [side * 0.16, -0.02, 0.55]
    const back: V3 = [side * 0.17, -0.02, -0.8]
    const tip: V3 = [side * 1.15, -0.08, -0.85]
    const tipBack: V3 = [side * 1.12, -0.08, -1.0]
    polyline(m, [front, tip, tipBack, back], true)
    // Panel lines across the wing.
    for (let i = 1; i <= 3; i++) {
      const f = i / 4
      polyline(m, [
        [front[0] + (tip[0] - front[0]) * f, -0.04, front[2] + (tip[2] - front[2]) * f],
        [back[0] + (tipBack[0] - back[0]) * f, -0.04, back[2] + (tipBack[2] - back[2]) * f]
      ])
    }
    // Engine ring at the back.
    polyline(
      m,
      ring([side * 0.1, 0, -0.95], 0.09, 0.07, 10).map(([x, y]) => [x, y, -0.95] as V3),
      true
    )
  }
  // Tail fin and cockpit canopy.
  polyline(
    m,
    [
      [0, 0.1, -0.35],
      [0, 0.55, -0.95],
      [0, 0.5, -1.05],
      [0, 0.1, -0.9]
    ],
    true
  )
  polyline(
    m,
    ring([0, 0, 0], 0.1, 0.32, 12).map(
      ([x, y]) => [x, 0.12 + Math.abs(x) * -0.4 + 0.04, 0.55 + y] as V3
    ),
    true
  )
  return m
}

/** A long cruiser: a six-sided armored hull, pointed nose, engine block and fins. */
export function cruiser(): Mesh {
  const m = lathe(
    [
      [0, 1.6],
      [0.12, 1.25],
      [0.26, 0.7],
      [0.3, 0.2],
      [0.3, -0.6],
      [0.36, -0.75],
      [0.36, -1.15],
      [0.28, -1.25],
      [0.2, -1.4]
    ],
    6
  )
  // The lathe stands up; lay it along z (nose forward).
  m.v = m.v.map(([x, y, z]) => [x, z, y] as V3)
  for (const side of [-1, 1]) {
    polyline(
      m,
      [
        [side * 0.3, 0, -0.35],
        [side * 0.85, -0.05, -0.95],
        [side * 0.85, -0.05, -1.15],
        [side * 0.36, 0, -1.1]
      ],
      true
    )
    // Engine nozzles.
    for (const dy of [-0.13, 0.13]) {
      polyline(
        m,
        ring([side * 0.13, dy, 0], 0.08, 0.08, 10).map(([x, y]) => [x, y, -1.45] as V3),
        true
      )
    }
  }
  polyline(
    m,
    [
      [0, 0.3, -0.5],
      [0, 0.65, -1.0],
      [0, 0.65, -1.15],
      [0, 0.36, -1.1]
    ],
    true
  )
  // Glowing bands around the hull.
  for (const z of [-0.3, 0.05, 0.4]) {
    polyline(
      m,
      ring([0, 0, 0], 0.36, 0.36, 16).map(([x, y]) => [x, y, z] as V3),
      true
    )
  }
  return m
}

/**
 * A geodesic orb: an icosahedron with every face split into four (`levels` times), pushed
 * out to a sphere. `warp` can then reshape the sphere's points (the heart uses it).
 */
export function geodesic(levels = 1, warp?: (p: V3) => V3): Mesh {
  const g = (1 + Math.sqrt(5)) / 2
  let v: V3[] = [
    [-1, g, 0],
    [1, g, 0],
    [-1, -g, 0],
    [1, -g, 0],
    [0, -1, g],
    [0, 1, g],
    [0, -1, -g],
    [0, 1, -g],
    [g, 0, -1],
    [g, 0, 1],
    [-g, 0, -1],
    [-g, 0, 1]
  ]
  let faces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1]
  ]
  const unit = (p: V3): V3 => {
    const l = Math.hypot(...p)
    return [p[0] / l, p[1] / l, p[2] / l]
  }
  v = v.map(unit)
  const mids = new Map<string, number>()
  const mid = (a: number, b: number): number => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    let i = mids.get(key)
    if (i === undefined) {
      i = v.length
      v.push(unit([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2]))
      mids.set(key, i)
    }
    return i
  }
  for (let level = 0; level < levels; level++) {
    faces = faces.flatMap(([a, b, c]) => {
      const ab = mid(a, b)
      const bc = mid(b, c)
      const ca = mid(c, a)
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca]
      ]
    })
  }
  const m = mesh()
  m.v = warp ? v.map(warp) : v
  const seen = new Set<string>()
  for (const f of faces) {
    for (let i = 0; i < 3; i++) {
      const a = f[i]
      const b = f[(i + 1) % 3]
      const key = a < b ? `${a},${b}` : `${b},${a}`
      if (!seen.has(key)) {
        seen.add(key)
        m.e.push([a, b])
      }
    }
  }
  return m
}

/**
 * How far the heart's outline is from its middle, at each of 360 angles (0 = right, 90 = up),
 * scaled so the tip is at 1. Found by casting rays at the classic heart curve.
 */
const HEART_REACH: number[] = (() => {
  const outline: [number, number][] = []
  for (let i = 0; i < 200; i++) {
    const t = (i / 200) * Math.PI * 2
    outline.push([
      16 * Math.sin(t) ** 3,
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    ])
  }
  const cy = -1
  const out: number[] = []
  for (let deg = 0; deg < 360; deg++) {
    const a = (deg * Math.PI) / 180
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    let far = 0
    for (let i = 0; i < outline.length; i++) {
      const [x1, y1] = outline[i]
      const [x2, y2] = outline[(i + 1) % outline.length]
      // Ray from (0, cy) along (dx, dy) against the edge from p1 to p2.
      const ex = x2 - x1
      const ey = y2 - y1
      const den = dx * ey - dy * ex
      if (Math.abs(den) < 1e-9) continue
      const qx = x1
      const qy = y1 - cy
      const tRay = (qx * ey - qy * ex) / den
      const u = (qx * dy - qy * dx) / den
      if (tRay > 0 && u >= 0 && u <= 1) far = Math.max(far, tRay)
    }
    out.push(far / 16)
  }
  return out
})()

/** A faceted 3D heart: a geodesic orb pressed into a heart shape, plump in the middle. */
export function heart(): Mesh {
  return geodesic(2, ([x, y, z]) => {
    const deg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360) % 360
    const r = HEART_REACH[deg]
    // Plump at the top, tapering toward the point at the bottom, like a puffed-up heart.
    const below = Math.max(0, -y)
    const depth = 0.42 * (1 - 0.75 * below * below)
    return [x * r, y * r + 0.06, z * depth]
  })
}

/** Merkaba: two tetrahedra through each other, a star in 3D. */
export function merkaba(): Mesh {
  const m = mesh()
  for (const sgn of [1, -1]) {
    const t: V3[] = [
      [sgn, sgn, sgn],
      [-sgn, -sgn, sgn],
      [-sgn, sgn, -sgn],
      [sgn, -sgn, -sgn]
    ].map(([x, y, z]) => [x * 0.62, y * 0.62, z * 0.62] as V3)
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) polyline(m, [t[i], t[j]])
  }
  // A ring around its waist.
  polyline(
    m,
    ring([0, 0, 0], 0.88, 0.88, 32).map(([x, y]) => [x, 0, y] as V3),
    true
  )
  return m
}

/** A trefoil knot: one tube tied in a knot that can never come undone. */
export function knot(): Mesh {
  const path: V3[] = []
  for (let i = 0; i <= 180; i++) {
    const a = (i / 180) * Math.PI * 2
    path.push([
      (Math.sin(a) + 2 * Math.sin(2 * a)) * 0.28,
      (Math.cos(a) - 2 * Math.cos(2 * a)) * 0.28,
      -Math.sin(3 * a) * 0.28
    ])
  }
  return tube(path, () => 0.1, 6, 2)
}

/** A tesseract: a 4D cube, turning through the fourth dimension, seen as its 3D shadow. */
export function tesseract(T: number): Mesh {
  const m = mesh()
  const a = T * 0.6
  const b = T * 0.37
  const pts: V3[] = []
  for (let i = 0; i < 16; i++) {
    let x = i & 1 ? 1 : -1
    const y = i & 2 ? 1 : -1
    let z = i & 4 ? 1 : -1
    let w = i & 8 ? 1 : -1
    // Turn in the x–w and z–w planes.
    ;[x, w] = [x * Math.cos(a) - w * Math.sin(a), x * Math.sin(a) + w * Math.cos(a)]
    ;[z, w] = [z * Math.cos(b) - w * Math.sin(b), z * Math.sin(b) + w * Math.cos(b)]
    const k = 1.6 / (3 - w)
    pts.push([x * k * 0.8, y * k * 0.8, z * k * 0.8])
  }
  m.v = pts
  for (let i = 0; i < 16; i++) {
    for (let bit = 1; bit < 16; bit <<= 1) if (!(i & bit)) m.e.push([i, i | bit])
  }
  return m
}

/** A surface as a net of lines: `at(u, v)` gives its point, with u and v from 0 to 1. */
function net(at: (u: number, v: number) => V3, us: number, vs: number): Mesh {
  const m = mesh()
  for (let i = 0; i <= us; i++)
    polyline(
      m,
      Array.from({ length: vs + 1 }, (_, j) => at(i / us, j / vs))
    )
  for (let j = 0; j <= vs; j++)
    polyline(
      m,
      Array.from({ length: us + 1 }, (_, i) => at(i / us, j / vs))
    )
  return m
}

type V4 = [number, number, number, number]

/** Turn a 4D point through the fourth dimension, then flatten it to its 3D shadow. */
function shadow([x, y, z, w]: V4, a: number, b: number, size: number): V3 {
  const x1 = x * Math.cos(a) - w * Math.sin(a)
  const w1 = x * Math.sin(a) + w * Math.cos(a)
  const y1 = y * Math.cos(b) - w1 * Math.sin(b)
  const w2 = y * Math.sin(b) + w1 * Math.cos(b)
  const k = size / (2.2 - w2)
  return [x1 * k, y1 * k, z * k]
}

/** The 24-cell: a perfect 4D crystal with nothing like it in 3D. */
export function hyperdiamond(T: number): Mesh {
  const m = mesh()
  const pts: V4[] = []
  // Every way to put +1 or -1 in two of the four places.
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const p: V4 = [0, 0, 0, 0]
          p[i] = a * Math.SQRT1_2
          p[j] = b * Math.SQRT1_2
          pts.push(p)
        }
  for (const p of pts) pt(m, shadow(p, T * 0.5, T * 0.31, 2.15))
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      if (Math.abs(Math.hypot(...pts[i].map((c, k) => c - pts[j][k])) - 1) < 0.01) edge(m, i, j)
  return m
}

/** A donut that lives in 4D: as it turns, its inside flows through to its outside. */
export function hyperdonut(T: number): Mesh {
  return net(
    (u, v) => {
      const a = u * Math.PI * 2
      const b = v * Math.PI * 2
      const q = Math.SQRT1_2
      return shadow(
        [q * Math.cos(a), q * Math.cos(b), q * Math.sin(b), q * Math.sin(a)],
        T * 0.5,
        0,
        2.15
      )
    },
    24,
    24
  )
}

/** A Mobius strip: a band with a half twist, so it has only one side. */
export function mobius(): Mesh {
  return net(
    (u, v) => {
      const a = u * Math.PI * 2
      const across = (v - 0.5) * 0.75
      const r = 0.78 + across * Math.cos(a / 2)
      return [r * Math.cos(a), across * Math.sin(a / 2), r * Math.sin(a)]
    },
    48,
    5
  )
}

/** A Klein bottle: a surface with no inside or outside, a figure 8 twisted into a ring. */
export function klein(): Mesh {
  return net(
    (u, v) => {
      const a = u * Math.PI * 2
      const b = v * Math.PI * 2
      const p = Math.sin(b) * 0.42
      const q = Math.sin(2 * b) * 0.26
      const r = 0.68 + p * Math.cos(a / 2) - q * Math.sin(a / 2)
      return [r * Math.cos(a), p * Math.sin(a / 2) + q * Math.cos(a / 2), r * Math.sin(a)]
    },
    36,
    20
  )
}

/** An alien machine: three rings, one inside the other, each turning its own way. */
export function gyroscope(T: number): Mesh {
  const m = geodesic(1, ([x, y, z]) => [x * 0.24, y * 0.24, z * 0.24])
  const rings: [number, number, number][] = [
    // How big, how fast, which way it leans.
    [1.08, 0.5, 0],
    [0.82, -0.8, 1.1],
    [0.57, 1.2, 2.2]
  ]
  for (const [R, speed, lean] of rings) {
    const a = T * speed + lean
    const place = (x: number, y: number, z: number): V3 => {
      // Spin around a line in the ring's own flat, then lean.
      const y1 = y * Math.cos(a) - z * Math.sin(a)
      const z1 = y * Math.sin(a) + z * Math.cos(a)
      return [
        x * Math.cos(lean) - y1 * Math.sin(lean),
        x * Math.sin(lean) + y1 * Math.cos(lean),
        z1
      ]
    }
    const steps = 40
    const edges = [
      [R, -0.05],
      [R, 0.05],
      [R - 0.1, 0.05],
      [R - 0.1, -0.05]
    ].map(([r, z]) =>
      polyline(
        m,
        Array.from({ length: steps }, (_, i) => {
          const b = (i / steps) * Math.PI * 2
          return place(Math.cos(b) * r, Math.sin(b) * r, z)
        }),
        true
      )
    )
    // Notches around the band.
    for (let i = 0; i < steps; i += 2)
      for (let k = 0; k < 4; k++) edge(m, edges[k][i], edges[(k + 1) % 4][i])
  }
  return m
}

/** A cluster of six-sided crystals growing out from the middle. */
export function crystals(): Mesh {
  const m = mesh()
  const grow = (yaw: number, up: number, len: number, r: number): void => {
    const d: V3 = [Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)]
    const a: V3 = [-Math.sin(yaw), 0, Math.cos(yaw)]
    const b = cross(d, a)
    const around = (dist: number, size: number): number[] =>
      polyline(
        m,
        Array.from({ length: 6 }, (_, k): V3 => {
          const t = (k / 6) * Math.PI * 2
          const c = Math.cos(t) * size
          const e = Math.sin(t) * size
          return [0, 1, 2].map((i) => d[i] * dist + a[i] * c + b[i] * e) as V3
        }),
        true
      )
    const low = around(0.08, r * 0.6)
    const mid = around(len * 0.35, r)
    const top = around(len * 0.75, r * 0.92)
    const tip = pt(m, [d[0] * len, d[1] * len, d[2] * len])
    for (let k = 0; k < 6; k++) {
      edge(m, low[k], mid[k])
      edge(m, mid[k], top[k])
      edge(m, top[k], tip)
    }
  }
  // One tall crystal up and one down, with two crowns of smaller ones between.
  grow(0, Math.PI / 2, 1.15, 0.2)
  grow(0, -Math.PI / 2, 0.95, 0.17)
  for (let i = 0; i < 5; i++) {
    grow((i / 5) * Math.PI * 2, 0.62, i % 2 ? 0.85 : 1.02, 0.15)
    grow(((i + 0.5) / 5) * Math.PI * 2, -0.45, i % 2 ? 0.9 : 0.72, 0.13)
  }
  return m
}

/** A pyramid that floats in pieces, with its top lifted off and rings around it. */
export function pyramid(): Mesh {
  const m = mesh()
  const square = (y: number, r: number): number[] =>
    polyline(
      m,
      [
        [r, y, r],
        [-r, y, r],
        [-r, y, -r],
        [r, y, -r]
      ],
      true
    )
  /** A slice of a pyramid between two heights, with courses of stone. */
  const slice = (y0: number, r0: number, y1: number, r1: number, courses: number): void => {
    let prev = square(y0, r0)
    for (let i = 1; i <= courses; i++) {
      const f = i / courses
      const next = square(y0 + (y1 - y0) * f, r0 + (r1 - r0) * f)
      for (let k = 0; k < 4; k++) edge(m, prev[k], next[k])
      prev = next
    }
  }
  slice(-0.35, 0.72, 0.22, 0.34, 5)
  slice(0.36, 0.3, 0.8, 0.004, 3)
  slice(-0.48, 0.62, -0.95, 0.004, 3)
  for (const [y, r] of [
    [0.29, 0.62],
    [-0.415, 1.12],
    [-0.415, 1.04]
  ])
    polyline(
      m,
      ring([0, y, 0], r, r, 40).map(([x, z]): V3 => [x, y, z - y]),
      true
    )
  return m
}

/** A star with a spike on every face of a 20-sided ball. */
export function spikes(): Mesh {
  const m = mesh()
  const g = (1 + Math.sqrt(5)) / 2
  const size = 0.5 / Math.hypot(1, g)
  const ball: V3[] = []
  for (const a of [-1, 1]) for (const b of [-g, g]) ball.push([0, a, b], [a, b, 0], [b, 0, a])
  const near = (p: V3, q: V3): boolean =>
    Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - 2) < 0.01
  for (const [x, y, z] of ball) pt(m, [x * size, y * size, z * size])
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++) {
      if (!near(ball[i], ball[j])) continue
      edge(m, i, j)
      for (let k = j + 1; k < 12; k++) {
        if (!near(ball[i], ball[k]) || !near(ball[j], ball[k])) continue
        const c = [0, 1, 2].map((a) => ball[i][a] + ball[j][a] + ball[k][a]) as V3
        const far = 1.15 / Math.hypot(...c)
        const tip = pt(m, [c[0] * far, c[1] * far, c[2] * far])
        for (const corner of [i, j, k]) edge(m, corner, tip)
      }
    }
  return m
}

/** Two funnels joined at a narrow throat, their lines twisting on the way through. */
export function wormhole(): Mesh {
  return net(
    (u, v) => {
      const y = (v - 0.5) * 2
      const r = 0.2 + 0.78 * Math.abs(y) ** 2.2
      const a = u * Math.PI * 2 + y * 1.3
      return [Math.cos(a) * r, y * 0.66, Math.sin(a) * r]
    },
    24,
    18
  )
}

/** Alien DNA: three strands instead of two, joined by triangles. */
export function helix(): Mesh {
  const m = mesh()
  const strand = (k: number, f: number): V3 => {
    const a = f * Math.PI * 3.2 + (k / 3) * Math.PI * 2
    return [Math.cos(a) * 0.42, (f - 0.5) * 2.1, Math.sin(a) * 0.42]
  }
  for (let k = 0; k < 3; k++)
    merge(
      m,
      tube(
        Array.from({ length: 61 }, (_, i) => strand(k, i / 60)),
        () => 0.05,
        4,
        2
      )
    )
  for (let i = 0; i <= 15; i++)
    polyline(m, [strand(0, i / 15), strand(1, i / 15), strand(2, i / 15)], true)
  return m
}

/** A huge mothership: a wide layered disc with a ring of lights and a glowing core. */
export function mothership(): Mesh {
  const m = lathe(
    [
      [0, 0.32],
      [0.25, 0.28],
      [0.45, 0.14],
      [1.05, 0.04],
      [1.1, 0],
      [1.05, -0.05],
      [0.7, -0.12],
      [0.4, -0.2],
      [0, -0.24]
    ],
    24
  )
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    polyline(
      m,
      ring([0, 0, 0], 0.05, 0.05, 6).map(
        ([x, y]) => [Math.cos(a) * 0.82 + x, -0.1, Math.sin(a) * 0.82 + y] as V3
      ),
      true
    )
  }
  polyline(
    m,
    ring([0, 0, 0], 0.55, 0.55, 24).map(([x, y]) => [x, 0.08, y] as V3),
    true
  )
  return m
}

/** A ring ship: a spinning ring around a core, held by spokes. */
export function ringship(): Mesh {
  const path: V3[] = []
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2
    path.push([Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95])
  }
  const m = tube(path, () => 0.1, 6, 1)
  merge(
    m,
    lathe(
      [
        [0, 0.5],
        [0.12, 0.42],
        [0.2, 0.2],
        [0.2, -0.2],
        [0.12, -0.42],
        [0, -0.5]
      ],
      10
    )
  )
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    polyline(m, [
      [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2],
      [Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85]
    ])
  }
  return m
}

// ---- Balloons and airships -------------------------------------------------------

/** A box from corner to corner, as its twelve edges. */
function box(m: Mesh, [x1, y1, z1]: V3, [x2, y2, z2]: V3): void {
  const at = (y: number): number[] =>
    polyline(
      m,
      [
        [x1, y, z1],
        [x2, y, z1],
        [x2, y, z2],
        [x1, y, z2]
      ],
      true
    )
  const low = at(y1)
  at(y2).forEach((id, i) => edge(m, id, low[i]))
}

/** A hot air balloon: panels up to the crown, a zigzag band, ropes, a flame and a basket. */
export function balloon(sides = 16): Mesh {
  const m = lathe(
    [
      [0, 1.15],
      [0.27, 1.1],
      [0.52, 0.94],
      [0.69, 0.68],
      [0.74, 0.4],
      [0.68, 0.12],
      [0.52, -0.15],
      [0.33, -0.38],
      [0.18, -0.54]
    ],
    sides
  )
  const around = (r: number, y: number, k: number): V3 => {
    const a = (k / sides) * Math.PI * 2
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  const zigzag: V3[] = []
  for (let k = 0; k < sides; k++) zigzag.push(k % 2 ? around(0.7, 0.66, k) : around(0.75, 0.41, k))
  polyline(m, zigzag, true)
  // The basket, with a woven band, hanging on four ropes.
  box(m, [-0.15, -1.15, -0.15], [0.15, -0.9, 0.15])
  for (const y of [-0.98, -1.06])
    polyline(
      m,
      [
        [-0.15, y, -0.15],
        [0.15, y, -0.15],
        [0.15, y, 0.15],
        [-0.15, y, 0.15]
      ],
      true
    )
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      polyline(m, [
        [x * 0.127, -0.54, z * 0.127],
        [x * 0.15, -0.9, z * 0.15]
      ])
  // The burner's flame.
  merge(
    m,
    lathe(
      [
        [0, -0.52],
        [0.05, -0.68],
        [0, -0.76]
      ],
      4
    )
  )
  return m
}

/** Three balloons at different heights and distances. */
export function balloons(): Mesh {
  const m = mesh()
  const spots: [number, V3][] = [
    [0.58, [-0.5, 0.2, 0.25]],
    [0.46, [0.52, 0.55, -0.3]],
    [0.38, [0.3, -0.62, 0.45]]
  ]
  for (const [size, [dx, dy, dz]] of spots) {
    const one = balloon(12)
    one.v = one.v.map(([x, y, z]) => [x * size + dx, y * size + dy, z * size + dz] as V3)
    merge(m, one)
  }
  return m
}

/** A long gas bag lying along z, nose forward (+z), from [radius, distance] pairs. */
function gasbag(profile: [number, number][], sides: number, up: number): Mesh {
  const m = lathe(profile, sides)
  m.v = m.v.map(([x, y, z]) => [x, z + up, y] as V3)
  return m
}

/** A propeller facing along z: a ring with crossed blades. */
function propeller(m: Mesh, [x, y, z]: V3, r: number): void {
  polyline(m, ring([x, y, z], r, r, 12), true)
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const c = Math.cos(a) * r
    const q = Math.sin(a) * r
    polyline(m, [
      [x - c, y - q, z],
      [x + c, y + q, z]
    ])
  }
}

/** An airship: a long ribbed hull with tail fins, a cabin with windows, and propellers. */
export function airship(): Mesh {
  const up = 0.14
  const m = gasbag(
    [
      [0, 1.2],
      [0.15, 1.1],
      [0.27, 0.88],
      [0.35, 0.55],
      [0.38, 0.15],
      [0.37, -0.25],
      [0.29, -0.65],
      [0.17, -0.95],
      [0, -1.2]
    ],
    12,
    up
  )
  // Four tail fins: top, bottom and both sides.
  for (const [dx, dy] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0]
  ]) {
    const at = (r: number, z: number): V3 => [dx * r, dy * r + up, z]
    polyline(m, [at(0.28, -0.68), at(0.5, -0.98), at(0.5, -1.2), at(0.08, -1.1)], true)
    polyline(m, [at(0.14, -1), at(0.5, -1.09)])
  }
  // The cabin underneath, with a slanted front and a row of windows on each side.
  const top = up - 0.34
  const low = top - 0.2
  for (const x of [-0.11, 0.11]) {
    polyline(
      m,
      [
        [x, top, 0.5],
        [x, low, 0.38],
        [x, low, -0.2],
        [x, top, -0.3]
      ],
      true
    )
    for (let i = 0; i < 5; i++) {
      const z = 0.3 - i * 0.11
      polyline(
        m,
        [
          [x, top - 0.05, z],
          [x, top - 0.13, z],
          [x, top - 0.13, z - 0.07],
          [x, top - 0.05, z - 0.07]
        ],
        true
      )
    }
  }
  for (const [y, z] of [
    [low, 0.38],
    [low, -0.2],
    [top, 0.5],
    [top, -0.3]
  ])
    polyline(m, [
      [-0.11, y, z],
      [0.11, y, z]
    ])
  for (const side of [-1, 1]) {
    polyline(m, [
      [side * 0.11, top - 0.08, -0.2],
      [side * 0.32, top - 0.08, -0.25]
    ])
    propeller(m, [side * 0.32, top - 0.08, -0.25], 0.11)
  }
  return m
}

/** A storybook sky ship: a wooden sailing hull hanging by ropes from a gas bag. */
export function skyship(): Mesh {
  const up = 0.55
  const m = gasbag(
    [
      [0, 1.1],
      [0.2, 0.92],
      [0.34, 0.6],
      [0.4, 0.15],
      [0.38, -0.3],
      [0.28, -0.7],
      [0.14, -0.95],
      [0, -1.02]
    ],
    10,
    up
  )
  // The hull: ribs from rail to keel to rail, narrowing to the bow, higher at both ends.
  const ribs: [number, number, number, number][] = [
    // distance, half width, rail height, keel height
    [0.95, 0.01, -0.28, -0.42],
    [0.7, 0.13, -0.36, -0.68],
    [0.35, 0.22, -0.42, -0.82],
    [-0.05, 0.25, -0.43, -0.86],
    [-0.45, 0.23, -0.4, -0.82],
    [-0.8, 0.17, -0.26, -0.66]
  ]
  let last: number[] | null = null
  for (const [z, half, rail, keel] of ribs) {
    const mid = keel + (rail - keel) * 0.4
    const ids = polyline(m, [
      [-half, rail, z],
      [-half * 0.8, mid, z],
      [0, keel, z],
      [half * 0.8, mid, z],
      [half, rail, z]
    ])
    edge(m, ids[0], ids[4])
    const before = last
    if (before) ids.forEach((id, i) => edge(m, id, before[i]))
    last = ids
  }
  // Bowsprit, portholes, ropes up to the bag, the rudder and the propeller.
  polyline(m, [
    [0, -0.28, 0.95],
    [0, -0.14, 1.2]
  ])
  for (const side of [-1, 1]) {
    for (const z of [0.3, 0.05, -0.2, -0.45])
      polyline(
        m,
        ring([0, 0, 0], 0.045, 0.045, 8).map(([a, b]) => [side * 0.235, -0.54 + b, z + a] as V3),
        true
      )
    for (const [z, half, rail] of ribs.slice(1))
      polyline(m, [
        [side * half, rail, z],
        [side * 0.27, up - 0.24, z * 0.85]
      ])
  }
  polyline(
    m,
    [
      [0, -0.4, -0.8],
      [0, -0.4, -1.02],
      [0, -0.78, -1.02],
      [0, -0.66, -0.8]
    ],
    true
  )
  propeller(m, [0, -0.56, -1.08], 0.17)
  return m
}

export const WIRE_MODELS = [
  { value: 'skull', label: 'Skull' },
  { value: 'heart', label: 'Heart' },
  { value: 'alien', label: 'Gray alien' },
  { value: 'face', label: 'Face' },
  { value: 'saucer', label: 'Flying saucer' },
  { value: 'delta', label: 'Starfighter' },
  { value: 'cruiser', label: 'Cruiser' },
  { value: 'mothership', label: 'Mothership' },
  { value: 'ringship', label: 'Ring ship' },
  { value: 'balloon', label: 'Hot air balloon' },
  { value: 'balloons', label: 'Three balloons' },
  { value: 'airship', label: 'Airship' },
  { value: 'skyship', label: 'Sky ship' },
  { value: 'geodesic', label: 'Geodesic orb' },
  { value: 'merkaba', label: 'Star tetrahedron' },
  { value: 'knot', label: 'Endless knot' },
  { value: 'tesseract', label: 'Tesseract (4D cube)' },
  { value: 'hyperdiamond', label: 'Hyperdiamond (4D crystal)' },
  { value: 'hyperdonut', label: 'Hyperdonut (4D donut)' },
  { value: 'mobius', label: 'Mobius strip' },
  { value: 'klein', label: 'Klein bottle' },
  { value: 'gyroscope', label: 'Alien gyroscope' },
  { value: 'crystals', label: 'Crystal cluster' },
  { value: 'pyramid', label: 'Floating pyramid' },
  { value: 'spikes', label: 'Spiked star' },
  { value: 'wormhole', label: 'Wormhole' },
  { value: 'helix', label: 'Alien DNA' }
] as const

const BUILDERS: Record<string, () => Mesh> = {
  skull,
  heart,
  alien: grayAlien,
  face: femaleFace,
  saucer,
  delta,
  cruiser,
  mothership,
  ringship,
  balloon: () => balloon(),
  balloons,
  airship,
  skyship,
  geodesic: () => geodesic(),
  merkaba,
  knot,
  mobius,
  klein,
  crystals,
  pyramid,
  spikes,
  wormhole,
  helix
}

/** These change shape as they turn (through 4D, or part by part): built every frame. */
const MOVING: Record<string, (T: number) => Mesh> = {
  tesseract,
  hyperdiamond,
  hyperdonut,
  gyroscope
}

const models = new Map<string, Mesh>()
function model(name: string, T: number): Mesh {
  const moving = MOVING[name]
  if (moving) return moving(T)
  let m = models.get(name)
  if (!m) {
    m = (BUILDERS[name] ?? skull)()
    models.set(name, m)
  }
  return m
}

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

/** How a model is turned at time T, for the layer's motion. */
export function motionAngles(
  layer: Layer,
  T: number
): { yaw: number; pitch: number; roll: number; bob: number } {
  const motion = s(layer, 'motion')
  const tilt = ((n(layer, 'tilt') || 0) * Math.PI) / 180
  const turnDeg = ((n(layer, 'turn') || 0) * Math.PI) / 180
  const bank = ((n(layer, 'roll') || 0) * Math.PI) / 180
  switch (motion) {
    case 'spin':
      return { yaw: turnDeg + T * 0.5, pitch: tilt, roll: bank, bob: 0 }
    case 'hover':
      return {
        yaw: turnDeg + Math.sin(T * 0.4) * 0.5,
        pitch: tilt + Math.sin(T * 0.7) * 0.08,
        roll: bank + Math.sin(T * 0.55) * 0.08,
        bob: Math.sin(T * 1.1) * 0.06
      }
    case 'tumble':
      return { yaw: turnDeg + T * 0.45, pitch: tilt + T * 0.3, roll: bank + T * 0.2, bob: 0 }
    default:
      return { yaw: turnDeg, pitch: tilt, roll: bank, bob: 0 }
  }
}

export function viewFor(
  layer: Layer,
  w: number,
  h: number,
  T: number,
  env: number,
  unit = 1
): View {
  const base = Math.min(w, h)
  const a = motionAngles(layer, T)
  const scale = ((n(layer, 'size') * base) / 2 / unit) * (1 + (n(layer, 'pulse') || 0) * 0.3 * env)
  return {
    cx: n(layer, 'x') * w,
    cy: n(layer, 'y') * h - a.bob * scale,
    scale,
    yaw: a.yaw,
    pitch: a.pitch,
    roll: a.roll,
    width: Math.max(0.6, (n(layer, 'thickness') || 0.3) * base * 0.006),
    glow: n(layer, 'glow'),
    near: s(layer, 'color'),
    far: s(layer, 'color2'),
    rainbow: s(layer, 'colors') === 'rainbow',
    hue: (T * 30) % 360,
    fade: Number.isFinite(n(layer, 'fade')) ? n(layer, 'fade') : 0.5
  }
}

export function drawWire(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation
  drawMesh(ctx, model(s(layer, 'model'), T), viewFor(layer, w, h, T, env, 1.2))
}

export function wireBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const r = (n(layer, 'size') * Math.min(w, h)) / 2
  return { x: n(layer, 'x') * w - r, y: n(layer, 'y') * h - r, w: r * 2, h: r * 2 }
}
