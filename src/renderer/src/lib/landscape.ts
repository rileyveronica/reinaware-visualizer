// Glowing grid landscapes (Tron / synthwave): mountains, peaks, a canyon or ocean waves, seen in
// perspective and flown over. Heights come from layered noise; rows are drawn far to
// near, each one hiding what is behind it, so the ridges have clean silhouettes.
import type { Layer } from './project.svelte'
import { rand } from './random'

export const LANDSCAPE_TYPES = [
  { value: 'mountains', label: 'Mountains with a road' },
  { value: 'peaks', label: 'Mountain peaks' },
  { value: 'canyon', label: 'Canyon' },
  { value: 'ocean', label: 'Open ocean' },
  { value: 'flat', label: 'Flat grid' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

// ---- Noise -----------------------------------------------------------------------

const hash = rand

/** Smooth random values between grid points (value noise). */
function noise(x: number, z: number): number {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi)
  const b = hash(xi + 1, zi)
  const c = hash(xi, zi + 1)
  const d = hash(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Sharp mountain ridges: several layers of noise, folded so the tops come to points. */
function ridged(x: number, z: number): number {
  let sum = 0
  let amp = 0.6
  let freq = 0.35
  for (let o = 0; o < 4; o++) {
    const v = 1 - Math.abs(noise(x * freq, z * freq) * 2 - 1)
    sum += v * v * amp
    amp *= 0.5
    freq *= 2.1
  }
  return sum
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * Soft ocean swells rolling toward you: a few smooth waves crossing at different angles,
 * bigger in some places than others so they never look like a pattern. About -0.5 to 0.5,
 * which keeps the crests below the eye.
 */
function swell(x: number, z: number, T: number): number {
  const big = 0.6 + 0.4 * noise(x * 0.16 + 40, z * 0.16)
  return (
    big *
    (0.27 * Math.sin(z * 0.85 + x * 0.22 + T * 1.1) +
      0.15 * Math.sin(z * 1.15 - x * 0.75 + T * 1.5 + 1.7) +
      0.08 * Math.sin(z * 0.6 + x * 1.6 + T * 1.9 + 4.1))
  )
}

function heightAt(type: string, x: number, z: number, T: number): number {
  const ax = Math.abs(x)
  switch (type) {
    case 'flat':
      return 0
    case 'ocean':
      return swell(x, z, T)
    case 'canyon':
      // Steep walls on both sides of a winding floor.
      return smooth(0.8, 3.2, ax) ** 1.4 * (2.2 + 1.6 * ridged(x, z)) + 0.15 * noise(x * 2, z * 2)
    case 'peaks':
      return ridged(x, z) * 4.4
    default:
      // A flat road down the middle, mountains rising on both sides.
      return smooth(1.2, 4, ax) * ridged(x, z) * 3.2
  }
}

// ---- Colors ----------------------------------------------------------------------

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function rgba(hex: string, a: number): string {
  return `rgba(${rgb(hex).join(',')},${a})`
}

function mix(a: string, b: string, f: number): string {
  const A = rgb(a)
  const B = rgb(b)
  return `rgb(${A.map((c, i) => Math.round(c + (B[i] - c) * f)).join(',')})`
}

// ---- Drawing ---------------------------------------------------------------------

function drawSun(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  horizon: number,
  env: number
): void {
  const r = w * 0.16 * (1 + (n(layer, 'pulse') || 0) * 0.08 * env)
  const cx = w / 2
  const cy = horizon - r * 0.35
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r)
  g.addColorStop(0, s(layer, 'sunColor'))
  g.addColorStop(1, s(layer, 'sunColor2'))
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = g
  ctx.shadowColor = s(layer, 'sunColor2')
  ctx.shadowBlur = r * 0.4
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
  // The classic synthwave stripes: gaps that get thicker toward the bottom.
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 7; i++) {
    const f = i / 7
    const y = cy + r * (0.05 + f * 0.95)
    ctx.fillRect(cx - r, y, r * 2, r * (0.02 + f * 0.07))
  }
  ctx.restore()
  // A soft glow around it.
  const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.8)
  halo.addColorStop(0, rgba(s(layer, 'sunColor2'), 0.35))
  halo.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = halo
  ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4)
}

export function drawLandscape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  const type = s(layer, 'landscape')
  const flying = s(layer, 'motion') !== 'static'
  const horizon = n(layer, 'horizon') * h
  const lift = n(layer, 'height') * (1 + (n(layer, 'pulse') || 0) * 0.35 * env)
  const rainbow = s(layer, 'colors') === 'rainbow'
  const near = s(layer, 'color')
  const far = s(layer, 'color2')
  const glow = n(layer, 'glow')
  const base = Math.min(w, h)
  const width = Math.max(0.7, (n(layer, 'thickness') || 0.3) * base * 0.005)
  const fill = s(layer, 'fillColor')
  const fillAlpha = n(layer, 'fillOpacity')

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  if (Number(layer.props.sun)) drawSun(ctx, layer, w, horizon, env)

  // The grid: columns across, rows going away. The eye sits above the middle of the road.
  const detail = n(layer, 'detail') || 0.5
  const ocean = type === 'ocean'
  // The ocean is wide enough to reach both sides of the frame all the way to the horizon.
  const wide = ocean ? 3.4 : 1
  const COLS = Math.round((24 + detail * 40) * wide)
  const ROWS = Math.round(24 + detail * 40)
  const span = type === 'canyon' ? 7 : 9 * wide // half the width of the grid, in grid units
  const camH = type === 'canyon' ? 0.9 : 1.2
  const zNear = 0.6
  const zFar = 30
  const travel = flying ? T * (ocean ? 1.2 : 2.2) : 0
  const step = (zFar - zNear) / ROWS
  const offset = travel % step
  const focal = w * 0.55
  // Gentle side-to-side drift while flying, so it feels like a camera.
  const drift = flying ? Math.sin(T * 0.25) * 0.6 : 0

  const project = (x: number, y: number, z: number): [number, number] => [
    w / 2 + ((x - drift) / z) * focal,
    horizon - ((y - camH) / z) * focal
  ]

  const gap = (span * 2) / COLS
  let prev: [number, number][] | null = null
  let prevFrom = 0
  for (let r = ROWS; r >= 0; r--) {
    const z = zNear + r * step - offset
    if (z <= 0.2) continue
    const wz = z + travel
    const row: [number, number][] = []
    // Only the part of the ocean that's in the frame here, or was in the row behind.
    const reach = ocean ? ((z + step) * w) / 2 / focal + gap * 2 : Infinity
    const from = Math.max(0, Math.floor((drift - reach + span) / gap))
    const to = Math.min(COLS, Math.ceil((drift + reach + span) / gap))
    for (let c = from; c <= to; c++) {
      const x = -span + (c / COLS) * span * 2
      // Peaks stay low up close and rise in the distance, so they never block the view.
      const near = type === 'peaks' ? 0.12 + 0.88 * smooth(2, 12, z) : 1
      const y = heightAt(type, x, wz, flying ? T : 0) * lift * near
      row.push(project(x, y, z))
    }
    const f = 1 - r / ROWS // 0 far .. 1 near
    const color = rainbow ? `hsl(${(f * 220 + T * 25) % 360}, 95%, 60%)` : mix(far, near, f)
    // Hide everything behind this row.
    ctx.beginPath()
    ctx.moveTo(row[0][0], h + 10)
    for (const [x, y] of row) ctx.lineTo(x, y)
    ctx.lineTo(row[row.length - 1][0], h + 10)
    ctx.closePath()
    const a = ctx.globalAlpha
    ctx.globalAlpha = a * fillAlpha
    ctx.fillStyle = fill
    ctx.fill()
    ctx.globalAlpha = a * (0.25 + 0.75 * f) // far lines fade into the haze
    ctx.beginPath()
    for (let c = 0; c < row.length; c++) {
      if (c === 0) ctx.moveTo(row[c][0], row[c][1])
      else ctx.lineTo(row[c][0], row[c][1])
    }
    if (prev) {
      for (let c = 0; c < row.length; c++) {
        const behind = prev[c + from - prevFrom]
        if (!behind) continue
        ctx.moveTo(behind[0], behind[1])
        ctx.lineTo(row[c][0], row[c][1])
      }
    }
    ctx.strokeStyle = color
    ctx.lineWidth = width * (0.4 + 0.8 * f)
    ctx.shadowColor = color
    ctx.shadowBlur = base * 0.012 * glow
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.globalAlpha = a
    prev = row
    prevFrom = from
  }
}
