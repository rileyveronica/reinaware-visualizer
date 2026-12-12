// Crop circles: patterns of circles, rings and arcs in the style of the famous field
// designs, all drawn from geometry. Neon lines on the dark, or flattened circles in a
// golden wheat field. They can spin, draw themselves in, or pulse.
import type { Layer } from './project.svelte'

export const CROP_TYPES = [
  { value: 'rings', label: 'Rings and satellites' },
  { value: 'spiral', label: 'Galaxy spiral' },
  { value: 'julia', label: 'Julia set spiral' },
  { value: 'triskelion', label: 'Triskelion' },
  { value: 'seed', label: 'Seed of life' },
  { value: 'moons', label: 'Moon phases' }
] as const

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k])

/** One circle of the pattern, in units of the pattern's radius (1 = the outer edge). */
interface Disc {
  x: number
  y: number
  r: number
  ring?: boolean // drawn as a ring (outline only) rather than a filled disc
  cut?: number // for moon phases: how far the shadow disc is shifted (0 = new moon)
}

const TAU = Math.PI * 2

function pattern(type: string, count: number): Disc[] {
  const d: Disc[] = []
  switch (type) {
    case 'spiral': {
      // Arms of circles that shrink as they wind outward.
      const arms = 6
      const per = Math.round(10 + count * 30)
      for (let a = 0; a < arms; a++) {
        for (let i = 0; i < per; i++) {
          const f = i / per
          const ang = (a / arms) * TAU + f * 2.6
          const rad = 0.12 + f * 0.85
          d.push({
            x: Math.cos(ang) * rad,
            y: Math.sin(ang) * rad,
            r: 0.045 * (1 - f * 0.8) + 0.006
          })
        }
      }
      d.push({ x: 0, y: 0, r: 0.1 })
      break
    }
    case 'julia': {
      // One long curl of circles, each a little smaller, like the 1996 Julia set pattern.
      d.push({ x: 0, y: 0, r: 0.16 })
      const total = Math.round(40 + count * 80)
      let ang = 0
      let rad = 0.26
      let r = 0.075
      for (let i = 0; i < total && r > 0.004; i++) {
        d.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r })
        ang += (r * 2.3) / rad
        rad += r * 0.32
        r *= 0.975
        if (rad > 1) break
      }
      break
    }
    case 'triskelion': {
      // Three arms of circles curling out from the middle, plus an outer ring.
      d.push({ x: 0, y: 0, r: 0.12 })
      d.push({ x: 0, y: 0, r: 0.98, ring: true })
      const per = Math.round(8 + count * 20)
      for (let a = 0; a < 3; a++) {
        for (let i = 1; i <= per; i++) {
          const f = i / per
          const ang = (a / 3) * TAU + f * Math.PI * 0.75
          const rad = 0.18 + f * 0.62
          d.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 0.025 + f * 0.06 })
        }
      }
      break
    }
    case 'seed': {
      // Overlapping circles: the seed (and flower) of life.
      const rr = 0.32
      d.push({ x: 0, y: 0, r: rr, ring: true })
      const rings = 1 + Math.round(count * 2)
      const seen = new Set<string>(['0,0'])
      let frontier: [number, number][] = [[0, 0]]
      for (let k = 0; k < rings; k++) {
        const next: [number, number][] = []
        for (const [cx, cy] of frontier) {
          for (let i = 0; i < 6; i++) {
            const x = cx + Math.cos((i / 6) * TAU) * rr
            const y = cy + Math.sin((i / 6) * TAU) * rr
            const key = `${Math.round(x * 1000)},${Math.round(y * 1000)}`
            if (seen.has(key)) continue
            seen.add(key)
            next.push([x, y])
            d.push({ x, y, r: rr, ring: true })
          }
        }
        frontier = next
      }
      const outer = Math.max(...d.map((c) => Math.hypot(c.x, c.y) + c.r))
      for (const c of d) {
        c.x /= outer
        c.y /= outer
        c.r /= outer
      }
      d.push({ x: 0, y: 0, r: 1, ring: true })
      break
    }
    case 'moons': {
      // A ring of moons going through their phases around a full moon.
      d.push({ x: 0, y: 0, r: 0.28 })
      d.push({ x: 0, y: 0, r: 0.62, ring: true })
      const moons = 6 + Math.round(count * 6)
      for (let i = 0; i < moons; i++) {
        const ang = (i / moons) * TAU - Math.PI / 2
        d.push({
          x: Math.cos(ang) * 0.82,
          y: Math.sin(ang) * 0.82,
          r: 0.11,
          cut: (i / moons) * 2 - 1
        })
      }
      break
    }
    default: {
      // Concentric rings with satellite circles sitting on them.
      d.push({ x: 0, y: 0, r: 0.16 })
      const rings = 3
      for (let k = 1; k <= rings; k++) {
        const rad = 0.2 + k * 0.24
        d.push({ x: 0, y: 0, r: rad, ring: true })
        const sats = 3 + k * Math.round(1 + count * 4)
        for (let i = 0; i < sats; i++) {
          const ang = (i / sats) * TAU + k * 0.4
          d.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, r: 0.035 + 0.015 * (rings - k) })
        }
      }
    }
  }
  return d
}

export function drawCrop(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const T = t * (n(layer, 'speed') || 1)
  const motion = s(layer, 'motion')
  const field = s(layer, 'style') === 'field'
  const rainbow = s(layer, 'colors') === 'rainbow'
  const color = s(layer, 'color')
  const color2 = s(layer, 'color2')
  const base = Math.min(w, h)
  const R = base * 0.5 * n(layer, 'size') * (1 + (n(layer, 'pulse') || 0) * 0.08 * env)
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  const discs = pattern(s(layer, 'crop'), n(layer, 'count'))
  // Draw: the circles appear one by one over about 6 s, hold, and start again.
  const shown =
    motion === 'draw' ? Math.floor(Math.min(1, (T / 6 + 1) % 1.4) * discs.length) : discs.length
  const spin = motion === 'spin' ? T * 0.15 : 0
  // A tilt toward the ground, as if seen from a low plane.
  const tilt = 1 - n(layer, 'tilt')
  const line = Math.max(0.8, (n(layer, 'thickness') || 0.3) * base * 0.006)

  ctx.save()
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
  ctx.translate(cx, cy)
  ctx.scale(1, tilt)
  ctx.rotate(spin)

  if (field) {
    // Golden wheat field: furrows of light lines, laid in a disc around the pattern.
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, 0, R * 1.25, 0, TAU)
    ctx.clip()
    ctx.fillStyle = color2
    ctx.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = line * 0.6
    ctx.beginPath()
    for (let y = -R * 1.3; y < R * 1.3; y += R * 0.035) {
      ctx.moveTo(-R * 1.3, y)
      ctx.lineTo(R * 1.3, y)
    }
    ctx.stroke()
    ctx.restore()
  }

  for (let i = 0; i < shown; i++) {
    const c = discs[i]
    const x = c.x * R
    const y = c.y * R
    const r = c.r * R
    const f = Math.min(1, Math.hypot(c.x, c.y))
    const col = rainbow
      ? `hsl(${(f * 300 + i * 2 + T * 30) % 360}, 95%, 62%)`
      : field
        ? color
        : f < 0.5
          ? color
          : mixColor(color, color2, (f - 0.5) * 2)
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    if (field) {
      // Flattened crop: the circle is pressed down, so it is lighter, with a swirl.
      if (c.ring) {
        ctx.strokeStyle = col
        ctx.lineWidth = Math.max(line * 1.6, R * 0.025)
        ctx.stroke()
      } else {
        ctx.fillStyle = col
        ctx.fill()
      }
      continue
    }
    ctx.strokeStyle = col
    ctx.lineWidth = line
    ctx.shadowColor = col
    ctx.shadowBlur = base * 0.015 * n(layer, 'glow')
    if (c.cut !== undefined) {
      // Moon phase: the lit part is the disc minus a shifted shadow disc.
      ctx.save()
      ctx.clip()
      ctx.fillStyle = col
      ctx.globalAlpha *= 0.85
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.arc(x + c.cut * r * 2, y, r, 0, TAU, true)
      ctx.fill('evenodd')
      ctx.restore()
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.stroke()
    } else if (c.ring || !Number(layer.props.filled)) {
      ctx.stroke()
    } else {
      ctx.fillStyle = col
      ctx.fill()
    }
  }
  ctx.restore()
}

function mixColor(a: string, b: string, f: number): string {
  const p = (hex: string): number[] => {
    const v = parseInt(hex.replace('#', ''), 16) || 0
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  }
  const A = p(a)
  const B = p(b)
  return `rgb(${A.map((c, i) => Math.round(c + (B[i] - c) * f)).join(',')})`
}

export function cropBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const r = Math.min(w, h) * 0.5 * n(layer, 'size') * 1.25
  return { x: n(layer, 'x') * w - r, y: n(layer, 'y') * h - r, w: r * 2, h: r * 2 }
}
