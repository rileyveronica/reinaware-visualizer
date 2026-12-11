// "Math shapes": Desmos-style curves (ellipse flowers, roses, spirographs, Lissajous,
// star polygons, heart curves) drawn as neon lines, repeated around a center and animated.
import type { Layer } from './project.svelte'

type Pt = [number, number]

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a
}

const n = (l: Layer, k: string): number => Number(l.props[k])

/**
 * Points of one copy of the curve, roughly inside the unit circle.
 * `shape` (0..1) changes the curve's character; `k` is the petal / lobe count.
 */
export function curve(type: string, k: number, shape: number, phase: number): Pt[] {
  const pts: Pt[] = []
  const add = (x: number, y: number): number => pts.push([x, y])
  switch (type) {
    case 'flower': {
      // One petal: an ellipse with one end at the center (like the Desmos drawing).
      const b = 0.06 + shape * 0.34
      for (let i = 0; i <= 160; i++) {
        const s = (i / 160) * Math.PI * 2
        add(0.5 + 0.5 * Math.cos(s), b * Math.sin(s))
      }
      break
    }
    case 'rose': {
      // r = cos(kθ), with an inner wobble controlled by `shape`.
      const steps = 900
      for (let i = 0; i <= steps; i++) {
        const th = (i / steps) * Math.PI * 2
        const r = Math.cos(k * th) * (1 - shape * 0.4) + shape * 0.4 * Math.cos(3 * k * th + phase)
        add(r * Math.cos(th), r * Math.sin(th))
      }
      break
    }
    case 'spiro': {
      // Hypotrochoid: a circle rolling inside another, with a pen at distance d.
      const p = k + 2
      const q = Math.max(1, Math.min(p - 1, 1 + Math.round(shape * (p - 2))))
      const r = q / p
      const d = r * (0.6 + 0.6 * shape)
      const turns = q / gcd(p, q)
      const steps = Math.ceil(400 * turns)
      const max = 1 - r + d
      for (let i = 0; i <= steps; i++) {
        const s = (i / steps) * Math.PI * 2 * turns
        const x = (1 - r) * Math.cos(s) + d * Math.cos(((1 - r) / r) * s + phase)
        const y = (1 - r) * Math.sin(s) - d * Math.sin(((1 - r) / r) * s + phase)
        add(x / max, y / max)
      }
      break
    }
    case 'lissajous': {
      const a = k
      const b = k + 1
      const delta = shape * Math.PI + phase
      for (let i = 0; i <= 1200; i++) {
        const s = (i / 1200) * Math.PI * 2
        add(Math.sin(a * s + delta), Math.sin(b * s))
      }
      break
    }
    case 'star': {
      // Star polygon {p/m}: connect every m-th point of p.
      const p = k + 4
      const m = Math.max(2, Math.min(Math.floor((p - 1) / 2), 2 + Math.round(shape * 3)))
      const loops = gcd(p, m)
      for (let start = 0; start < loops; start++) {
        for (let i = 0; i <= p / loops; i++) {
          const a = -Math.PI / 2 + ((start + i * m) * Math.PI * 2) / p + phase * 0.2
          add(Math.cos(a), Math.sin(a))
        }
        if (start < loops - 1) pts.push([NaN, NaN]) // pen up
      }
      break
    }
    case 'heart': {
      // Classic heart curve, sized to the unit circle.
      for (let i = 0; i <= 300; i++) {
        const s = (i / 300) * Math.PI * 2
        const x = 16 * Math.sin(s) ** 3
        const y = 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s)
        add(x / 17, -y / 17)
      }
      break
    }
  }
  return pts
}

/** Draw a math shape layer. `env` is the beat envelope (0..1). */
export function drawMathShape(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const base = Math.min(w, h)
  const T = t * n(layer, 'speed')
  const motion = String(layer.props.motion)
  const copies = Math.max(1, Math.round(n(layer, 'copies')))
  const k = Math.max(1, Math.round(n(layer, 'petals')))
  let shape = n(layer, 'shape')
  let phase = 0
  if (motion === 'morph') {
    shape = 0.5 + 0.5 * Math.sin(T * 0.5) * Math.max(0.3, shape)
    phase = T * 0.6
  }
  const pulse = 1 + n(layer, 'pulse') * 0.3 * env
  const radius = (n(layer, 'size') * base) / 2
  const spin = motion === 'spin' ? T * 0.6 : motion === 'morph' ? T * 0.15 : 0
  const type = String(layer.props.curve)
  // A flower petal starts at the center, so spread copies around a full turn.
  // Other curves are symmetric, so copies only need to fill part of a turn.
  const spread =
    type === 'flower' || type === 'heart' ? Math.PI * 2 : (Math.PI * 2) / (type === 'rose' ? k : 1)
  const pts = curve(type, k, shape, phase)
  const glow = n(layer, 'glow')
  const width = Math.max(1, n(layer, 'thickness') * base * 0.012)

  ctx.translate(n(layer, 'x') * w, n(layer, 'y') * h)
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = String(layer.props.blend || 'screen') as GlobalCompositeOperation
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const lay = String(layer.props.layout || 'ring')
  const opacity = n(layer, 'opacity')

  for (let i = 0; i < copies; i++) {
    let scale = radius * pulse
    let angle = spin + (i * spread) / copies
    let offset = 0 // distance pushed out from the center, after rotating
    ctx.globalAlpha = opacity
    if (lay === 'nested') {
      // Copies inside each other, smallest in the middle.
      scale *= (i + 1) / copies
      angle = spin * (i % 2 === 0 ? 1 : -1)
    } else if (lay === 'tunnel') {
      // Copies grow out from the center forever, like flying through them.
      const f = (i / copies + T * 0.12) % 1
      scale *= 1.5 * f ** 1.6
      angle = spin
      ctx.globalAlpha = opacity * Math.min(1, f * 5) * Math.min(1, (1 - f) * 6)
    } else if (lay === 'spiral') {
      const f = (i + 1) / copies
      angle = spin + i * 0.62
      offset = radius * pulse * (0.12 + 0.88 * f)
      scale *= 0.2 * (0.35 + 0.65 * f)
    } else if (type === 'heart' && copies > 1) {
      scale *= 0.45
      offset = radius * pulse * 0.55
    }
    if (motion === 'bloom') scale *= 0.55 + 0.45 * Math.sin(T * 1.2 - (i / copies) * Math.PI * 2)

    // Draw-on: each copy traces itself in, one after another, then the cycle repeats.
    let visible = pts.length
    if (motion === 'draw') {
      const cycle = (T * 0.25) % 1.5
      const local = Math.min(1, Math.max(0, cycle * copies * 0.8 - i * 0.8 + 0.3))
      visible = Math.floor(pts.length * local)
      if (visible < 2) continue
    }

    const color = colorFor(layer, i, copies, T)
    ctx.save()
    ctx.rotate(angle)
    if (offset) ctx.translate(0, -offset)
    ctx.beginPath()
    let penDown = false
    for (let j = 0; j < visible; j++) {
      const [x, y] = pts[j]
      if (Number.isNaN(x)) {
        penDown = false
        continue
      }
      if (!penDown) ctx.moveTo(x * scale, y * scale)
      else ctx.lineTo(x * scale, y * scale)
      penDown = true
    }
    // Neon: a soft colored glow, then a bright thin core.
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.shadowColor = color
    ctx.shadowBlur = base * 0.03 * glow * (1 + env * n(layer, 'pulse'))
    ctx.stroke()
    if (glow > 0.15) {
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'
      ctx.lineWidth = width * 0.35
      ctx.stroke()
    }
    ctx.restore()
  }
}

function colorFor(layer: Layer, i: number, copies: number, T: number): string {
  const mode = String(layer.props.colors)
  if (mode === 'rainbow') {
    const hue = (i / copies) * 360 + T * 30
    return `hsl(${hue % 360}, 100%, 62%)`
  }
  if (mode === 'two') return i % 2 === 0 ? String(layer.props.color) : String(layer.props.color2)
  return String(layer.props.color)
}
