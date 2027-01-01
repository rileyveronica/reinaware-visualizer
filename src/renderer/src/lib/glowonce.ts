// One glow per layer instead of one per stroke.
//
// Neon effects (fractals, wings, crowns) glow by setting shadowBlur before each stroke.
// Every one of those is a separate blur on the graphics card: a Sierpinski triangle with
// 243 small triangles did 243 blurs a frame, which made exports crawl. Here the effect
// draws its lines sharp onto a scratch canvas (its shadowBlur and blend mode are noted,
// not used), and then the whole layer is laid down once blurred, for the glow, and once
// sharp, with the layer's blend mode. It looks the same and costs a couple of blurs.
import type { Box } from './placebox'

const blurProp = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur')!
const opProp = Object.getOwnPropertyDescriptor(
  CanvasRenderingContext2D.prototype,
  'globalCompositeOperation'
)!

/** Tests flip this off to compare with the old per-stroke glow. */
export const glowOnce = { on: true }

let scratch: HTMLCanvasElement | null = null

/**
 * Draw a layer with a single glow. `box` is where the layer draws (null: anywhere in the
 * frame); only that part is blurred and copied, so small layers stay cheap.
 */
export function drawWithOneGlow(
  ctx: CanvasRenderingContext2D,
  box: Box | null,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
  /** How many times the glow is laid down: 2 where many glows overlap, 1 along single lines. */
  coats = 2
): void {
  if (!glowOnce.on) {
    draw(ctx)
    return
  }
  scratch ??= document.createElement('canvas')
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w
    scratch.height = h
  }
  const c = scratch.getContext('2d')!
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  opProp.set!.call(c, 'source-over')
  c.clearRect(0, 0, w, h)

  // While it draws: the strongest glow asked for, and its blend mode, are only noted.
  let blur = 0
  let op = 'source-over'
  Object.defineProperty(c, 'shadowBlur', {
    configurable: true,
    get: () => 0,
    set: (v: number) => {
      if (v > blur) blur = v
    }
  })
  Object.defineProperty(c, 'globalCompositeOperation', {
    configurable: true,
    get: () => op,
    set: (v: string) => {
      op = v
    }
  })
  c.save()
  try {
    draw(c)
  } finally {
    c.restore()
    delete (c as { shadowBlur?: number }).shadowBlur
    delete (c as { globalCompositeOperation?: string }).globalCompositeOperation
    blurProp.set!.call(c, 0)
  }

  // The part to copy: the layer's box, grown by the glow's reach, inside the frame.
  const pad = Math.ceil(blur * 1.5) + 2
  const b = box ?? { x: 0, y: 0, w, h }
  const x0 = Math.max(0, Math.floor(b.x - pad))
  const y0 = Math.max(0, Math.floor(b.y - pad))
  const x1 = Math.min(w, Math.ceil(b.x + b.w + pad))
  const y1 = Math.min(h, Math.ceil(b.y + b.h + pad))
  if (x1 <= x0 || y1 <= y0) return
  const rw = x1 - x0
  const rh = y1 - y0

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 1, through any fade the caller set up (see drawFaded): the layer's own opacity is
  // already in the scratch drawing.
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = op as GlobalCompositeOperation
  if (blur > 0) {
    // A shadow of blur B spreads like a blur of B / 2. Many overlapping shadows add up,
    // so the glow is usually laid down twice.
    ctx.filter = `blur(${(blur / 2).toFixed(1)}px)`
    for (let i = 0; i < coats; i++) ctx.drawImage(scratch, x0, y0, rw, rh, x0, y0, rw, rh)
    ctx.filter = 'none'
  }
  ctx.drawImage(scratch, x0, y0, rw, rh, x0, y0, rw, rh)
  ctx.restore()
}
