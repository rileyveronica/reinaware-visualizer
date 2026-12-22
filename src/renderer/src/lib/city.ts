// Cyberpunk city: solid blocks full of lit windows, tall towers, air cars streaming between
// them, and neon signs at street level in a made-up alphabet. Every building, window and
// sign comes from seeded random numbers based on where it stands, so the city goes on
// forever and is the same every time you play it.
//
// Three views: `street` (driving down a wet street, looking up), `air` (flying between the
// towers) and `skyline` (rows of buildings sliding past, seen from the side).
// Lights are steady: nothing flashes. Glows are wide see-through strokes, not blurs, so it
// stays light to draw.
import { rand, seeded } from './random'
import type { Layer } from './project.svelte'

type Ctx = CanvasRenderingContext2D
type P = [number, number]
type RGB = [number, number, number]

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

// ---- Colors ----

function rgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0x3ff0ff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const mix = (a: RGB, b: RGB, f: number): RGB => [
  a[0] + (b[0] - a[0]) * f,
  a[1] + (b[1] - a[1]) * f,
  a[2] + (b[2] - a[2]) * f
]
const css = (c: RGB, a = 1): string =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, Math.min(1, a)).toFixed(3)})`

function hue(f: number): RGB {
  const k = (m: number): number => {
    const a = (m + f * 12) % 12
    return 255 * (0.62 - 0.38 * Math.max(-1, Math.min(a - 3, 9 - a, 1)))
  }
  return [k(0), k(8), k(4)]
}

interface Look {
  /** The two neons, and the warm light in most windows. */
  c1: RGB
  c2: RGB
  warm: RGB
  haze: RGB
  dark: RGB
  rainbow: boolean
  glow: number
  lit: number
  signs: number
  cars: number
  tall: number
}

/** A sign's color, from a random number. */
function neon(look: Look, f: number): RGB {
  if (look.rainbow) return hue(f)
  return f < 0.42 ? look.c2 : f < 0.82 ? look.c1 : look.warm
}

// ---- The made-up alphabet ----

/** A letter is a few strokes on a small board, 0 to 1 across and down. */
type Letter = P[][]

const arc = (x: number, y: number, r: number, a: number, b: number): P[] =>
  Array.from({ length: 9 }, (_, i): P => {
    const t = a + ((b - a) * i) / 8
    return [x + Math.cos(t) * r, y + Math.sin(t) * r]
  })

/**
 * Every letter is built the same way, which is what makes them look like one language: a
 * stem or a roof, then a hook, box or bars hung on it, then sometimes a mark beside it.
 */
const LETTERS: Letter[] = Array.from({ length: 36 }, (_, i) => {
  const r = seeded(i * 71 + 5)
  const out: Letter = []
  const pick = (k: number): number => Math.floor(r() * k)
  const stem = [0.2, 0.5, 0.8][i % 3]
  const base = Math.floor(i / 3) % 4
  if (base !== 1)
    out.push([
      [stem, 0.05],
      [stem, base === 2 ? 0.62 : 0.95]
    ])
  if (base !== 0)
    out.push([
      [0.08, base === 3 ? 0.3 : 0.08],
      [0.92, base === 3 ? 0.3 : 0.08]
    ])
  const away = stem > 0.5 ? -1 : 1
  const body = pick(5)
  if (body === 0) out.push(arc(0.5, 0.66, 0.27, -Math.PI * 0.9, Math.PI * 0.55))
  if (body === 1)
    out.push([
      [0.24, 0.45],
      [0.78, 0.45],
      [0.78, 0.9],
      [0.24, 0.9],
      [0.24, 0.45]
    ])
  if (body === 2)
    out.push(
      [
        [0.14, 0.5],
        [0.86, 0.5]
      ],
      [
        [0.26, 0.76],
        [0.74, 0.76]
      ]
    )
  if (body === 3)
    out.push([
      [0.5 - away * 0.3, 0.4],
      [0.5 + away * 0.35, 0.68],
      [0.5 - away * 0.2, 0.95]
    ])
  if (body === 4)
    out.push([
      [0.14, 0.92],
      [0.14, 0.55],
      [0.86, 0.55],
      [0.86, 0.92]
    ])
  const mark = pick(4)
  if (mark === 0)
    out.push([
      [0.84, 0.18],
      [0.9, 0.24]
    ])
  if (mark === 1)
    out.push(
      [
        [0.1, 0.2],
        [0.16, 0.26]
      ],
      [
        [0.3, 0.2],
        [0.36, 0.26]
      ]
    )
  if (mark === 2) out.push(arc(0.5, 0.28, 0.12, 0, Math.PI * 2))
  return out
})

/** Add a letter to the current path; `at` turns its board spot into a screen spot. */
function letter(ctx: Ctx, id: number, at: (u: number, v: number) => P): void {
  for (const stroke of LETTERS[Math.floor(id * LETTERS.length) % LETTERS.length])
    stroke.forEach(([u, v], i) => {
      const [x, y] = at(u, v)
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    })
}

/** Light up the current path like a neon tube: wide faint glow, color, then a hot middle. */
function tube(ctx: Ctx, c: RGB, width: number, a: number, glow: number): void {
  if (glow > 0) {
    ctx.strokeStyle = css(c, a * 0.13 * glow)
    ctx.lineWidth = width * 7
    ctx.stroke()
    ctx.strokeStyle = css(c, a * 0.28 * glow)
    ctx.lineWidth = width * 3.2
    ctx.stroke()
  }
  ctx.strokeStyle = css(c, a)
  ctx.lineWidth = width * 1.35
  ctx.stroke()
  ctx.strokeStyle = css(mix(c, [255, 255, 255], 0.75), a)
  ctx.lineWidth = width * 0.5
  ctx.stroke()
}

/**
 * A sign: a dark board with a neon border and letters down it or along it. `at` places
 * a spot on the board (0 to 1 both ways) on screen; `px` is one letter's size there.
 */
function sign(
  ctx: Ctx,
  look: Look,
  key: number,
  c: RGB,
  count: number,
  down: boolean,
  at: (u: number, v: number) => P,
  px: number,
  a: number
): void {
  const corners = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
  const board = (): void => {
    ctx.beginPath()
    corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
  }
  const solid = rand(key, 61) < 0.22
  board()
  ctx.fillStyle = solid ? css(mix(c, [0, 0, 0], 0.12), a) : css(mix([6, 4, 14], c, 0.13), a)
  ctx.fill()
  const wide = Math.max(0.6, px * 0.05)
  if (!solid || look.glow > 0) tube(ctx, c, wide * 0.8, a, look.glow)
  // Too small to read as letters: just the lit board.
  if (px < 3) return
  ctx.beginPath()
  for (let i = 0; i < count; i++) {
    const id = rand(key, i, 7)
    letter(ctx, id, (u, v) => {
      const along = (i + 0.14 + 0.72 * (down ? v : u)) / count
      const cross = 0.2 + 0.6 * (down ? u : v)
      return down ? at(cross, along) : at(along, cross)
    })
  }
  if (solid) {
    ctx.strokeStyle = css([10, 6, 20], a)
    ctx.lineWidth = wide * 2.2
    ctx.stroke()
  } else tube(ctx, mix(c, [255, 255, 255], 0.15), wide * 1.5, a, look.glow)
}

/** A soft round light. */
function light(ctx: Ctx, x: number, y: number, r: number, c: RGB, a: number): void {
  if (r < 0.3 || a <= 0) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, css(mix(c, [255, 255, 255], 0.7), a))
  g.addColorStop(0.18, css(c, a * 0.75))
  g.addColorStop(1, css(c, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

// ---- Windows ----

/** How a building's windows are laid out: cell size, and the window inside its cell. */
interface Panes {
  cw: number
  ch: number
  w: number
  h: number
  /** Whole floors lit in one go, as a solid strip. */
  strips: boolean
}
const PANES: Panes[] = [
  { cw: 0.14, ch: 0.17, w: 0.5, h: 0.5, strips: false }, // little squares
  { cw: 0.23, ch: 0.19, w: 0.7, h: 0.42, strips: false }, // wide rectangles
  { cw: 0.12, ch: 0.28, w: 0.45, h: 0.7, strips: false }, // tall slots
  { cw: 0.2, ch: 0.21, w: 0.86, h: 0.36, strips: true }, // bands of light
  { cw: 0.17, ch: 0.2, w: 0.6, h: 0.6, strips: false } // bigger squares
]

/** Which light a window has: 0 is off, 1 warm, 2 and 3 the neons. */
function paneLight(key: number, col: number, row: number, lit: number, strips: boolean): number {
  const chance = strips
    ? rand(key, row, 3) * 0.55 + rand(key, col, row) * 0.45
    : rand(key, col, row)
  if (chance > lit) return 0
  const k = rand(key + 0.5, strips ? row : col, row)
  return k < 0.8 ? 1 : k < 0.92 ? 2 : 3
}

type Pane = [number, number, number, number]
/** Every wall's windows, sorted by light. Worked out once and kept: there are thousands. */
const layouts = new Map<string, Pane[][]>()

function layout(key: number, wide: number, y0: number, y1: number, amount: number): Pane[][] {
  const id = `${key}|${wide.toFixed(3)}|${y0.toFixed(3)}|${y1.toFixed(3)}|${amount}`
  const known = layouts.get(id)
  if (known) return known
  const p = PANES[Math.floor(rand(key, 11) * PANES.length)]
  const cols = Math.max(1, Math.floor((wide - 0.1) / p.cw))
  const rows = Math.max(1, Math.floor((y1 - y0 - 0.12) / p.ch))
  const pad = (wide - cols * p.cw) / 2
  const lit = amount * (0.55 + rand(key, 12) * 0.7)
  const lights: Pane[][] = [[], [], [], []]
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const u = pad + (c + (1 - p.w) / 2) * p.cw
      const v = y0 + 0.08 + (r + (1 - p.h) / 2) * p.ch
      lights[paneLight(key, c, r, lit, p.strips)].push([u, u + p.w * p.cw, v, v + p.h * p.ch])
    }
  if (layouts.size > 600) layouts.clear()
  layouts.set(id, lights)
  return lights
}

/**
 * Windows over a wall `wide` by `high`. `cell` turns a window's edges (left, right, bottom,
 * top, in wall units) into a shape on the current path, or skips it when out of view.
 */
function windows(
  ctx: Ctx,
  look: Look,
  key: number,
  wide: number,
  y0: number,
  y1: number,
  a: number,
  cell: (u0: number, u1: number, v0: number, v1: number) => void
): void {
  if (a < 0.03) return
  const lights = layout(key, wide, y0, y1, look.lit)
  const colors: RGB[] = [mix(look.dark, look.haze, 0.35), look.warm, look.c1, look.c2]
  lights.forEach((list, k) => {
    if (!list.length) return
    // Dark windows only show close up.
    if (!k && a < 0.6) return
    ctx.beginPath()
    for (const q of list) cell(...q)
    ctx.fillStyle = css(colors[k], k ? a * 0.92 : (a - 0.6) * 0.9)
    ctx.fill()
  })
}

// ---- Air cars ----

const RED: RGB = [255, 40, 60]
const WHITE: RGB = [225, 240, 255]

/** An air car from the side, flying toward `dir`, with its light trail behind it. */
function carSide(
  ctx: Ctx,
  look: Look,
  x: number,
  y: number,
  len: number,
  dir: number,
  key: number,
  a: number
): void {
  const c = neon(look, rand(key, 21))
  const trail = len * (2.5 + rand(key, 22) * 3)
  const g = ctx.createLinearGradient(x - dir * len * 0.4, 0, x - dir * trail, 0)
  g.addColorStop(0, css(c, a * 0.75))
  g.addColorStop(1, css(c, 0))
  ctx.fillStyle = g
  const thick = Math.max(0.7, len * 0.055)
  ctx.fillRect(
    Math.min(x - dir * len * 0.4, x - dir * trail),
    y - thick / 2,
    trail - len * 0.4,
    thick
  )
  if (len > 5) {
    // A low wedge with a glass bubble on top.
    const at = (u: number, v: number): P => [x + dir * u * len, y + v * len]
    const body = [
      at(-0.5, -0.05),
      at(-0.25, -0.1),
      at(-0.1, -0.21),
      at(0.14, -0.21),
      at(0.32, -0.08),
      at(0.52, 0),
      at(0.42, 0.09),
      at(-0.45, 0.09)
    ]
    ctx.beginPath()
    body.forEach(([bx, by], i) => (i ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by)))
    ctx.closePath()
    ctx.fillStyle = css(mix([14, 12, 28], c, 0.18), a)
    ctx.fill()
    ctx.strokeStyle = css(c, a * 0.8)
    ctx.lineWidth = Math.max(0.5, len * 0.018)
    ctx.stroke()
    ctx.beginPath()
    ;[at(-0.06, -0.18), at(0.12, -0.18), at(0.25, -0.08), at(-0.1, -0.08)].forEach(([bx, by], i) =>
      i ? ctx.lineTo(bx, by) : ctx.moveTo(bx, by)
    )
    ctx.fillStyle = css(mix(c, WHITE, 0.5), a * 0.8)
    ctx.fill()
    ctx.fillStyle = css(c, a)
    ctx.fillRect(x - len * 0.32, y + len * 0.09, len * 0.64, Math.max(0.6, len * 0.03))
  }
  light(ctx, x + dir * len * 0.5, y, len * 0.28, WHITE, a * 0.95)
  light(ctx, x - dir * len * 0.48, y, len * 0.22, RED, a * 0.95)
}

// ---- Views down the street ----

/** Half the road's width, and one building plot along it. */
const ROAD = 1.75
const PLOT = 3
const DEPTH = 24

interface Block {
  key: number
  side: number
  /** The wall nearest the road, and how far back it goes. */
  x: number
  back: number
  z0: number
  z1: number
  y0: number
  y1: number
  shops: boolean
}

/** The blocks on one plot: a base, often with a thinner tower on top. Far row first. */
function plot(row: number, side: number, tall: number, air: boolean): Block[] {
  const out: Block[] = []
  for (const line of [1, 0]) {
    const key = row * 13 + side * 5003 + line * 997
    const r = seeded(key)
    const x = line ? 5.6 + r() * 1.5 : ROAD + 0.55 + r() * 0.35
    const gap = 0.12 + r() * 0.5
    const z0 = row * PLOT + gap
    const z1 = (row + 1) * PLOT - r() * 0.25
    const lift = air ? 5 : 0
    const h = (lift + (line ? 9 + r() * 12 : 3.5 + r() ** 1.6 * 9)) * tall
    const stepped = r() < 0.6
    const hb = stepped ? h * (0.45 + r() * 0.3) : h
    out.push({ key, side, x, back: x + 3, z0, z1, y0: 0, y1: hb, shops: !line })
    if (stepped) {
      const inset = 0.25 + r() * 0.35
      out.push({
        key: key + 0.25,
        side,
        x: x + inset,
        back: x + 2.6,
        z0: z0 + inset,
        z1: z1 - inset,
        y0: hb,
        y1: h,
        shops: false
      })
    }
  }
  return out
}

function drawStreet(ctx: Ctx, look: Look, w: number, h: number, T: number, air: boolean): void {
  const camH = air ? 8.2 * look.tall : 1.05
  const horizon = h * (air ? 0.5 : 0.66)
  const f = Math.max(h * 0.62, w * 0.46)
  const camZ = T * (air ? 1.7 : 1.1)
  const camX = Math.sin(T * 0.21) * 0.28
  const NEAR = 0.35
  const far = DEPTH * PLOT
  const X = (x: number, z: number): number => w / 2 + ((x - camX) * f) / (z - camZ)
  const Y = (y: number, z: number): number => horizon - ((y - camH) * f) / (z - camZ)
  /** 0 right here, 1 lost in the haze. */
  const fog = (z: number): number => 1 - Math.exp(-Math.max(0, z - camZ) / 17)

  // Sky, brightest where the street meets it.
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, css(mix(look.dark, look.haze, 0.08)))
  sky.addColorStop(horizon / h, css(mix(look.dark, look.haze, 0.85)))
  sky.addColorStop(1, css(mix(look.dark, look.haze, air ? 0.7 : 0.1)))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  // The great tower at the end of the street, always the same distance off.
  {
    const cx = w / 2 - camX * f * 0.012
    const k = f / 62
    const top = horizon - 34 * k * Math.min(1.4, look.tall)
    ctx.fillStyle = css(mix(look.dark, look.haze, 0.62))
    ctx.beginPath()
    for (const [u, v] of [
      [-6, 0],
      [-4.6, 0.45],
      [-3.2, 0.45],
      [-2.2, 0.8],
      [-0.7, 0.8],
      [-0.2, 1],
      [0.2, 1],
      [0.7, 0.8],
      [2.2, 0.8],
      [3.2, 0.45],
      [4.6, 0.45],
      [6, 0]
    ])
      ctx.lineTo(cx + u * k, horizon + 2 + (top - horizon) * v)
    ctx.fill()
    ctx.fillStyle = css(look.warm, 0.5)
    for (let i = 0; i < 90; i++) {
      const v = rand(i, 1) * 0.76
      const half = v < 0.45 ? 4.4 : 2.1
      ctx.fillRect(
        cx + (rand(i, 2) * 2 - 1) * half * k,
        horizon + (top - horizon) * v,
        k * 0.24,
        k * 0.24
      )
    }
    light(ctx, cx, top, k * 1.6, RED, 0.9)
  }

  const first = Math.floor(camZ / PLOT)

  // The ground: a wet street with the haze lying on it (from the air, a river of light).
  {
    const L = (z: number, x: number): P => [X(x, z), Y(0, z)]
    const zn = camZ + NEAR
    const quad = (x0: number, x1: number, fill: string | CanvasGradient): void => {
      ctx.fillStyle = fill
      ctx.beginPath()
      ;[L(zn, x0), L(camZ + far, x0), L(camZ + far, x1), L(zn, x1)].forEach(([x, y], i) =>
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
      )
      ctx.fill()
    }
    const wet = ctx.createLinearGradient(0, horizon, 0, h)
    wet.addColorStop(0, css(mix(look.dark, look.haze, 0.85)))
    wet.addColorStop(0.35, css(mix(look.dark, look.haze, 0.22)))
    wet.addColorStop(1, css(mix(look.dark, look.haze, 0.06)))
    quad(-30, 30, wet)
    if (air) {
      quad(-ROAD, ROAD, css(mix(look.haze, look.warm, 0.35), 0.35))
      quad(-ROAD * 0.5, -ROAD * 0.1, css(look.warm, 0.3))
      quad(ROAD * 0.1, ROAD * 0.5, css(RED, 0.3))
    } else {
      // Lane dashes and curb lights.
      ctx.fillStyle = css(look.warm, 0.3)
      for (let i = Math.ceil(camZ / 1.2); i * 1.2 < camZ + 30; i++) {
        const z0 = i * 1.2
        const a = Math.max(z0, zn)
        const b = z0 + 0.5
        ctx.beginPath()
        ;[L(a, -0.025), L(b, -0.025), L(b, 0.025), L(a, 0.025)].forEach(([x, y], j) =>
          j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
        )
        ctx.fill()
      }
      for (const side of [-1, 1]) {
        const c = side < 0 ? look.c1 : look.c2
        ctx.beginPath()
        ctx.moveTo(...L(zn, side * ROAD))
        ctx.lineTo(...L(camZ + far, side * ROAD))
        ctx.strokeStyle = css(mix(c, look.haze, 0.5), 0.35)
        ctx.lineWidth = Math.max(0.6, h / 700)
        ctx.stroke()
      }
    }
  }

  const items: { z: number; draw: () => void }[] = []
  /** Lights that shine on the wet street: where, how wide and how tall, and their color. */
  const shine: { x0: number; x1: number; y0: number; y1: number; z: number; c: RGB; a: number }[] =
    []

  const block = (b: Block): void => {
    const near = Math.max(b.z0, camZ + NEAR)
    if (b.z1 <= near) return
    const { side } = b
    const wallX = side * b.x
    const fade = (z: number): number => fog(z) ** 1.15
    const xn = X(wallX, near)
    const xf = X(wallX, b.z1)
    // The end wall that faces us.
    if (b.z0 > camZ + NEAR) {
      const k = f / (b.z0 - camZ)
      const x0 = X(wallX, b.z0)
      const x1 = X(side * b.back, b.z0)
      const left = Math.min(x0, x1)
      const right = Math.max(x0, x1)
      if (right > 0 && left < w) {
        const fo = fade(b.z0)
        const top = Y(b.y1, b.z0)
        ctx.fillStyle = css(mix(mix(look.dark, [0, 0, 0], 0.25), look.haze, fo * 0.85))
        ctx.fillRect(left, top, right - left, Y(b.y0, b.z0) - top + 1)
        const wide = b.back - b.x
        if (k > 9)
          windows(
            ctx,
            look,
            b.key + 0.1,
            wide,
            b.y0 + (b.shops ? 1.1 : 0),
            b.y1,
            1 - fo * 1.2,
            (u0, u1, v0, v1) => {
              const ax = side < 0 ? right - u1 * k : left + u0 * k
              const ay = Y(v1, b.z0)
              if (ax > w || ax + k < 0 || ay > h || ay + k < 0) return
              ctx.rect(ax, ay, (u1 - u0) * k, (v1 - v0) * k)
            }
          )
      }
    }
    // The long wall along the street.
    if (Math.max(xn, xf) > 0 && Math.min(xn, xf) < w) {
      const zm = (near + b.z1) / 2
      const g = ctx.createLinearGradient(xn, 0, xf, 0)
      g.addColorStop(0, css(mix(mix(look.dark, look.c1, 0.05), look.haze, fade(near) * 0.85)))
      g.addColorStop(1, css(mix(mix(look.dark, look.c1, 0.05), look.haze, fade(b.z1) * 0.85)))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(xn, Y(b.y0, near))
      ctx.lineTo(xf, Y(b.y0, b.z1))
      ctx.lineTo(xf, Y(b.y1, b.z1))
      ctx.lineTo(xn, Y(b.y1, near))
      ctx.fill()
      // A thin light along the roof.
      ctx.strokeStyle = css(rand(b.key, 31) < 0.5 ? look.c1 : look.c2, 0.16 * (1 - fade(zm)))
      ctx.lineWidth = Math.max(0.5, h / 1100)
      ctx.beginPath()
      ctx.moveTo(xn, Y(b.y1, near))
      ctx.lineTo(xf, Y(b.y1, b.z1))
      ctx.stroke()
      if (Math.abs(xn - xf) > 5)
        windows(
          ctx,
          look,
          b.key,
          b.z1 - b.z0,
          b.y0 + (b.shops ? 1.1 : 0),
          b.y1,
          1 - fade(zm) * 1.2,
          (u0, u1, v0, v1) => {
            const za = b.z0 + u0
            const zb = b.z0 + u1
            if (za < camZ + NEAR) return
            const xa = X(wallX, za)
            const xb = X(wallX, zb)
            if ((xa < 0 && xb < 0) || (xa > w && xb > w)) return
            const ya = Y(v1, za)
            if (ya > h || Y(v0, za) < 0) return
            ctx.moveTo(xa, Y(v0, za))
            ctx.lineTo(xb, Y(v0, zb))
            ctx.lineTo(xb, Y(v1, zb))
            ctx.lineTo(xa, ya)
            ctx.closePath()
          }
        )
    }
    if (b.shops) signsOn(b, wallX, fade)
  }

  /** Street level: lit shop fronts, signs flat on the wall, and signs hung out over the street. */
  const signsOn = (b: Block, wallX: number, fade: (z: number) => number): void => {
    const { side, key } = b
    const len = b.z1 - b.z0
    const onWall =
      (z0: number, z1: number, y0: number, y1: number) =>
      (u: number, v: number): P => {
        // Left to right as you look at the wall.
        const z = side < 0 ? z0 + (z1 - z0) * u : z1 - (z1 - z0) * u
        return [X(wallX, z), Y(y1 - (y1 - y0) * v, z)]
      }
    if (!air) {
      const shops = 2 + Math.floor(rand(key, 41) * 2)
      for (let i = shops - 1; i >= 0; i--) {
        const z0 = b.z0 + (len * (i + 0.06)) / shops
        const z1 = b.z0 + (len * (i + 0.94)) / shops
        if (z0 < camZ + NEAR) continue
        const a = 1 - fade(z0) * 0.9
        const c = neon(look, rand(key, i, 42))
        const at = onWall(z0, z1, 0.04, 0.72)
        ctx.beginPath()
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1]
        ])
          ctx.lineTo(...at(u, v))
        ctx.fillStyle = css(mix(c, look.warm, 0.45), a * 0.6)
        ctx.fill()
        // Shelves and door frames, dark against the light.
        ctx.lineCap = 'butt'
        ctx.beginPath()
        for (let j = 1; j < 5; j++) {
          ctx.moveTo(...at(j / 5, 0))
          ctx.lineTo(...at(j / 5, 1))
        }
        ctx.moveTo(...at(0, 0.45))
        ctx.lineTo(...at(1, 0.45))
        ctx.strokeStyle = css(look.dark, a * 0.8)
        ctx.lineWidth = Math.max(0.5, (f / (z0 - camZ)) * 0.03)
        ctx.stroke()
        ctx.lineCap = 'round'
        shine.push({ x0: wallX, x1: wallX - side * 0.7, y0: 0, y1: 0.8, z: z0, c, a: a * 0.35 })
        if (rand(key, i, 43) < look.signs)
          sign(
            ctx,
            look,
            key * 3 + i,
            c,
            4 + Math.floor(rand(key, i, 44) * 3),
            false,
            onWall(z0, z1, 0.78, 1.05),
            (f / (z0 - camZ)) * 0.2,
            a
          )
      }
    }
    // A big sign flat on the wall, higher up.
    const lift = air ? 4 + rand(key, 45) * 6 : 1.7 + rand(key, 45) * 1.6
    const flat = rand(key, 46) < look.signs * 0.4 && b.y1 > lift + 1.4
    if (flat) {
      const z0 = b.z0 + len * 0.18
      const z1 = b.z0 + len * 0.86
      if (z0 > camZ + NEAR)
        sign(
          ctx,
          look,
          key * 5 + 1,
          neon(look, rand(key, 47)),
          3,
          false,
          onWall(z0, z1, lift, lift + 0.8),
          (f / (z0 - camZ)) * 0.6,
          1 - fade(z0) * 0.85
        )
    }
    // Signs that stick out, facing us.
    for (let i = flat ? -1 : 2; i >= 0; i--) {
      if (rand(key, i, 51) > look.signs * (air ? 0.45 : 0.8)) continue
      const z = b.z0 + len * (0.12 + i * 0.32 + rand(key, i, 52) * 0.1)
      if (z < camZ + 1.7) continue
      const k = f / (z - camZ)
      const count = 2 + Math.floor(rand(key, i, 53) * 4)
      const size = 0.34 + rand(key, i, 54) * 0.2
      const y0 = air ? 3 + rand(key, i, 55) * 8 : 1.15 + rand(key, i, 55) * 1.5
      const y1 = Math.min(b.y1 - 0.1, y0 + count * size * 1.08)
      if (y1 - y0 < size) continue
      const xa = X(wallX - side * 0.06, z)
      const xb = X(wallX - side * (0.06 + size), z)
      const left = Math.min(xa, xb)
      const wide = Math.abs(xb - xa)
      if (left > w || left + wide < 0) continue
      const top = Y(y1, z)
      const high = (y1 - y0) * k
      // Fades as it comes right up to the camera, instead of vanishing.
      const a = (1 - fade(z) * 0.85) * Math.min(1, (z - camZ - 1.7) / 0.7)
      const c = neon(look, rand(key, i, 56))
      if (look.glow > 0 && k < 700) {
        const r = wide + high * 0.5
        const g = ctx.createRadialGradient(
          left + wide / 2,
          top + high / 2,
          0,
          left + wide / 2,
          top + high / 2,
          r
        )
        g.addColorStop(0, css(c, a * 0.22 * look.glow))
        g.addColorStop(1, css(c, 0))
        ctx.fillStyle = g
        ctx.fillRect(left + wide / 2 - r, top + high / 2 - r, r * 2, r * 2)
      }
      sign(
        ctx,
        look,
        key * 7 + i,
        c,
        count,
        true,
        (u, v) => [left + wide * u, top + high * v],
        size * k,
        a
      )
      if (!air)
        shine.push({
          x0: wallX - side * 0.06,
          x1: wallX - side * (0.06 + size),
          y0,
          y1,
          z,
          c,
          a: a * 0.5
        })
    }
  }

  for (let row = first + DEPTH; row >= first - 1; row--)
    for (const side of [-1, 1])
      for (const b of plot(row, side, look.tall, air))
        items.push({
          z: b.z0 + (b.y0 > 0 ? -0.001 : 0) + (b.shops || b.y0 > 0 ? 0 : 0.01),
          draw: () => block(b)
        })

  // Air cars along the street: some leaving (red lights), some coming at us (white).
  const lanes: { x: number; y: number; dir: number }[] = air
    ? [
        { x: -0.85, y: camH - 0.75, dir: 1 },
        { x: 0.95, y: camH + 0.35, dir: -1 },
        { x: -1.2, y: camH + 1.5, dir: 1 },
        { x: 0.5, y: camH - 1.9, dir: -1 },
        { x: -0.4, y: camH - 3.3, dir: 1 },
        { x: 1.1, y: camH + 2.7, dir: -1 }
      ]
    : [
        { x: -0.7, y: 2.7, dir: 1 },
        { x: 0.8, y: 3.1, dir: -1 },
        { x: -0.25, y: 4.3, dir: 1 },
        { x: 1.1, y: 5, dir: -1 },
        { x: -1.1, y: 6.2, dir: 1 }
      ]
  const SPACE = 5.5
  lanes.forEach((lane, li) => {
    const v = lane.dir > 0 ? (air ? 1.7 : 1.1) + 1.7 + li * 0.25 : -(2.6 + li * 0.35)
    const from = Math.floor((camZ - v * T) / SPACE) - 1
    for (let i = from; i < from + Math.ceil(far / SPACE) * 0.75; i++) {
      const key = i * 17 + li * 1009
      if (rand(key, 71) > look.cars) continue
      const z = (i + rand(key, 72) * 0.7) * SPACE + v * T
      if (z < camZ + 2) continue
      const x = lane.x + (rand(key, 73) - 0.5) * 0.25
      const y = lane.y + (rand(key, 74) - 0.5) * 0.4 + Math.sin(T * 1.3 + key) * 0.03
      items.push({ z, draw: () => carAhead(x, y, z, lane.dir, key) })
    }
  })

  const carAhead = (x: number, y: number, z: number, dir: number, key: number): void => {
    const k = f / (z - camZ)
    const a = (1 - fog(z) * 0.55) * Math.min(1, (z - camZ - 2) / 0.8)
    const c = neon(look, rand(key, 75))
    const lamp = dir > 0 ? RED : WHITE
    const half = 0.23
    const cx = X(x, z)
    const cy = Y(y, z)
    // The trail it leaves in the air.
    const zt = dir > 0 ? Math.max(camZ + 0.6, z - 2.2) : z + 3.2
    const g = ctx.createLinearGradient(cx, cy, X(x, zt), Y(y, zt))
    g.addColorStop(0, css(lamp, a * 0.5))
    g.addColorStop(1, css(lamp, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    for (const [px, pz] of [
      [-half * 0.8, z],
      [-half * 0.8, zt],
      [half * 0.8, zt],
      [half * 0.8, z]
    ])
      ctx.lineTo(X(x + px, pz), Y(y, pz))
    ctx.fill()
    if (k > 14) {
      // Its belly (or roof), then the end that faces us.
      const z2 = z + 0.75
      const edge = y > camH ? y - 0.06 : y + 0.06
      ctx.beginPath()
      for (const [px, pz] of [
        [-half, z],
        [-half * 0.75, z2],
        [half * 0.75, z2],
        [half, z]
      ])
        ctx.lineTo(X(x + px, pz), Y(edge, pz))
      ctx.closePath()
      ctx.fillStyle = css(mix([16, 13, 32], c, 0.22), a)
      ctx.fill()
      ctx.strokeStyle = css(mix(c, [16, 13, 32], 0.45), a)
      ctx.lineWidth = Math.max(0.5, k * 0.009)
      ctx.stroke()
      ctx.beginPath()
      for (const [u, v] of [
        [-half, 0.06],
        [-half * 0.9, -0.02],
        [-half * 0.5, -0.13],
        [half * 0.5, -0.13],
        [half * 0.9, -0.02],
        [half, 0.06]
      ])
        ctx.lineTo(cx + u * k, cy + v * k)
      ctx.closePath()
      ctx.fillStyle = css(mix([10, 8, 22], c, 0.1), a)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = css(mix(c, WHITE, 0.3), a * 0.55)
      ctx.fillRect(cx - half * 0.42 * k, cy - 0.105 * k, half * 0.84 * k, 0.05 * k)
      ctx.fillStyle = css(mix(lamp, WHITE, 0.3), a)
      for (const d of [-1, 1])
        ctx.fillRect(cx + d * half * 0.65 * k - 0.05 * k, cy, 0.1 * k, 0.026 * k)
    }
    for (const d of [-1, 1])
      light(ctx, cx + d * half * 0.65 * k, cy + 0.012 * k, Math.max(1.2, k * 0.16), lamp, a * 0.9)
  }

  // Cross traffic, over the side streets.
  for (let row = first + 1; row < first + 12; row++) {
    if (rand(row, 81) > 0.55 * look.cars + 0.1) continue
    const z = row * PLOT + 0.06
    const dir = rand(row, 82) < 0.5 ? -1 : 1
    const y = (air ? camH - 2 : 3.4) + rand(row, 83) * 4.5
    for (let j = 0; j < 3; j++) {
      const span = 16
      const x = (((rand(row, j, 84) * span + T * (1.6 + rand(row, 85))) % span) - span / 2) * dir
      const k = f / (z - camZ)
      if (k > f / 1.6) continue
      items.push({
        z: z - 0.02,
        draw: () =>
          carSide(
            ctx,
            look,
            X(x, z),
            Y(y + j * 0.5, z),
            k * 0.62,
            dir,
            row * 31 + j,
            1 - fog(z) * 0.6
          )
      })
    }
  }

  items.sort((p, q) => q.z - p.z)
  for (const it of items) it.draw()

  // The wet street mirrors the lights: each one smeared toward us, upside down.
  if (!air) {
    ctx.save()
    ctx.beginPath()
    for (const [x, z] of [
      [-ROAD - 0.5, camZ + NEAR],
      [-ROAD - 0.5, camZ + far],
      [ROAD + 0.5, camZ + far],
      [ROAD + 0.5, camZ + NEAR]
    ])
      ctx.lineTo(X(x, z), Y(0, z))
    ctx.clip()
    ctx.globalCompositeOperation = 'lighter'
    for (const q of shine) {
      const xa = X(q.x0, q.z)
      const xb = X(q.x1, q.z)
      const top = Y(-q.y0 * 0.5, q.z)
      const bottom = Math.min(h * 1.3, Y(-q.y1 * 1.15, q.z))
      if (bottom - top < 1) continue
      const g = ctx.createLinearGradient(0, top, 0, bottom)
      g.addColorStop(0, css(q.c, q.a * 0.75))
      g.addColorStop(1, css(q.c, 0))
      ctx.fillStyle = g
      // Broken into ripples.
      const high = (bottom - top) / 14
      for (let i = 0; i < 14; i++) {
        const sway = Math.sin(i * 2.1 + q.z * 5 + T * 1.6) * Math.abs(xb - xa) * 0.1
        ctx.fillRect(Math.min(xa, xb) + sway, top + i * high, Math.abs(xb - xa), high * 0.8)
      }
    }
    ctx.restore()
  }
}

// ---- The skyline, from the side ----

let copy: HTMLCanvasElement | null = null
let smear: HTMLCanvasElement | null = null

/** The city upside down in the wet street or the water, broken into ripples. */
function mirror(
  ctx: Ctx,
  look: Look,
  w: number,
  h: number,
  ground: number,
  T: number,
  water: boolean
): void {
  // One copy of the picture so far, then thin bands cut from it.
  const m = ctx.getTransform()
  const pw = Math.max(1, Math.round(w * m.a))
  const ph = Math.max(1, Math.round(ground * m.d))
  copy ??= document.createElement('canvas')
  if (copy.width !== pw || copy.height !== ph) {
    copy.width = pw
    copy.height = ph
  }
  const c = copy.getContext('2d')!
  c.globalCompositeOperation = 'copy'
  c.drawImage(ctx.canvas, m.e, m.f, pw, ph, 0, 0, pw, ph)

  const deep = h - ground
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, ground, w, deep)
  ctx.clip()
  ctx.fillStyle = css(mix(look.dark, look.haze, water ? 0.14 : 0))
  ctx.fillRect(0, ground, w, deep)
  const alpha = ctx.globalAlpha
  const strips = water ? 64 : 16
  // How much of the city fits in the reflection.
  const squeeze = water ? 1.35 : 1.6
  let y = 0
  for (let i = 0; y < deep; i++) {
    // Ripples get wider and sway more toward us.
    const f = y / deep
    const high = water ? (deep / strips) * (0.45 + 1.1 * f) : deep / strips
    const sway = water
      ? (Math.sin(i * 1.9 + T * 1.7) + Math.sin(i * 0.73 - T * 1.1)) * h * (0.0007 + 0.0045 * f)
      : Math.sin(i * 1.7 + T * 1.5) * h * 0.0025
    const sy = ph - (y + high) * squeeze * m.d
    if (sy < 0) break
    ctx.globalAlpha = alpha * (water ? 0.72 - 0.4 * f : 0.55)
    ctx.drawImage(copy, 0, sy, pw, high * squeeze * m.d, sway, ground + y, w, high + 0.5)
    y += high
  }
  if (water) {
    // Long soft streaks of light: the same picture squashed to a few rows, then stretched.
    smear ??= Object.assign(document.createElement('canvas'), { width: 320, height: 7 })
    const g = smear.getContext('2d')!
    g.globalCompositeOperation = 'copy'
    g.setTransform(1, 0, 0, -1, 0, smear.height)
    g.imageSmoothingQuality = 'high'
    g.drawImage(copy, 0, ph * 0.35, pw, ph * 0.65, 0, 0, smear.width, smear.height)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = alpha * 0.55
    ctx.drawImage(smear, 0, ground, w, deep)
    // Glints on the crests.
    ctx.globalAlpha = alpha
    for (let i = 0; i < 110; i++) {
      const f = rand(i, 1, 95) ** 1.5
      const on = Math.sin(T * (0.5 + rand(i, 2, 95)) + i * 2.4)
      if (on <= 0) continue
      const len = h * (0.004 + 0.035 * f)
      ctx.fillStyle = css(neon(look, rand(i, 3, 95)), on * 0.3)
      ctx.fillRect(
        rand(i, 4, 95) * w - len / 2,
        ground + deep * (0.03 + 0.95 * f),
        len,
        Math.max(0.6, h * 0.0016 * (0.5 + f))
      )
    }
  }
  ctx.restore()
}

/** A suspension bridge across the bay, strung with lamps, with traffic running over it. */
function bridge(ctx: Ctx, look: Look, w: number, h: number, ground: number, T: number): void {
  const span = h * 1.15
  const slide = T * 0.034 * h
  const deck = ground - h * 0.088
  const top = ground - h * 0.33
  const steel = mix(look.dark, look.haze, 0.16)
  const lamp = Math.max(1.2, h * 0.0055)
  for (let i = Math.floor(slide / span) - 1; i * span - slide < w + span; i++) {
    const x = (i + 0.62) * span - slide
    // The cable hangs in a curve from this tower to the next.
    const cable = (f: number): P => [
      x + f * span,
      top + (deck - h * 0.012 - top) * (1 - (2 * f - 1) ** 2)
    ]
    ctx.beginPath()
    for (let k = 0; k <= 30; k++) ctx.lineTo(...cable(k / 30))
    ctx.strokeStyle = css(steel)
    ctx.lineWidth = h * 0.0045
    ctx.stroke()
    ctx.beginPath()
    for (let k = 1; k < 30; k++) {
      const [cx, cy] = cable(k / 30)
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx, deck)
    }
    ctx.lineWidth = Math.max(0.5, h * 0.0013)
    ctx.stroke()
    for (let k = 1; k < 30; k++) {
      const [cx, cy] = cable(k / 30)
      light(ctx, cx, cy, lamp * 1.5, look.c1, 0.9)
    }
    // The tower: two legs and cross beams.
    ctx.fillStyle = css(steel)
    const leg = h * 0.009
    for (const d of [-1, 1])
      ctx.fillRect(x + d * h * 0.017 - leg / 2, top - h * 0.012, leg, ground - top + h * 0.012)
    for (const f of [0, 0.3, 0.6])
      ctx.fillRect(x - h * 0.017, top + (deck - top) * f, h * 0.034, h * 0.008)
    light(ctx, x, top - h * 0.016, h * 0.016, RED, 0.95)
  }
  ctx.fillStyle = css(steel)
  ctx.fillRect(0, deck, w, h * 0.011)
  // Headlights one way, tail lights the other.
  const gap = h * 0.075
  for (const dir of [1, -1]) {
    const go = dir * T * h * 0.075 - slide
    for (let i = Math.floor(-go / gap) - 1; i * gap + go < w + gap; i++) {
      if (rand(i, dir, 97) > look.cars) continue
      const x = (i + rand(i, dir, 98) * 0.7) * gap + go
      light(ctx, x, deck - h * 0.003, lamp * 1.4, dir > 0 ? WHITE : RED, 0.95)
    }
  }
}

function drawSkyline(ctx: Ctx, look: Look, w: number, h: number, T: number, water: boolean): void {
  const ground = h * (water ? 0.64 : 0.9)
  const sky = ctx.createLinearGradient(0, 0, 0, ground)
  sky.addColorStop(0, css(mix(look.dark, look.haze, 0.05)))
  sky.addColorStop(0.55, css(mix(look.dark, look.haze, 0.4)))
  sky.addColorStop(1, css(mix(look.dark, look.haze, 1)))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  // A big hazy moon.
  const mr = h * (water ? 0.11 : 0.15)
  const mx = w * (water ? 0.24 : 0.7)
  const my = h * (water ? 0.2 : 0.27)
  const m = ctx.createRadialGradient(mx, my, mr * 0.9, mx, my, mr * 2.6)
  const moon = mix(look.c2, look.warm, 0.55)
  m.addColorStop(0, css(moon, 0.3))
  m.addColorStop(1, css(moon, 0))
  ctx.fillStyle = m
  ctx.fillRect(0, 0, w, h)
  const disc = ctx.createLinearGradient(0, my - mr, 0, my + mr)
  disc.addColorStop(0, css(mix(moon, WHITE, 0.45), 0.95))
  disc.addColorStop(1, css(mix(moon, look.haze, 0.5), 0.85))
  ctx.fillStyle = disc
  ctx.beginPath()
  ctx.arc(mx, my, mr, 0, Math.PI * 2)
  ctx.fill()

  // Rows of buildings, far to near: unit size, how tall, how hazy, how fast they slide by.
  const rows = [
    { u: 0.028, tall: [9, 25], haze: 0.72, pace: 0.006 },
    { u: 0.043, tall: [6, 18], haze: 0.46, pace: 0.013 },
    { u: 0.066, tall: [3.5, 11.5], haze: 0.22, pace: 0.026 },
    { u: 0.104, tall: [2.2, 5.6], haze: 0.05, pace: 0.05 }
  ]
  if (water) {
    // Across the bay everything is further off: smaller, and taller for its size.
    rows.forEach((row, i) => {
      row.u *= 0.54
      row.pace *= 0.54
      row.tall = [row.tall[0] * 1.15, row.tall[1] * (i < 3 ? 1.35 : 1.5)]
    })
  }
  rows.forEach((row, ri) => {
    const u = row.u * h
    const slide = T * row.pace * h
    const step = 3.1 * u
    const face = mix(look.dark, look.haze, row.haze)
    const a = 1 - row.haze * 0.75
    const last = ri === rows.length - 1
    for (let i = Math.floor(slide / step) - 1; i * step - slide < w + step; i++) {
      const key = i * 19 + ri * 7001 + (water ? 50021 : 0)
      const r = seeded(key)
      const wide = 2 + r() * 1.25
      const x = i * step - slide + r() * 0.5 * u
      let y = (row.tall[0] + r() ** 1.7 * (row.tall[1] - row.tall[0])) * look.tall
      const tiers: [number, number, number, number][] = []
      // Stack up to three blocks, each thinner than the one below.
      const levels = 1 + Math.floor(r() * 3)
      let base = 0
      let left = 0
      let width = wide
      for (let k = 0; k < levels; k++) {
        const top = k === levels - 1 ? y : base + (y - base) * (0.45 + r() * 0.25)
        tiers.push([left, width, base, top])
        base = top
        const inset = width * (0.1 + r() * 0.1)
        left += inset
        width -= inset * 2
      }
      tiers.forEach(([tx, tw, y0, y1], k) => {
        const px = x + tx * u
        const top = ground - y1 * u
        const g = ctx.createLinearGradient(0, top, 0, ground)
        g.addColorStop(0, css(face))
        g.addColorStop(1, css(mix(face, look.haze, last ? 0.12 : 0.45)))
        ctx.fillStyle = g
        ctx.fillRect(px, top, tw * u, (y1 - y0) * u + 1)
        windows(
          ctx,
          look,
          key + k * 0.25,
          tw,
          y0 + (last && !k ? 1.15 : 0),
          y1,
          a,
          (u0, u1, v0, v1) => {
            ctx.rect(px + u0 * u, ground - v1 * u, (u1 - u0) * u, (v1 - v0) * u)
          }
        )
        // A shaded side, so it reads as a solid block, and a lit edge.
        ctx.fillStyle = css([0, 0, 0], 0.28 * a)
        ctx.fillRect(px + tw * u * 0.8, top, tw * u * 0.2, (y1 - y0) * u)
        ctx.fillStyle = css(rand(key, k, 31) < 0.5 ? look.c1 : look.c2, 0.22 * a)
        ctx.fillRect(px, top, tw * u, Math.max(0.6, u * 0.022))
      })
      // Tower tops across the water: spires, domes and slanted roofs.
      const cap = water ? Math.floor(rand(key, 33) * 5) : 4
      if (cap < 3 && ri < 3) {
        const x0 = x + left * u
        const wideTop = width * u
        const top = ground - y * u
        const up = wideTop * [1.5, 0.5, 0.55][cap]
        ctx.beginPath()
        ctx.moveTo(x0, top + 1)
        if (cap === 0) {
          ctx.quadraticCurveTo(x0 + wideTop * 0.42, top - up * 0.2, x0 + wideTop / 2, top - up)
          ctx.quadraticCurveTo(x0 + wideTop * 0.58, top - up * 0.2, x0 + wideTop, top + 1)
        } else if (cap === 1) ctx.ellipse(x0 + wideTop / 2, top + 1, wideTop / 2, up, 0, Math.PI, 0)
        else {
          ctx.lineTo(x0, top - up)
          ctx.lineTo(x0 + wideTop, top + 1)
        }
        ctx.fillStyle = css(face)
        ctx.fill()
        ctx.strokeStyle = css(rand(key, 34) < 0.5 ? look.c1 : look.c2, 0.55 * a)
        ctx.lineWidth = Math.max(0.6, u * 0.035)
        ctx.stroke()
      }
      // A mast with a red light.
      if (cap > 2 && r() < 0.5) {
        const px = x + (left + width / 2) * u
        const up = (0.7 + r() * 1.6) * u
        y = ground - base * u
        ctx.fillStyle = css(face)
        ctx.fillRect(px - u * 0.03, y - up, u * 0.06, up)
        light(ctx, px, y - up, u * 0.2, RED, a)
      }
      if (ri < 2) continue
      // Tall signs down the front of nearer buildings.
      const [, , , roof] = tiers[0]
      if (rand(key, 61) < look.signs * 0.85) {
        const count = 3 + Math.floor(rand(key, 62) * 3)
        const size = Math.min(0.62, ((roof - (last ? 1.5 : 0.8)) / count) * 0.9)
        if (size > 0.25) {
          const px = x + (rand(key, 63) < 0.5 ? 0.12 : wide - 0.12 - size) * u
          const top = ground - (roof - 0.2) * u
          const c = neon(look, rand(key, 64))
          light(
            ctx,
            px + (size * u) / 2,
            top + (count * size * u) / 2,
            count * size * u * 0.9,
            c,
            0.16 * look.glow
          )
          sign(
            ctx,
            look,
            key * 3 + 1,
            c,
            count,
            true,
            (p, q) => [px + p * size * u, top + q * count * size * u],
            size * u,
            last ? 1 : 0.85
          )
        }
      }
      if (last) {
        // Shops, with a sign over each.
        const shops = 2
        for (let j = 0; j < shops; j++) {
          const sx = x + (wide * (j + 0.05) * u) / shops
          const sw = (wide * 0.9 * u) / shops
          const c = neon(look, rand(key, j, 66))
          const g = ctx.createLinearGradient(0, ground - 0.62 * u, 0, ground)
          g.addColorStop(0, css(mix(c, look.warm, 0.5), 0.8))
          g.addColorStop(1, css(mix(c, look.warm, 0.5), 0.35))
          ctx.fillStyle = g
          ctx.fillRect(sx, ground - 0.62 * u, sw, 0.62 * u)
          ctx.fillStyle = css(look.dark, 0.85)
          for (let q = 1; q < 6; q++)
            ctx.fillRect(sx + (sw * q) / 6, ground - 0.62 * u, u * 0.025, 0.62 * u)
          ctx.fillRect(sx, ground - 0.3 * u, sw, u * 0.025)
          if (rand(key, j, 67) < look.signs + 0.15)
            sign(
              ctx,
              look,
              key * 5 + j,
              c,
              4 + Math.floor(rand(key, j, 68) * 2),
              false,
              (p, q) => [sx + p * sw, ground - (1 - q * 0.32) * u],
              u * 0.24,
              1
            )
        }
      }
    }
    // Air cars fly between this row and the next.
    const lanes = last ? 1 : 3
    for (let k = 0; k < lanes; k++) {
      const dir = (k + ri) % 2 ? -1 : 1
      const len = u * (last ? 1.15 : 0.95)
      const y = (ground / 0.9) * (last ? 0.3 : [0.2, 0.36, 0.5][k] + ri * 0.05)
      const span = w + len * 14
      const count = Math.ceil((last ? 2 : 5) * (w / h) * 0.7)
      for (let i = 0; i < count; i++) {
        const key = i * 23 + k * 401 + ri * 3001
        if (rand(key, 91) > look.cars) continue
        const pace = u * (1.8 - ri * 0.25) * (0.8 + rand(k, ri, 92) * 0.5)
        const at = ((((i + rand(key, 93) * 0.7) / count) * span + T * pace) % span) - len * 7
        carSide(
          ctx,
          look,
          dir > 0 ? at : w - at,
          y + (rand(key, 94) - 0.5) * u * 0.7 + Math.sin(T + key) * u * 0.05,
          len,
          dir,
          key,
          1 - row.haze * 0.5
        )
      }
    }
  })

  if (water) bridge(ctx, look, w, h, ground, T)
  mirror(ctx, look, w, h, ground, T, water)
  if (water) {
    // The quay: a dark wall with a row of lamps.
    ctx.fillStyle = css(mix(look.dark, [0, 0, 0], 0.3))
    ctx.fillRect(0, ground - h * 0.004, w, h * 0.009)
    const gap = h * 0.052
    const slide = T * 0.027 * h
    for (let i = Math.floor(slide / gap); i * gap - slide < w + gap; i++)
      light(ctx, i * gap - slide, ground - h * 0.007, h * 0.009, look.warm, 0.95)
    return
  }
  ctx.beginPath()
  ctx.moveTo(0, ground)
  ctx.lineTo(w, ground)
  ctx.strokeStyle = css(mix(look.warm, look.haze, 0.4), 0.6)
  ctx.lineWidth = Math.max(0.7, h / 500)
  ctx.stroke()
}

// ---- Rain ----

function drawRain(ctx: Ctx, w: number, h: number, T: number, amount: number): void {
  ctx.lineWidth = Math.max(0.5, h / 1000)
  for (const [near, a] of [
    [0.5, 0.16],
    [1, 0.26]
  ]) {
    ctx.beginPath()
    const count = Math.round(170 * amount * (w / h))
    for (let i = 0; i < count; i++) {
      const len = h * 0.05 * near * (0.7 + rand(i, near, 1) * 0.6)
      const y =
        ((rand(i, near, 2) + T * (0.9 + near) * (0.85 + rand(i, near, 3) * 0.3)) % 1) *
          (h + len * 2) -
        len
      const x = rand(i, near, 4) * w * 1.1 - y * 0.06
      ctx.moveTo(x, y)
      ctx.lineTo(x - len * 0.06, y + len)
    }
    ctx.strokeStyle = css([190, 215, 255], a)
    ctx.stroke()
  }
}

export function drawCity(ctx: Ctx, layer: Layer, w: number, h: number, t: number): void {
  const speed = layer.props.speed === undefined ? 1 : n(layer, 'speed')
  const T = t * speed
  const c2 = rgb(s(layer, 'color2') || '#ff2fa6')
  const look: Look = {
    c1: rgb(s(layer, 'color') || '#3ff0ff'),
    c2,
    warm: rgb(s(layer, 'color3') || '#ffd08a'),
    haze: mix(rgb(s(layer, 'hazeColor') || '#5a2a9c'), [0, 0, 0], 0.15),
    dark: [9, 7, 20],
    rainbow: s(layer, 'colors') === 'rainbow',
    glow: n(layer, 'glow') || 0,
    lit: n(layer, 'windows'),
    signs: n(layer, 'signs'),
    cars: n(layer, 'cars'),
    tall: n(layer, 'height') || 1
  }
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const view = s(layer, 'view')
  if (view === 'skyline') drawSkyline(ctx, look, w, h, T, false)
  else if (view === 'waterfront') drawSkyline(ctx, look, w, h, T, true)
  else drawStreet(ctx, look, w, h, T, view === 'air')
  const rain = n(layer, 'rain') || 0
  if (rain > 0) drawRain(ctx, w, h, T, rain)
}
