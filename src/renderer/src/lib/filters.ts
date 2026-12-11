// Image and video filters: Neon, Black & white, Duotone, Glitch, VHS, Rainbow shift.
// All are plain canvas operations (blend modes, CSS filters, edge detection).
// Nothing here is generated: each filter only transforms the user's own pixels.
import { project, type Layer } from './project.svelte'

export const FILTERS = [
  { id: 'none', label: 'None' },
  { id: 'neon', label: 'Neon' },
  { id: 'bw', label: 'B&W' },
  { id: 'duotone', label: 'Duotone' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'vhs', label: 'VHS' },
  { id: 'rainbow', label: 'Rainbow' }
] as const

export type FilterId = (typeof FILTERS)[number]['id']

export interface FilterSettings {
  filter: string
  amount: number
  color1: string
  color2: string
}

/** Defaults written the first time a filter is picked on a layer. */
export const FILTER_DEFAULTS = {
  filterAmount: 1,
  filterColor1: '#3a0ca3',
  filterColor2: '#ff2fa6'
}

export function filterOf(layer: Layer): FilterSettings {
  const p = layer.props
  return {
    filter: String(p.filter ?? 'none'),
    amount: Number(p.filterAmount ?? FILTER_DEFAULTS.filterAmount),
    color1: String(p.filterColor1 ?? FILTER_DEFAULTS.filterColor1),
    color2: String(p.filterColor2 ?? FILTER_DEFAULTS.filterColor2)
  }
}

// Reusable work canvases, so filters don't allocate every frame.
const pool = new Map<string, HTMLCanvasElement>()
function work(name: string, w: number, h: number, readBack = false): CanvasRenderingContext2D {
  let c = pool.get(name)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(name, c)
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const ctx = c.getContext('2d', { willReadFrequently: readBack })!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, w, h)
  return ctx
}

/** Repeatable random number in 0..1. */
function rand(n: number): number {
  const x = Math.sin(n * 91.7 + 13.3) * 43758.5453
  return x - Math.floor(x)
}

/** One color channel of the source (e.g. red only), keeping its transparency. */
function channel(name: string, src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const c = work(name, src.width, src.height)
  c.drawImage(src, 0, 0)
  c.globalCompositeOperation = 'multiply'
  c.fillStyle = color
  c.fillRect(0, 0, src.width, src.height)
  c.globalCompositeOperation = 'destination-in'
  c.drawImage(src, 0, 0)
  return c.canvas
}

/** Bright, saturated edge lines in each pixel's own color: the "neon sign" look. */
function neonEdges(src: HTMLCanvasElement, fallback: string): HTMLCanvasElement {
  // Edges are found on a smaller copy: fast enough for video, and the glow hides the scale-up.
  const scale = Math.min(1, 480 / src.width)
  const ew = Math.max(2, Math.round(src.width * scale))
  const eh = Math.max(2, Math.round(src.height * scale))
  const e = work('edges', ew, eh, true)
  e.drawImage(src, 0, 0, ew, eh)
  const img = e.getImageData(0, 0, ew, eh)
  const d = img.data
  const lum = new Float32Array(ew * eh)
  for (let i = 0; i < ew * eh; i++) {
    const a = d[i * 4 + 3] / 255
    lum[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) * a
  }
  const fb = parseInt(fallback.slice(1), 16)
  const out = new Uint8ClampedArray(d.length)
  for (let y = 1; y < eh - 1; y++) {
    for (let x = 1; x < ew - 1; x++) {
      const i = y * ew + x
      // Sobel edge strength.
      const gx =
        lum[i - ew + 1] +
        2 * lum[i + 1] +
        lum[i + ew + 1] -
        lum[i - ew - 1] -
        2 * lum[i - 1] -
        lum[i + ew - 1]
      const gy =
        lum[i + ew - 1] +
        2 * lum[i + ew] +
        lum[i + ew + 1] -
        lum[i - ew - 1] -
        2 * lum[i - ew] -
        lum[i - ew + 1]
      const mag = Math.min(1, Math.hypot(gx, gy) / 260)
      if (mag < 0.08) continue
      let r = d[i * 4]
      let g = d[i * 4 + 1]
      let b = d[i * 4 + 2]
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      if (max - min < 24) {
        // Gray edges take the fallback neon color.
        r = (fb >> 16) & 255
        g = (fb >> 8) & 255
        b = fb & 255
      } else {
        // Stretch the color to full saturation and brightness.
        r = ((r - min) / (max - min)) * 255
        g = ((g - min) / (max - min)) * 255
        b = ((b - min) / (max - min)) * 255
      }
      out[i * 4] = r
      out[i * 4 + 1] = g
      out[i * 4 + 2] = b
      out[i * 4 + 3] = mag * 255
    }
  }
  e.putImageData(new ImageData(out, ew, eh), 0, 0)
  return e.canvas
}

/**
 * Draw `src` through the layer's filter into a canvas of the same size and return it.
 * `t` is the time in seconds, `env` the beat envelope (0..1).
 */
export function applyFilter(
  src: HTMLCanvasElement,
  f: FilterSettings,
  t: number,
  env: number
): HTMLCanvasElement {
  const w = src.width
  const h = src.height
  const base = Math.min(w, h)
  const amount = Math.max(0, Math.min(1, f.amount))
  const fx = work('fx', w, h)

  switch (f.filter) {
    case 'bw':
      fx.filter = 'grayscale(1) contrast(1.15)'
      fx.drawImage(src, 0, 0)
      break
    case 'rainbow':
      fx.filter = `hue-rotate(${(t * 72) % 360}deg) saturate(1.6)`
      fx.drawImage(src, 0, 0)
      break
    case 'duotone':
      // Shadows take color 1, highlights color 2.
      fx.filter = 'grayscale(1) contrast(1.2)'
      fx.drawImage(src, 0, 0)
      fx.filter = 'none'
      fx.globalCompositeOperation = 'multiply'
      fx.fillStyle = f.color2
      fx.fillRect(0, 0, w, h)
      fx.globalCompositeOperation = 'screen'
      fx.fillStyle = f.color1
      fx.fillRect(0, 0, w, h)
      break
    case 'neon': {
      const edges = neonEdges(src, f.color2)
      // A dark copy of the picture, with glowing edge lines on top.
      fx.filter = 'brightness(0.22) saturate(1.4)'
      fx.drawImage(src, 0, 0)
      fx.globalCompositeOperation = 'lighter'
      fx.filter = `blur(${Math.max(2, base * 0.012)}px)`
      fx.drawImage(edges, 0, 0, w, h)
      fx.filter = `blur(${Math.max(1, base * 0.003)}px)`
      fx.drawImage(edges, 0, 0, w, h)
      fx.filter = 'none'
      fx.drawImage(edges, 0, 0, w, h)
      break
    }
    case 'glitch': {
      // Red and blue slide apart, more on each beat.
      const shift = w * 0.006 * amount * (1 + env * 4)
      const r = channel('r', src, '#ff0000')
      const g = channel('g', src, '#00ff00')
      const b = channel('b', src, '#0000ff')
      const split = work('split', w, h)
      split.globalCompositeOperation = 'lighter'
      split.drawImage(r, -shift, 0)
      split.drawImage(g, 0, 0)
      split.drawImage(b, shift, shift * 0.3)
      fx.drawImage(split.canvas, 0, 0)
      // On the beat, a few horizontal slices jump sideways.
      if (env > 0.35) {
        const beat = Math.floor((t - project.firstBeat) / (60 / project.bpm))
        for (let i = 0; i < 5; i++) {
          const y = rand(beat * 7 + i) * h
          const bh = (0.02 + rand(beat * 7 + i + 0.5) * 0.08) * h
          const dx = (rand(beat * 7 + i + 0.25) - 0.5) * w * 0.12 * amount * env
          fx.clearRect(0, y, w, bh)
          fx.drawImage(split.canvas, 0, y, w, bh, dx, y, w, bh)
        }
      }
      return fx.canvas // glitch strength is the amount of movement, not a fade
    }
    case 'vhs': {
      fx.filter = `saturate(1.5) contrast(1.1) blur(${Math.max(0.5, base * 0.0007)}px)`
      fx.drawImage(src, 0, 0)
      fx.filter = 'none'
      // Color bleed: a soft red copy slightly to the right.
      fx.globalCompositeOperation = 'screen'
      fx.globalAlpha = 0.45
      fx.drawImage(channel('r', src, '#ff0000'), base * 0.004, 0)
      fx.globalAlpha = 1
      // Scanlines.
      fx.globalCompositeOperation = 'source-atop'
      fx.fillStyle = 'rgba(0,0,0,0.28)'
      const gap = Math.max(2, Math.round(h / 270))
      for (let y = 0; y < h; y += gap * 2) fx.fillRect(0, y, w, gap)
      // A tracking band rolling down the picture.
      const by = (((t * 0.12) % 1.3) - 0.15) * h
      fx.fillStyle = 'rgba(255,255,255,0.10)'
      fx.fillRect(0, by, w, h * 0.035)
      fx.globalCompositeOperation = 'source-over'
      fx.drawImage(fx.canvas, 0, by, w, h * 0.035, base * 0.01, by, w, h * 0.035)
      break
    }
    default:
      fx.drawImage(src, 0, 0)
      return fx.canvas
  }

  // Keep the original transparency (erased parts, PNG backgrounds).
  fx.globalCompositeOperation = 'destination-in'
  fx.filter = 'none'
  fx.globalAlpha = 1
  fx.drawImage(src, 0, 0)

  if (amount >= 0.999) return fx.canvas
  // Strength below 100%: fade the filtered look over the original.
  const mix = work('mix', w, h)
  mix.drawImage(src, 0, 0)
  mix.globalAlpha = amount
  mix.drawImage(fx.canvas, 0, 0)
  return mix.canvas
}
