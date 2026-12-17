// Snow Crash: the white "snow" of a TV tuned to nothing. A handful of noise pictures are
// made once, small, from seeded random numbers; each frame shows one of them at random,
// stretched to fill the frame, so it costs about as much as a still image.
import { seeded } from './random'
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

const FRAMES = 12
let cacheKey = ''
let frames: HTMLCanvasElement[] = []

/** Noise pictures for this grain and tint (remade only when those change). */
function noiseFrames(cols: number, rows: number, color: string, soft: number): HTMLCanvasElement[] {
  const key = `${cols}x${rows} ${color} ${soft.toFixed(2)}`
  if (key === cacheKey) return frames
  const probe = document.createElement('canvas').getContext('2d')!
  probe.fillStyle = color
  const hex = probe.fillStyle // normalized to #rrggbb
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  frames = []
  for (let f = 0; f < FRAMES; f++) {
    const c = document.createElement('canvas')
    c.width = cols
    c.height = rows
    const cx = c.getContext('2d')!
    const img = cx.createImageData(cols, rows)
    const rand = seeded(f * 101 + 7)
    for (let y = 0; y < rows; y++) {
      // Each line of a real set is a little brighter or darker than the next.
      const lineGain = 0.85 + rand() * 0.3
      for (let x = 0; x < cols; x++) {
        // Raised to a power, so most dots are dark and a few are bright: it reads as snow,
        // not grey. Softness pulls them all toward a gentle mid grey: no harsh black or
        // white specks.
        const raw = Math.min(1, rand() ** 1.6 * 1.25 * lineGain)
        const v = (0.32 + (raw - 0.32) * (1 - soft * 0.65)) * (1 - soft * 0.15) * 255
        const i = (y * cols + x) * 4
        img.data[i] = v * r
        img.data[i + 1] = v * g
        img.data[i + 2] = v * b
        img.data[i + 3] = 255
      }
    }
    cx.putImageData(img, 0, 0)
    frames.push(c)
  }
  cacheKey = key
  return frames
}

export function drawSnow(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  // Grain: how many dots across (fine = small dots, coarse = chunky ones).
  const grain = s(layer, 'grain')
  const cols = grain === 'coarse' ? 220 : grain === 'medium' ? 360 : 520
  const rows = Math.max(1, Math.round((cols * h) / w))
  // Softness: dimmer, lower-contrast, slightly blurred dots (the flicker stays).
  const soft = layer.props.soft === undefined ? 0.6 : n(layer, 'soft')
  const list = noiseFrames(cols, rows, s(layer, 'color') || '#ffffff', soft)
  // A new snow picture about 30 times a second (Speed changes that), never the same twice
  // running.
  const tick = Math.floor(t * 30 * (n(layer, 'speed') || 1))
  const pick = (k: number): number => Math.floor(seeded(k * 31 + 3)() * FRAMES)
  let f = pick(tick)
  if (f === pick(tick - 1)) f = (f + 1) % FRAMES
  // Flicker: the whole picture breathes a little; the beat makes it flare.
  const flick = 1 - (n(layer, 'flicker') || 0) * 0.35 * seeded(tick * 17 + 1)()
  const kick = 1 + (n(layer, 'pulse') || 0) * 0.5 * env
  const base = n(layer, 'opacity')
  ctx.globalAlpha = base * flick
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.imageSmoothingEnabled = grain !== 'fine' || soft > 0.3
  const blur = soft > 0 ? `blur(${((soft * w) / cols) * 0.45}px)` : ''
  const bright = kick > 1 ? `brightness(${kick})` : ''
  if (blur || bright) ctx.filter = `${blur} ${bright}`.trim()
  // A random sideways jolt now and then, like a weak signal.
  const jolt = seeded(tick * 13 + 5)() < 0.08 ? (seeded(tick * 7)() - 0.5) * w * 0.04 : 0
  ctx.drawImage(list[f], jolt, 0, w, h)
  if (jolt) ctx.drawImage(list[f], jolt > 0 ? jolt - w : jolt + w, 0, w, h)
  ctx.filter = 'none'
  ctx.imageSmoothingEnabled = true

  // Rolling bar: a soft bright band drifting down the screen.
  const roll = n(layer, 'roll') || 0
  if (roll > 0) {
    const bandH = h * 0.22
    const y = ((t * 0.18 * (n(layer, 'speed') || 1)) % 1.3) * (h + bandH) - bandH
    const grad = ctx.createLinearGradient(0, y, 0, y + bandH)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.5, `rgba(255,255,255,${0.22 * roll})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.globalAlpha = base
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = grad
    ctx.fillRect(0, y, w, bandH)
  }
  // Scan lines: thin dark lines across, like the glass of an old set.
  const lines = n(layer, 'scanlines') || 0
  if (lines > 0) {
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = base * lines * 0.5
    ctx.fillStyle = '#000'
    const step = Math.max(2, Math.round(h / 270))
    for (let y = 0; y < h; y += step * 2) ctx.fillRect(0, y, w, step)
  }
}
