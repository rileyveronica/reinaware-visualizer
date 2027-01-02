// Thin sunset clouds, drawn like an illustration: a long row of round puffs, in one solid color
// each. They drift across the top of the frame, made to sit in front of a sun and behind a
// landscape. High ones are bigger and faster; the ones near the horizon are smaller, slower and
// take the second color.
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
const PUFFS = 7

/** A round puff, added to the path. */
function puff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wide: number,
  tall: number
): void {
  ctx.moveTo(x + wide, y)
  ctx.ellipse(x, y, wide, tall, 0, 0, Math.PI * 2)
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
    const tall = half * 0.042
    // Golden steps across, so neighbors in height are never stacked over each other. It's
    // all the way out of the frame before it comes back in on the other side.
    const edge = half * 0.75
    const span = w + edge * 2
    const from = ((i * 0.618 + r(3) * 0.12 + seed * 0.137) % 1) * span
    const moved = from + dir * T * (w / 70) * near * (0.85 + r(4) * 0.3)
    const x = (((moved % span) + span) % span) - edge
    const y = f * reach

    // Round puffs in a row, biggest near the middle, and a few flatter ones underneath.
    ctx.beginPath()
    const long = half * 1.72
    const peak = 0.4 + 0.2 * r(6)
    let edgeBefore = Infinity
    for (let k = 0; k < PUFFS; k++) {
      const q = (j: number): number => rand(seed * 31 + i, k, j)
      const at = 0.17 + (0.66 * (k + 0.25 + 0.5 * q(1))) / PUFFS
      const big = Math.max(0, 1 - ((at - peak) / 0.42) ** 2)
      const size = half * (0.035 + 0.062 * big) * (0.8 + 0.4 * q(2))
      const px = x + long * (at - 0.5)
      // Always wide enough to reach the puff before it.
      const wide = Math.max(size * 1.7, px - edgeBefore + tall * 0.5)
      edgeBefore = px + wide
      puff(ctx, px, y - tall * 0.2, wide, size + tall * 0.2)
      if (k % 2) puff(ctx, px, y + tall * 0.15, size * 2.1, size * 0.42 + tall * 0.2)
    }
    ctx.fillStyle = `rgb(${high.map((c, k) => Math.round(c + (low[k] - c) * f)).join(',')})`
    ctx.fill()
  }
}
