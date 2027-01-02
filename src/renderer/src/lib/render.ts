// Draws one frame of the project. The live preview uses this now; export will
// render frames with the same code so the preview and the video always match.
import { pageAt } from './flipbook/timing'
import {
  beatClock,
  beatEnvelope,
  CORNERED_SHAPES,
  transitionAt,
  formatTime,
  flipbookFrame,
  isActive,
  layerAsset,
  noBeatMotion,
  project,
  type Layer
} from './project.svelte'
import { mediaElements } from './media'
import { drawTransition } from './transitions'
import { masks, paints } from './masks'
import { cssFont } from './fonts'
import { drawMathShape } from './mathshapes'
import { drawHearts } from './hearts'
import { drawFlowers, flowerBox } from './flowers'
import { drawFractal, fractalBox } from './fractals'
import { antlerBox, drawAntlers } from './antlers'
import { drawWire, wireBox } from './wire3d'
import { drawLandscape } from './landscape'
import { drawSun, sunBox } from './sun'
import { drawClouds } from './clouds'
import { drawFlyThrough } from './flythrough'
import { drawInBox, placedBox } from './placebox'
import { drawWithOneGlow } from './glowonce'
import { drawSea, seaBox } from './sea'
import { drawRetro, retroBox } from './retro'
import { drawPixel, pixelBox } from './pixel'
import { drawFx } from './fx'
import { drawSnow } from './snow'
import { drawColorBars } from './colorbars'
import { drawLasers } from './lasers'
import { drawCity } from './city'
import { drawOrnament, ornamentBox } from './ornaments'
import { drawCyberspace } from './cyberspace'
import { codeBox, drawCodeScroll } from './codescroll'
import { cropBox, drawCrop } from './crop'
import { circuitBox, drawCircuit } from './circuits'
import { crownBox, drawCrown, drawWings, wingsBox } from './regalia'
import { drawRingHeart, ringHeartBox } from './ringheart'
import { applyFilter, filterOf } from './filters'
import { captionAt } from './captions'
import { drawLyrics, lyricsBox } from './lyrics'
import { seeded as rng } from './random'
import { drawVisor } from './visor'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

function num(layer: Layer, key: string): number {
  return Number(layer.props[key])
}

function str(layer: Layer, key: string): string {
  return String(layer.props[key])
}

function pulseScale(layer: Layer, t: number): number {
  const amount = noBeatMotion(layer) ? 0 : num(layer, 'pulse') || 0
  if (!amount) return 1
  return 1 + amount * 0.3 * beatEnvelope(t, num(layer, 'every'))
}

// ---- Image and video layers ---------------------------------------------------

/** Where an image/video layer is drawn, before any beat pulse. */
/** Quarter turns clockwise a picture or video is shown at: 0 to 3. */
export function turnsOf(layer: Layer): number {
  return (((Math.round(Number(layer.props.turn) || 0) % 4) + 4) % 4) as number
}

/** Draw a picture turned by quarter turns, filling the box x, y, w, h (its shape once turned). */
export function drawTurned(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  turns: number,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  if (!turns) {
    ctx.drawImage(img, x, y, w, h)
    return
  }
  const [iw, ih] = turns % 2 ? [h, w] : [w, h]
  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  ctx.rotate((turns * Math.PI) / 2)
  ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih)
  ctx.restore()
}

/** A point in the shown box (0..1 each way) as a point in the unturned picture (0..1). */
export function unturn(turns: number, u: number, v: number): { u: number; v: number } {
  if (turns === 1) return { u: v, v: 1 - u }
  if (turns === 2) return { u: 1 - u, v: 1 - v }
  if (turns === 3) return { u: 1 - v, v: u }
  return { u, v }
}

/** How far a picture or video is tilted, in radians (only when its placement is Free). */
export function tiltOf(layer: Layer): number {
  if (layer.kind !== 'media' || layer.props.fit !== 'free') return 0
  return ((Number(layer.props.rotation) || 0) * Math.PI) / 180
}

/** A point turned by `angle` around the middle of a box (-angle: turned back). */
export function spinPoint(
  p: { x: number; y: number },
  box: Box,
  angle: number
): { x: number; y: number } {
  if (!angle) return p
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const dx = p.x - cx
  const dy = p.y - cy
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c }
}

/** Where a picture is, before any tilt. */
export function mediaRect(layer: Layer, w: number, h: number): Box | null {
  const picture = layerAsset(layer)
  // Its shape as shown: turned sideways, width and height trade places.
  const asset =
    picture && turnsOf(layer) % 2 ? { width: picture.height, height: picture.width } : picture
  if (!asset || !asset.width || !asset.height) return null
  const fit = str(layer, 'fit')
  if (fit === 'cover' || fit === 'contain') {
    const s =
      fit === 'cover'
        ? Math.max(w / asset.width, h / asset.height)
        : Math.min(w / asset.width, h / asset.height)
    const dw = asset.width * s
    const dh = asset.height * s
    if (fit === 'contain') return { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh }
    // Fill frame crops the sides (or top and bottom): cropX/Y pick which part stays,
    // 0 = left/top edge, 1 = right/bottom edge. Older projects have neither: the middle.
    const cx = layer.props.cropX === undefined ? 0.5 : num(layer, 'cropX')
    const cy = layer.props.cropY === undefined ? 0.5 : num(layer, 'cropY')
    return { x: (w - dw) * cx, y: (h - dh) * cy, w: dw, h: dh }
  }
  const dh = num(layer, 'scale') * h
  const dw = dh * (asset.width / asset.height)
  return { x: num(layer, 'x') * w - dw / 2, y: num(layer, 'y') * h - dh / 2, w: dw, h: dh }
}

let scratch: HTMLCanvasElement | null = null

function drawMediaLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const asset = layerAsset(layer)
  const el =
    asset && (videoOverride.get(asset.id) ?? mediaElements.get(flipbookFrame(layer, t) ?? asset.id))
  const rect = mediaRect(layer, w, h)
  if (!el || !rect) return
  const s = pulseScale(layer, t)
  const drift = floatOffset(layer, w, h, t)
  const dw = rect.w * s
  const dh = rect.h * s
  const dx = rect.x + rect.w / 2 - dw / 2 + drift.x
  const dy = rect.y + rect.h / 2 - dh / 2 + drift.y
  const tilt = tiltOf(layer)
  if (tilt) {
    // Around its middle. (The canvas is saved and restored around each layer.)
    ctx.translate(dx + dw / 2, dy + dh / 2)
    ctx.rotate(tilt)
    ctx.translate(-dx - dw / 2, -dy - dh / 2)
  }
  ctx.globalAlpha = num(layer, 'opacity')
  ctx.globalCompositeOperation = (str(layer, 'blend') || 'source-over') as GlobalCompositeOperation

  const recolor = num(layer, 'recolor') === 1
  const ink = str(layer, 'inkColor')
  // Glow: a halo that follows the picture's shape (its see-through parts stay clear),
  // flaring and brightening on the beat.
  const beat = (num(layer, 'glowBeat') || 0) * beatEnvelope(t, num(layer, 'every') || 1)
  const glow = (num(layer, 'glow') || 0) + beat
  if (glow > 0) {
    ctx.shadowColor = recolor ? ink : str(layer, 'glowColor')
    ctx.shadowBlur = glow * Math.min(w, h) * 0.03
    if (beat > 0) ctx.filter = `brightness(${1 + beat * 0.6})`
  }

  const turns = turnsOf(layer)
  const mask = masks.get(layer.id)
  const filter = filterOf(layer)
  const filtered = filter.filter !== 'none'
  if (!mask && !filtered && !recolor) {
    drawTurned(ctx, el, turns, dx, dy, dw, dh)
    return
  }
  // Apply the eraser mask (and filter) on a scratch canvas, then draw the result.
  // Filters run at up to 1920px, which keeps video smooth; the result is scaled to fit.
  const limit = filtered ? 1920 : 4096
  const fit = Math.min(1, limit / Math.max(dw, dh))
  const sw = Math.max(1, Math.ceil(dw * fit))
  const sh = Math.max(1, Math.ceil(dh * fit))
  scratch ??= document.createElement('canvas')
  if (scratch.width !== sw || scratch.height !== sh) {
    scratch.width = sw
    scratch.height = sh
  }
  const sc = scratch.getContext('2d')!
  sc.clearRect(0, 0, sw, sh)
  sc.globalCompositeOperation = 'source-over'
  drawTurned(sc, el, turns, 0, 0, sw, sh)
  if (mask) {
    sc.globalCompositeOperation = 'destination-in'
    drawTurned(sc, mask, turns, 0, 0, sw, sh)
  }
  if (recolor) {
    // Every visible pixel takes the ink color, keeping its see-through edges.
    sc.globalCompositeOperation = 'source-in'
    sc.fillStyle = ink
    sc.fillRect(0, 0, sw, sh)
  }
  const out = filtered ? applyFilter(scratch, filter, t, beatEnvelope(t, 1)) : scratch
  ctx.drawImage(out, 0, 0, sw, sh, dx, dy, dw, dh)
}

// ---- Beat pulse ring / orb -------------------------------------------------------

function drawPulse(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const env = beatEnvelope(t, num(layer, 'every'))
  const base = Math.min(w, h)
  const cx = num(layer, 'x') * w
  const cy = num(layer, 'y') * h
  const r = ((num(layer, 'size') * base) / 2) * (1 + num(layer, 'pulse') * 0.35 * env)
  const color = str(layer, 'color')
  const glow = num(layer, 'glow')

  ctx.globalCompositeOperation = str(layer, 'blend') as GlobalCompositeOperation
  ctx.globalAlpha = num(layer, 'opacity') * (0.75 + 0.25 * env)

  if (str(layer, 'shape') === 'orb') {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, color)
    g.addColorStop(0.35 + 0.2 * env, color + 'aa')
    g.addColorStop(1, color + '00')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  const lineWidth = Math.max(1, num(layer, 'thickness') * base * 0.03)
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.shadowColor = color
  // Two passes: a wide soft glow, then a crisp core.
  ctx.shadowBlur = base * 0.06 * glow * (0.6 + 0.6 * env)
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.shadowBlur = base * 0.015 * glow
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = lineWidth * 0.35
  ctx.globalAlpha *= 0.8
  ctx.stroke()
}

// ---- Text ----------------------------------------------------------------------------

const measureCtx = document.createElement('canvas').getContext('2d')!

type TextSize = { px: number; width: number; boxW: number; boxH: number }

/** Size of a text layer: width/height of the text box as it is drawn (turned or stacked). */
function textMetrics(layer: Layer, w: number, h: number, scale = 1): TextSize {
  const px = num(layer, 'size') * Math.min(w, h) * scale
  const text = str(layer, 'text')
  measureCtx.font = cssFont(str(layer, 'font'), px)
  const dir = str(layer, 'direction')
  if (dir === 'stacked') {
    measureCtx.letterSpacing = '0px'
    const chars = [...text.replace(/\n/g, ' ')]
    const widest = Math.max(px * 0.5, ...chars.map((c) => measureCtx.measureText(c).width))
    return {
      px,
      width: widest,
      boxW: widest,
      boxH: stackRows(layer, text.replace(/\n/g, ' '), px).height
    }
  }
  measureCtx.letterSpacing = `${num(layer, 'spacing') * px}px`
  // Several lines (Return in the text box): as wide as the longest, one row each.
  const lines = text.split('\n')
  const width = Math.max(...lines.map((l) => measureCtx.measureText(l).width))
  const tall = px + (lines.length - 1) * px * LINE_STEP
  return dir === 'down' || dir === 'up'
    ? { px, width, boxW: tall, boxH: width }
    : { px, width, boxW: width, boxH: tall }
}

/** Distance between lines of text, in text heights. */
const LINE_STEP = 1.15

/** Stacked text: one letter per row (spaces take half a row), centred on the layer's position. */
function stackRows(
  layer: Layer,
  text: string,
  px: number
): { rows: { s: string; dy: number }[]; height: number } {
  const step = px * (0.9 + (num(layer, 'spacing') || 0))
  const chars = [...text]
  const sizes = chars.map((c) => (c.trim() ? step : step * 0.5))
  const height = Math.max(
    step,
    sizes.reduce((a, b) => a + b, 0)
  )
  let y = -height / 2
  const rows = chars.map((c, i) => {
    const dy = y + sizes[i] / 2
    y += sizes[i]
    return { s: c, dy }
  })
  return { rows, height }
}

/**
 * Gentle drift: up and down once every 6 s, side to side once every 8 s (at speed 1).
 * The different timings make a slow, wandering path when both are on.
 */
function floatOffset(layer: Layer, w: number, h: number, t: number): { x: number; y: number } {
  if (noBeatMotion(layer)) return { x: 0, y: 0 }
  const up = num(layer, 'float') || 0
  const side = num(layer, 'floatSide') || 0
  const speed = num(layer, 'floatSpeed') || 1
  return {
    x: side ? side * 0.04 * w * Math.sin((2 * Math.PI * t * speed) / 8) : 0,
    y: up ? up * 0.04 * h * Math.sin((2 * Math.PI * t * speed) / 6) : 0
  }
}

/** Words wrap onto more rows before they're wider than this much of the frame. */
const CAPTION_WIDTH = 0.86

/** The caption at `t` as a text layer, wrapped to fit the frame. */
function captionText(layer: Layer, w: number, h: number, t: number): Layer {
  const px = num(layer, 'size') * Math.min(w, h)
  measureCtx.font = cssFont(str(layer, 'font'), px)
  measureCtx.letterSpacing = `${num(layer, 'spacing') * px}px`
  const rows: string[] = []
  for (const line of (captionAt(layer, t)?.text ?? '').split('\n')) {
    let row = ''
    for (const word of line.split(' ')) {
      const longer = row ? `${row} ${word}` : word
      if (row && measureCtx.measureText(longer).width > w * CAPTION_WIDTH) {
        rows.push(row)
        row = word
      } else row = longer
    }
    rows.push(row)
  }
  return {
    ...layer,
    kind: 'text',
    props: { ...layer.props, text: rows.join('\n'), direction: 'across', float: 0, floatSide: 0 }
  }
}

function drawText(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const { px } = textMetrics(layer, w, h, pulseScale(layer, t))
  const text = str(layer, 'text')
  const dir = str(layer, 'direction')
  const drift = floatOffset(layer, w, h, t)
  const x = num(layer, 'x') * w + drift.x
  const y = num(layer, 'y') * h + drift.y
  ctx.save()
  ctx.globalAlpha = num(layer, 'opacity')
  ctx.font = cssFont(str(layer, 'font'), px)
  ctx.letterSpacing = dir === 'stacked' ? '0px' : `${num(layer, 'spacing') * px}px`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.translate(x, y)
  if (dir === 'down') ctx.rotate(Math.PI / 2)
  else if (dir === 'up') ctx.rotate(-Math.PI / 2)
  // Lines of text: one per letter when stacked, otherwise the whole text.
  // Each line on its own row, centred together on the layer's position.
  const split = text.split('\n')
  const lines =
    dir === 'stacked'
      ? stackRows(layer, text.replace(/\n/g, ' '), px).rows
      : split.map((s, i) => ({ s, dy: (i - (split.length - 1) / 2) * px * LINE_STEP }))
  // Italic: slant every font the same way (most bundled fonts have no italic face).
  const slant = num(layer, 'italic') ? -0.21 : 0

  const each = (paint: (s: string) => void): void => {
    for (const l of lines) {
      ctx.save()
      ctx.translate(0, l.dy)
      if (slant) ctx.transform(1, 0, slant, 1, 0, 0)
      paint(l.s)
      ctx.restore()
    }
  }

  // Bold: thicken every font the same way, tracing the letters in their own color (most
  // bundled fonts come in one weight only).
  const bold = num(layer, 'bold') ? px * 0.06 : 0

  const outline = num(layer, 'outline')
  if (outline > 0) {
    ctx.strokeStyle = str(layer, 'outlineColor')
    ctx.lineWidth = outline * px * 0.15 + bold
    each((s) => ctx.strokeText(s, 0, 0))
  }
  if (bold) {
    ctx.strokeStyle = str(layer, 'color')
    ctx.lineWidth = bold
    each((s) => ctx.strokeText(s, 0, 0))
  }
  ctx.fillStyle = str(layer, 'color')
  ctx.shadowColor = str(layer, 'glowColor')
  ctx.shadowBlur = px * 0.6 * num(layer, 'glow')
  each((s) => ctx.fillText(s, 0, 0))
  if (num(layer, 'glow') > 0.3) each((s) => ctx.fillText(s, 0, 0))
  ctx.restore()
}

// ---- Shapes ----------------------------------------------------------------------

type Pt = [number, number]

/**
 * Collects a shape as lines (curves sampled into short segments), so it can be bent
 * into perspective before it is drawn.
 */
class Outline {
  parts: { pts: Pt[]; closed: boolean }[] = []
  private cur: Pt[] | null = null

  moveTo(x: number, y: number): void {
    this.cur = [[x, y]]
    this.parts.push({ pts: this.cur, closed: false })
  }

  lineTo(x: number, y: number): void {
    if (!this.cur) this.moveTo(x, y)
    else this.cur.push([x, y])
  }

  bezierCurveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    const p0 = this.cur?.[this.cur.length - 1] ?? [x1, y1]
    for (let i = 1; i <= 24; i++) {
      const t = i / 24
      const u = 1 - t
      this.lineTo(
        u * u * u * p0[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
        u * u * u * p0[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y
      )
    }
  }

  ellipse(rx: number, ry: number): void {
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2
      if (i === 0) this.moveTo(rx, 0)
      else this.lineTo(Math.cos(a) * rx, Math.sin(a) * ry)
    }
    this.closePath()
  }

  rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y)
    this.lineTo(x + w, y)
    this.lineTo(x + w, y + h)
    this.lineTo(x, y + h)
    this.closePath()
  }

  closePath(): void {
    if (this.parts.length) this.parts[this.parts.length - 1].closed = true
    this.cur = null
  }
}

function polygon(o: Outline, sides: number, rx: number, ry: number, rot = -Math.PI / 2): void {
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides
    const x = Math.cos(a) * rx
    const y = Math.sin(a) * ry
    if (i === 0) o.moveTo(x, y)
    else o.lineTo(x, y)
  }
  o.closePath()
}

/**
 * Soften each corner of a closed outline: cut it back along both sides and join the cuts
 * with a curve. `amount` 1 cuts halfway along the shorter side, as round as it can be.
 */
function roundCorners(pts: Pt[], amount: number): Pt[] {
  const n = pts.length
  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i]
    const [ax, ay] = pts[(i + n - 1) % n]
    const [bx, by] = pts[(i + 1) % n]
    const la = Math.hypot(ax - px, ay - py)
    const lb = Math.hypot(bx - px, by - py)
    if (!la || !lb) {
      out.push(pts[i])
      continue
    }
    const d = (amount * Math.min(la, lb)) / 2
    const x1 = px + ((ax - px) * d) / la
    const y1 = py + ((ay - py) * d) / la
    const x2 = px + ((bx - px) * d) / lb
    const y2 = py + ((by - py) * d) / lb
    // A curve from one cut to the other, pulled toward the old corner.
    for (let k = 0; k <= 12; k++) {
      const t = k / 12
      const u = 1 - t
      out.push([u * u * x1 + 2 * u * t * px + t * t * x2, u * u * y1 + 2 * u * t * py + t * t * y2])
    }
  }
  return out
}

function outlineOf(type: string, rx: number, ry: number, rungs: number, round = 0): Outline {
  const o = buildOutline(type, rx, ry, rungs)
  if (round > 0 && CORNERED_SHAPES.includes(type)) {
    for (const part of o.parts) if (part.closed) part.pts = roundCorners(part.pts, round)
  }
  return o
}

function buildOutline(type: string, rx: number, ry: number, rungs: number): Outline {
  const o = new Outline()
  switch (type) {
    case 'circle':
      o.ellipse(rx, ry)
      break
    case 'square':
      o.rect(-rx, -ry, rx * 2, ry * 2)
      break
    case 'triangle':
      o.moveTo(0, -ry)
      o.lineTo(rx, ry)
      o.lineTo(-rx, ry)
      o.closePath()
      break
    case 'diamond':
      polygon(o, 4, rx, ry)
      break
    case 'hexagon':
      polygon(o, 6, rx, ry, 0)
      break
    case 'octagon':
      polygon(o, 8, rx, ry, Math.PI / 8)
      break
    case 'line':
      o.moveTo(-rx, 0)
      o.lineTo(rx, 0)
      break
    case 'ladder': {
      // Two rails and evenly spaced rungs; perspective bunches the rungs at the far end.
      const n = Math.max(1, Math.round(rungs))
      o.moveTo(-rx, -ry)
      o.lineTo(-rx, ry)
      o.moveTo(rx, -ry)
      o.lineTo(rx, ry)
      for (let i = 0; i < n; i++) {
        const y = -ry + ((i + 0.5) / n) * ry * 2
        o.moveTo(-rx, y)
        o.lineTo(rx, y)
      }
      break
    }
    case 'heart': {
      const top = -ry * 0.45
      o.moveTo(0, ry)
      o.bezierCurveTo(-rx * 1.3, ry * 0.15, -rx * 0.95, -ry * 1.15, 0, top)
      o.bezierCurveTo(rx * 0.95, -ry * 1.15, rx * 1.3, ry * 0.15, 0, ry)
      o.closePath()
      break
    }
    default: {
      // 5-pointed star
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 === 0 ? 1 : 0.42
        const x = Math.cos(a) * rx * r
        const y = Math.sin(a) * ry * r
        if (i === 0) o.moveTo(x, y)
        else o.lineTo(x, y)
      }
      o.closePath()
    }
  }
  return o
}

/**
 * Perspective, as if the shape lay on a floor going away from you.
 * `amount` > 0: wide at the bottom, narrowing toward the top (the far end).
 * `amount` < 0: the other way round. At 1 the far end almost meets in a point.
 * Spacing shrinks toward the far end too, like real perspective.
 */
function perspective(p: Pt, ry: number, amount: number): Pt {
  if (!amount || !ry) return p
  const far = 1 - Math.min(0.97, Math.abs(amount)) // width at the far end (near end = 1)
  // u: 0 at the near edge, 1 at the far edge.
  const u = amount > 0 ? (ry - p[1]) / (2 * ry) : (p[1] + ry) / (2 * ry)
  const depth = 1 + u * (1 / far - 1)
  const scale = 1 / depth
  const v = (1 - scale) / (1 - far) // how far along on screen, 0..1
  const y = amount > 0 ? ry - v * 2 * ry : -ry + v * 2 * ry
  return [p[0] * scale, y]
}

/** Trace a shape centered on (0, 0) with half-size (rx, ry), with optional perspective. */
export function shapePath(
  ctx: CanvasRenderingContext2D,
  type: string,
  rx: number,
  ry: number,
  persp = 0,
  rungs = 8,
  round = 0
): void {
  ctx.beginPath()
  for (const part of outlineOf(type, rx, ry, rungs, round).parts) {
    part.pts.forEach((p, i) => {
      const [x, y] = perspective(p, ry, persp)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    if (part.closed) ctx.closePath()
  }
}

/** Lighter (amount > 0, toward white) or darker (amount < 0, toward black). */
function tint(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xff2fa6
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) =>
    Math.round(amount > 0 ? x + (255 - x) * amount : x * (1 + amount))
  )
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

/** Whether a #rrggbb color is close to black. */
function isDark(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return false
  const v = parseInt(m[1], 16)
  return ((v >> 16) & 255) + ((v >> 8) & 255) + (v & 255) < 120
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const s = pulseScale(layer, t)
  const rx = (num(layer, 'w') * w * s) / 2
  const ry = (num(layer, 'h') * h * s) / 2
  const base = Math.min(w, h)
  ctx.translate(num(layer, 'x') * w, num(layer, 'y') * h)
  ctx.rotate((num(layer, 'rotation') * Math.PI) / 180)
  ctx.globalAlpha = num(layer, 'opacity')
  ctx.globalCompositeOperation = (str(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  shapePath(
    ctx,
    str(layer, 'shape'),
    rx,
    ry,
    num(layer, 'perspective') || 0,
    num(layer, 'rungs') || 8,
    num(layer, 'round') || 0
  )
  const glow = num(layer, 'glow')
  if (num(layer, 'fill')) {
    const color = str(layer, 'fillColor')
    const shade = num(layer, 'shade') || 0
    ctx.shadowColor = color
    ctx.shadowBlur = base * 0.05 * glow
    if (shade > 0) {
      // Lit from the top left: lighter there, the base color across the middle, and
      // darker toward the bottom right, so the shape looks rounded instead of flat.
      const big = Math.max(rx, ry)
      const g = ctx.createRadialGradient(
        -rx * 0.35,
        -ry * 0.4,
        big * 0.05,
        -rx * 0.1,
        -ry * 0.1,
        big * 1.25
      )
      g.addColorStop(0, tint(color, 0.55 * shade))
      g.addColorStop(0.45, color)
      g.addColorStop(1, tint(color, -0.6 * shade))
      ctx.fillStyle = g
      ctx.fill()
      // A soft shine where the light hits.
      ctx.shadowBlur = 0
      const hx = -rx * 0.38
      const hy = -ry * 0.42
      const shine = ctx.createRadialGradient(hx, hy, 0, hx, hy, big * 0.3)
      shine.addColorStop(0, `rgba(255,255,255,${0.55 * shade})`)
      shine.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.save()
      ctx.clip()
      ctx.fillStyle = shine
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2)
      ctx.restore()
    } else {
      ctx.fillStyle = color
      ctx.fill()
    }
  }
  const stroke = num(layer, 'stroke')
  if (stroke > 0) {
    ctx.strokeStyle = str(layer, 'strokeColor')
    // A black outline (like an ink drawing) keeps the fill's glow instead of a dark halo.
    const dark = isDark(str(layer, 'strokeColor'))
    ctx.shadowColor = dark ? str(layer, 'fillColor') : str(layer, 'strokeColor')
    ctx.shadowBlur = dark && !num(layer, 'fill') ? 0 : base * 0.05 * glow
    ctx.lineWidth = stroke * base * 0.03
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.stroke()
  }
}

// ---- Overlays -----------------------------------------------------------------------

let noise: HTMLCanvasElement | null = null
function noiseTile(): HTMLCanvasElement {
  if (noise) return noise
  noise = document.createElement('canvas')
  noise.width = noise.height = 256
  const nctx = noise.getContext('2d')!
  const img = nctx.createImageData(256, 256)
  const r = rng(7)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(r() * 255)
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  nctx.putImageData(img, 0, 0)
  return noise
}

function timecode(t: number): string {
  const fps = 30
  const total = Math.floor(t * fps)
  const ff = total % fps
  const ss = Math.floor(total / fps) % 60
  const mm = Math.floor(total / fps / 60) % 60
  const hh = Math.floor(total / fps / 3600)
  return [hh, mm, ss, ff].map((n) => n.toString().padStart(2, '0')).join(':')
}

function drawViewfinder(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const s = Math.min(w, h)
  const m = s * 0.06
  const len = s * 0.09
  const color = str(layer, 'color')
  ctx.globalAlpha = num(layer, 'opacity')
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(2, s * 0.004)
  ctx.shadowColor = 'rgba(0,0,0,.6)'
  ctx.shadowBlur = s * 0.006

  // Corner brackets
  ctx.beginPath()
  for (const [x, y, dx, dy] of [
    [m, m, 1, 1],
    [w - m, m, -1, 1],
    [m, h - m, 1, -1],
    [w - m, h - m, -1, -1]
  ]) {
    ctx.moveTo(x, y + dy * len)
    ctx.lineTo(x, y)
    ctx.lineTo(x + dx * len, y)
  }
  ctx.stroke()

  const fs = s * 0.042
  ctx.font = `${fs}px "VT323", ui-monospace, monospace`
  ctx.textBaseline = 'middle'

  // Blinking REC dot and timecode
  const top = m + fs * 0.9
  if (Math.floor(t * 1.5) % 2 === 0) {
    ctx.save()
    ctx.fillStyle = '#ff2b2b'
    ctx.beginPath()
    ctx.arc(m + fs * 0.9, top, fs * 0.32, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.textAlign = 'left'
  ctx.fillText('REC', m + fs * 1.5, top)
  ctx.fillText(timecode(t), m + fs * 3.6, top)

  // Battery
  const bw = fs * 1.6
  const bh = fs * 0.75
  const bx = w - m - fs * 0.8 - bw
  const by = top - bh / 2
  ctx.strokeRect(bx, by, bw, bh)
  ctx.fillRect(bx + bw, by + bh * 0.3, bh * 0.18, bh * 0.4)
  for (let i = 0; i < 3; i++)
    ctx.fillRect(bx + bh * 0.18 + i * bw * 0.3, by + bh * 0.2, bw * 0.22, bh * 0.6)

  // Bottom info
  const bottom = h - m - fs * 0.9
  ctx.textAlign = 'right'
  ctx.fillText('4K  60', w - m - fs * 0.8, bottom)
  ctx.textAlign = 'left'
  ctx.fillText('ISO 800', m + fs * 0.8, bottom)

  // Exposure scale
  const scaleW = s * 0.36
  const sx = w / 2 - scaleW / 2
  ctx.beginPath()
  for (let i = 0; i <= 20; i++) {
    const x = sx + (scaleW * i) / 20
    const tall = i % 5 === 0 ? fs * 0.5 : fs * 0.25
    ctx.moveTo(x, bottom - tall / 2)
    ctx.lineTo(x, bottom + tall / 2)
  }
  ctx.stroke()

  // Center cross
  const c = s * 0.02
  ctx.beginPath()
  ctx.moveTo(w / 2 - c, h / 2)
  ctx.lineTo(w / 2 + c, h / 2)
  ctx.moveTo(w / 2, h / 2 - c)
  ctx.lineTo(w / 2, h / 2 + c)
  ctx.stroke()
}

function drawFilm(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const s = Math.min(w, h)
  const frame = Math.floor(t * 24)
  const r = rng(frame * 9973 + 1)
  const opacity = num(layer, 'opacity')
  const grain = num(layer, 'grain')
  const flicker = num(layer, 'flicker')

  // Warm tint and flicker
  ctx.globalAlpha = opacity
  ctx.globalCompositeOperation = 'soft-light'
  ctx.fillStyle = `rgba(255, 190, 120, ${0.25 + flicker * 0.2 * r()})`
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = `rgba(0,0,0,${flicker * 0.12 * r()})`
  ctx.fillRect(0, 0, w, h)

  // Vignette
  const v = ctx.createRadialGradient(w / 2, h / 2, s * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, `rgba(0,0,0,${0.75 * opacity})`)
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)

  // Grain
  if (grain > 0) {
    const tile = noiseTile()
    ctx.save()
    ctx.globalAlpha = grain * 0.35 * opacity
    ctx.globalCompositeOperation = 'overlay'
    const pattern = ctx.createPattern(tile, 'repeat')!
    pattern.setTransform(new DOMMatrix().translate(r() * 256, r() * 256))
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }

  // Occasional scratches and dust
  ctx.globalAlpha = opacity * 0.6
  ctx.strokeStyle = 'rgba(255,255,255,.7)'
  ctx.lineWidth = Math.max(1, s * 0.0015)
  if (r() < 0.35 * (flicker + 0.2)) {
    const x = r() * w
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + (r() - 0.5) * s * 0.03, h)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(20,20,20,.8)'
  for (let i = 0; i < 4; i++) {
    if (r() < 0.5) {
      ctx.beginPath()
      ctx.arc(r() * w, r() * h, r() * s * 0.004 + 1, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Sprocket strips on both sides, rolling slowly
  ctx.globalAlpha = opacity
  const band = s * 0.07
  const hole = { w: band * 0.42, h: band * 0.55 }
  const gap = band * 0.95
  const offset = (t * band * 4) % gap
  ctx.fillStyle = '#0b0906'
  ctx.fillRect(0, 0, band, h)
  ctx.fillRect(w - band, 0, band, h)
  ctx.fillStyle = 'rgba(235, 225, 205, .85)'
  for (let y = -gap + offset; y < h + gap; y += gap) {
    for (const x of [band / 2 - hole.w / 2, w - band / 2 - hole.w / 2]) {
      ctx.beginPath()
      ctx.roundRect(x, y, hole.w, hole.h, hole.w * 0.2)
      ctx.fill()
    }
  }
}

// ---- Selection boxes for the Move tool ------------------------------------------

/** Where a movable layer sits on the canvas, in canvas pixels. */
/** The layer's selection box, widened or heightened by its Width and Height stretch. */
/**
 * Where a layer may draw, for the one-glow pass: its box, grown a quarter on each side to
 * leave room for floating, flapping and pulsing.
 */
function glowBox(layer: Layer, w: number, h: number): Box | null {
  const b = layerBox(layer, w, h)
  if (!b) return null
  const gx = b.w * 0.25
  const gy = b.h * 0.25
  return { x: b.x - gx, y: b.y - gy, w: b.w + gx * 2, h: b.h + gy * 2 }
}

export function layerBox(layer: Layer, w: number, h: number): Box | null {
  const box = unstretchedBox(layer, w, h)
  const sx = Number(layer.props.stretchX) || 1
  const sy = Number(layer.props.stretchY) || 1
  if (!box || (sx === 1 && sy === 1)) return box
  // Stretching happens around the layer's own point (x, y), as it is drawn.
  const ax = num(layer, 'x') * w
  const ay = num(layer, 'y') * h
  return {
    x: ax + (box.x - ax) * sx,
    y: ay + (box.y - ay) * sy,
    w: box.w * sx,
    h: box.h * sy
  }
}

function unstretchedBox(layer: Layer, w: number, h: number): Box | null {
  const base = Math.min(w, h)
  if (layer.kind === 'pulse') {
    const r = (num(layer, 'size') * base) / 2
    const pad = r * 0.2
    return {
      x: num(layer, 'x') * w - r - pad,
      y: num(layer, 'y') * h - r - pad,
      w: (r + pad) * 2,
      h: (r + pad) * 2
    }
  }
  if (layer.kind === 'captions') return unstretchedBox(captionText(layer, w, h, project.time), w, h)
  if (layer.kind === 'text') {
    const { px, boxW, boxH } = textMetrics(layer, w, h)
    const bw = Math.max(px, boxW) + px * 0.4
    const bh = Math.max(px, boxH) + px * 0.4
    return { x: num(layer, 'x') * w - bw / 2, y: num(layer, 'y') * h - bh / 2, w: bw, h: bh }
  }
  if (layer.kind === 'lyrics') return lyricsBox(layer, w, h)
  if (layer.kind === 'hearts' && (layer.props.mode === 'burst' || layer.props.mode === 'orbit')) {
    const r = base * 0.3
    return { x: num(layer, 'x') * w - r, y: num(layer, 'y') * h - r, w: r * 2, h: r * 2 }
  }
  if (layer.kind === 'flower') return flowerBox(layer, w, h)
  if (layer.kind === 'fractal') return fractalBox(layer, w, h)
  if (layer.kind === 'antler') return antlerBox(layer, w, h)
  if (layer.kind === 'wire') return wireBox(layer, w, h)
  if (layer.kind === 'crop') return cropBox(layer, w, h)
  if (layer.kind === 'circuit') return circuitBox(layer, w, h)
  if (layer.kind === 'ornament') return ornamentBox(layer, w, h)
  if (layer.kind === 'crown') return crownBox(layer, w, h)
  if (layer.kind === 'wings') return wingsBox(layer, w, h)
  if (layer.kind === 'ringheart') return ringHeartBox(layer, w, h)
  if (layer.kind === 'sea') return seaBox(layer, w, h)
  if (layer.kind === 'retro') return retroBox(layer, w, h)
  if (layer.kind === 'pixel') return pixelBox(layer, w, h)
  if (layer.kind === 'code') return codeBox(layer, w, h)
  if (layer.kind === 'fx') return layer.props.fx === 'credits' ? { x: 0, y: 0, w, h } : null
  if (layer.kind === 'flythrough' || layer.kind === 'cyber' || layer.kind === 'city')
    return placedBox(layer, w, h)
  if (layer.kind === 'sun') return sunBox(layer, w, h)
  if (layer.kind === 'landscape' || layer.kind === 'clouds') return { x: 0, y: 0, w, h }
  if (layer.kind === 'math') {
    // Square-ish curves reach their corners when they rotate; tunnels grow past their size.
    const reach =
      layer.props.layout === 'tunnel'
        ? 1.5
        : layer.props.curve === 'lissajous' || layer.props.curve === 'spiro'
          ? 1.2
          : 1.05
    const r = (num(layer, 'size') * base * reach) / 2
    return { x: num(layer, 'x') * w - r, y: num(layer, 'y') * h - r, w: r * 2, h: r * 2 }
  }
  if (layer.kind === 'shape' && str(layer, 'shape') === 'line') {
    // A rotated line: box around both ends, padded so short or flat lines are easy to grab.
    const half = (num(layer, 'w') * w) / 2
    const a = (num(layer, 'rotation') * Math.PI) / 180
    const pad = base * 0.02 + num(layer, 'stroke') * base * 0.015
    const dx = Math.abs(Math.cos(a) * half) + pad
    const dy = Math.abs(Math.sin(a) * half) + pad
    const cx = num(layer, 'x') * w
    const cy = num(layer, 'y') * h
    return { x: cx - dx, y: cy - dy, w: dx * 2, h: dy * 2 }
  }
  if (layer.kind === 'shape') {
    const bw = num(layer, 'w') * w
    const bh = num(layer, 'h') * h
    return { x: num(layer, 'x') * w - bw / 2, y: num(layer, 'y') * h - bh / 2, w: bw, h: bh }
  }
  if (layer.kind === 'media' && str(layer, 'fit') === 'free') return mediaRect(layer, w, h)
  return null
}

// ---- The frame ----------------------------------------------------------------------

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  /** An effect being previewed, drawn on top of every layer. */
  extra?: { layer: Layer; t: number },
  /** Preview only: the page before, shown faintly under the current page. */
  faint?: Layer
): void {
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  ctx.fillStyle = project.flipbook ? project.flip.paper : '#000'
  ctx.fillRect(0, 0, w, h)

  drawLayers(ctx, project.layers, w, h, t, { faint })
  if (extra) {
    ctx.save()
    drawLayer(ctx, extra.layer, w, h, extra.t)
    ctx.restore()
  }
}

/**
 * During an export: a decoded frame to draw in place of a video's player, by asset id.
 * Export fills it from ffmpeg (playing each video straight through) instead of seeking.
 */
export const videoOverride = new Map<string, CanvasImageSource>()

let frameScratch: HTMLCanvasElement | null = null

/**
 * While `on` (during an export): how long each layer takes to draw, in ms, added up over
 * the frames, to find what makes an export slow. With `sync` (tests only), it waits for
 * the graphics card after each layer, so each layer's own GPU work counts against it.
 */
export const layerTiming: { on: boolean; sync: boolean; ms: Map<string, number> } = {
  on: false,
  sync: false,
  ms: new Map()
}

/** Draw layers (given top-first, like the Layers panel) from the bottom up, with their erased parts. */
function drawLayers(
  ctx: CanvasRenderingContext2D,
  layers: Layer[],
  w: number,
  h: number,
  t: number,
  /** `faint`: drawn under the current page. `anyPage`: draw pages even when it isn't their turn. */
  opts: { faint?: Layer; anyPage?: boolean } = {}
): void {
  const page = project.flipbook && !opts.anyPage ? pageAt(t) : undefined
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]
    // (Pages are looked up once, not once per layer: there can be 64.)
    if (project.flipbook && layer.page) {
      if (!layer.visible || (!opts.anyPage && layer.id !== page?.id)) continue
      const { faint } = opts
      if (faint) {
        ctx.save()
        drawFaded(ctx, 0.25, () => drawLayer(ctx, faint, w, h, t))
        ctx.restore()
      }
    } else if (!isActive(layer, t)) continue
    const began = layerTiming.on ? performance.now() : 0
    try {
      const mask = layer.kind !== 'media' ? masks.get(layer.id) : undefined
      if (mask) {
        // Erased parts: draw the layer on its own canvas, cut it with the mask, then composite.
        frameScratch ??= document.createElement('canvas')
        if (frameScratch.width !== w || frameScratch.height !== h) {
          frameScratch.width = w
          frameScratch.height = h
        }
        const fc = frameScratch.getContext('2d')!
        fc.clearRect(0, 0, w, h)
        fc.save()
        drawLayer(fc, layer, w, h, t)
        fc.restore()
        fc.save()
        fc.globalCompositeOperation = 'destination-in'
        fc.drawImage(mask, 0, 0, w, h)
        fc.restore()
        ctx.save()
        const tr = transitionAt(layer, t)
        if (tr) drawTransition(ctx, frameScratch, tr.kind, tr.amount, w, h, t)
        else ctx.drawImage(frameScratch, 0, 0)
        ctx.restore()
        continue
      }
      ctx.save()
      const tr = transitionAt(layer, t)
      if (!tr) drawLayer(ctx, layer, w, h, t)
      else if (tr.kind === 'fade')
        drawFaded(ctx, 1 - tr.amount, () => drawLayer(ctx, layer, w, h, t))
      else if (tr.kind === 'black') {
        // Through real black, whatever is underneath; a smaller picture just fades out.
        if (str(layer, 'fit') === 'cover') {
          drawLayer(ctx, layer, w, h, t)
          ctx.restore()
          ctx.save()
          ctx.globalAlpha = tr.amount
          ctx.fillStyle = '#000'
          ctx.fillRect(0, 0, w, h)
        } else drawFaded(ctx, 1 - tr.amount, () => drawLayer(ctx, layer, w, h, t))
      } else {
        // Glitch and TV break the picture apart, so draw it on its own canvas first.
        transScratch ??= document.createElement('canvas')
        if (transScratch.width !== w || transScratch.height !== h) {
          transScratch.width = w
          transScratch.height = h
        }
        const tc = transScratch.getContext('2d')!
        tc.clearRect(0, 0, w, h)
        tc.save()
        drawLayer(tc, layer, w, h, t)
        tc.restore()
        ctx.globalCompositeOperation = (str(layer, 'blend') ||
          'source-over') as GlobalCompositeOperation
        drawTransition(ctx, transScratch, tr.kind, tr.amount, w, h, t)
      }
      ctx.restore()
    } finally {
      if (layerTiming.on) {
        // Reading one pixel makes the graphics card finish everything drawn so far.
        if (layerTiming.sync) ctx.getImageData(0, 0, 1, 1)
        const key = `${layer.name} (${layer.kind})`
        layerTiming.ms.set(key, (layerTiming.ms.get(key) ?? 0) + performance.now() - began)
      }
    }
  }
}

let transScratch: HTMLCanvasElement | null = null

const alphaProp = Object.getOwnPropertyDescriptor(
  CanvasRenderingContext2D.prototype,
  'globalAlpha'
)!

/**
 * Draw with everything see-through by `fade` (a layer fading in or out). Each layer sets
 * its own opacity, so for the moment it draws, every opacity it sets is scaled down.
 * Blend modes, and effects that read what's below them, work exactly as usual.
 */
function drawFaded(ctx: CanvasRenderingContext2D, fade: number, draw: () => void): void {
  Object.defineProperty(ctx, 'globalAlpha', {
    configurable: true,
    get: () => alphaProp.get!.call(ctx) / fade,
    set: (v: number) => alphaProp.set!.call(ctx, v * fade)
  })
  try {
    ctx.globalAlpha = 1
    draw()
  } finally {
    delete (ctx as { globalAlpha?: number }).globalAlpha
  }
}

/** Draw just these layers onto a new transparent canvas (used by Merge). */
export function renderLayers(layers: Layer[], w: number, h: number, t: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  drawLayers(canvas.getContext('2d')!, layers, w, h, t, { anyPage: true })
  return canvas
}

export function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  {
    switch (layer.kind) {
      case 'blank': {
        const sheet = paints.get(layer.id)
        if (sheet) {
          ctx.globalAlpha = Number(layer.props.opacity ?? 1)
          const s = pulseScale(layer, t)
          ctx.drawImage(sheet, (w - w * s) / 2, (h - h * s) / 2, w * s, h * s)
        }
        break
      }
      case 'media':
        drawMediaLayer(ctx, layer, w, h, t)
        break
      case 'dark':
        ctx.globalAlpha = num(layer, 'opacity')
        ctx.fillStyle = str(layer, 'color')
        ctx.fillRect(0, 0, w, h)
        break
      case 'pulse':
        drawPulse(ctx, layer, w, h, t)
        break
      case 'text':
        drawText(ctx, layer, w, h, t)
        break
      case 'shape':
        drawShape(ctx, layer, w, h, t)
        break
      case 'math':
        drawMathShape(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'hearts':
        drawHearts(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'circuit':
        drawCircuit(ctx, layer, w, h)
        break
      case 'ornament':
        drawOrnament(ctx, layer, w, h)
        break
      case 'crop':
        drawCrop(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'flythrough':
        drawFlyThrough(ctx, layer, w, h, t)
        break
      case 'landscape':
        drawLandscape(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'sun':
        drawSun(ctx, layer, w, h, beatEnvelope(t, num(layer, 'every')))
        break
      case 'clouds':
        drawClouds(ctx, layer, w, h, t)
        break
      case 'wire':
        drawWire(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'ringheart':
        drawRingHeart(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'sea':
        drawSea(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'retro':
        drawRetro(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'pixel':
        drawPixel(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'fx':
        drawFx(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'snow':
        drawSnow(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'lasers':
        drawLasers(ctx, layer, w, h, t)
        break
      case 'bars':
        drawColorBars(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'city':
        drawInBox(ctx, layer, w, h, (bw, bh) => drawCity(ctx, layer, bw, bh, t))
        break
      case 'cyber':
        drawInBox(ctx, layer, w, h, (bw, bh) =>
          drawCyberspace(ctx, layer, bw, bh, t, beatClock(t, 2))
        )
        break
      case 'code':
        drawCodeScroll(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'crown':
        drawWithOneGlow(ctx, glowBox(layer, w, h), w, h, (c) =>
          drawCrown(c, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        )
        break
      case 'wings':
        drawWithOneGlow(ctx, glowBox(layer, w, h), w, h, (c) =>
          drawWings(c, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        )
        break
      case 'antler':
        drawAntlers(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'fractal':
        // The ones made of hundreds of glowing lines get a single glow: a tree did 1,000
        // blurs a frame. (Anywhere in the frame: a swaying tree leaves its box.)
        if (['tree', 'koch', 'dragon'].includes(str(layer, 'fractal')))
          drawWithOneGlow(
            ctx,
            null,
            w,
            h,
            (c) => drawFractal(c, layer, w, h, t, beatEnvelope(t, num(layer, 'every'))),
            1
          )
        else drawFractal(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'flower':
        drawFlowers(ctx, layer, w, h, t, beatEnvelope(t, num(layer, 'every')))
        break
      case 'captions':
        drawText(ctx, captionText(layer, w, h, t), w, h, t)
        break
      case 'lyrics':
        drawLyrics(ctx, layer, w, h, t)
        break
      case 'overlay':
        if (str(layer, 'style') === 'film') drawFilm(ctx, layer, w, h, t)
        else if (str(layer, 'style') === 'visor') drawVisor(ctx, layer, w, h, t, beatEnvelope(t, 1))
        else drawViewfinder(ctx, layer, w, h, t)
        break
    }
  }
}

export { formatTime }
