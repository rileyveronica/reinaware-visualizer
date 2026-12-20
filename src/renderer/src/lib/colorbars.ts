// Off Air: the rainbow color bars a TV station showed when it went off the air. The bars
// are drawn once into a picture the size of the frame (remade only when the size or a
// look setting changes); each frame shows that picture, with an optional wobble, rolling
// bar and scan lines, so it costs about as much as a still image.
import { seeded } from './random'
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

type RGB = [number, number, number]

// A few pictures kept at once (the canvas and a small preview are different sizes), so
// neither one is remade every frame.
const pictures = new Map<string, HTMLCanvasElement>()

/** The seven bars, left to right: white, yellow, cyan, green, magenta, red, blue. */
function topBars(level: number): RGB[] {
  const v = Math.round(255 * level)
  return [
    [v, v, v],
    [v, v, 0],
    [0, v, v],
    [0, v, 0],
    [v, 0, v],
    [v, 0, 0],
    [0, 0, v]
  ]
}

function barsPicture(w: number, h: number, style: string, level: number): HTMLCanvasElement {
  const key = `${w}x${h} ${style} ${level}`
  const kept = pictures.get(key)
  if (kept) return kept
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const cx = c.getContext('2d')!
  // Whole pixels at every edge, so no thin seams show between bars.
  const at = (f: number, size: number): number => Math.round(f * size)
  const fill = (x0: number, x1: number, y0: number, y1: number, rgb: RGB): void => {
    cx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    cx.fillRect(at(x0, w), at(y0, h), at(x1, w) - at(x0, w), at(y1, h) - at(y0, h))
  }
  const top = topBars(level)
  const bar = 1 / 7
  if (style === 'simple') {
    // Just the seven bars, top to bottom.
    top.forEach((rgb, i) => fill(i * bar, (i + 1) * bar, 0, 1, rgb))
  } else {
    // Classic: the bars, a thin strip of the same colors in reverse with black between,
    // and a bottom row of dark blue, white, purple and black.
    const y1 = 2 / 3
    const y2 = 3 / 4
    top.forEach((rgb, i) => fill(i * bar, (i + 1) * bar, 0, y1, rgb))
    const k: RGB = [0, 0, 0]
    const strip: RGB[] = [top[6], k, top[4], k, top[2], k, top[0]]
    strip.forEach((rgb, i) => fill(i * bar, (i + 1) * bar, y1, y2, rgb))
    const wide = (5 * bar) / 4
    const bottom: RGB[] = [[0, 33, 76], [255, 255, 255], [50, 0, 106], k]
    bottom.forEach((rgb, i) => fill(i * wide, (i + 1) * wide, y2, 1, rgb))
    // Three near-black steps (used to set a set's brightness), then black.
    const steps: RGB[] = [[9, 9, 9], k, [29, 29, 29]]
    steps.forEach((rgb, i) =>
      fill(5 * bar + (i * bar) / 3, 5 * bar + ((i + 1) * bar) / 3, y2, 1, rgb)
    )
    fill(6 * bar, 1, y2, 1, k)
  }
  if (pictures.size >= 4) pictures.delete(pictures.keys().next().value!)
  pictures.set(key, c)
  return c
}

export function drawColorBars(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const W = Math.max(1, Math.round(w))
  const H = Math.max(1, Math.round(h))
  const level = s(layer, 'level') === 'full' ? 1 : 0.75
  const pic = barsPicture(W, H, s(layer, 'style') || 'classic', level)
  const speed = n(layer, 'speed') || 1
  const tick = Math.floor(t * 30 * speed)
  // Flicker: the whole picture breathes a little; the beat makes it flare.
  const flick = 1 - (n(layer, 'flicker') || 0) * 0.3 * seeded(tick * 17 + 1)()
  const kick = 1 + (n(layer, 'pulse') || 0) * 0.5 * env
  const base = n(layer, 'opacity')
  ctx.globalAlpha = base * flick
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  if (kick > 1) ctx.filter = `brightness(${kick})`
  // Wobble: now and then the picture slips sideways, like a weak signal.
  const wobble = n(layer, 'wobble') || 0
  const jolt =
    wobble > 0 && seeded(tick * 13 + 5)() < 0.1 * wobble
      ? (seeded(tick * 7)() - 0.5) * w * 0.05 * wobble
      : 0
  ctx.drawImage(pic, jolt, 0, w, h)
  if (jolt) ctx.drawImage(pic, jolt > 0 ? jolt - w : jolt + w, 0, w, h)
  ctx.filter = 'none'

  // Rolling bar: a soft bright band drifting down the screen.
  const roll = n(layer, 'roll') || 0
  if (roll > 0) {
    const bandH = h * 0.22
    const y = ((t * 0.18 * speed) % 1.3) * (h + bandH) - bandH
    const grad = ctx.createLinearGradient(0, y, 0, y + bandH)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.5, `rgba(255,255,255,${0.18 * roll})`)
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
