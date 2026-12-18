// Fractals drawn with math. Two kinds:
// - Escape-time (Mandelbrot, Julia): every pixel is iterated, drawn at a lower resolution
//   into an offscreen canvas and scaled up smoothly. They fill the whole frame.
// - Line fractals (tree, Koch snowflake, Sierpinski triangle, dragon curve): neon lines.
import type { Layer } from './project.svelte'

export const FRACTAL_TYPES = [
  { value: 'mandelbrot', label: 'Mandelbrot zoom' },
  { value: 'julia', label: 'Julia (morphing)' },
  { value: 'tree', label: 'Fractal tree' },
  { value: 'koch', label: 'Koch snowflake' },
  { value: 'sierpinski', label: 'Sierpinski triangle' },
  { value: 'dragon', label: 'Dragon curve' }
] as const

/** Fractals that fill the whole frame (no position or size). */
export const FULL_FRAME = ['mandelbrot', 'julia']

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

// ---- Colors ----------------------------------------------------------------------

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function hsl(h: number, sat: number, l: number): [number, number, number] {
  const a = sat * Math.min(l, 1 - l)
  const f = (k: number): number => {
    const x = (k + h / 30) % 12
    return Math.round(255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1))))
  }
  return [f(0), f(8), f(4)]
}

/** Color at position `u` (0..1, wraps), in rainbow or blending the layer's two colors. */
function paletteAt(layer: Layer, u: number, shift: number): [number, number, number] {
  const v = (((u + shift) % 1) + 1) % 1
  if (s(layer, 'colors') === 'rainbow') return hsl(v * 360, 0.95, 0.58)
  const a = rgb(s(layer, 'color'))
  const b = rgb(s(layer, 'color2'))
  const m = 0.5 - 0.5 * Math.cos(v * Math.PI * 2)
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * m)) as [number, number, number]
}

const css = ([r, g, b]: [number, number, number]): string => `rgb(${r},${g},${b})`

// ---- Escape-time fractals --------------------------------------------------------

let buffer: HTMLCanvasElement | null = null

/** A famous spot on the Mandelbrot set's edge ("seahorse valley"), full of detail. */
const TARGET = { x: -0.743643887037151, y: 0.13182590420533 }

function drawEscape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  T: number,
  env: number
): void {
  // Draw at up to 480 px wide and scale up: smooth enough, and fast enough for video.
  const rw = Math.max(64, Math.min(480, Math.ceil(w / 2)))
  const rh = Math.max(36, Math.round((rw * h) / w))
  if (!buffer) buffer = document.createElement('canvas')
  if (buffer.width !== rw || buffer.height !== rh) {
    buffer.width = rw
    buffer.height = rh
  }
  const bctx = buffer.getContext('2d')!
  const img = bctx.createImageData(rw, rh)
  const data = img.data

  const julia = s(layer, 'fractal') === 'julia'
  const detail = n(layer, 'detail')
  const still = s(layer, 'motion') === 'static'
  // Zoom in and back out again, so the loop never jumps.
  const deep = 2 + detail * 2.5 // how far it zooms: 10^2 .. 10^4.5
  const zoomPow = julia ? 0 : still ? deep * 0.5 : deep * (0.5 - 0.5 * Math.cos(T * 0.12))
  const scale = (julia ? 3 : 3.2) / Math.pow(10, zoomPow) / (n(layer, 'size') || 1)
  const cx = julia ? 0 : TARGET.x
  const cy = julia ? 0 : TARGET.y
  const maxIter = Math.round(50 + 30 * zoomPow + detail * 60)
  // Julia: c travels around a circle, so the shape keeps morphing.
  // Kept between angles where the Julia set stays connected and lacy.
  const ang = 2.2 + (still ? 0 : 0.6 * Math.sin(T * 0.2))
  const jx = 0.7885 * Math.cos(ang)
  const jy = 0.7885 * Math.sin(ang)

  // Precomputed colors for speed; the bands slowly cycle (and flash on the beat).
  const LUT = 512
  const lut = new Uint8ClampedArray(LUT * 3)
  const shift = still ? 0 : T * 0.05
  for (let i = 0; i < LUT; i++) {
    const c = paletteAt(layer, i / LUT, shift)
    lut[i * 3] = c[0]
    lut[i * 3 + 1] = c[1]
    lut[i * 3 + 2] = c[2]
  }
  const bright = 1 + (n(layer, 'pulse') || 0) * 0.6 * env
  const bands = 0.035

  const aspect = rw / rh
  let p = 0
  for (let py = 0; py < rh; py++) {
    const y0 = cy + (py / rh - 0.5) * scale
    for (let px = 0; px < rw; px++) {
      const x0 = cx + (px / rw - 0.5) * scale * aspect
      let x = julia ? x0 : 0
      let y = julia ? y0 : 0
      const ax = julia ? jx : x0
      const ay = julia ? jy : y0
      let i = 0
      let x2 = x * x
      let y2 = y * y
      while (x2 + y2 < 256 && i < maxIter) {
        y = 2 * x * y + ay
        x = x2 - y2 + ax
        x2 = x * x
        y2 = y * y
        i++
      }
      if (i >= maxIter) {
        // Inside the set: black (transparent with Screen or Add blending).
        data[p] = data[p + 1] = data[p + 2] = 0
      } else {
        const mu = i + 1 - Math.log2(Math.log(x2 + y2) / 2)
        const k = (Math.floor(mu * bands * LUT) % LUT) * 3
        // Fade the outermost bands to black, so the edges glow like neon.
        const fade = Math.min(1, (mu / 18) ** 2) * bright
        data[p] = lut[k] * fade
        data[p + 1] = lut[k + 1] * fade
        data[p + 2] = lut[k + 2] * fade
      }
      data[p + 3] = 255
      p += 4
    }
  }
  bctx.putImageData(img, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(buffer, 0, 0, w, h)
}

// ---- Line fractals ---------------------------------------------------------------

type Pt = [number, number]

interface Pen {
  ctx: CanvasRenderingContext2D
  layer: Layer
  width: number
  glow: number
  base: number
  shift: number
}

function neonStroke(pen: Pen, color: string, width = pen.width): void {
  const { ctx } = pen
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.shadowColor = color
  ctx.shadowBlur = pen.base * 0.02 * pen.glow
  ctx.stroke()
}

/** Draw a long path in short pieces, each piece colored by how far along it is. */
function colorPath(pen: Pen, pts: Pt[], upTo = pts.length): void {
  const { ctx } = pen
  const pieces = Math.min(64, Math.max(1, Math.floor(upTo / 4)))
  const per = Math.ceil(upTo / pieces)
  for (let k = 0; k < pieces; k++) {
    const a = k * per
    const b = Math.min(upTo - 1, a + per)
    if (b <= a) break
    ctx.beginPath()
    ctx.moveTo(pts[a][0], pts[a][1])
    for (let i = a + 1; i <= b; i++) ctx.lineTo(pts[i][0], pts[i][1])
    neonStroke(pen, css(paletteAt(pen.layer, k / pieces, pen.shift)))
  }
}

function tree(pen: Pen, R: number, depth: number, T: number, motion: string): void {
  const { ctx } = pen
  // Grow: branches appear level by level, then the cycle repeats.
  const shown =
    motion === 'build' || motion === 'grow' ? ((T * 0.35) % 1.25) * (depth + 1) : depth + 1
  const sway = motion === 'static' ? 0 : Math.sin(T * 0.9) * 0.08
  const spread = 0.42
  const branch = (x: number, y: number, len: number, ang: number, d: number): void => {
    if (d > depth || d > shown) return
    const part = Math.min(1, shown - d)
    const x2 = x + Math.sin(ang) * len * part
    const y2 = y - Math.cos(ang) * len * part
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x2, y2)
    neonStroke(
      pen,
      css(paletteAt(pen.layer, d / (depth + 1), pen.shift)),
      Math.max(0.6, pen.width * (1 - d / (depth + 2)) * 1.6)
    )
    if (part < 1) return
    const tw = sway * (1 + d * 0.4)
    branch(x2, y2, len * 0.72, ang - spread + tw, d + 1)
    branch(x2, y2, len * 0.72, ang + spread + tw, d + 1)
  }
  branch(0, R, R * 0.5, 0, 0)
}

function kochPoints(level: number, R: number): Pt[] {
  let pts: Pt[] = [0, 1, 2, 3].map((i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 3
    return [Math.cos(a) * R, Math.sin(a) * R]
  })
  for (let l = 0; l < level; l++) {
    const next: Pt[] = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i]
      const [bx, by] = pts[i + 1]
      const dx = (bx - ax) / 3
      const dy = (by - ay) / 3
      const p1: Pt = [ax + dx, ay + dy]
      const p3: Pt = [ax + 2 * dx, ay + 2 * dy]
      // Bump outward: rotate the middle third by −60°.
      const c = Math.cos(-Math.PI / 3)
      const sn = Math.sin(-Math.PI / 3)
      const p2: Pt = [p1[0] + dx * c - dy * sn, p1[1] + dx * sn + dy * c]
      next.push(p1, p2, p3, pts[i + 1])
    }
    pts = next
  }
  return pts
}

function sierpinski(pen: Pen, R: number, level: number, T: number, motion: string): void {
  const { ctx } = pen
  const corner = (i: number): Pt => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 3
    return [Math.cos(a) * R, Math.sin(a) * R]
  }
  let A = corner(0)
  let B = corner(1)
  let C = corner(2)
  if (motion !== 'static') {
    // Endless zoom toward the bottom-left corner: each half-size copy grows into the whole.
    const z = Math.pow(2, (T * 0.25) % 1)
    const [ox, oy] = C
    const zoom = (p: Pt): Pt => [ox + (p[0] - ox) * z, oy + (p[1] - oy) * z]
    A = zoom(A)
    B = zoom(B)
    C = zoom(C)
  }
  const tris: Pt[][] = []
  const split = (a: Pt, b: Pt, c: Pt, d: number): void => {
    if (d === 0) {
      tris.push([a, b, c])
      return
    }
    const mid = (p: Pt, q: Pt): Pt => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    split(a, mid(a, b), mid(a, c), d - 1)
    split(mid(a, b), b, mid(b, c), d - 1)
    split(mid(a, c), mid(b, c), c, d - 1)
  }
  split(A, B, C, level)
  // The small cells are crisp lines without a glow; only the outer edge glows. (A glow on
  // every cell was hundreds of blurs a frame, and made exports crawl.)
  ctx.shadowBlur = 0
  ctx.lineWidth = pen.width
  tris.forEach((t, i) => {
    ctx.beginPath()
    ctx.moveTo(t[0][0], t[0][1])
    ctx.lineTo(t[1][0], t[1][1])
    ctx.lineTo(t[2][0], t[2][1])
    ctx.closePath()
    ctx.strokeStyle = css(paletteAt(pen.layer, i / tris.length, pen.shift))
    ctx.stroke()
  })
  ctx.beginPath()
  ctx.moveTo(A[0], A[1])
  ctx.lineTo(B[0], B[1])
  ctx.lineTo(C[0], C[1])
  ctx.closePath()
  neonStroke(pen, css(paletteAt(pen.layer, 0.5, pen.shift)))
}

function dragonPoints(level: number): Pt[] {
  // Fold a strip of paper in half `level` times, then open every fold to 90°.
  let turns: number[] = []
  for (let l = 0; l < level; l++) {
    turns = [
      ...turns,
      1,
      ...turns
        .slice()
        .reverse()
        .map((t) => -t)
    ]
  }
  const pts: Pt[] = [[0, 0]]
  let dir = 0
  let x = 0
  let y = 0
  const step = (): void => {
    x += [1, 0, -1, 0][dir]
    y += [0, 1, 0, -1][dir]
    pts.push([x, y])
  }
  step()
  for (const t of turns) {
    dir = (dir + (t > 0 ? 1 : 3)) % 4
    step()
  }
  return pts
}

function fitPoints(pts: Pt[], R: number): Pt[] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of pts) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const k = (R * 2) / Math.max(maxX - minX, maxY - minY, 1e-9)
  const mx = (minX + maxX) / 2
  const my = (minY + maxY) / 2
  return pts.map(([x, y]) => [(x - mx) * k, (y - my) * k])
}

// Building the point lists is the slow part, so keep the last few.
const cache = new Map<string, Pt[]>()
function cached(key: string, make: () => Pt[]): Pt[] {
  let pts = cache.get(key)
  if (!pts) {
    if (cache.size > 12) cache.clear()
    pts = make()
    cache.set(key, pts)
  }
  return pts
}

export function drawFractal(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  const type = s(layer, 'fractal')
  const motion = s(layer, 'motion')
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation

  if (FULL_FRAME.includes(type)) {
    drawEscape(ctx, layer, w, h, T, env)
    return
  }

  const base = Math.min(w, h)
  const pulse = 1 + (n(layer, 'pulse') || 0) * 0.3 * env
  const R = (n(layer, 'size') * base * pulse) / 2
  const detail = n(layer, 'detail')
  const pen: Pen = {
    ctx,
    layer,
    width: Math.max(0.8, n(layer, 'thickness') * base * 0.008),
    glow: n(layer, 'glow'),
    base,
    shift: motion === 'static' ? 0 : T * 0.05
  }
  ctx.translate(n(layer, 'x') * w, n(layer, 'y') * h)
  ctx.rotate(((n(layer, 'rotation') || 0) * Math.PI) / 180)
  if (motion === 'spin' && type !== 'tree') ctx.rotate(T * 0.3)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  switch (type) {
    case 'tree':
      tree(pen, R, 6 + Math.round(detail * 6), T, motion)
      break
    case 'koch': {
      const max = 1 + Math.round(detail * 5)
      // Build: add one level at a time, then start over.
      const level = motion === 'build' ? Math.floor(T * 0.6) % (max + 1) : max
      const pts = cached(`koch${level}:${R.toFixed(1)}`, () => kochPoints(level, R))
      colorPath(pen, pts)
      break
    }
    case 'sierpinski':
      sierpinski(pen, R, 2 + Math.round(detail * 5), T, motion)
      break
    case 'dragon': {
      const level = 6 + Math.round(detail * 8)
      const pts = cached(`dragon${level}:${R.toFixed(1)}`, () => fitPoints(dragonPoints(level), R))
      // Draw: the curve traces itself in, holds, then starts again.
      const upTo =
        motion === 'build'
          ? Math.max(2, Math.floor(pts.length * Math.min(1, ((T * 0.12) % 1.3) / 1)))
          : pts.length
      colorPath(pen, pts, upTo)
      break
    }
  }
  ctx.shadowBlur = 0
}

export function fractalBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  if (FULL_FRAME.includes(s(layer, 'fractal'))) return { x: 0, y: 0, w, h }
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const r = R * 1.1
  return { x: n(layer, 'x') * w - r, y: n(layer, 'y') * h - r, w: r * 2, h: r * 2 }
}
