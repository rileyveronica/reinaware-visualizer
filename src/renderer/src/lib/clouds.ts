// Thin sunset clouds: long wispy streaks that drift across the top of the frame, made to sit
// in front of a sun and behind a landscape. High ones are bigger and move faster; the ones
// near the horizon are small, slow and take the warmer color.
import type { Layer } from './project.svelte'
import { rand } from './random'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

/** Streaks in one cloud. */
const STREAKS = 12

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
  // Where a streak starts to fade, from its middle (0) to its edge (1).
  const solid = 0.75 * (1 - n(layer, 'softness'))

  const opacity = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  for (let i = 0; i < count; i++) {
    const r = (k: number): number => rand(seed, i, k)
    const f = (i + 0.25 + r(1) * 0.5) / count // 0 top of the sky .. 1 lowest cloud
    const near = 1 - 0.6 * f
    const half = Math.max(w, h) * 0.2 * n(layer, 'size') * near * (0.75 + r(2) * 0.6)
    const tall = half * 0.13
    // Golden steps across, so neighbors in height are never stacked over each other.
    const span = w + half * 2.6
    const from = ((i * 0.618 + r(3) * 0.15 + seed * 0.137) % 1) * span
    const moved = from + dir * T * (w / 70) * near * (0.8 + r(4) * 0.4)
    const x = (((moved % span) + span) % span) - half * 1.3
    const y = f * reach
    const color = high.map((c, k) => Math.round(c + (low[k] - c) * f)).join(',')

    for (let j = 0; j < STREAKS; j++) {
      const q = (k: number): number => rand(seed * 31 + i, j, k)
      const up = (j / (STREAKS - 1)) * 2 - 1 // -1 top of the cloud .. 1 bottom
      const rx = half * (0.4 + 0.55 * q(1)) * (1 - 0.45 * Math.abs(up))
      const ry = Math.max(0.8, tall * (0.2 + 0.28 * q(2)))
      const sx = x + (q(3) - 0.5) * half * 0.9 + Math.sin(T * 0.15 + j * 1.7 + i) * half * 0.05
      if (sx + rx < 0 || sx - rx > w) continue
      ctx.save()
      ctx.globalAlpha = opacity * (0.3 + 0.45 * q(4))
      ctx.translate(sx, y + up * tall)
      ctx.scale(rx, ry)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, `rgba(${color},1)`)
      g.addColorStop(solid, `rgba(${color},1)`)
      g.addColorStop(solid + (1 - solid) * 0.5, `rgba(${color},0.4)`)
      g.addColorStop(1, `rgba(${color},0)`)
      ctx.fillStyle = g
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
  }
}
