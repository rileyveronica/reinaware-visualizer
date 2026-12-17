// Scrolling code: whole lines of code rolling up (or down) the screen, like a terminal or
// a hex dump: real addresses, hex bytes and binary, with hearts, squares and other
// characters mixed in. Every line comes from seeded random numbers for its line number,
// so the scroll goes on forever and plays the same every time. A few characters flip now
// and then, so it feels alive.
import { seeded } from './random'
import { cssFont } from './fonts'
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

export const CODE_STYLES = [
  { label: 'Mixed (hex, binary, hearts, squares)', value: 'mixed' },
  { label: 'Hex dump', value: 'hex' },
  { label: 'Binary', value: 'binary' }
]

const HEX = '0123456789ABCDEF'
const SHAPES = ['♥', '♥', '■', '□', '▪', '◆', '◇', '●', '○', '✦']
const OTHERS = ['+', '*', '#', '%', '&', '@', '=', '~', '/', '<', '>', ':', ';', '?', '!', '$']

type Token = { text: string; shape: boolean }

const hexByte = (r: () => number): string => HEX[Math.floor(r() * 16)] + HEX[Math.floor(r() * 16)]
const bits = (r: () => number, k: number): string =>
  Array.from({ length: k }, () => (r() < 0.5 ? '0' : '1')).join('')

/** One token of the mixed style. */
function mixedToken(r: () => number): Token {
  const p = r()
  if (p < 0.34) return { text: hexByte(r), shape: false }
  if (p < 0.6) return { text: bits(r, 4 + Math.floor(r() * 5)), shape: false }
  if (p < 0.78) return { text: SHAPES[Math.floor(r() * SHAPES.length)], shape: true }
  if (p < 0.9) return { text: OTHERS[Math.floor(r() * OTHERS.length)], shape: false }
  return { text: `0x${hexByte(r)}${hexByte(r)}`, shape: false }
}

/** The tokens of line `line` (for panel `panel`), `cols` characters wide. */
function lineTokens(
  style: string,
  line: number,
  panel: number,
  cols: number,
  density: number,
  flipTick: number
): Token[] {
  const r = seeded(line * 7919 + panel * 104729 + 11)
  // A few spots get re-rolled every so often: the flipping characters.
  const flip = seeded(line * 31 + panel * 977 + flipTick * 65537)
  const out: Token[] = []
  let used = 0
  const push = (tk: Token, gap = 1): void => {
    if (used + tk.text.length > cols) return
    out.push(tk)
    used += tk.text.length
    if (used + gap <= cols) {
      out.push({ text: ' '.repeat(gap), shape: false })
      used += gap
    }
  }
  if (style === 'hex' || (style === 'mixed' && r() < 0.25)) {
    // Address, then bytes, then the same bytes "as characters" (shapes stand in).
    const addr = ((line * 16 + panel * 0x10000) >>> 0).toString(16).toUpperCase().padStart(8, '0')
    push({ text: addr + ':', shape: false }, 2)
    const bytes = Math.max(4, Math.min(16, Math.floor((cols - 12) / 4)))
    const chars: Token[] = []
    for (let i = 0; i < bytes; i++) {
      const b = flip() < 0.04 ? hexByte(flip) : hexByte(r)
      push({ text: r() < density ? b : '..', shape: false }, i % 4 === 3 ? 2 : 1)
      const c = r()
      chars.push(
        c < 0.2
          ? { text: SHAPES[Math.floor(r() * SHAPES.length)], shape: true }
          : { text: c < 0.6 ? '.' : String.fromCharCode(65 + Math.floor(r() * 26)), shape: false }
      )
    }
    for (const c of chars) push(c, 0)
    return out
  }
  while (used < cols - 1) {
    if (r() > density) {
      push({ text: ' ', shape: false }, 0)
      continue
    }
    const tk =
      style === 'binary'
        ? r() < 0.08
          ? { text: SHAPES[Math.floor(r() * 2)], shape: true }
          : { text: bits(r, 8), shape: false }
        : mixedToken(r)
    if (flip() < 0.05) {
      const f =
        style === 'binary' ? { text: bits(flip, tk.text.length), shape: false } : mixedToken(flip)
      if (f.text.length === tk.text.length) {
        push(f)
        continue
      }
    }
    push(tk)
  }
  return out
}

/** Where it draws: the whole frame, or (In a box) a rectangle you place, like a terminal. */
export function codeBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } | null {
  if (s(layer, 'area') !== 'box') return null
  const bw = n(layer, 'w') * w
  const bh = n(layer, 'h') * h
  return { x: n(layer, 'x') * w - bw / 2, y: n(layer, 'y') * h - bh / 2, w: bw, h: bh }
}

export function drawCodeScroll(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  frameW: number,
  frameH: number,
  t: number,
  env: number
): void {
  // Text size follows the frame, so a small box shows small, readable code (not giant).
  const lineH = Math.max(8, n(layer, 'size') * frameH)
  const box = codeBox(layer, frameW, frameH)
  if (box) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.w, box.h)
    ctx.clip()
    ctx.translate(box.x, box.y)
    drawLines(ctx, layer, box.w, box.h, lineH, t, env, true)
    ctx.restore()
  } else drawLines(ctx, layer, frameW, frameH, lineH, t, env, false)
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  lineH: number,
  t: number,
  env: number,
  inBox: boolean
): void {
  const px = lineH * 0.78
  const font = cssFont('Share Tech Mono', px)
  ctx.font = font
  const charW = ctx.measureText('0').width || px * 0.55
  const style = s(layer, 'style') || 'mixed'
  const density = n(layer, 'density')
  const mode = s(layer, 'colors')
  const color = s(layer, 'color') || '#3ff0ff'
  const up = s(layer, 'direction') !== 'down'
  const glow = n(layer, 'glow') || 0
  const kick = (n(layer, 'pulse') || 0) * env
  const seed = n(layer, 'seed') || 1

  // Panels side by side: a hex dump is narrow, so a wide frame gets several.
  const margin = charW * (inBox ? 1 : 2)
  const panelCols = style === 'hex' ? 76 : 48
  const panels = Math.max(1, Math.round((w - margin) / ((panelCols + 3) * charW)))
  const panelW = (w - margin * 2) / panels
  const cols = Math.max(8, Math.floor(panelW / charW) - 3)

  // How far it has scrolled, in lines; whole lines move together.
  const scrolled = t * (n(layer, 'speed') || 1) * 2.2
  const first = Math.floor(scrolled)
  const frac = scrolled - first
  const rows = Math.ceil(h / lineH) + 2
  const flipTick = Math.floor(t * 6)
  // Lines fade in and out at the edges (less in a box, so it reads like a window).
  const fadeZone = inBox ? Math.min(h * 0.1, lineH * 1.2) : h * 0.14
  const base = n(layer, 'opacity')

  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.textBaseline = 'middle'
  if (glow > 0) {
    ctx.shadowBlur = glow * lineH * 0.6
  }
  // On the beat, one line lights up (a different one each beat).
  const flash = kick > 0.05 ? first + 3 + (Math.floor(t * 7) % Math.max(1, rows - 6)) : -1

  for (let k = 0; k < rows; k++) {
    const line = first + k
    // Up: new lines arrive at the bottom and climb. Down: they arrive at the top.
    const yUp = h - (k - frac) * lineH + lineH * 0.5
    const y = up ? yUp : h - yUp
    if (y < -lineH || y > h + lineH) continue
    const edge = Math.min(y, h - y)
    const fade = Math.max(0, Math.min(1, edge / fadeZone))
    for (let p = 0; p < panels; p++) {
      const tokens = lineTokens(style, line + seed * 1000, p, cols, density, flipTick)
      let x = margin + p * panelW
      const lineColor =
        mode === 'rainbow' ? `hsl(${(((line * 9 + p * 40) % 360) + 360) % 360} 100% 65%)` : color
      const lit = line === flash
      for (const tk of tokens) {
        if (tk.text.trim()) {
          // Mixed: the code in your color, hearts pink and the other shapes yellow.
          const c =
            mode === 'mix' && tk.shape ? (tk.text === '♥' ? '#ff2fa6' : '#ffd23f') : lineColor
          ctx.globalAlpha = base * fade * (tk.shape ? 1 : 0.82) * (lit ? 1 : 1 - kick * 0.15)
          ctx.fillStyle = lit ? '#ffffff' : c
          if (glow > 0) ctx.shadowColor = c
          if (tk.shape) {
            // Shapes come from another font, so center each one in its own cell.
            ctx.textAlign = 'center'
            ctx.fillText(tk.text, x + charW / 2, y)
            ctx.textAlign = 'left'
          } else ctx.fillText(tk.text, x, y)
        }
        x += tk.text.length * charW
      }
    }
  }
  // A blinking block cursor at the end of the newest line.
  if (Math.floor(t * 2) % 2 === 0) {
    const y = up ? h - lineH * (1 - frac) + lineH * 0.5 - lineH : lineH * (1 - frac) - lineH * 0.5
    ctx.globalAlpha = base * 0.9
    ctx.fillStyle = mode === 'rainbow' ? '#ffffff' : color
    ctx.fillRect(margin, Math.max(0, Math.min(h - lineH, y - lineH * 0.4)), charW, lineH * 0.8)
  }
  ctx.shadowBlur = 0
}
