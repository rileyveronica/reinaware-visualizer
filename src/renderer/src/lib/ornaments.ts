// Art Deco and Art Nouveau frames: corner pieces, middle pieces and whole frames, drawn
// with math. Deco is ruler-and-compass work (fans, stairs, scales, diamonds). Nouveau is
// plants: whiplash curves whose bend changes steadily along their length (clothoids), with
// leaves, buds and flowers growing from them.
//
// Everything is drawn in units. A corner's outer point is (0, 0) and it opens right and
// down to about 1. A middle piece hangs from (0, 0), the middle of the top edge, and
// reaches MID to each side. Both end in the same two edge lines, so a frame just joins them.
// Ornaments stand still, so each one is drawn once and kept until a setting changes.
import type { Layer } from './project.svelte'
import type { Box } from './placebox'

export const DECO_DESIGNS = [
  { value: 'sunburst', label: 'Sunburst fan' },
  { value: 'skyscraper', label: 'Skyscraper steps' },
  { value: 'scales', label: 'Scallops' },
  { value: 'diamond', label: 'Diamonds' }
] as const

export const NOUVEAU_DESIGNS = [
  { value: 'vine', label: 'Whiplash vine' },
  { value: 'lily', label: 'Lilies' },
  { value: 'rose', label: 'Roses' },
  { value: 'peacock', label: 'Peacock feathers' }
] as const

export const ORNAMENT_PIECES = [
  { value: 'frame', label: 'Whole frame' },
  { value: 'corners', label: 'Four corners' },
  { value: 'corner', label: 'Single corner' },
  { value: 'middle', label: 'Middle piece' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

export const isNouveau = (l: Layer): boolean =>
  NOUVEAU_DESIGNS.some((d) => d.value === l.props.design)

/** Middle pieces can be turned (to sit on a side or the bottom); corners pick a corner. */
export const ornamentTurns = (l: Layer): boolean => l.props.piece === 'middle'

type P = [number, number]
type Role = 'line' | 'accent' | 'leaf'
type Ctx = CanvasRenderingContext2D

const TAU = Math.PI * 2
/** How far a middle piece reaches to each side, and down. */
const MID = 0.62
const MID_DEPTH = 0.52
/** The two edge lines: how far in, and how thick. */
const RAILS: [number, number][] = [
  [0.03, 1.7],
  [0.07, 0.8]
]
const IN = RAILS[1][0]

// ---- Colors ----

/** Lighter (amount > 0, toward white) or darker (amount < 0, toward black). */
function shade(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xd9b45a
  const target = amount > 0 ? 255 : 0
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) =>
    Math.round(x + (target - x) * Math.abs(amount))
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

// ---- The pen ----

interface Pen {
  ctx: Ctx
  style: string
  /** One line's width, in units. */
  lw: number
  hex: Record<Role, string>
  paint: Record<Role, string | CanvasGradient>
}

function trace(ctx: Ctx, pts: P[], close: boolean): void {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
}

function line(p: Pen, pts: P[], width = 1, role: Role = 'line', close = false): void {
  trace(p.ctx, pts, close)
  p.ctx.strokeStyle = p.paint[role]
  p.ctx.lineWidth = p.lw * width
  p.ctx.stroke()
}

/**
 * A closed shape. Shiny and flat fill it, with a thin dark edge so overlapping petals stay
 * apart; neon clears what is behind it, tints it faintly and lights up its outline.
 */
function shape(p: Pen, pts: P[], role: Role = 'line', edge = true): void {
  const { ctx } = p
  trace(ctx, pts, true)
  if (p.style === 'neon') {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = '#000'
    ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = 0.16
    ctx.fillStyle = p.hex[role]
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = p.hex[role]
    ctx.lineWidth = p.lw * 0.8
    ctx.stroke()
    return
  }
  ctx.fillStyle = p.paint[role]
  ctx.fill()
  if (edge) {
    ctx.strokeStyle = shade(p.hex[role], -0.6)
    ctx.lineWidth = p.lw * 0.45
    ctx.stroke()
  }
}

/** A line that swells and thins along its length, the signature of an Art Nouveau stem. */
function stem(
  p: Pen,
  pts: P[],
  from: number,
  to: number,
  role: Role = 'line',
  swell = from * 0.35
): void {
  const left: P[] = []
  const right: P[] = []
  const last = pts.length - 1
  for (let i = 0; i <= last; i++) {
    const [ax, ay] = pts[Math.max(0, i - 1)]
    const [bx, by] = pts[Math.min(last, i + 1)]
    const d = Math.hypot(bx - ax, by - ay) || 1
    const f = i / last
    const half = (p.lw * (from + (to - from) * f + Math.sin(f * Math.PI) * swell)) / 2
    const nx = (-(by - ay) / d) * half
    const ny = ((bx - ax) / d) * half
    left.push([pts[i][0] + nx, pts[i][1] + ny])
    right.push([pts[i][0] - nx, pts[i][1] - ny])
  }
  trace(p.ctx, [...left, ...right.reverse()], true)
  p.ctx.fillStyle = p.paint[role]
  p.ctx.fill()
}

function dot(p: Pen, x: number, y: number, r: number, role: Role = 'line'): void {
  shape(p, arc(x, y, r, 0, TAU, 24), role)
}

// ---- Curves ----

/** Points along part of a circle, from angle a to angle b (0 is right, clockwise). */
function arc(cx: number, cy: number, r: number, a: number, b: number, steps = 32): P[] {
  return Array.from({ length: steps + 1 }, (_, i): P => {
    const t = a + ((b - a) * i) / steps
    return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]
  })
}

function bez(a: P, b: P, c: P, d: P, steps = 40): P[] {
  return Array.from({ length: steps + 1 }, (_, i): P => {
    const t = i / steps
    const u = 1 - t
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    return [
      k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0],
      k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1]
    ]
  })
}

/**
 * A clothoid: starts at a point and heading, and its bend grows steadily from k0 to k1
 * (radians per unit). Gentle at one end and tightly curled at the other.
 */
function curl(from: P, heading: number, len: number, k0: number, k1: number, steps = 60): P[] {
  const out: P[] = [from]
  let [x, y] = from
  const d = len / steps
  for (let i = 0; i < steps; i++) {
    const at = (i + 0.5) * d
    const h = heading + k0 * at + ((k1 - k0) * at * at) / (2 * len)
    x += Math.cos(h) * d
    y += Math.sin(h) * d
    out.push([x, y])
  }
  return out
}

/** Where a curve points at one of its points. */
function headingAt(pts: P[], i: number): number {
  const a = pts[Math.max(0, i - 1)]
  const b = pts[Math.min(pts.length - 1, i + 1)]
  return Math.atan2(b[1] - a[1], b[0] - a[0])
}

/** Carry a curve on from its end with no kink. */
function carryOn(pts: P[], len: number, k0: number, k1: number): P[] {
  const last = pts.length - 1
  return [...pts, ...curl(pts[last], headingAt(pts, last), len, k0, k1).slice(1)]
}

/** Run `draw` as it is and mirrored: across the diagonal (corner) or left to right (middle). */
function twice(p: Pen, how: 'corner' | 'middle', draw: () => void): void {
  draw()
  p.ctx.save()
  if (how === 'corner') p.ctx.transform(0, 1, 1, 0, 0, 0)
  else p.ctx.scale(-1, 1)
  draw()
  p.ctx.restore()
}

/** Draw in a turned and scaled spot: (0, 0) at x, y with +x pointing along `angle`. */
function at(p: Pen, x: number, y: number, angle: number, size: number, draw: () => void): void {
  const { ctx } = p
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(size, size)
  const { lw } = p
  p.lw = lw / size
  draw()
  p.lw = lw
  ctx.restore()
}

// ---- Plants ----

/** A leaf from its base along `angle`, bending sideways by `bend`, with a midrib. */
function leaf(p: Pen, [x, y]: P, angle: number, len: number, bend = 0.25, fat = 0.2): void {
  at(p, x, y, angle, len, () => {
    const top = bez([0, 0], [0.25, -fat * 1.5 + bend * 0.2], [0.7, -fat + bend], [1, bend], 20)
    const back = bez([1, bend], [0.75, fat * 0.6 + bend], [0.3, fat * 1.3], [0, 0], 20)
    shape(p, [...top, ...back], 'leaf')
    const rib = bez([0.02, 0], [0.3, 0.02], [0.6, bend * 0.55], [0.9, bend * 0.92], 14)
    p.ctx.strokeStyle = p.style === 'neon' ? p.hex.leaf : shade(p.hex.leaf, -0.5)
    p.ctx.lineWidth = p.lw * 0.4
    trace(p.ctx, rib, false)
    p.ctx.stroke()
  })
}

/** A closed bud in its green cup. */
function bud(p: Pen, [x, y]: P, angle: number, len: number): void {
  at(p, x, y, angle, len, () => {
    shape(
      p,
      [
        ...bez([0.1, 0], [0.3, -0.42], [0.75, -0.25], [1, 0], 18),
        ...bez([1, 0], [0.75, 0.25], [0.3, 0.42], [0.1, 0], 18)
      ],
      'accent'
    )
    line(p, bez([0.25, 0.1], [0.5, 0.12], [0.75, 0.05], [0.95, 0], 12), 0.4)
    for (const k of [-1, 1])
      shape(
        p,
        [
          ...bez([0, 0], [0.1, 0.3 * k], [0.35, 0.36 * k], [0.55, 0.22 * k], 12),
          ...bez([0.55, 0.22 * k], [0.4, 0.1 * k], [0.2, 0.03 * k], [0, 0], 12)
        ],
        'leaf'
      )
  })
}

/** A lily seen from the side, opening along `angle`: petals that flare and curl back. */
function lily(p: Pen, x: number, y: number, angle: number, size: number): void {
  at(p, x, y, angle, size, () => {
    // Stamens first, reaching out between the petals.
    for (const k of [-0.2, 0, 0.2]) {
      line(p, bez([0.3, 0], [0.6, k * 0.3], [0.85, k * 0.8], [1.08, k * 1.3], 14), 0.6)
      dot(p, 1.09, k * 1.32, 0.035)
    }
    // Two petals at the back, then the two curling sides, then the front one.
    for (const k of [-1, 1])
      shape(
        p,
        [
          ...bez([0.05, 0], [0.4, 0.05 * k], [0.7, 0.12 * k], [1.0, 0.42 * k], 18),
          ...bez([1.0, 0.42 * k], [0.7, 0.42 * k], [0.4, 0.34 * k], [0.05, 0], 18)
        ],
        'accent'
      )
    for (const k of [-1, 1])
      shape(
        p,
        [
          ...bez([0, 0], [0.35, 0.02 * k], [0.68, 0.24 * k], [0.66, 0.86 * k], 24),
          ...bez([0.66, 0.86 * k], [0.5, 0.56 * k], [0.24, 0.4 * k], [0, 0], 24)
        ],
        'accent'
      )
    shape(
      p,
      [
        ...bez([0, 0], [0.25, -0.24], [0.6, -0.26], [0.86, 0], 20),
        ...bez([0.86, 0], [0.6, 0.26], [0.25, 0.24], [0, 0], 20)
      ],
      'accent'
    )
    line(p, bez([0.12, 0], [0.35, 0.03], [0.55, 0.03], [0.76, 0], 12), 0.4)
  })
}

/** An open rose from the front: rings of petals, each turned from the last, around a spiral. */
function rose(p: Pen, x: number, y: number, size: number, turn = 0): void {
  at(p, x, y, turn, size, () => {
    const rings: [number, number, number][] = [
      // How many petals, how far out they sit, how big they are.
      [6, 0.6, 0.42],
      [5, 0.42, 0.36],
      [4, 0.24, 0.29]
    ]
    rings.forEach(([count, out, big], ring) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + ring * 0.62
        const cx = Math.cos(a) * out
        const cy = Math.sin(a) * out
        // A round petal, pinched a little at its outer edge.
        const pts = Array.from({ length: 33 }, (_, j): P => {
          const b = (j / 32) * TAU
          const r = big * (1 - 0.12 * Math.max(0, Math.cos(b - a)) ** 12)
          return [cx + Math.cos(b) * r, cy + Math.sin(b) * r]
        })
        shape(p, pts, 'accent')
      }
    })
    dot(p, 0, 0, 0.26, 'accent')
    // The heart of the rose: a spiral that opens evenly.
    const spiral = Array.from({ length: 50 }, (_, i): P => {
      const f = i / 49
      const a = f * TAU * 2
      return [Math.cos(a) * 0.22 * f, Math.sin(a) * 0.22 * f]
    })
    line(p, spiral, 0.7)
  })
}

/** A peacock feather: a quill, barbs sweeping forward, and the eye at the end. */
function feather(p: Pen, quill: P[], size: number): void {
  const last = quill.length - 1
  // Barbs get longer toward the eye.
  for (let i = Math.round(last * 0.3); i <= last * 0.92; i += 2) {
    const f = i / last
    const h = headingAt(quill, i)
    const len = size * (0.45 + 0.7 * f)
    for (const k of [-1, 1])
      stem(p, curl(quill[i], h + 0.95 * k, len, 0, (-1.1 * k) / len, 12), 0.7, 0.2, 'leaf')
  }
  stem(p, quill, 1.8, 0.9)
  const [x, y] = quill[last]
  at(p, x, y, headingAt(quill, last), size, () => {
    // Nested eggs, then the heart-shaped pupil.
    const egg = (r: number, shift: number): P[] =>
      Array.from({ length: 41 }, (_, i): P => {
        const a = (i / 40) * TAU
        return [shift + Math.cos(a) * r * 1.15, Math.sin(a) * r * (0.92 + 0.14 * Math.cos(a))]
      })
    shape(p, egg(0.95, 0.35), 'leaf')
    shape(p, egg(0.72, 0.42), 'line')
    shape(p, egg(0.5, 0.48), 'accent')
    shape(
      p,
      [
        ...bez([0.12, 0], [0.4, -0.5], [0.85, -0.34], [0.66, 0], 16),
        ...bez([0.66, 0], [0.85, 0.34], [0.4, 0.5], [0.12, 0], 16)
      ],
      'line'
    )
  })
}

// ---- Edge lines ----

/** A corner's edge lines, running from the corner out to 1 both ways. */
function cornerRails(p: Pen): void {
  for (const [d, w] of RAILS)
    line(
      p,
      [
        [1, d],
        [d, d],
        [d, 1]
      ],
      w
    )
}

function middleRails(p: Pen): void {
  for (const [d, w] of RAILS)
    line(
      p,
      [
        [-MID, d],
        [MID, d]
      ],
      w
    )
}

// ---- Art Deco ----

/** Rays with rounded ends, in two colors, between two angles. */
function fan(
  p: Pen,
  x: number,
  y: number,
  r0: number,
  R: number,
  a: number,
  b: number,
  count: number
): void {
  const step = (b - a) / count
  for (let i = 0; i < count; i++) {
    const mid = a + step * (i + 0.5)
    const half = step * 0.4
    // The end is a half circle as wide as the ray there.
    const tip = R / (1 + Math.sin(half))
    const cap = arc(
      x + Math.cos(mid) * tip * Math.cos(half),
      y + Math.sin(mid) * tip * Math.cos(half),
      tip * Math.sin(half),
      mid - Math.PI / 2,
      mid + Math.PI / 2,
      14
    )
    shape(
      p,
      [
        [x + Math.cos(mid - half) * r0, y + Math.sin(mid - half) * r0],
        ...cap,
        [x + Math.cos(mid + half) * r0, y + Math.sin(mid + half) * r0]
      ],
      i % 2 ? 'accent' : 'line'
    )
  }
}

function diamondPts(x: number, y: number, rx: number, ry = rx): P[] {
  return [
    [x, y - ry],
    [x + rx, y],
    [x, y + ry],
    [x - rx, y]
  ]
}

function rect(x: number, y: number, w: number, h: number): P[] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h]
  ]
}

/** One scallop: a disc with rings inside it. */
function scallop(p: Pen, x: number, y: number, r: number): void {
  dot(p, x, y, r, 'line')
  dot(p, x, y, r * 0.8, 'accent')
  dot(p, x, y, r * 0.52, 'line')
  dot(p, x, y, r * 0.3, 'accent')
}

type Draw = (p: Pen) => void

const CORNERS: Record<string, Draw> = {
  sunburst(p) {
    cornerRails(p)
    const q = Math.PI / 2
    fan(p, IN, IN, 0.17, 0.62, 0, q, 9)
    for (const [r, w] of [
      [0.66, 1.4],
      [0.7, 0.7]
    ])
      line(p, arc(IN, IN, r, 0, q), w)
    shape(p, [[IN, IN], ...arc(IN, IN, 0.145, 0, q)], 'line')
    shape(p, [[IN, IN], ...arc(IN, IN, 0.09, 0, q)], 'accent')
  },

  skyscraper(p) {
    cornerRails(p)
    // One flight of stairs, repeated further in: moving a staircase diagonally keeps the
    // gap between flights even.
    const stairs = (d: number, end: number): P[] => {
      const half: P[] = [
        [end, 0.13],
        [0.6, 0.13],
        [0.6, 0.22],
        [0.42, 0.22],
        [0.42, 0.31],
        [0.31, 0.31]
      ].map(([x, y], i): P => [i ? x + d : x, y + d])
      return [
        ...half,
        ...half
          .slice(0, -1)
          .map(([x, y]): P => [y, x])
          .reverse()
      ]
    }
    twice(p, 'corner', () => {
      // Blocks standing on the edge, one for each step.
      const tops = [0.21, 0.21, 0.21, 0.12, 0.12, 0.12]
      tops.forEach((bottom, i) => {
        if (i < 3) shape(p, rect(0.33 + i * 0.03, 0.1, 0.02, bottom - 0.02), 'accent')
        else shape(p, rect(0.44 + (i - 3) * 0.055, 0.1, 0.035, bottom - 0.02), 'accent')
      })
    })
    line(p, stairs(0, 0.95), 1.6)
    line(p, stairs(0.035, 0.86), 0.9)
    line(p, stairs(0.07, 0.77), 0.9)
    shape(p, rect(0.1, 0.1, 0.18, 0.18), 'line')
    shape(p, rect(0.125, 0.125, 0.13, 0.13), 'accent')
    shape(p, diamondPts(0.19, 0.19, 0.055), 'line')
    shape(p, diamondPts(0.45, 0.45, 0.045), 'accent')
    shape(p, diamondPts(0.525, 0.525, 0.022), 'line')
  },

  scales(p) {
    const { ctx } = p
    const r = 0.1
    const q = Math.SQRT1_2
    ctx.save()
    ctx.beginPath()
    ctx.rect(IN, IN, 2, 2)
    ctx.clip()
    // Rows across the diagonal. The furthest goes down first, so each row overlaps the next.
    for (let row = 5; row >= 0; row--) {
      const d = row * r * 1.05
      const reach = Math.ceil(d / (2 * r)) + 1
      for (let i = -reach; i <= reach; i++) {
        const side = (i + (row % 2 ? 0.5 : 0)) * 2 * r
        // Leave off scallops that are mostly outside, so the ends stay tidy.
        if (Math.abs(side) > d + r * 0.9) continue
        scallop(p, IN + (d + side) * q, IN + (d - side) * q, r)
      }
    }
    ctx.restore()
    cornerRails(p)
  },

  diamond(p) {
    const c = 0.16
    const R = 0.13
    twice(p, 'corner', () => {
      // The edge lines start at the big diamond's points.
      line(
        p,
        [
          [c, RAILS[0][0]],
          [1, RAILS[0][0]]
        ],
        RAILS[0][1]
      )
      line(
        p,
        [
          [c + 0.09, IN],
          [1, IN]
        ],
        RAILS[1][1]
      )
      line(
        p,
        [
          [c + R, c],
          [0.8, c],
          [0.89, IN]
        ],
        1.2
      )
      line(
        p,
        [
          [c + R + 0.04, c + 0.035],
          [0.68, c + 0.035],
          [0.715, c]
        ],
        0.7
      )
      for (let i = 0; i < 6; i++) {
        const x = 0.36 + i * 0.075
        shape(
          p,
          [
            [x, 0.085],
            [x + 0.055, 0.085],
            [x + 0.0275, 0.14]
          ],
          i % 2 ? 'line' : 'accent'
        )
      }
    })
    // Right angles marching in along the diagonal.
    ;[0.34, 0.385, 0.43].forEach((d, i) => {
      const arm = 0.13 - i * 0.035
      line(
        p,
        [
          [d, d - arm],
          [d, d],
          [d - arm, d]
        ],
        1.6 - i * 0.3
      )
    })
    shape(p, diamondPts(0.49, 0.49, 0.03), 'accent')
    shape(p, diamondPts(c, c, R), 'line')
    shape(p, diamondPts(c, c, R * 0.76), 'accent')
    shape(p, diamondPts(c, c, R * 0.45), 'line')
  },

  vine(p) {
    cornerRails(p)
    twice(p, 'corner', () => {
      // From the left edge, up around the corner, along the top, then curling under.
      const main = carryOn(bez([0.13, 0.5], [0.07, 0.2], [0.2, 0.1], [0.46, 0.13]), 0.8, 0.6, 15)
      const under = curl(main[24], headingAt(main, 24) + 0.35, 0.62, 0.5, 17)
      const over = curl(main[12], headingAt(main, 12) + 0.5, 0.42, 1, 22)
      const far = curl(main[48], headingAt(main, 48) - 0.25, 0.27, 2.2, 0)
      stem(p, far, 1.4, 0.5)
      stem(p, under, 2, 0.6)
      stem(p, over, 1.6, 0.5)
      stem(p, main, 0.5, 0.8, 'line', 2.4)
      leaf(p, main[32], headingAt(main, 32) + 0.5, 0.17, 0.2)
      leaf(p, main[56], headingAt(main, 56) + 0.75, 0.14, 0.25)
      leaf(p, main[52], headingAt(main, 52) - 0.4, 0.13, -0.2)
      leaf(p, under[22], headingAt(under, 22) - 0.6, 0.13, 0.2)
      for (const c of [main, under, over]) dot(p, ...c[c.length - 1], 0.014, 'accent')
      bud(p, far[60], headingAt(far, 60), 0.11)
    })
  },

  lily(p) {
    cornerRails(p)
    twice(p, 'corner', () => {
      const main = bez([0.09, 0.09], [0.3, 0.06], [0.42, 0.3], [0.66, 0.19])
      const tail = carryOn(main, 0.4, -2, 16)
      const low = curl([0.13, 0.12], 0.6, 0.6, 0.8, -3.6)
      const loop = curl(main[14], headingAt(main, 14) - 0.5, 0.34, -1, 20)
      stem(p, tail, 3, 0.7)
      stem(p, loop, 1.4, 0.5)
      stem(p, low, 2, 0.8)
      leaf(p, main[8], headingAt(main, 8) + 0.1, 0.3, -0.18, 0.13)
      leaf(p, main[26], headingAt(main, 26) + 0.55, 0.22, -0.25, 0.15)
      leaf(p, main[36], headingAt(main, 36) - 0.35, 0.2, 0.15, 0.14)
      bud(p, low[60], headingAt(low, 60), 0.13)
      dot(p, ...tail[tail.length - 1], 0.013, 'accent')
    })
    stem(
      p,
      [
        [0.08, 0.08],
        [0.14, 0.14],
        [0.2, 0.2]
      ],
      3.4,
      3
    )
    lily(p, 0.17, 0.17, Math.PI / 4, 0.36)
  },

  rose(p) {
    cornerRails(p)
    twice(p, 'corner', () => {
      const main = carryOn(bez([0.2, 0.18], [0.4, 0.06], [0.5, 0.2], [0.66, 0.17]), 0.5, -2.5, 15)
      const low = curl([0.3, 0.2], 0.55, 0.42, 1, -14)
      const up = curl(main[22], headingAt(main, 22) + 0.45, 0.4, 0.5, 17)
      stem(p, up, 1.6, 0.5)
      stem(p, low, 1.8, 0.6)
      stem(p, main, 2.8, 0.7)
      leaf(p, [0.28, 0.13], -0.12, 0.2, 0.12, 0.26)
      leaf(p, [0.29, 0.2], 0.5, 0.2, 0.15, 0.26)
      leaf(p, main[30], headingAt(main, 30) - 0.55, 0.14, 0.2, 0.24)
      leaf(p, main[44], headingAt(main, 44) + 0.7, 0.14, -0.2, 0.24)
      dot(p, ...low[60], 0.013, 'accent')
      dot(p, ...up[60], 0.013, 'accent')
      rose(p, 0.61, 0.17, 0.06, 0.4)
    })
    rose(p, 0.2, 0.2, 0.155)
  },

  peacock(p) {
    cornerRails(p)
    twice(p, 'corner', () => {
      const flow = curl([0.12, 0.1], 0.02, 0.62, 1.1, -0.9, 40)
      const curlUp = curl([0.4, 0.13], 0.1, 0.62, 0, 15)
      stem(p, curlUp, 1.6, 0.5)
      dot(p, ...curlUp[60], 0.013, 'accent')
      feather(p, flow, 0.085)
    })
    feather(p, bez([0.1, 0.1], [0.2, 0.2], [0.3, 0.3], [0.42, 0.42], 40), 0.115)
    shape(p, [[IN, IN], ...arc(IN, IN, 0.12, 0, Math.PI / 2)], 'line')
    shape(p, [[IN, IN], ...arc(IN, IN, 0.075, 0, Math.PI / 2)], 'accent')
  }
}

const MIDDLES: Record<string, Draw> = {
  sunburst(p) {
    middleRails(p)
    fan(p, 0, IN, 0.12, 0.35, 0, Math.PI, 13)
    line(p, arc(0, IN, 0.385, 0, Math.PI), 1.4)
    line(p, arc(0, IN, 0.415, 0, Math.PI), 0.7)
    shape(p, arc(0, IN, 0.1, 0, Math.PI), 'line')
    shape(p, arc(0, IN, 0.06, 0, Math.PI), 'accent')
    twice(p, 'middle', () => {
      ;[0.6, 0.555, 0.51].forEach((end, i) => {
        const y = 0.11 + i * 0.035
        line(
          p,
          [
            [Math.sqrt(0.415 ** 2 - (y - IN) ** 2), y],
            [end, y]
          ],
          0.9
        )
        shape(p, diamondPts(end, y, 0.011), 'accent')
      })
    })
  },

  skyscraper(p) {
    middleRails(p)
    // Towers hanging from the edge, tallest in the middle.
    const tall = [0.33, 0.27, 0.27, 0.18, 0.18, 0.09, 0.09]
    tall.forEach((h, k) => {
      for (const side of k ? [-1, 1] : [1])
        shape(p, rect(side * k * 0.055 - 0.019, 0.1, 0.038, h), k % 2 ? 'accent' : 'line')
    })
    for (const [d, w] of [
      [0, 1.6],
      [0.032, 0.8]
    ]) {
      const half: P[] = [
        [0.59, 0.13 + d],
        [0.38 + d, 0.13 + d],
        [0.38 + d, 0.22 + d],
        [0.25 + d, 0.22 + d],
        [0.25 + d, 0.31 + d],
        [0.14 + d, 0.31 + d],
        [0.14 + d, 0.4 + d],
        [0.035 + d, 0.4 + d],
        [0.035 + d, 0.46]
      ]
      line(p, half.slice(0, d ? 8 : 9), w)
      line(
        p,
        half.slice(0, d ? 8 : 9).map(([x, y]): P => [-x, y]),
        w
      )
    }
    shape(p, diamondPts(0, 0.47, 0.035, 0.045), 'accent')
  },

  scales(p) {
    const { ctx } = p
    const r = 0.08
    ctx.save()
    ctx.beginPath()
    ctx.rect(-1, IN, 2, 2)
    ctx.clip()
    for (let row = 4; row >= 0; row--)
      for (let i = 0; i < 5 - row; i++)
        scallop(p, (i - (4 - row) / 2) * 2 * r, IN + row * r * 0.95, r)
    ctx.restore()
    middleRails(p)
    twice(p, 'middle', () => {
      ;[0.44, 0.5, 0.55, 0.59].forEach((x, i) => dot(p, x, 0.115, 0.02 - i * 0.003, 'accent'))
    })
    dot(p, 0, 0.485, 0.018, 'accent')
  },

  diamond(p) {
    middleRails(p)
    twice(p, 'middle', () => {
      line(
        p,
        [
          [0.16, 0.22],
          [0.44, 0.22],
          [0.59, IN]
        ],
        1.2
      )
      line(
        p,
        [
          [0.13, 0.255],
          [0.36, 0.255],
          [0.395, 0.22]
        ],
        0.7
      )
      ;[0.2, 0.25, 0.3].forEach((x, i) =>
        line(
          p,
          [
            [x, 0.1],
            [x + 0.05, 0.145],
            [x, 0.19]
          ],
          1.6 - i * 0.35
        )
      )
      for (let i = 0; i < 2; i++) {
        const x = 0.385 + i * 0.07
        shape(
          p,
          [
            [x, 0.085],
            [x + 0.055, 0.085],
            [x + 0.0275, 0.14]
          ],
          i % 2 ? 'line' : 'accent'
        )
      }
    })
    ;[0.4, 0.44].forEach((y, i) =>
      line(
        p,
        [
          [-0.08 + i * 0.035, y - 0.08 + i * 0.035],
          [0, y],
          [0.08 - i * 0.035, y - 0.08 + i * 0.035]
        ],
        1.4 - i * 0.5
      )
    )
    shape(p, diamondPts(0, 0.485, 0.025), 'accent')
    shape(p, diamondPts(0, 0.2, 0.15), 'line')
    shape(p, diamondPts(0, 0.2, 0.115), 'accent')
    shape(p, diamondPts(0, 0.2, 0.07), 'line')
  },

  vine(p) {
    middleRails(p)
    twice(p, 'middle', () => {
      const reach = carryOn(bez([0, 0.36], [0.1, 0.1], [0.24, 0.1], [0.36, 0.13]), 0.42, 1, 18)
      const inner = curl([0.02, 0.33], -1.25, 0.42, -0.5, 19)
      const drop = curl(reach[22], headingAt(reach, 22) + 0.9, 0.36, 0, 19)
      stem(p, drop, 1.4, 0.5)
      stem(p, inner, 1.6, 0.5)
      stem(p, reach, 3, 0.8)
      leaf(p, reach[30], headingAt(reach, 30) + 0.5, 0.14, 0.2)
      leaf(p, reach[42], headingAt(reach, 42) - 0.3, 0.13, -0.1)
      for (const c of [reach, inner, drop]) dot(p, ...c[c.length - 1], 0.013, 'accent')
    })
    bud(p, [0, 0.36], Math.PI / 2, 0.13)
  },

  lily(p) {
    middleRails(p)
    twice(p, 'middle', () => {
      const side = carryOn(bez([0, 0.1], [0.14, 0.08], [0.22, 0.24], [0.36, 0.18]), 0.3, -3, 21)
      const low = curl([0.03, 0.11], 0.7, 0.38, 1, -5)
      stem(p, side, 2.6, 0.7)
      stem(p, low, 1.7, 0.7)
      leaf(p, side[10], headingAt(side, 10) - 0.15, 0.22, 0.1, 0.14)
      leaf(p, side[28], headingAt(side, 28) + 0.5, 0.17, -0.2, 0.15)
      bud(p, low[60], headingAt(low, 60), 0.1)
      dot(p, ...side[side.length - 1], 0.012, 'accent')
    })
    lily(p, 0, 0.1, Math.PI / 2, 0.33)
  },

  rose(p) {
    middleRails(p)
    twice(p, 'middle', () => {
      const side = carryOn(bez([0.08, 0.2], [0.18, 0.06], [0.24, 0.22], [0.36, 0.17]), 0.32, -3, 21)
      const low = curl([0.08, 0.25], 0.65, 0.4, 0, -15)
      stem(p, low, 1.7, 0.6)
      stem(p, side, 2.6, 0.7)
      leaf(p, [0.12, 0.16], -0.1, 0.17, 0.1, 0.26)
      leaf(p, [0.12, 0.24], 0.45, 0.18, 0.1, 0.26)
      leaf(p, side[30], headingAt(side, 30) + 0.6, 0.12, -0.2, 0.24)
      leaf(p, [0.03, 0.32], 1.2, 0.15, 0.1, 0.26)
      dot(p, ...low[60], 0.012, 'accent')
      rose(p, 0.34, 0.17, 0.05, 0.4)
    })
    rose(p, 0, 0.215, 0.135)
  },

  peacock(p) {
    middleRails(p)
    twice(p, 'middle', () => {
      const side = curl([0.02, 0.1], 0.12, 0.42, 0.9, -1.2, 40)
      const low = curl([0.02, 0.1], 0.85, 0.27, 0.4, -0.6, 32)
      feather(p, side, 0.068)
      feather(p, low, 0.068)
    })
    feather(p, bez([0, 0.09], [0, 0.17], [0, 0.25], [0, 0.35], 32), 0.088)
    shape(p, arc(0, IN, 0.085, 0, Math.PI), 'line')
    shape(p, arc(0, IN, 0.05, 0, Math.PI), 'accent')
  }
}

// ---- Placing the pieces ----

/** Which way a corner opens: top left opens right and down, and so on. */
const SIDES: Record<string, P> = { tl: [1, 1], tr: [-1, 1], bl: [1, -1], br: [-1, -1] }

/** One unit, in pixels. A whole frame's pieces stop growing before they would overlap. */
function unitOf(layer: Layer, w: number, h: number): number {
  const base = Math.min(w, h)
  const u = base * 0.26 * (n(layer, 'size') || 1)
  const piece = s(layer, 'piece')
  if (piece !== 'frame' && piece !== 'corners') return u
  const room = base * (1 - 2 * (n(layer, 'margin') || 0))
  return Math.min(u, room / (piece === 'frame' && layer.props.middles !== 'none' ? 2 + 2 * MID : 2))
}

function setPaint(p: Pen, x0: number, y0: number, x1: number, y1: number): void {
  for (const role of ['line', 'accent', 'leaf'] as Role[]) {
    const c = p.hex[role]
    if (p.style !== 'shiny') {
      p.paint[role] = c
      continue
    }
    // Bands of light across the metal, ending on the plain color where the pieces join.
    const g = p.ctx.createLinearGradient(x0, y0, x1, y1)
    const deep = role === 'line' ? -0.35 : -0.2
    const stops = [0, deep, 0.5, 0, deep, 0.4, 0]
    stops.forEach((k, i) => g.addColorStop(i / (stops.length - 1), k ? shade(c, k) : c))
    p.paint[role] = g
  }
}

function drawPieces(ctx: Ctx, layer: Layer, w: number, h: number): void {
  const u = unitOf(layer, w, h)
  const design = s(layer, 'design')
  const p: Pen = {
    ctx,
    style: s(layer, 'style'),
    lw: Math.max(0.6 / u, 0.0085 * (n(layer, 'thickness') || 1)),
    hex: { line: s(layer, 'color'), accent: s(layer, 'color2'), leaf: s(layer, 'color3') },
    paint: { line: '', accent: '', leaf: '' }
  }
  const corner = (x: number, y: number, which: string): void => {
    const [sx, sy] = SIDES[which] ?? SIDES.tl
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(sx * u, sy * u)
    setPaint(p, 0, 0, 0.5, 0.5)
    ;(CORNERS[design] ?? CORNERS.sunburst)(p)
    ctx.restore()
  }
  const middle = (x: number, y: number, turn: number): void => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn)
    ctx.scale(u, u)
    setPaint(p, -MID, 0, MID, 0)
    ;(MIDDLES[design] ?? MIDDLES.sunburst)(p)
    ctx.restore()
  }

  const piece = s(layer, 'piece')
  if (piece === 'corner') {
    corner(n(layer, 'x') * w, n(layer, 'y') * h, s(layer, 'corner'))
    return
  }
  if (piece === 'middle') {
    middle(n(layer, 'x') * w, n(layer, 'y') * h, ((n(layer, 'rotation') || 0) * Math.PI) / 180)
    return
  }

  const m = (n(layer, 'margin') || 0) * Math.min(w, h)
  if (piece === 'frame') {
    const middles = s(layer, 'middles')
    const half = Math.PI / 2
    // Top, right, bottom, left: the middle of the side, its turn, its length, has a piece.
    const all = middles === 'all'
    const edges: [number, number, number, number, boolean][] = [
      [w / 2, m, 0, w - 2 * m, middles !== 'none'],
      [w - m, h / 2, half, h - 2 * m, all],
      [w / 2, h - m, Math.PI, w - 2 * m, all || middles === 'both'],
      [m, h / 2, -half, h - 2 * m, all]
    ]
    for (const [x, y, turn, len, has] of edges) {
      // The edge lines between the pieces, overlapping them a hair so no seam shows.
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(turn)
      ctx.scale(u, u)
      for (const role of ['line', 'accent', 'leaf'] as Role[]) p.paint[role] = p.hex[role]
      const end = len / 2 / u - 0.995
      const start = has ? MID - 0.005 : 0
      for (const [d, width] of RAILS) {
        if (has) {
          line(
            p,
            [
              [-end, d],
              [-start, d]
            ],
            width
          )
          line(
            p,
            [
              [start, d],
              [end, d]
            ],
            width
          )
        } else
          line(
            p,
            [
              [-end, d],
              [end, d]
            ],
            width
          )
      }
      ctx.restore()
      if (has) middle(x, y, turn)
    }
  }
  corner(m, m, 'tl')
  corner(w - m, m, 'tr')
  corner(m, h - m, 'bl')
  corner(w - m, h - m, 'br')
}

export function ornamentBox(layer: Layer, w: number, h: number): Box {
  const piece = s(layer, 'piece')
  if (piece !== 'corner' && piece !== 'middle') return { x: 0, y: 0, w, h }
  const u = unitOf(layer, w, h)
  const x = n(layer, 'x') * w
  const y = n(layer, 'y') * h
  if (piece === 'corner') {
    const [sx, sy] = SIDES[s(layer, 'corner')] ?? SIDES.tl
    return { x: sx > 0 ? x : x - u, y: sy > 0 ? y : y - u, w: u, h: u }
  }
  const a = ((n(layer, 'rotation') || 0) * Math.PI) / 180
  const pts = rect(-MID, 0, MID * 2, MID_DEPTH).map(([px, py]): P => [
    x + (px * Math.cos(a) - py * Math.sin(a)) * u,
    y + (px * Math.sin(a) + py * Math.cos(a)) * u
  ])
  const xs = pts.map((q) => q[0])
  const ys = pts.map((q) => q[1])
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }
}

// ---- Layer ----

interface Drawn {
  key: string
  x: number
  y: number
  sharp: HTMLCanvasElement
  glow: HTMLCanvasElement | null
}
const drawnCache = new Map<string, Drawn>()

function drawOnce(layer: Layer, w: number, h: number, key: string): Drawn {
  const blur = Math.max(1, Math.min(w, h) * 0.006)
  const neon = s(layer, 'style') === 'neon'
  const pad = Math.ceil(neon ? blur * 3 : 2) + 2
  // Only the part of the frame the ornament covers.
  const b = ornamentBox(layer, w, h)
  const x0 = Math.max(0, Math.floor(b.x - pad))
  const y0 = Math.max(0, Math.floor(b.y - pad))
  const width = Math.max(1, Math.min(Math.ceil(w), Math.ceil(b.x + b.w + pad)) - x0)
  const height = Math.max(1, Math.min(Math.ceil(h), Math.ceil(b.y + b.h + pad)) - y0)
  const sharp = Object.assign(document.createElement('canvas'), { width, height })
  const c = sharp.getContext('2d')!
  c.translate(-x0, -y0)
  c.lineJoin = 'miter'
  drawPieces(c, layer, w, h)
  let glow: HTMLCanvasElement | null = null
  if (neon) {
    glow = Object.assign(document.createElement('canvas'), { width, height })
    const g = glow.getContext('2d')!
    g.filter = `blur(${blur}px)`
    g.drawImage(sharp, 0, 0)
  }
  return { key, x: x0, y: y0, sharp, glow }
}

export function drawOrnament(ctx: Ctx, layer: Layer, w: number, h: number): void {
  // Opacity, glow and blend are applied below, so changing them needs no redraw.
  const { opacity, glow, blend, ...look } = layer.props
  const key = `${w}x${h}|${JSON.stringify(look)}`
  let d = drawnCache.get(layer.id)
  if (!d || d.key !== key) {
    if (drawnCache.size > 64) drawnCache.clear()
    d = drawOnce(layer, w, h, key)
    drawnCache.set(layer.id, d)
  }
  ctx.save()
  ctx.globalCompositeOperation = (blend || 'source-over') as GlobalCompositeOperation
  if (d.glow && Number(glow) > 0) {
    ctx.globalAlpha = Number(opacity) * Math.min(1, Number(glow))
    ctx.drawImage(d.glow, d.x, d.y)
    ctx.drawImage(d.glow, d.x, d.y)
  }
  ctx.globalAlpha = Number(opacity)
  ctx.drawImage(d.sharp, d.x, d.y)
  ctx.restore()
}
