// Thin sunset clouds, drawn like an illustration: round puffs on a long flat bar whose ends
// stick out, with a little loose bar beside it, in one solid color each. They drift across the
// top of the frame, made to sit in front of a sun and behind a landscape. High ones are bigger
// and faster; the ones near the horizon are smaller, slower and take the second color.
import type { Layer } from './project.svelte'
import { rand } from './random'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

/** Puffs along the top of one cloud. */
const PUFFS = 5

/** A bar with round ends, added to the path. */
function bar(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, tall: number): void {
  ctx.roundRect(x1, y, x2 - x1, tall, tall / 2)
}

/** A round puff with a flat bottom at `y`, added to the path. */
function puff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wide: number,
  tall: number
): void {
  ctx.moveTo(x - wide, y)
  ctx.ellipse(x, y, wide, tall, 0, Math.PI, Math.PI * 2)
  ctx.closePath()
}

export function drawClouds(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const T = s(layer, 'motion') === 'static' ? 0 : t * (n(layer, 'speed') || 1)
  const dir = s(layer, 'direction') === 'left' ? -1 : 1
  const count = Math.max(1, Math.round(n(layer, 'count')))
  const seed = n(layer, 'seed') || 1
  const reach = n(layer, 'reach') * h
  const high = rgb(s(layer, 'color2'))
  const low = rgb(s(layer, 'color'))

  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed, i, k)
    const f = (i + 0.35 + r(1) * 0.3) / count // 0 top of the sky .. 1 lowest cloud
    const near = 1 - 0.45 * f
    const half = Math.max(w, h) * 0.33 * n(layer, 'size') * near * (0.85 + r(2) * 0.3)
    const tall = half * 0.05
    // Golden steps across, so neighbors in height are never stacked over each other. It's
    // all the way out of the frame before it comes back in on the other side.
    const span = w + half * 2
    const from = ((i * 0.618 + r(3) * 0.12 + seed * 0.137) % 1) * span
    const moved = from + dir * T * (w / 70) * near * (0.85 + r(4) * 0.3)
    const x = (((moved % span) + span) % span) - half
    const y = f * reach

    ctx.beginPath()
    // The long bar, with a little loose one trailing off one end.
    const flip = r(5) < 0.5 ? -1 : 1
    const ends = (a: number, b: number): [number, number] =>
      flip === 1 ? [x + half * a, x + half * b] : [x - half * b, x - half * a]
    const [x1, x2] = ends(-1, 0.72)
    bar(ctx, x1, x2, y - tall / 2, tall)
    bar(ctx, ...ends(0.78, 1), y - tall * 0.35, tall * 0.7)
    // Round puffs along the top, biggest near the middle, and a shorter bar tucked underneath.
    const long = x2 - x1
    const peak = 0.38 + 0.24 * r(6)
    for (let k = 0; k < PUFFS; k++) {
      const q = (j: number): number => rand(seed * 31 + i, k, j)
      const at = 0.2 + (0.6 * (k + 0.3 + 0.4 * q(1))) / PUFFS
      const big = Math.max(0, 1 - ((at - peak) / 0.4) ** 2)
      const size = half * (0.055 + 0.075 * big) * (0.85 + 0.3 * q(2))
      puff(ctx, x1 + long * at, y, size * 1.35, size + tall * 0.3)
    }
    const under = x1 + long * (0.2 + 0.2 * r(7))
    bar(ctx, under, under + long * (0.34 + 0.12 * r(8)), y - tall * 0.1, tall * 1.25)
    ctx.fillStyle = `rgb(${high.map((c, k) => Math.round(c + (low[k] - c) * f)).join(',')})`
    ctx.fill()
  }
}
