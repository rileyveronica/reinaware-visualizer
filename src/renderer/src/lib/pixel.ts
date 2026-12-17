// 8-bit pixel art: stars, hearts, flowers, the sun, clouds and more, as chunky sprites.
//
// Every sprite is worked out with math, not drawn by hand: each one is a formula that says
// which color a point is (a heart curve, a star polygon, a few circles for a cloud). The
// formula is sampled on a small grid, one sample per big pixel. Then the shading and the
// outline are added the same way for all of them: pixels with open space below or to the
// right get the darker shade, the top-left rim gets a highlight, and every empty pixel
// touching the sprite becomes outline. Sizes snap to whole pixels, so it stays crisp.
import type { Layer } from './project.svelte'
import { rand } from './random'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

export const PIXEL_TYPES = [
  { label: 'Star', value: 'star' },
  { label: 'Heart', value: 'heart' },
  { label: 'Flower', value: 'flower' },
  { label: 'Sun', value: 'sun' },
  { label: 'Cloud', value: 'cloud' },
  { label: 'Moon', value: 'moon' },
  { label: 'Lightning bolt', value: 'bolt' },
  { label: 'Gem', value: 'gem' },
  { label: 'Coin', value: 'coin' },
  { label: 'Music note', value: 'note' },
  { label: 'Sparkle', value: 'sparkle' },
  { label: 'Smiley', value: 'smiley' },
  { label: 'Rainbow', value: 'rainbow' },
  { label: 'Tree', value: 'tree' },
  { label: 'Circle', value: 'circle' },
  { label: 'Square', value: 'square' },
  { label: 'Triangle', value: 'triangle' },
  { label: 'Diamond', value: 'diamond' },
  { label: 'Plus', value: 'plus' }
]

/** Sprites that use the second color (a flower's middle, the sun's rays). */
export const PIXEL_TWO_COLOR = ['flower', 'sun']

// ---- Sprites as formulas ---------------------------------------------------------------
//
// Keys: a = main color, s = second color, k = brown, e = ink (eyes and mouths), 1–6 =
// rainbow bands. Later the shade pass adds A, S, K (darker) and c (highlight); the
// outline pass adds o.

/** Which key the point (u, v) is, or '' for empty. v runs -1 (top) to 1 (bottom). */
type Formula = (u: number, v: number) => string

interface Sprite {
  w: number
  h: number
  /** How many animation frames it has. */
  frames: number
  formula: (frame: number) => Formula
}

const circle = (u: number, v: number, cx: number, cy: number, r: number): boolean =>
  (u - cx) ** 2 + (v - cy) ** 2 <= r * r

/** Whether (u, v) is inside a polygon (even-odd rule). */
function inPoly(u: number, v: number, pts: number[][]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** A star with `points` tips, outer radius R and inner radius r, pointing up. */
function starPoints(points: number, R: number, r: number, cy = 0): number[][] {
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / points
    const d = i % 2 ? r : R
    return [Math.cos(a) * d, cy + Math.sin(a) * d]
  })
}

const STAR = starPoints(5, 1, 0.42, 0.08)
const BOLT = [
  [-0.05, -0.95],
  [0.5, -0.95],
  [0.12, -0.2],
  [0.5, -0.2],
  [-0.3, 0.95],
  [-0.02, 0.12],
  [-0.42, 0.12]
]
const GEM = [
  [-0.5, -0.6],
  [0.5, -0.6],
  [0.9, -0.15],
  [0, 0.85],
  [-0.9, -0.15]
]
const FLAG = [
  [0.18, -0.88],
  [0.6, -0.48],
  [0.55, -0.2],
  [0.18, -0.5]
]

const SPRITES: Record<string, Sprite> = {
  heart: {
    w: 15,
    h: 13,
    frames: 1,
    // The heart curve: (x² + y² − 1)³ − x²y³ ≤ 0.
    formula: () => (u, v) => {
      const x = u * 1.2
      const y = -v * 1.25 + 0.15
      return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0 ? 'a' : ''
    }
  },
  star: {
    w: 15,
    h: 15,
    frames: 1,
    formula: () => (u, v) => (inPoly(u, v, STAR) ? 'a' : '')
  },
  flower: {
    w: 15,
    h: 21,
    frames: 4,
    formula: (f) => {
      // The head sways a pixel side to side.
      const sway = [0, 0.07, 0, -0.07][f % 4]
      const cy = -0.42
      return (u, v) => {
        const hu = u - sway * (1 - (v + 1) / 2)
        if (circle(hu, v, 0, cy, 0.2)) return 's'
        for (let p = 0; p < 5; p++) {
          const a = -Math.PI / 2 + (p * Math.PI * 2) / 5
          if (circle(hu, v, Math.cos(a) * 0.36, cy + Math.sin(a) * 0.36, 0.28)) return 'a'
        }
        if (Math.abs(u - sway * 0.3 * (1 - v)) < 0.06 && v > cy && v < 0.95) return 'g'
        // A leaf: an ellipse tilted up to the right.
        const lu = u - 0.2
        const lv = v - 0.45
        const ru = lu * Math.cos(0.6) + lv * Math.sin(0.6)
        const rv = -lu * Math.sin(0.6) + lv * Math.cos(0.6)
        return (ru / 0.2) ** 2 + (rv / 0.08) ** 2 <= 1 ? 'g' : ''
      }
    }
  },
  sun: {
    w: 19,
    h: 19,
    frames: 2,
    formula: (f) => (u, v) => {
      const r = Math.hypot(u, v)
      if (r <= 0.55) {
        // A smiling face.
        if (circle(u, v, -0.2, -0.12, 0.08) || circle(u, v, 0.2, -0.12, 0.08)) return 'e'
        const m = Math.hypot(u, v + 0.02)
        if (v > 0.12 && m > 0.26 && m < 0.36) return 'e'
        return 'a'
      }
      // Eight rays; the straight and the slanted ones take turns being long.
      const a = Math.atan2(v, u)
      const k = Math.round(a / (Math.PI / 4))
      const off = Math.abs(a - k * (Math.PI / 4)) * r
      const long = (k + f) % 2 === 0
      return off < 0.1 && r > 0.66 && r < (long ? 1 : 0.84) ? 's' : ''
    }
  },
  cloud: {
    w: 25,
    h: 13,
    frames: 1,
    formula: () => (u, v) =>
      circle(u, v, -1.15, 0.3, 0.48) ||
      circle(u, v, -0.5, -0.1, 0.6) ||
      circle(u, v, 0.3, -0.3, 0.68) ||
      circle(u, v, 1.05, 0, 0.55) ||
      circle(u, v, 1.6, 0.35, 0.4) ||
      (v > 0.25 && v < 0.78 && u > -1.4 && u < 1.75)
        ? 'a'
        : ''
  },
  moon: {
    w: 15,
    h: 15,
    frames: 1,
    formula: () => (u, v) =>
      circle(u, v, 0, 0, 0.88) && !circle(u, v, 0.38, -0.28, 0.72) ? 'a' : ''
  },
  bolt: {
    w: 11,
    h: 17,
    frames: 1,
    formula: () => (u, v) => (inPoly(u, v, BOLT) ? 'a' : '')
  },
  gem: {
    w: 15,
    h: 13,
    frames: 1,
    formula: () => (u, v) => {
      if (!inPoly(u, v, GEM)) return ''
      // Facets: a light band across the top, a dark half on the lower right.
      if (v < -0.15) return Math.abs(u) < 0.28 ? 'c' : 'a'
      return u > 0.02 ? 'A' : 'a'
    }
  },
  coin: {
    w: 13,
    h: 15,
    frames: 8,
    formula: (f) => {
      // Spinning: the coin narrows to its edge and widens again.
      const k = Math.max(0.12, Math.abs(Math.cos((f * Math.PI) / 8)))
      return (u, v) => {
        const outer = (u / (0.75 * k)) ** 2 + (v / 0.88) ** 2
        if (outer > 1) return ''
        if (k < 0.3) return 'A'
        const inner = (u / (0.5 * k)) ** 2 + (v / 0.62) ** 2
        if (inner > 1) return 'a'
        if (Math.abs(u) < 0.1 * k && Math.abs(v) < 0.35) return 'c'
        return inner > 0.72 ? 'A' : 'a'
      }
    }
  },
  note: {
    w: 13,
    h: 17,
    frames: 1,
    formula: () => (u, v) => {
      const hu = u + 0.22
      const hv = v - 0.55
      const ru = hu * Math.cos(0.4) + hv * Math.sin(0.4)
      const rv = -hu * Math.sin(0.4) + hv * Math.cos(0.4)
      if ((ru / 0.4) ** 2 + (rv / 0.28) ** 2 <= 1) return 'a'
      if (u > 0.04 && u < 0.2 && v > -0.88 && v < 0.5) return 'a'
      return inPoly(u, v, FLAG) ? 'a' : ''
    }
  },
  sparkle: {
    w: 13,
    h: 13,
    frames: 4,
    formula: (f) => {
      // A four-pointed star (an astroid) that grows and shrinks.
      const r = [0.95, 0.72, 0.5, 0.72][f % 4]
      const p = 2 / 3
      return (u, v) => {
        if (Math.abs(u) ** p + Math.abs(v) ** p > r ** p) return ''
        return Math.hypot(u, v) < r * 0.22 ? 'c' : 'a'
      }
    }
  },
  smiley: {
    w: 15,
    h: 15,
    frames: 12,
    formula: (f) => {
      const blink = f % 12 === 11
      return (u, v) => {
        if (!circle(u, v, 0, 0, 0.9)) return ''
        for (const x of [-0.3, 0.3]) {
          if (((u - x) / 0.11) ** 2 + ((v + 0.25) / (blink ? 0.05 : 0.2)) ** 2 <= 1) return 'e'
        }
        const m = Math.hypot(u, v + 0.05)
        return v > 0.18 && m > 0.45 && m < 0.6 ? 'e' : 'a'
      }
    }
  },
  rainbow: {
    w: 27,
    h: 13,
    frames: 1,
    formula: () => (u, v) => {
      // Six bands, red outside to purple inside, arching over the bottom middle.
      const r = Math.hypot(u, v - 0.95)
      const band = Math.floor((1.85 - r) / 0.2)
      return v < 0.9 && band >= 0 && band < 6 ? String(band + 1) : ''
    }
  },
  tree: {
    w: 15,
    h: 19,
    frames: 1,
    formula: () => (u, v) => {
      if (
        circle(u, v, 0, -0.42, 0.52) ||
        circle(u, v, -0.36, -0.1, 0.38) ||
        circle(u, v, 0.36, -0.1, 0.38)
      )
        return 'a'
      return Math.abs(u) < 0.13 && v > 0.15 && v < 0.95 ? 'k' : ''
    }
  },
  circle: {
    w: 13,
    h: 13,
    frames: 1,
    formula: () => (u, v) => (circle(u, v, 0, 0, 0.9) ? 'a' : '')
  },
  square: {
    w: 13,
    h: 13,
    frames: 1,
    formula: () => (u, v) => (Math.abs(u) < 0.8 && Math.abs(v) < 0.8 ? 'a' : '')
  },
  triangle: {
    w: 15,
    h: 13,
    frames: 1,
    formula: () => (u, v) => (v < 0.8 && Math.abs(u) < ((v + 0.88) / 1.68) * 1.05 ? 'a' : '')
  },
  diamond: {
    w: 13,
    h: 15,
    frames: 1,
    formula: () => (u, v) => (Math.abs(u) / 0.68 + Math.abs(v) / 0.92 <= 1 ? 'a' : '')
  },
  plus: {
    w: 13,
    h: 13,
    frames: 1,
    formula: () => (u, v) =>
      (Math.abs(u) < 0.3 && Math.abs(v) < 0.85) || (Math.abs(v) < 0.3 && Math.abs(u) < 0.85)
        ? 'a'
        : ''
  }
}

// ---- From formula to pixels -------------------------------------------------------------

interface Grid {
  w: number
  h: number
  cells: string[]
}

const SHADE: Record<string, string> = { a: 'A', s: 'S', g: 'G', k: 'K' }

/** Sample a formula, one point per pixel, then add shading and the outline. */
function rasterize(sprite: Sprite, frame: number): Grid {
  const { w, h } = sprite
  const formula = sprite.formula(frame)
  const cells: string[] = new Array(w * h).fill('')
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // A one-pixel border stays empty for the outline.
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) continue
      const u = (x + 0.5 - w / 2) / ((h - 2) / 2)
      const v = (y + 0.5 - h / 2) / ((h - 2) / 2)
      cells[y * w + x] = formula(u, v)
    }
  }
  const at = (x: number, y: number): string =>
    x < 0 || y < 0 || x >= w || y >= h ? '' : cells[y * w + x]

  // Bounding box of the sprite, for placing the highlight.
  let minX = w
  let minY = h
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue
    minX = Math.min(minX, i % w)
    minY = Math.min(minY, Math.floor(i / w))
  }

  const out = cells.slice()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const key = at(x, y)
      if (!SHADE[key]) continue
      if (!at(x + 1, y) || !at(x, y + 1)) out[y * w + x] = SHADE[key]
      else if (key === 'a' && !at(x, y - 1) && x - minX < (w - minX) * 0.45) out[y * w + x] = 'c'
      else if (key === 'a' && !at(x - 1, y) && y - minY < (h - minY) * 0.4) out[y * w + x] = 'c'
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(x, y)) continue
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) out[y * w + x] = 'o'
    }
  }
  return { w, h, cells: out }
}

const grids = new Map<string, Grid>()

function gridOf(name: string, frame: number): Grid {
  const sprite = SPRITES[name] ?? SPRITES.star
  const f = ((frame % sprite.frames) + sprite.frames) % sprite.frames
  const key = `${name}:${f}`
  let g = grids.get(key)
  if (!g) {
    g = rasterize(sprite, f)
    grids.set(key, g)
  }
  return g
}

// ---- Colors -------------------------------------------------------------------------------

function mix(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xffd23f
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) =>
    Math.round(amount > 0 ? x + (255 - x) * amount : x * (1 + amount))
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

const RAINBOW = ['#ff3b3b', '#ff9a1f', '#ffe03b', '#3ddc5a', '#3b8cff', '#9b5cff']

function paletteOf(layer: Layer): Record<string, string> {
  const main = s(layer, 'color')
  const second = s(layer, 'color2')
  const ink = s(layer, 'ink')
  return {
    a: main,
    A: mix(main, -0.32),
    c: mix(main, 0.55),
    s: second,
    S: mix(second, -0.32),
    g: '#3ddc5a',
    G: '#1f9e3d',
    k: '#9a6233',
    K: '#6b3f1d',
    e: ink,
    o: ink,
    ...Object.fromEntries(RAINBOW.map((c, i) => [String(i + 1), c]))
  }
}

// ---- The layer ----------------------------------------------------------------------------

interface Item {
  x: number
  y: number
  scale: number
  frame: number
}

/** Whether the layer covers the whole frame (several, or drifting across). */
export function pixelFillsFrame(layer: Layer): boolean {
  return (n(layer, 'count') || 1) > 1 || s(layer, 'motion') === 'drift'
}

const wrap = (v: number, lo: number, hi: number): number => {
  const span = hi - lo
  return lo + ((((v - lo) % span) + span) % span)
}

function itemsOf(layer: Layer, w: number, h: number, T: number, px: number): Item[] {
  const count = Math.max(1, Math.round(n(layer, 'count') || 1))
  const motion = s(layer, 'motion')
  const sprite = s(layer, 'sprite')
  const seed = n(layer, 'seed') || 1
  const fps = 6
  const out: Item[] = []
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed, i, k)
    const single = count === 1
    const scale = single ? 1 : 0.6 + r(1) * 0.6
    const phase = r(2) * 10
    let x = single ? n(layer, 'x') * w : r(3) * w
    let y = single ? n(layer, 'y') * h : r(4) * h
    if (motion === 'drift') {
      const pace = single ? 1 : 0.7 + r(5) * 0.6
      if (sprite === 'cloud' || sprite === 'rainbow') {
        x = wrap(x + (w / 20) * pace * T, -w * 0.15, w * 1.15)
      } else {
        y = wrap(y - (h / 10) * pace * T, -h * 0.1, h * 1.1)
        x += Math.round(Math.sin(T * 1.2 + phase) * 2) * px * scale
      }
    } else if (motion === 'float') {
      // Bobbing in whole-pixel steps, the 8-bit way.
      y += Math.round(Math.sin(T * 2 + phase) * 1.5) * px * scale
    } else if (motion === 'twinkle') {
      // Each one blinks off now and then, at its own moments.
      if (rand(seed, i, Math.floor(T * 3 + phase)) < 0.3) continue
    }
    out.push({ x, y, scale, frame: motion === 'static' ? 0 : Math.floor(T * fps + phase * 7) })
  }
  return out
}

export function drawPixel(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const name = s(layer, 'sprite')
  const sprite = SPRITES[name] ?? SPRITES.star
  const motion = s(layer, 'motion')
  const T = motion === 'static' ? 0 : t * (n(layer, 'speed') || 1)
  const beat = 1 + (n(layer, 'pulse') || 0) * 0.35 * env
  const basePx = (n(layer, 'size') * Math.min(w, h)) / sprite.h
  const outline = n(layer, 'outline') !== 0
  const glow = n(layer, 'glow') || 0
  const colors = paletteOf(layer)

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation

  for (const item of itemsOf(layer, w, h, T, Math.max(1, Math.round(basePx)))) {
    // Whole pixels only: the pulse jumps a pixel size at a time.
    const px = Math.max(1, Math.round(basePx * item.scale * beat))
    const g = gridOf(name, item.frame)
    const left = Math.round(item.x - (g.w * px) / 2)
    const top = Math.round(item.y - (g.h * px) / 2)
    // Runs of the same color along each row, filled one color at a time.
    const runs = new Map<string, number[]>()
    for (let y = 0; y < g.h; y++) {
      let x = 0
      while (x < g.w) {
        const key = g.cells[y * g.w + x]
        let end = x + 1
        while (end < g.w && g.cells[y * g.w + end] === key) end++
        if (key && (outline || key !== 'o')) {
          let list = runs.get(key)
          if (!list) runs.set(key, (list = []))
          list.push(x, y, end - x)
        }
        x = end
      }
    }
    ctx.shadowBlur = glow * px * 3
    ctx.shadowColor = colors.a
    for (const [key, list] of runs) {
      ctx.beginPath()
      for (let i = 0; i < list.length; i += 3) {
        ctx.rect(left + list[i] * px, top + list[i + 1] * px, list[i + 2] * px, px)
      }
      ctx.fillStyle = colors[key] ?? colors.a
      ctx.fill()
    }
    ctx.shadowBlur = 0
  }
}

export function pixelBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  if (pixelFillsFrame(layer)) return { x: 0, y: 0, w, h }
  const sprite = SPRITES[s(layer, 'sprite')] ?? SPRITES.star
  const px = Math.max(1, Math.round((n(layer, 'size') * Math.min(w, h)) / sprite.h))
  const bw = sprite.w * px
  const bh = sprite.h * px
  return { x: n(layer, 'x') * w - bw / 2, y: n(layer, 'y') * h - bh / 2, w: bw, h: bh }
}
