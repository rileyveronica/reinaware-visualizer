// Effects that work on the whole frame: star flares that burst on the beat, disco-ball
// light spots, a rainbow color cycle for everything below, and scrolling credits.
import { firstBeatAt, project, type Layer } from './project.svelte'
import { rand } from './random'
import { cssFont } from './fonts'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

export const FX_TYPES = [
  { label: 'Star flares', value: 'flares' },
  { label: 'Color reflections', value: 'disco' },
  { label: 'Rainbow color cycle', value: 'rainbow' },
  { label: 'Scrolling credits', value: 'credits' }
]

const NEON = ['#ff2fa6', '#3ff0ff', '#9b5cff', '#ffd23f', '#3ddc97', '#ff7a1a']

/** Which pulse this is (it counts up by one on every pulse), for picking new places. */
function pulseIndex(t: number, every: number): number {
  const period = (60 / project.bpm) * (every || 1)
  return Math.floor((t - firstBeatAt()) / period)
}

// ---- Star flares -------------------------------------------------------------------------

/** A four-pointed flare: two long thin spikes, two short ones, and a bright middle. */
function flare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  spin: number
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(spin)
  ctx.shadowColor = color
  ctx.shadowBlur = r * 0.5
  ctx.fillStyle = color
  for (let i = 0; i < 4; i++) {
    const len = i % 2 ? r * 0.55 : r
    ctx.beginPath()
    ctx.moveTo(0, -len)
    ctx.quadraticCurveTo(r * 0.05, -r * 0.05, len * 0.08, 0)
    ctx.quadraticCurveTo(r * 0.05, r * 0.05, 0, len)
    ctx.quadraticCurveTo(-r * 0.05, r * 0.05, -len * 0.08, 0)
    ctx.quadraticCurveTo(-r * 0.05, -r * 0.05, 0, -len)
    ctx.fill()
    ctx.rotate(Math.PI / 2)
  }
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.3)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawFlares(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const count = Math.max(1, Math.round(n(layer, 'count') || 8))
  const seed = n(layer, 'seed') || 1
  const R = n(layer, 'size') * Math.min(w, h) * 0.5
  const mixed = s(layer, 'colors') === 'mix'
  const beat = pulseIndex(t, n(layer, 'every'))
  // Each pulse, a new set of flares bursts out and fades before the next one.
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed + beat * 0.001, i, k)
    const pop = Math.max(0, env * (0.6 + r(1) * 0.6) - r(2) * 0.25)
    if (pop <= 0.02) continue
    const size = R * (0.35 + r(3) * 0.65) * (0.5 + pop * 0.6)
    ctx.globalAlpha = n(layer, 'opacity') * Math.min(1, pop * 1.4)
    const color = mixed ? NEON[Math.floor(r(4) * NEON.length)] : s(layer, 'color')
    flare(ctx, r(5) * w, r(6) * h, size, color, r(7) * 0.6 - 0.3 + t * 0.2)
  }
}

// ---- Color reflections ---------------------------------------------------------------

/** Light spots thrown by a turning mirror ball: they sweep sideways and flash on the beat. */
function drawDisco(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const count = Math.max(1, Math.round(n(layer, 'count') || 40))
  const seed = n(layer, 'seed') || 1
  const T = t * (n(layer, 'speed') || 1)
  const R = n(layer, 'size') * Math.min(w, h) * 0.16
  const mixed = s(layer, 'colors') === 'mix'
  const flash = 0.55 + 0.45 * env
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed, i, k)
    // Spots go around the ball: across the frame, then back around (out of view).
    const lane = r(1)
    const angle = r(2) * Math.PI * 2 + T * 0.35 * (0.8 + lane * 0.4)
    const across = Math.cos(angle)
    // Only the front half of the turn lands on the "wall".
    const facing = Math.sin(angle)
    if (facing <= 0.05) continue
    const x = w / 2 + across * w * 0.62
    const y = h * (0.06 + lane * 0.88)
    // Squashed near the edges, as on a curved wall.
    const rx = R * (0.5 + r(3) * 0.8) * (0.35 + 0.65 * facing)
    const ry = rx / (0.35 + 0.65 * facing)
    const color = mixed ? NEON[Math.floor(r(4) * NEON.length)] : s(layer, 'color')
    const twinkle = 0.6 + 0.4 * Math.sin(T * 3 + r(5) * 9)
    ctx.globalAlpha = n(layer, 'opacity') * facing * flash * twinkle
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry))
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.35, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ---- Rainbow color cycle -------------------------------------------------------------

let copy: HTMLCanvasElement | null = null

/**
 * Shift the colors of everything drawn so far around the color wheel. Opacity mixes the
 * shifted picture over the original, so lower it for a gentler shift.
 */
function drawRainbow(ctx: CanvasRenderingContext2D, layer: Layer, t: number, env: number): void {
  const T = t * (n(layer, 'speed') || 1)
  const canvas = ctx.canvas
  copy ??= document.createElement('canvas')
  if (copy.width !== canvas.width || copy.height !== canvas.height) {
    copy.width = canvas.width
    copy.height = canvas.height
  }
  const c = copy.getContext('2d')!
  c.globalCompositeOperation = 'copy'
  c.drawImage(canvas, 0, 0)
  // One trip around the wheel every 6 seconds at speed 1; the beat kicks it further.
  const turn = (T * 60 + (n(layer, 'pulse') || 0) * env * 40) % 360
  const boost = 1 + (n(layer, 'amount') || 0)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = `hue-rotate(${turn}deg) saturate(${boost})`
  ctx.drawImage(copy, 0, 0)
  ctx.restore()
}

// ---- Scrolling credits ---------------------------------------------------------------

function drawCredits(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const lines = s(layer, 'text')
    .split('/')
    .map((l) => l.trim())
  const px = n(layer, 'size') * Math.min(w, h)
  const gap = px * 1.6
  const total = lines.length * gap
  // Up the whole frame in `seconds` at speed 1, then from the bottom again.
  const seconds = 12 / (n(layer, 'speed') || 1)
  const travel = h + total
  const offset = ((t / seconds) * h) % travel
  const top = h - offset
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.font = cssFont(s(layer, 'font'), px)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const x = n(layer, 'x') * w
  const outline = (n(layer, 'outline') || 0) * px * 0.12
  const glow = n(layer, 'glow') || 0
  lines.forEach((line, i) => {
    const y = top + i * gap + gap / 2
    if (!line || y < -gap || y > h + gap) return
    // Fade in at the bottom and out at the top.
    const edge = Math.min(1, Math.min(y, h - y) / (h * 0.12))
    ctx.globalAlpha = n(layer, 'opacity') * Math.max(0, edge)
    if (outline > 0) {
      ctx.strokeStyle = s(layer, 'outlineColor')
      ctx.lineWidth = outline
      ctx.shadowBlur = 0
      ctx.strokeText(line, x, y)
    }
    ctx.shadowColor = s(layer, 'glowColor')
    ctx.shadowBlur = px * 0.6 * glow
    ctx.fillStyle = s(layer, 'color')
    ctx.fillText(line, x, y)
  })
  ctx.shadowBlur = 0
}

// ---- The layer -------------------------------------------------------------------------

export function drawFx(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'screen') as GlobalCompositeOperation
  switch (s(layer, 'fx')) {
    case 'disco':
      drawDisco(ctx, layer, w, h, t, env)
      break
    case 'rainbow':
      drawRainbow(ctx, layer, t, env)
      break
    case 'credits':
      ctx.globalCompositeOperation = 'source-over'
      drawCredits(ctx, layer, w, h, t)
      break
    default:
      drawFlares(ctx, layer, w, h, t, env)
  }
}
