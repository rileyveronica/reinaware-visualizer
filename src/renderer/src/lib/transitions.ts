// Transitions: how a layer comes and goes where a clip starts or stops. Each one takes the
// layer already drawn on its own canvas and puts it on the frame, broken up by `amount`
// (0 = whole, 1 = gone). Fades don't come here: they're drawn straight on (see render.ts).
import { seeded } from './random'
import type { TransitionKind } from './project.svelte'

export function drawTransition(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  kind: TransitionKind,
  amount: number,
  w: number,
  h: number,
  t: number
): void {
  if (kind === 'glitch') glitch(ctx, src, amount, w, h, t)
  else if (kind === 'tv') tv(ctx, src, amount, w, h)
  else {
    ctx.globalAlpha = 1 - amount
    ctx.drawImage(src, 0, 0)
  }
}

/**
 * Glitch: the picture tears into bands that slip sideways, colors split apart, and pieces
 * drop out, more and more as it goes; it changes 24 times a second, like a broken signal.
 */
function glitch(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  a: number,
  w: number,
  h: number,
  t: number
): void {
  const rand = seeded(Math.floor(t * 24) * 7919 + 13)
  // It flickers out rather than fading smoothly.
  const shown = rand() > a * a * 0.9
  if (!shown) return
  const base = ctx.globalAlpha
  let y = 0
  while (y < h) {
    const band = Math.max(2, Math.round(h * (0.01 + rand() * 0.08)))
    const bh = Math.min(band, h - y)
    // Some bands vanish; the rest slip left or right.
    if (rand() < a * 0.6) {
      y += bh
      continue
    }
    const dx = (rand() - 0.5) * w * 0.25 * a * (rand() < 0.3 ? 3 : 1)
    ctx.globalAlpha = base * (1 - a * 0.5)
    ctx.drawImage(src, 0, y, w, bh, dx, y, w, bh)
    y += bh
  }
  // Color split: a tinted copy pulled to each side, added on top.
  const split = w * 0.012 * a + 2
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = base * 0.35 * a
  ctx.filter = 'sepia(1) saturate(6) hue-rotate(300deg)'
  ctx.drawImage(src, split, 0)
  ctx.filter = 'sepia(1) saturate(6) hue-rotate(140deg)'
  ctx.drawImage(src, -split, 0)
  ctx.restore()
  ctx.globalAlpha = base
}

/**
 * TV off: the picture squashes into a bright line, the line shrinks to a dot, and the dot
 * winks out. Coming in, it runs backwards: a dot grows into a line that opens up.
 */
function tv(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  a: number,
  w: number,
  h: number
): void {
  const cx = w / 2
  const cy = h / 2
  const line = Math.max(2, h * 0.004)
  // First 60%: squash to a line, getting brighter. Then the line shrinks to a dot.
  const squash = Math.min(1, a / 0.6)
  const shrink = Math.max(0, (a - 0.6) / 0.4)
  const sh = Math.max(line, h * (1 - squash) ** 2)
  const sw = w * (1 - shrink) ** 1.5
  const base = ctx.globalAlpha
  ctx.save()
  if (sw > 1) {
    ctx.filter = `brightness(${1 + squash * 2.5}) saturate(${1 - squash * 0.7})`
    ctx.drawImage(src, cx - sw / 2, cy - sh / 2, sw, sh)
    ctx.filter = 'none'
  }
  // The white glow of the tube, strongest as it collapses.
  const glow = Math.sin(Math.PI * Math.min(1, a * 1.1)) * (1 - shrink * 0.6)
  if (glow > 0.01) {
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = base * glow
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = '#cfe8ff'
    ctx.shadowBlur = Math.min(w, h) * 0.03
    const gw = Math.max(line * 2, sw)
    const gh = Math.max(line, Math.min(sh, h * 0.02))
    ctx.fillRect(cx - gw / 2, cy - gh / 2, gw, gh)
    // The last dot.
    if (shrink > 0) {
      ctx.beginPath()
      ctx.arc(cx, cy, line * 2 * (1 - shrink * 0.8) + 1, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}
