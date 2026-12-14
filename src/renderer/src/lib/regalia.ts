// Crowns, tiaras and wings, drawn with math so they recolor, glow and move with the beat.
// A crown sits with its band's center on the layer's x/y; wings are a mirrored pair whose
// roots sit `gap` apart, so a heart (or anything) can sit between them.
import type { Layer } from './project.svelte'

export const CROWN_TYPES = [
  { value: 'queen', label: 'Queen crown' },
  { value: 'queen-hearts', label: 'Queen crown with hearts' },
  { value: 'king', label: 'King crown (arches)' },
  { value: 'king-cross', label: 'King crown (crosses)' },
  { value: 'tiara', label: 'Tiara' },
  { value: 'tiara-drops', label: 'Tiara with drops' }
] as const

export const WING_TYPES = [
  { value: 'angel', label: 'Angel (feathers)' },
  { value: 'butterfly', label: 'Butterfly' },
  { value: 'bat', label: 'Bat / devil' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

type Pt = [number, number]
type Ctx = CanvasRenderingContext2D

// ---- Colors ----

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xffd23f
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

/** Lighter (amount > 0, toward white) or darker (amount < 0, toward black). */
function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const a = Math.abs(amount)
  const [r, g, b] = rgb(hex).map((c) => Math.round(c + (target - c) * a))
  return `rgb(${r},${g},${b})`
}

function rainbowAt(f: number, t: number): string {
  return `hsl(${(f * 300 + t * 40) % 360}, 100%, 64%)`
}

// ---- Shared motion ----

interface Motion {
  dx: number
  dy: number
  angle: number
  scale: number
}

/** Float bobs gently; Rock tilts side to side; both plus the beat pulse. */
function motionOf(layer: Layer, t: number, env: number, R: number): Motion {
  const T = t * (n(layer, 'speed') || 1)
  const motion = s(layer, 'motion')
  const m: Motion = { dx: 0, dy: 0, angle: 0, scale: 1 + (n(layer, 'pulse') || 0) * 0.3 * env }
  if (motion === 'float') {
    m.dy = Math.sin(T * 1.3) * R * 0.06
    m.dx = Math.sin(T * 0.7 + 1) * R * 0.02
  } else if (motion === 'rock') {
    m.angle = Math.sin(T * 1.1) * 0.08
  }
  return m
}

// ---- Crowns ----

interface Crown {
  /** The whole silhouette (band and points), drawn as one filled shape. */
  outline: Pt[]
  /** The band across the bottom, drawn darker so it reads as a separate piece. */
  band: Pt[]
  /** Extra lines: arches, filigree, crosses. */
  lines: Pt[][]
  /** Filled shapes on top of the outline: crosses, hearts. */
  extras: { pts: Pt[]; heart?: boolean }[]
  /** Gems, with a size; `big` gems get the beat sparkle. */
  gems: { at: Pt; r: number; big?: boolean; drop?: boolean }[]
  /** Fills behind the metal (a king crown's velvet cap). */
  cap?: Pt[]
}

/** Points along a quadratic curve, not including the start. */
function quad(a: Pt, c: Pt, b: Pt, steps = 10): Pt[] {
  const out: Pt[] = []
  for (let i = 1; i <= steps; i++) {
    const f = i / steps
    const g = 1 - f
    out.push([
      g * g * a[0] + 2 * g * f * c[0] + f * f * b[0],
      g * g * a[1] + 2 * g * f * c[1] + f * f * b[1]
    ])
  }
  return out
}

/** A small heart centered on (x, y), `r` across, as points. */
function heartPts(x: number, y: number, r: number): Pt[] {
  const pts: Pt[] = []
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const hx = 16 * Math.sin(a) ** 3
    const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
    pts.push([x + (hx / 17) * r, y + (hy / 17) * r])
  }
  return pts
}

function crossPts(x: number, y: number, r: number): Pt[] {
  const a = r * 0.28
  return [
    [x - a, y - r],
    [x + a, y - r],
    [x + a, y - a],
    [x + r * 0.75, y - a],
    [x + r * 0.75, y + a],
    [x + a, y + a],
    [x + a, y + r],
    [x - a, y + r],
    [x - a, y + a],
    [x - r * 0.75, y + a],
    [x - r * 0.75, y - a],
    [x - a, y - a]
  ]
}

/** A crown in units: x from -1 to 1, the band's bottom at y = 0, points going up (negative y). */
function buildCrown(type: string): Crown {
  const W = 0.82
  const bandTop = -0.24
  const band: Pt[] = [
    [-W, 0],
    [W, 0],
    [W, bandTop],
    [-W, bandTop]
  ]

  if (type === 'tiara' || type === 'tiara-drops') {
    // A low arc that curves down at the sides, with lacy peaks rising to a tall center.
    const arc = (x: number): number => 0.18 * x * x
    const bottom: Pt[] = []
    const top: Pt[] = []
    const lines: Pt[][] = []
    const gems: Crown['gems'] = []
    for (let i = 0; i <= 24; i++) {
      const x = -1 + (i / 24) * 2
      bottom.push([x, arc(x)])
    }
    const peaks = 7
    for (let i = 0; i <= peaks * 2; i++) {
      const x = -1 + (i / (peaks * 2)) * 2
      const k = 1 - Math.abs(x)
      const isPeak = i % 2 === 1
      const lift = isPeak ? 0.12 + 0.5 * k * k + (Math.abs(x) < 0.01 ? 0.1 : 0) : 0.1 + 0.05 * k
      top.push([x, arc(x) - lift])
      if (isPeak) {
        // A filigree loop under each peak, and a gem on top.
        const y = arc(x) - lift
        lines.push([
          [x - 0.06, arc(x) - 0.08],
          ...quad([x - 0.06, arc(x) - 0.08], [x, y + 0.02], [x + 0.06, arc(x) - 0.08], 8)
        ])
        gems.push({ at: [x, y + 0.01], r: 0.025 + 0.03 * k, big: k > 0.6 })
      }
    }
    // The center peak gets the big gem.
    const center = top[peaks]
    gems.push({ at: [0, center[1] + 0.18], r: 0.085, big: true, drop: true })
    if (type === 'tiara-drops') {
      for (const x of [-0.6, -0.3, 0.3, 0.6])
        gems.push({ at: [x, arc(x) + 0.09], r: 0.035, drop: true })
      gems.push({ at: [0, 0.12], r: 0.05, drop: true, big: true })
    }
    const outline = [...top, ...bottom.slice().reverse()]
    const bandPts = [
      ...bottom,
      ...bottom
        .slice()
        .reverse()
        .map(([x, y]): Pt => [x, y - 0.07])
    ]
    return { outline, band: bandPts, lines, extras: [], gems }
  }

  if (type === 'king') {
    // A band, two side posts, and arches meeting at an orb and cross on top.
    const outline: Pt[] = [
      [-W, 0],
      [W, 0],
      [W, bandTop],
      [W * 0.98, -0.42],
      ...quad([W * 0.98, -0.42], [W * 0.85, -0.95], [0, -0.92], 14),
      ...quad([0, -0.92], [-W * 0.85, -0.95], [-W * 0.98, -0.42], 14),
      [-W, bandTop]
    ]
    const cap: Pt[] = outline.slice(3).map(([x, y]): Pt => [x * 0.96, y + 0.03])
    const lines: Pt[][] = [
      [[0, bandTop], ...quad([0, bandTop], [0, -0.6], [0, -0.92], 8)],
      [[-W * 0.45, bandTop], ...quad([-W * 0.45, bandTop], [-W * 0.45, -0.75], [0, -0.92], 10)],
      [[W * 0.45, bandTop], ...quad([W * 0.45, bandTop], [W * 0.45, -0.75], [0, -0.92], 10)]
    ]
    const orb: Pt[] = []
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      orb.push([Math.cos(a) * 0.09, -1.0 + Math.sin(a) * 0.09])
    }
    const extras = [{ pts: orb }, { pts: crossPts(0, -1.22, 0.13) }]
    const gems: Crown['gems'] = [
      { at: [0, bandTop / 2], r: 0.07, big: true },
      { at: [-W * 0.5, bandTop / 2], r: 0.05 },
      { at: [W * 0.5, bandTop / 2], r: 0.05 },
      { at: [-W * 0.98, -0.45], r: 0.05, big: true },
      { at: [W * 0.98, -0.45], r: 0.05, big: true }
    ]
    return { outline, band, lines, extras, gems, cap }
  }

  // Pointed crowns: five points with valleys between, tallest in the middle.
  const king = type === 'king-cross'
  const tips = king ? [0.55, 0.62, 0.85, 0.62, 0.55] : [0.62, 0.8, 1.0, 0.8, 0.62]
  const outline: Pt[] = [
    [-W, 0],
    [W, 0],
    [W, bandTop]
  ]
  const xs = [-W, -W / 2, 0, W / 2, W]
  const gems: Crown['gems'] = []
  const extras: Crown['extras'] = []
  // Right to left along the top edge.
  for (let i = 4; i >= 0; i--) {
    const x = xs[i]
    const tip: Pt = [x, -tips[i]]
    if (i < 4) {
      // Valley between this point and the one to its right.
      const vx = (x + xs[i + 1]) / 2
      outline.push([vx + 0.06, -0.36], [vx, -0.32], [vx - 0.06, -0.36])
    }
    if (king)
      outline.push(
        [x + 0.07, tip[1] + 0.06],
        [x + 0.07, tip[1]],
        [x - 0.07, tip[1]],
        [x - 0.07, tip[1] + 0.06]
      )
    else outline.push([x + 0.02, tip[1] + 0.05], tip, [x - 0.02, tip[1] + 0.05])
    if (type === 'queen-hearts') extras.push({ pts: heartPts(x, tip[1] - 0.06, 0.09), heart: true })
    else if (king && i % 2 === 0) extras.push({ pts: crossPts(x, tip[1] - 0.13, 0.11) })
    else gems.push({ at: [x, tip[1] - (king ? 0.06 : 0.02)], r: i === 2 ? 0.07 : 0.05, big: true })
  }
  outline.push([-W, bandTop])
  // Gems along the band.
  for (const x of [-0.55, 0, 0.55])
    gems.push({ at: [x, bandTop / 2], r: x === 0 ? 0.075 : 0.05, big: x === 0 })
  for (const x of [-0.28, 0.28]) gems.push({ at: [x, bandTop / 2], r: 0.03 })
  const lines: Pt[][] = []
  if (!king) {
    // A curl of filigree in each point.
    for (let i = 0; i < 5; i++) {
      const x = xs[i]
      lines.push([
        [x, bandTop],
        ...quad([x, bandTop], [x, -tips[i] * 0.6], [x, -tips[i] + 0.12], 8)
      ])
    }
  }
  return { outline, band, lines, extras, gems }
}

const crownCache = new Map<string, Crown>()

function path(ctx: Ctx, pts: Pt[], close = true): void {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
}

/** A four-pointed glint, `r` long. */
function glint(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath()
  const k = r * 0.18
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x + k, y - k, x + r, y)
  ctx.quadraticCurveTo(x + k, y + k, x, y + r)
  ctx.quadraticCurveTo(x - k, y + k, x - r, y)
  ctx.quadraticCurveTo(x - k, y - k, x, y - r)
  ctx.fill()
}

function gemPath(ctx: Ctx, g: Crown['gems'][number]): void {
  const [x, y] = g.at
  ctx.beginPath()
  if (g.drop) {
    // A teardrop hanging from its top.
    ctx.moveTo(x, y - g.r * 1.4)
    ctx.quadraticCurveTo(x + g.r * 1.1, y + g.r * 0.2, x, y + g.r)
    ctx.quadraticCurveTo(x - g.r * 1.1, y + g.r * 0.2, x, y - g.r * 1.4)
  } else {
    ctx.arc(x, y, g.r, 0, Math.PI * 2)
  }
}

export function drawCrown(
  ctx: Ctx,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const type = s(layer, 'crown')
  let crown = crownCache.get(type)
  if (!crown) {
    crown = buildCrown(type)
    crownCache.set(type, crown)
  }
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const m = motionOf(layer, t, env, R)
  const style = s(layer, 'style')
  const color = s(layer, 'color')
  const gem = s(layer, 'gemColor')
  const rainbow = s(layer, 'colors') === 'rainbow'
  const glow = n(layer, 'glow')
  const T = t * (n(layer, 'speed') || 1)
  const line = 1 / R

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.translate(n(layer, 'x') * w + m.dx, n(layer, 'y') * h + m.dy)
  ctx.rotate(((n(layer, 'rotation') || 0) * Math.PI) / 180 + m.angle)
  ctx.scale(n(layer, 'stretchX') || 1, n(layer, 'stretchY') || 1)
  ctx.scale(R * m.scale, R * m.scale)
  // The layer's y is the middle of the crown, not its band.
  ctx.translate(0, 0.45)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const metal = rainbow ? rainbowAt(0.1, T) : color
  const glowColor = rainbow ? rainbowAt(0.5, T) : style === 'neon' ? color : shade(color, 0.3)
  ctx.shadowColor = glowColor
  ctx.shadowBlur = R * 0.12 * glow

  if (style === 'neon') {
    // Glowing tubes: the outline, the band line, the filigree, then a white-hot core.
    ctx.strokeStyle = metal
    ctx.lineWidth = 0.045
    path(ctx, crown.outline)
    ctx.stroke()
    path(ctx, crown.band)
    ctx.stroke()
    ctx.lineWidth = 0.025
    for (const l of crown.lines) {
      path(ctx, l, false)
      ctx.stroke()
    }
    for (const e of crown.extras) {
      ctx.strokeStyle = e.heart ? gem : metal
      path(ctx, e.pts)
      ctx.stroke()
    }
    ctx.shadowBlur = 0
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = 0.012
    path(ctx, crown.outline)
    ctx.stroke()
    ctx.shadowColor = gem
    ctx.shadowBlur = R * 0.1 * glow
    ctx.strokeStyle = gem
    ctx.lineWidth = 0.025
    for (const g of crown.gems) {
      gemPath(ctx, g)
      ctx.stroke()
    }
  } else {
    const shiny = style !== 'solid'
    if (crown.cap) {
      ctx.fillStyle = shade(gem, -0.35)
      path(ctx, crown.cap)
      ctx.fill()
    }
    const grad = ctx.createLinearGradient(0, -1, 0, 0.1)
    if (shiny) {
      grad.addColorStop(0, shade(metal, 0.55))
      grad.addColorStop(0.45, metal)
      grad.addColorStop(0.7, shade(metal, -0.35))
      grad.addColorStop(1, shade(metal, 0.25))
    } else {
      grad.addColorStop(0, metal)
      grad.addColorStop(1, metal)
    }
    ctx.fillStyle = grad
    ctx.strokeStyle = shade(metal, -0.55)
    ctx.lineWidth = 0.022
    if (crown.cap) {
      // The arches are metal over the velvet cap: draw them as thick lines, not a solid dome.
      ctx.lineWidth = 0.1
      ctx.strokeStyle = grad
      path(ctx, crown.outline.slice(3), false)
      ctx.stroke()
      for (const l of crown.lines) {
        path(ctx, l, false)
        ctx.stroke()
      }
      ctx.lineWidth = 0.022
      ctx.strokeStyle = shade(metal, -0.55)
    } else {
      path(ctx, crown.outline)
      ctx.fill()
      ctx.stroke()
    }
    ctx.shadowBlur = 0
    // The band, darker underneath and catching the light along its top.
    const bandGrad = ctx.createLinearGradient(0, -0.3, 0, 0.1)
    bandGrad.addColorStop(0, shiny ? shade(metal, 0.35) : metal)
    bandGrad.addColorStop(1, shiny ? shade(metal, -0.4) : shade(metal, -0.15))
    ctx.fillStyle = bandGrad
    path(ctx, crown.band)
    ctx.fill()
    ctx.stroke()
    if (!crown.cap) {
      ctx.strokeStyle = shade(metal, -0.45)
      ctx.lineWidth = 0.018
      for (const l of crown.lines) {
        path(ctx, l, false)
        ctx.stroke()
      }
    }
    for (const e of crown.extras) {
      ctx.fillStyle = e.heart ? gem : grad
      ctx.strokeStyle = e.heart ? shade(gem, -0.5) : shade(metal, -0.55)
      ctx.lineWidth = 0.018
      path(ctx, e.pts)
      ctx.fill()
      ctx.stroke()
    }
    // Gems: a deep color with a bright spot, like a cut stone catching light.
    for (const g of crown.gems) {
      const [x, y] = g.at
      const gg = ctx.createRadialGradient(
        x - g.r * 0.35,
        y - g.r * 0.35,
        g.r * 0.1,
        x,
        y,
        g.r * 1.2
      )
      gg.addColorStop(0, shiny ? shade(gem, 0.7) : gem)
      gg.addColorStop(0.5, gem)
      gg.addColorStop(1, shiny ? shade(gem, -0.5) : gem)
      ctx.fillStyle = gg
      ctx.strokeStyle = shade(metal, -0.5)
      ctx.lineWidth = line * 1.2
      gemPath(ctx, g)
      ctx.fill()
      ctx.stroke()
    }
  }

  // Sparkle: big gems glint, a little all the time and brightly on the beat.
  const sparkle = n(layer, 'sparkle')
  if (sparkle > 0) {
    ctx.shadowColor = '#ffffff'
    ctx.shadowBlur = R * 0.05
    ctx.fillStyle = '#ffffff'
    crown.gems.forEach((g, i) => {
      if (!g.big) return
      const twinkle = Math.max(0, Math.sin(T * 2.3 + i * 1.7)) ** 6 * 0.5
      const k = sparkle * Math.max(twinkle, env)
      if (k < 0.03) return
      glint(ctx, g.at[0] + g.r * 0.3, g.at[1] - g.r * 0.3, (0.05 + g.r * 1.6) * k)
    })
  }
  ctx.shadowBlur = 0
}

export function crownBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  return { x: cx - R * 1.05, y: cy - R * 1.0, w: R * 2.1, h: R * 1.8 }
}

// ---- Wings ----

interface Feather {
  base: Pt
  angle: number
  len: number
  width: number
  /** 0 at the body, 1 at the wingtip; picks the color along the two-color blend. */
  f: number
}

/** A right wing's feathers, root at (0, 0), reaching out to about x = 1. Back row first. */
function angelFeathers(): Feather[] {
  const out: Feather[] = []
  // The wing's arm: from the root up and out to the wrist, then to the tip.
  const arm = (f: number): Pt => {
    const g = 1 - f
    return [2 * g * f * 0.15 + f * f * 0.75, 2 * g * f * -0.75 + f * f * -0.8]
  }
  const rows = [
    // Long flight feathers hang down near the body and sweep out and up at the tip.
    { count: 12, from: 0.2, len: [0.47, 0.6], width: 0.065, spread: [95, -10] },
    { count: 10, from: 0.1, len: [0.3, 0.36], width: 0.07, spread: [100, 15] },
    { count: 9, from: 0.0, len: [0.16, 0.2], width: 0.07, spread: [105, 45] }
  ]
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const f = row.from + ((1 - row.from) * i) / (row.count - 1)
      const angle = row.spread[0] + (row.spread[1] - row.spread[0]) * f
      out.push({
        base: arm(f),
        angle: (angle * Math.PI) / 180,
        len: row.len[0] + (row.len[1] - row.len[0]) * f,
        width: row.width,
        f
      })
    }
  }
  return out
}

const FEATHERS = angelFeathers()

/** A long feather: rounded tip, narrowing to the quill. Angle is from the +x axis, down positive. */
function featherPath(ctx: Ctx, fe: Feather): void {
  const [x, y] = fe.base
  const ca = Math.cos(fe.angle)
  const sa = Math.sin(fe.angle)
  const tx = x + ca * fe.len
  const ty = y + sa * fe.len
  const nx = -sa * fe.width
  const ny = ca * fe.width
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.quadraticCurveTo(
    x + ca * fe.len * 0.5 + nx,
    y + sa * fe.len * 0.5 + ny,
    tx + nx * 0.35,
    ty + ny * 0.35
  )
  ctx.quadraticCurveTo(
    tx + ca * fe.width * 0.6,
    ty + sa * fe.width * 0.6,
    tx - nx * 0.35,
    ty - ny * 0.35
  )
  ctx.quadraticCurveTo(x + ca * fe.len * 0.5 - nx, y + sa * fe.len * 0.5 - ny, x, y)
  ctx.closePath()
}

/** Butterfly: an upper and lower wing, each a closed curve from the body. */
const BUTTERFLY = {
  upper: [
    [0, -0.05],
    ...quad([0, -0.05], [0.2, -0.9], [0.85, -0.85], 14),
    ...quad([0.85, -0.85], [1.15, -0.8], [0.95, -0.4], 10),
    ...quad([0.95, -0.4], [0.6, -0.08], [0.04, 0.02], 12)
  ] as Pt[],
  lower: [
    [0.03, 0.02],
    ...quad([0.03, 0.02], [0.75, 0.0], [0.78, 0.38], 12),
    ...quad([0.78, 0.38], [0.75, 0.78], [0.35, 0.72], 10),
    ...quad([0.35, 0.72], [0.1, 0.62], [0, 0.08], 10)
  ] as Pt[],
  veins: [
    [
      [0.02, -0.02],
      [0.75, -0.8]
    ],
    [
      [0.02, -0.02],
      [0.95, -0.55]
    ],
    [
      [0.02, 0],
      [0.75, -0.25]
    ],
    [
      [0.02, 0.03],
      [0.7, 0.35]
    ],
    [
      [0.02, 0.04],
      [0.45, 0.65]
    ]
  ] as Pt[][],
  spots: [
    { at: [0.68, -0.6] as Pt, r: 0.13 },
    { at: [0.5, 0.42] as Pt, r: 0.1 }
  ]
}

/** Bat: arm bones out to the wrist, finger bones to the tips, scalloped skin between. */
const BAT = (() => {
  const shoulder: Pt = [0, 0]
  const elbow: Pt = [0.42, -0.42]
  const wrist: Pt = [0.72, -0.62]
  const tips: Pt[] = [
    [1.1, -0.42],
    [1.05, 0.0],
    [0.78, 0.3],
    [0.42, 0.36]
  ]
  // The skin's edge: from the top of the wrist out to each tip, curving in between.
  const edge: Pt[] = [shoulder, elbow, wrist, tips[0]]
  for (let i = 1; i < tips.length; i++) {
    const a = tips[i - 1]
    const b = tips[i]
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    // Pull the middle of each scallop back toward the wrist.
    const c: Pt = [mid[0] + (wrist[0] - mid[0]) * 0.35, mid[1] + (wrist[1] - mid[1]) * 0.35]
    edge.push(...quad(a, c, b, 8))
  }
  edge.push(...quad(tips[tips.length - 1], [0.2, 0.2], [0, 0.12], 8))
  const bones: Pt[][] = [[shoulder, elbow, wrist], ...tips.map((tip): Pt[] => [wrist, tip])]
  return { edge, bones, claw: [wrist[0] + 0.02, wrist[1] - 0.06] as Pt }
})()

export function drawWings(
  ctx: Ctx,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const base = motionOf(layer, t, env, R)
  const type = s(layer, 'wings')
  const style = s(layer, 'style')
  const motion = s(layer, 'motion')
  const flap = n(layer, 'flap')
  const T = t * (n(layer, 'speed') || 1)
  const gap = n(layer, 'gap')
  const glow = n(layer, 'glow')
  const rainbow = s(layer, 'colors') === 'rainbow'
  const c1 = s(layer, 'color')
  const c2 = s(layer, 'color2')
  const colorAt = (f: number): string => (rainbow ? rainbowAt(f, T) : mix(c1, c2, f))

  // How folded the wings are right now: 0 open, 1 as folded as Flap allows.
  let fold = 0
  if (motion === 'flap') fold = (0.5 - 0.5 * Math.cos(T * 2.6)) * flap
  else if (motion === 'beat') fold = env * flap

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.translate(n(layer, 'x') * w + base.dx, n(layer, 'y') * h + base.dy)
  ctx.rotate(((n(layer, 'rotation') || 0) * Math.PI) / 180 + base.angle)
  ctx.scale(n(layer, 'stretchX') || 1, n(layer, 'stretchY') || 1)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const glowColor = colorAt(0.5)

  // Center the pair on the layer's y: wings rise above their roots.
  const e = wingExtent(type)
  ctx.translate(0, (-(e.minY + e.maxY) / 2) * R * base.scale)

  for (const side of [1, -1]) {
    ctx.save()
    ctx.translate((side * gap * R) / 2, 0)
    // Flapping: the wing swings forward (narrower, seen edge-on) and lifts a little.
    ctx.rotate(-side * fold * 0.35)
    ctx.scale(side * R * base.scale * (1 - fold * 0.6), R * base.scale)
    const lw = 1 / R
    ctx.shadowColor = glowColor
    ctx.shadowBlur = R * 0.1 * glow

    if (type === 'angel') {
      for (const fe of FEATHERS) {
        featherPath(ctx, fe)
        if (style === 'neon') {
          ctx.strokeStyle = colorAt(fe.f)
          ctx.lineWidth = 0.018
          ctx.stroke()
        } else {
          ctx.fillStyle = style === 'solid' ? c1 : colorAt(fe.f)
          ctx.fill()
          ctx.strokeStyle = style === 'solid' ? shade(c1, -0.35) : shade(colorAt(fe.f), -0.25)
          ctx.lineWidth = lw * 1.2
          ctx.stroke()
        }
      }
    } else if (type === 'butterfly') {
      for (const part of [BUTTERFLY.lower, BUTTERFLY.upper]) {
        path(ctx, part)
        if (style === 'neon') {
          ctx.strokeStyle = colorAt(0.2)
          ctx.lineWidth = 0.035
          ctx.stroke()
        } else {
          const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1.1)
          g.addColorStop(0, style === 'solid' ? c1 : colorAt(0))
          g.addColorStop(1, style === 'solid' ? c1 : colorAt(1))
          ctx.fillStyle = g
          ctx.fill()
          ctx.strokeStyle = shade(style === 'solid' ? c1 : colorAt(1), -0.55)
          ctx.lineWidth = 0.03
          ctx.stroke()
        }
      }
      ctx.shadowBlur = style === 'neon' ? ctx.shadowBlur : 0
      ctx.strokeStyle =
        style === 'neon' ? colorAt(0.6) : shade(style === 'solid' ? c1 : colorAt(1), -0.5)
      ctx.lineWidth = 0.014
      for (const v of BUTTERFLY.veins) {
        path(ctx, v, false)
        ctx.stroke()
      }
      for (const sp of BUTTERFLY.spots) {
        ctx.beginPath()
        ctx.arc(sp.at[0], sp.at[1], sp.r, 0, Math.PI * 2)
        if (style === 'neon') {
          ctx.strokeStyle = colorAt(1)
          ctx.stroke()
        } else {
          ctx.fillStyle = style === 'solid' ? shade(c1, 0.5) : colorAt(1 - sp.r)
          ctx.fill()
          ctx.beginPath()
          ctx.arc(sp.at[0], sp.at[1], sp.r * 0.45, 0, Math.PI * 2)
          ctx.fillStyle = style === 'solid' ? shade(c1, -0.4) : colorAt(0)
          ctx.fill()
        }
      }
    } else {
      path(ctx, BAT.edge)
      if (style === 'neon') {
        ctx.strokeStyle = colorAt(0.8)
        ctx.lineWidth = 0.03
        ctx.stroke()
      } else {
        const g = ctx.createLinearGradient(0, -0.6, 0.6, 0.4)
        g.addColorStop(0, style === 'solid' ? c1 : colorAt(0))
        g.addColorStop(1, style === 'solid' ? c1 : colorAt(1))
        ctx.fillStyle = g
        ctx.fill()
        ctx.strokeStyle = shade(style === 'solid' ? c1 : colorAt(0), -0.5)
        ctx.lineWidth = 0.02
        ctx.stroke()
      }
      // Bones, thick at the arm and thin in the fingers.
      ctx.strokeStyle =
        style === 'neon' ? colorAt(0.2) : shade(style === 'solid' ? c1 : colorAt(0), -0.45)
      BAT.bones.forEach((b, i) => {
        ctx.lineWidth = i === 0 ? 0.05 : 0.025
        path(ctx, b, false)
        ctx.stroke()
      })
      path(ctx, [BAT.bones[0][2], BAT.claw], false)
      ctx.lineWidth = 0.03
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.shadowBlur = 0
}

function mix(a: string, b: string, f: number): string {
  const x = rgb(a)
  const y = rgb(b)
  const k = Math.min(1, Math.max(0, f))
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * k))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

/** How far each kind of wing reaches, in units, so the pair can be centered and boxed. */
function wingExtent(type: string): { maxX: number; minY: number; maxY: number } {
  let pts: Pt[]
  if (type === 'angel') {
    pts = FEATHERS.flatMap((fe): Pt[] => [
      fe.base,
      [fe.base[0] + Math.cos(fe.angle) * fe.len, fe.base[1] + Math.sin(fe.angle) * fe.len]
    ])
  } else if (type === 'butterfly') pts = [...BUTTERFLY.upper, ...BUTTERFLY.lower]
  else pts = BAT.edge
  return {
    maxX: Math.max(...pts.map((p) => p[0])) + 0.03,
    minY: Math.min(...pts.map((p) => p[1])) - 0.03,
    maxY: Math.max(...pts.map((p) => p[1])) + 0.03
  }
}

export function wingsBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const R = (n(layer, 'size') * Math.min(w, h)) / 2
  const e = wingExtent(s(layer, 'wings'))
  const half = (n(layer, 'gap') * R) / 2 + R * e.maxX
  const tall = (e.maxY - e.minY) * R
  return { x: n(layer, 'x') * w - half, y: n(layer, 'y') * h - tall / 2, w: half * 2, h: tall }
}
