// Cyberspace: a neon wireframe city of data, flown through. An homage to cyberpunk
// stories, drawn with math: towers stand on a grid that runs to a glowing horizon, each
// one placed and sized by seeded random numbers from its spot on the grid, so the city
// goes on forever and is the same every time you play it.
import { seeded } from './random'
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

/** Grid spacing between tower spots, in world units. */
const CELL = 1.6
/** How far ahead it draws (in cells), and how many spots to each side. */
const ROWS = 34
const COLS = 7

interface Tower {
  x0: number
  x1: number
  z0: number
  z1: number
  h: number
  hue: number
  beam: boolean
  windows: number
}

/** The tower at grid spot (col, row), or null if that spot is empty. Same every time. */
function towerAt(col: number, row: number, density: number, tall: number): Tower | null {
  // A road runs down the middle.
  if (col === 0) return null
  const r = seeded(col * 9973 + row * 7919 + 17)
  if (r() > density) return null
  const half = CELL * (0.22 + r() * 0.16)
  const cx = col * CELL + (r() - 0.5) * CELL * 0.2
  const cz = row * CELL
  // Mostly low blocks, a few skyscrapers, taller away from the road.
  const h = (0.35 + r() ** 3 * 5 * (0.6 + Math.min(Math.abs(col), 4) * 0.15)) * tall
  return {
    x0: cx - half,
    x1: cx + half,
    z0: cz - half,
    z1: cz + half,
    h,
    hue: r(),
    beam: r() < 0.08,
    windows: Math.floor(r() * 5)
  }
}

export function drawCyberspace(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  const fly = s(layer, 'camera') === 'fly'
  const camH = fly ? 5.5 : 0.55
  const horizon = h * (fly ? 0.26 : 0.46)
  const f = h * 0.85
  const camZ = T * 2.2
  const camX = Math.sin(T * 0.23) * 0.35
  const density = n(layer, 'density')
  const tall = n(layer, 'height') || 1
  const glow = n(layer, 'glow') || 0
  const kick = (n(layer, 'pulse') || 0) * env
  const c1 = s(layer, 'color') || '#3ff0ff'
  const c2 = s(layer, 'color2') || '#ff2fa6'
  const rainbow = s(layer, 'colors') === 'rainbow'
  const base = n(layer, 'opacity')
  const lw = Math.max(1, h / 720)

  ctx.globalAlpha = base
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation

  // Sky: deep night with the city's glow along the horizon.
  if (n(layer, 'background') !== 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#03020a')
    sky.addColorStop(Math.max(0.01, horizon / h - 0.12), '#0a0620')
    sky.addColorStop(horizon / h, '#1a0a33')
    sky.addColorStop(Math.min(1, horizon / h + 0.01), '#05030d')
    sky.addColorStop(1, '#020107')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
  }
  const haze = ctx.createRadialGradient(w / 2, horizon, 0, w / 2, horizon, w * 0.6)
  haze.addColorStop(0, withAlpha(c2, 0.35 + kick * 0.25))
  haze.addColorStop(1, withAlpha(c2, 0))
  ctx.fillStyle = haze
  ctx.fillRect(0, 0, w, h)

  /** World point to screen; null when it's behind the camera. */
  const proj = (x: number, y: number, z: number): [number, number] | null => {
    const dz = z - camZ
    if (dz < 0.25) return null
    return [w / 2 + ((x - camX) * f) / dz, horizon - ((y - camH) * f) / dz]
  }
  const far = ROWS * CELL
  const fog = (z: number): number => Math.max(0, 1 - (z - camZ) / far) ** 0.8

  // The floor grid: lines running away to the horizon, and lines across that rush past.
  ctx.lineWidth = lw
  for (let i = -COLS * 2; i <= COLS * 2; i++) {
    const x = (i + 0.5) * CELL
    const a = proj(x, 0, camZ + 0.3)
    const b = proj(x, 0, camZ + far)
    if (!a || !b) continue
    ctx.strokeStyle = withAlpha(c2, 0.45)
    line(ctx, a, b)
  }
  for (let r = Math.ceil(camZ / CELL); r * CELL < camZ + far; r++) {
    const z = (r + 0.5) * CELL
    const a = proj(-COLS * 2 * CELL, 0, z)
    const b = proj(COLS * 2 * CELL, 0, z)
    if (!a || !b) continue
    ctx.strokeStyle = withAlpha(c2, 0.55 * fog(z) + kick * 0.2)
    line(ctx, a, b)
  }

  // Towers, far to near (and outside in), so nearer ones hide the ones behind.
  const first = Math.floor(camZ / CELL) + 1
  const towers: Tower[] = []
  for (let row = first + ROWS; row >= first; row--) {
    for (const col of colsOutsideIn()) {
      const tw = towerAt(col, row, density, tall)
      if (tw && tw.z0 - camZ > 0.6) towers.push(tw)
    }
  }
  for (const tw of towers) {
    const color = rainbow ? `hsl(${Math.round(tw.hue * 360)} 100% 62%)` : tw.hue < 0.75 ? c1 : c2
    drawTower(ctx, tw, proj, camH, camX, color, fog(tw.z0), glow, kick, lw)
  }
}

/** Columns from the outside in, alternating sides. */
function colsOutsideIn(): number[] {
  const out: number[] = []
  for (let c = COLS; c >= 1; c--) out.push(-c, c)
  return out
}

function drawTower(
  ctx: CanvasRenderingContext2D,
  tw: Tower,
  proj: (x: number, y: number, z: number) => [number, number] | null,
  camH: number,
  camX: number,
  color: string,
  fade: number,
  glow: number,
  kick: number,
  lw: number
): void {
  const P = (x: number, y: number, z: number): [number, number] => proj(x, y, z)!
  const { x0, x1, z0, z1, h } = tw
  if (!proj(x0, 0, z0)) return
  // The faces you can see: the front, the side facing the road, and the roof from above.
  const front = [P(x0, 0, z0), P(x1, 0, z0), P(x1, h, z0), P(x0, h, z0)]
  const sideX = x0 > camX ? x0 : x1 < camX ? x1 : null
  const side =
    sideX === null ? null : [P(sideX, 0, z0), P(sideX, 0, z1), P(sideX, h, z1), P(sideX, h, z0)]
  const roof = h < camH ? [P(x0, h, z0), P(x1, h, z0), P(x1, h, z1), P(x0, h, z1)] : null
  const faces = [side, roof, front].filter((q): q is [number, number][] => q !== null)

  // Solid dark faces first, so towers behind are hidden.
  ctx.fillStyle = '#05030c'
  for (const q of faces) poly(ctx, q, true)

  const a = fade * (0.75 + kick * 0.25)
  const edges = (width: number, alpha: number): void => {
    ctx.lineWidth = width
    ctx.strokeStyle = withAlpha(color, alpha)
    for (const q of faces) poly(ctx, q, false)
  }
  if (glow > 0) edges(lw * (3 + glow * 4), a * 0.18 * glow)
  edges(lw * (1 + kick), a)

  // Lit floors: lines across the front.
  if (tw.windows > 0) {
    ctx.lineWidth = lw * 0.8
    ctx.strokeStyle = withAlpha(color, a * 0.45)
    const floors = Math.min(24, Math.floor(h / 0.28))
    for (let k = 1; k < floors; k += tw.windows) {
      const y = (k / floors) * h
      line(ctx, P(x0, y, z0), P(x1, y, z0))
    }
  }
  // Some towers send a beam of data up into the sky, flashing on the beat.
  if (tw.beam) {
    const top = P((x0 + x1) / 2, h, (z0 + z1) / 2)
    ctx.lineWidth = lw * (1.5 + kick * 2)
    ctx.strokeStyle = withAlpha(color, fade * (0.5 + kick * 0.5))
    line(ctx, top, [top[0], 0])
  }
}

function line(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number]): void {
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.stroke()
}

function poly(ctx: CanvasRenderingContext2D, q: [number, number][], fill: boolean): void {
  ctx.beginPath()
  ctx.moveTo(q[0][0], q[0][1])
  for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1])
  ctx.closePath()
  if (fill) ctx.fill()
  else ctx.stroke()
}

/** A color (hex or hsl) at some see-through amount. */
function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha))
  if (color.startsWith('hsl(')) return color.replace(')', ` / ${a.toFixed(3)})`)
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  const v = parseInt(full, 16)
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a.toFixed(3)})`
}
