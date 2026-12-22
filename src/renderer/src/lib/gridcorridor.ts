// Grid corridors: hallways of neon strips and softly lit walls, flown down. Each design is
// a cross-section (diamond, hexagon, cross...) and a pattern on its walls (windows, braces,
// panels, blocks). Drawn far to near, one stretch of hallway at a time.
//
// The pattern repeats every PERIOD stretches, so a loop can end exactly where it began.
import { rand } from './random'

type P = [number, number]
type RGB = [number, number, number]

interface Design {
  /** Corners of the cross-section, going round. About 1 from the middle. */
  points: P[]
  pattern: 'windows' | 'braces' | 'panels' | 'blocks' | 'slats'
  /** How much each stretch is turned from the one before it, in radians. */
  turn?: number
  /** A second frame hanging inside every other stretch: its size and turn. */
  inner?: { size: number; turn: number }
  /** Mirrored designs look better when the far end sits a little off the middle. */
  shift?: number
}

const ring = (sides: number, turn: number, r = 1): P[] =>
  Array.from({ length: sides }, (_, i) => {
    const a = turn + (i * Math.PI * 2) / sides
    return [Math.cos(a) * r, Math.sin(a) * r]
  })

const A = 0.42
const B = 0.98
const CROSS: P[] = [
  [A, -B],
  [A, -A],
  [B, -A],
  [B, A],
  [A, A],
  [A, B],
  [-A, B],
  [-A, A],
  [-B, A],
  [-B, -A],
  [-A, -A],
  [-A, -B]
]

export const GRID_DESIGNS: Record<string, Design> = {
  gallery: { points: ring(4, 0), pattern: 'windows', shift: 0.07 },
  lattice: { points: ring(4, Math.PI / 4, 1.1), pattern: 'braces', shift: 0.05 },
  honeycomb: { points: ring(6, 0), pattern: 'panels' },
  nested: { points: ring(8, Math.PI / 8), pattern: 'slats', inner: { size: 0.74, turn: 0 } },
  canyon: { points: ring(4, Math.PI / 4, 1.15), pattern: 'blocks' },
  cross: { points: CROSS, pattern: 'windows' },
  prism: { points: ring(3, -Math.PI / 2, 1.35), pattern: 'braces', turn: 0.09 }
}

export const PERIOD = 4
const NEAR = 0.24
const GAP = 0.75
const STRETCHES = 18

const WHITE: RGB = [255, 255, 255]
const known = new Map<string, RGB>()

/** The colors in use are hex or the rainbow's hsl(). */
function rgb(color: string): RGB {
  let c = known.get(color)
  if (c) return c
  const hsl = /^hsl\((-?[\d.]+), *([\d.]+)%, *([\d.]+)%\)$/.exec(color)
  if (hsl) {
    const [h, sat, l] = [Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100]
    const part = (k: number): number => {
      const q = (((k + h / 30) % 12) + 12) % 12
      return 255 * (l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(q - 3, 9 - q, 1)))
    }
    c = [part(0), part(8), part(4)]
  } else {
    const v = parseInt(color.replace('#', ''), 16) || 0
    c = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  }
  if (known.size > 800) known.clear()
  known.set(color, c)
  return c
}

const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k
]
const css = (c: RGB, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

export interface GridOptions {
  design: string
  w: number
  h: number
  base: number
  /** How far down the hallway, in stretches. Repeats every PERIOD. */
  travel: number
  spin: number
  paint: (index: number, depth: number) => string
  bg: string
  /** The line color of the solid look. */
  outline: string
  fill: number
  count: number
  thickness: number
  glow: number
  solid: boolean
  mirrored: boolean
}

export function drawGridCorridor(ctx: CanvasRenderingContext2D, o: GridOptions): void {
  const design = GRID_DESIGNS[o.design]
  const size = Math.min(o.w, o.h)
  const f = size * 0.62
  const shift = o.mirrored ? (design.shift ?? 0) * size : 0
  const cx = o.w / 2 + shift
  const cy = o.h / 2 + shift
  const pts = design.points
  const sides = pts.length
  const first = Math.floor(o.travel)
  const bg = rgb(o.bg)
  const lineScale = size * (0.0009 + o.thickness * 0.008)

  /** A corner turned with its stretch. `at` is the distance, in stretches from the start. */
  const turned = ([x, y]: P, at: number, extra = 0): P => {
    const a = o.spin + extra + (design.turn ?? 0) * (at - o.travel)
    const c = Math.cos(a)
    const s = Math.sin(a)
    return [x * c - y * s, x * s + y * c]
  }
  const zOf = (at: number): number => Math.max(NEAR, NEAR + (at - o.travel) * GAP)
  /** A point on a wall: u along it, `at` down the hallway, `out` toward the middle. */
  const wall = (side: number, u: number, at: number, out = 0): P => {
    const p = turned(pts[side], at)
    const q = turned(pts[(side + 1) % sides], at)
    const dx = q[0] - p[0]
    const dy = q[1] - p[1]
    const len = Math.hypot(dx, dy)
    const x = p[0] + dx * u - (dy / len) * out
    const y = p[1] + dy * u + (dx / len) * out
    const z = zOf(at)
    return [cx + (x / z) * f, cy + (y / z) * f]
  }
  const poly = (list: P[]): void => {
    list.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)))
    ctx.closePath()
  }

  /** A neon strip: wide faint strokes for the glow, then a near-white core. */
  const neon = (color: RGB, z: number, a: number, weight: number, path: () => void): void => {
    ctx.beginPath()
    path()
    const lw = Math.min(size * 0.016, Math.max(0.7, (lineScale * weight) / z ** 0.8))
    if (o.solid) {
      ctx.globalAlpha = o.base * a
      ctx.strokeStyle = o.outline
      ctx.lineWidth = lw
      ctx.stroke()
      return
    }
    ctx.strokeStyle = css(color)
    if (o.glow > 0) {
      ctx.globalAlpha = o.base * a * o.glow * 0.13
      ctx.lineWidth = lw * 9
      ctx.stroke()
      ctx.globalAlpha = o.base * a * o.glow * 0.28
      ctx.lineWidth = lw * 3.6
      ctx.stroke()
    }
    ctx.globalAlpha = o.base * a
    ctx.strokeStyle = css(mix(color, WHITE, 0.45))
    ctx.lineWidth = lw
    ctx.stroke()
  }

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  // Light at the far end, so the hallway doesn't stop at a hole.
  if (!o.solid && o.fill > 0) {
    ctx.beginPath()
    poly(pts.map((_, side) => wall(side, 0, first + STRETCHES * 0.75)))
    ctx.globalAlpha = o.base * Math.min(1, o.fill * 1.3)
    ctx.fillStyle = css(mix(bg, rgb(o.paint(0, 0.2)), 0.6))
    ctx.fill()
  }
  const panes = 2 + Math.round(o.count * 3)

  for (let k = STRETCHES; k >= 0; k--) {
    const index = first + k
    const z0 = zOf(index)
    // Which stretch of the repeating pattern this is.
    const id = ((index % PERIOD) + PERIOD) % PERIOD
    const depth = 1 - (index - o.travel) / STRETCHES
    const a = Math.min(1, Math.max(0, depth * 2.4))
    if (a <= 0) continue
    // Two stretches of one color, then two of the other, like zones of light.
    const here = rgb(o.paint(id >> 1, depth))
    const next = rgb(o.paint(((id + 1) % PERIOD) >> 1, depth))
    const other = rgb(o.paint(1 - (id >> 1), depth))

    // Lines down the corners. Blocks stand in front of them, so there they go first.
    const corners = (): void =>
      neon(next, z0, a * 0.7, 0.55, () => {
        for (let side = 0; side < sides; side++) {
          ctx.moveTo(...wall(side, 0, index))
          ctx.lineTo(...wall(side, 0, index + 1))
        }
      })
    if (design.pattern === 'blocks') corners()

    for (let side = 0; side < sides; side++) {
      const r = (n: number): number => rand(id * 31 + side, n, 5)
      const quad = (u0: number, u1: number, v0: number, v1: number, out = 0): P[] => [
        wall(side, u0, index + v0, out),
        wall(side, u1, index + v0, out),
        wall(side, u1, index + v1, out),
        wall(side, u0, index + v1, out)
      ]

      // The wall, lit from the strips at both ends.
      if (o.solid || o.fill > 0) {
        ctx.beginPath()
        poly(quad(0, 1, 0, 1))
        if (o.solid) {
          ctx.globalAlpha = o.base * a
          ctx.fillStyle = css((id + side) % 2 ? mix(here, bg, 0.35) : here)
        } else {
          const near = wall(side, 0, index)
          const far = wall(side, 0, index + 1)
          const along = wall(side, 1, index)
          // Straight across the wall, from the near strip to the far one.
          const ex = along[0] - near[0]
          const ey = along[1] - near[1]
          const e2 = ex * ex + ey * ey || 1
          const back = ((far[0] - near[0]) * ex + (far[1] - near[1]) * ey) / e2
          const g = ctx.createLinearGradient(
            near[0],
            near[1],
            far[0] - ex * back,
            far[1] - ey * back
          )
          const shade = 0.75 + r(1) * 0.25
          g.addColorStop(0, css(here, shade))
          g.addColorStop(0.3, css(mix(here, bg, 0.5), shade))
          g.addColorStop(0.7, css(mix(next, bg, 0.62), shade))
          g.addColorStop(1, css(next, shade * 0.85))
          ctx.globalAlpha = o.base * a * o.fill
          ctx.fillStyle = g
        }
        ctx.fill()
      }

      const dark = (list: P[], strength: number): void => {
        if (!o.solid && o.fill <= 0) return
        ctx.beginPath()
        poly(list)
        ctx.globalAlpha = o.base * a * strength
        ctx.fillStyle = css(o.solid ? mix(here, bg, 0.7) : mix(bg, here, 0.1))
        ctx.fill()
      }

      if (design.pattern === 'windows') {
        // Recessed windows, two deep; some have a neon cross inside.
        const lines: P[][] = []
        const crosses: P[][] = []
        const cols = sides > 6 ? Math.max(1, panes - 2) : panes
        for (let c = 0; c < cols; c++)
          for (let d = 0; d < 2; d++) {
            const u0 = (c + 0.2) / cols
            const u1 = (c + 0.8) / cols
            const v0 = 0.14 + d * 0.4
            const v1 = v0 + 0.3
            dark(quad(u0, u1, v0, v1), 0.45)
            dark(quad(u0, u1, v0, v1, -0.05), 0.75)
            if (r(20 + c * 2 + d) < 0.4) crosses.push(quad(u0, u1, v0, v1, -0.05))
            else if (r(40 + c * 2 + d) < 0.5) lines.push(quad(u0, u1, v0, v1))
          }
        neon(here, z0, a * 0.55, 0.35, () => lines.forEach(poly))
        neon(other, z0, a * 0.8, 0.35, () => {
          for (const [p, q, s, t] of crosses) {
            ctx.moveTo(...p)
            ctx.lineTo(...s)
            ctx.moveTo(...q)
            ctx.lineTo(...t)
          }
        })
      } else if (design.pattern === 'braces') {
        // Triangle bracing, like the girders of a bridge.
        const cells = panes
        for (let c = 0; c < cells; c++) {
          if (r(60 + c) < 0.35) dark(quad(c / cells, (c + 1) / cells, 0, 1), 0.55)
        }
        neon(here, z0, a * 0.7, 0.4, () => {
          for (let c = 0; c < cells; c++) {
            ctx.moveTo(...wall(side, c / cells, index))
            ctx.lineTo(...wall(side, (c + 0.5) / cells, index + 0.5))
            ctx.lineTo(...wall(side, (c + 1) / cells, index))
            ctx.moveTo(...wall(side, c / cells, index + 1))
            ctx.lineTo(...wall(side, (c + 0.5) / cells, index + 0.5))
            ctx.lineTo(...wall(side, (c + 1) / cells, index + 1))
          }
        })
        neon(other, z0, a * 0.6, 0.3, () => {
          ctx.moveTo(...wall(side, 0, index + 0.5))
          ctx.lineTo(...wall(side, 1, index + 0.5))
        })
      } else if (design.pattern === 'panels') {
        // Six-sided tiles set into the wall, some of them lit.
        const cells = Math.max(1, panes - 1)
        const lit: P[][] = []
        const off: P[][] = []
        for (let c = 0; c < cells; c++)
          for (let d = 0; d < 2; d++) {
            const tile = [0, 1, 2, 3, 4, 5].map((i): P => {
              const t = (i * Math.PI) / 3
              return wall(
                side,
                (c + 0.5 + Math.cos(t) * 0.44) / cells,
                index + 0.27 + d * 0.46 + Math.sin(t) * 0.22
              )
            })
            ;(r(70 + c * 2 + d) < 0.35 ? lit : off).push(tile)
          }
        for (const tile of off) dark(tile, 0.6)
        neon(here, z0, a * 0.55, 0.3, () => off.forEach(poly))
        if (o.solid || o.fill > 0) {
          ctx.beginPath()
          lit.forEach(poly)
          ctx.globalAlpha = o.base * a * (o.solid ? 1 : o.fill * 0.8)
          ctx.fillStyle = css(other)
          ctx.fill()
        }
        neon(other, z0, a * 0.9, 0.45, () => lit.forEach(poly))
      } else if (design.pattern === 'slats') {
        // Long slats running down the hallway, with gaps between them.
        for (let c = 0; c < panes; c++)
          dark(quad((c + 0.25) / panes, (c + 0.75) / panes, 0.1, 0.9), 0.6)
        neon(other, z0, a * 0.6, 0.3, () => {
          for (let c = 0; c < panes; c++) {
            if (r(80 + c) > 0.6) continue
            poly(quad((c + 0.25) / panes, (c + 0.75) / panes, 0.1, 0.9))
          }
        })
      } else {
        // Blocks of different heights standing out from the wall.
        for (let d = 1; d >= 0; d--)
          for (let c = 0; c < panes; c++) {
            const q = 90 + c * 2 + d
            if (r(q) < 0.2) continue
            const u0 = (c + 0.08) / panes
            const u1 = (c + 0.92) / panes
            const v0 = d * 0.5 + 0.05
            const v1 = v0 + 0.4
            const out = 0.05 + r(q + 20) ** 2 * 0.34
            const low = quad(u0, u1, v0, v1)
            const top = quad(u0, u1, v0, v1, out)
            const tint = r(q + 40) < 0.3 ? other : here
            const face = (list: P[], light: number): void => {
              if (!o.solid && o.fill <= 0) return
              ctx.beginPath()
              poly(list)
              ctx.globalAlpha = o.base * a
              ctx.fillStyle = css(mix(bg, tint, o.solid ? 0.35 + light : light * o.fill * 1.5))
              ctx.fill()
            }
            // Far sides first: the two flanks, the top, then the end facing us.
            face([low[0], low[3], top[3], top[0]], 0.22)
            face([low[1], low[2], top[2], top[1]], 0.22)
            face(top, 0.5)
            face([low[0], low[1], top[1], top[0]], 0.12)
            neon(tint, z0, a * 0.75, 0.36, () => {
              poly(top)
              for (const i of [0, 1]) {
                ctx.moveTo(...low[i])
                ctx.lineTo(...top[i])
              }
            })
          }
      }
    }

    if (design.pattern !== 'blocks') corners()
    // The big strip around the hallway, and the hanging frame.
    if (index < o.travel) continue
    neon(here, z0, a, 1, () => poly(pts.map((_, side) => wall(side, 0, index))))
    if (design.inner && id % 2 === 0) {
      const { size: scale, turn } = design.inner
      const hang = (extra: number): P[] =>
        ring(4, turn + extra, scale).map((p): P => {
          const [x, y] = turned(p, index)
          return [cx + (x / z0) * f, cy + (y / z0) * f]
        })
      neon(other, z0, a * 0.95, 0.7, () => {
        poly(hang(0))
        poly(hang(Math.PI / 4))
      })
    }
  }
  ctx.restore()
}
