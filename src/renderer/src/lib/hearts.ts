// Heart particles: floating, raining, bursting on the beat, or orbiting.
// Every heart's position is computed from the time alone (no stored state),
// so scrubbing and video export give exactly the same picture as playback.
import { project, type Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])

/** Repeatable pseudo-random number in 0..1 for a heart index and a channel. */
function rand(i: number, channel: number): number {
  const x = Math.sin(i * 127.1 + channel * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** A heart shape centered on 0,0, about `r` wide on each side. */
export function heartPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath()
  ctx.moveTo(0, r * 0.95)
  ctx.bezierCurveTo(-r * 1.25, r * 0.1, -r * 1.05, -r * 1.0, 0, -r * 0.45)
  ctx.bezierCurveTo(r * 1.05, -r * 1.0, r * 1.25, r * 0.1, 0, r * 0.95)
  ctx.closePath()
}

function colorFor(layer: Layer, i: number, t: number): string {
  const mode = String(layer.props.colors)
  if (mode === 'rainbow') return `hsl(${(rand(i, 9) * 360 + t * 40) % 360}, 100%, 64%)`
  if (mode === 'two')
    return rand(i, 8) < 0.5 ? String(layer.props.color) : String(layer.props.color2)
  if (mode === 'pinks') {
    const pinks = ['#ff2fa6', '#ff6ec7', '#ff9bd2', '#e0218a', '#ffc2e2', '#c71585']
    return pinks[Math.floor(rand(i, 8) * pinks.length)]
  }
  return String(layer.props.color)
}

interface Heart {
  x: number
  y: number
  size: number
  rotation: number
  alpha: number
  index: number
}

function layout(layer: Layer, w: number, h: number, t: number): Heart[] {
  const mode = String(layer.props.mode)
  const count = Math.max(1, Math.round(n(layer, 'count')))
  const speed = n(layer, 'speed')
  const base = Math.min(w, h)
  const size = n(layer, 'size') * base * 0.08
  const vary = n(layer, 'vary')
  const cx = n(layer, 'x') * w
  const cy = n(layer, 'y') * h
  const out: Heart[] = []
  const sizeOf = (i: number): number => size * (1 - vary * 0.7 * rand(i, 1))

  if (mode === 'float' || mode === 'rain') {
    for (let i = 0; i < count; i++) {
      const s = sizeOf(i)
      const rate = (0.06 + 0.06 * rand(i, 2)) * speed
      const prog = (rand(i, 3) + t * rate) % 1
      const sway = Math.sin(t * (0.8 + rand(i, 4)) + i) * base * 0.03
      const x = rand(i, 5) * w + sway
      const y = mode === 'float' ? h + s * 2 - prog * (h + s * 4) : -s * 2 + prog * (h + s * 4)
      const rotation =
        mode === 'rain'
          ? Math.sin(t * 2 + i) * 0.6 + t * (rand(i, 6) - 0.5)
          : Math.sin(t + i) * 0.25
      // Floating hearts fade out near the top, like balloons drifting away.
      const alpha = mode === 'float' ? Math.min(1, (1 - prog) * 4) : 1
      out.push({ x, y, size: s, rotation, alpha, index: i })
    }
  } else if (mode === 'burst') {
    // Each beat throws out a fresh ring of hearts from the center.
    const beat = 60 / project.bpm
    const since = t - project.firstBeat
    if (since >= 0) {
      const current = Math.floor(since / beat)
      for (let b = Math.max(0, current - 3); b <= current; b++) {
        const age = since - b * beat
        const life = beat * 3
        if (age > life) continue
        const k = age / life
        for (let i = 0; i < count; i++) {
          const id = b * 997 + i
          const angle = (i / count) * Math.PI * 2 + rand(id, 2) * 0.6
          const dist = base * (0.08 + 0.5 * speed * (1 - (1 - k) ** 2)) * (0.6 + 0.4 * rand(id, 3))
          out.push({
            x: cx + Math.cos(angle) * dist,
            y: cy + Math.sin(angle) * dist + k * k * base * 0.1,
            size: sizeOf(id) * (1 - k * 0.5),
            rotation: (rand(id, 4) - 0.5) * 1.2 + k * (rand(id, 5) - 0.5) * 3,
            alpha: 1 - k,
            index: id
          })
        }
      }
    }
  } else {
    // Orbit: rings of hearts circling the center, inner rings faster.
    for (let i = 0; i < count; i++) {
      const ring = i % 3
      const r = base * (0.16 + ring * 0.11) * (n(layer, 'spread') || 1)
      const dir = ring % 2 === 0 ? 1 : -1
      const angle = (i / count) * Math.PI * 2 * 3 + dir * t * speed * (0.6 - ring * 0.12)
      out.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r * 0.9,
        size: sizeOf(i),
        rotation: 0,
        alpha: 1,
        index: i
      })
    }
  }
  return out
}

export function drawHearts(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const base = Math.min(w, h)
  const style = String(layer.props.style)
  const glow = n(layer, 'glow')
  const pulse = 1 + n(layer, 'pulse') * 0.35 * env
  ctx.globalAlpha = n(layer, 'opacity')
  ctx.globalCompositeOperation = String(layer.props.blend || 'screen') as GlobalCompositeOperation
  ctx.lineJoin = 'round'
  for (const heart of layout(layer, w, h, t)) {
    if (heart.alpha <= 0.01) continue
    const color = colorFor(layer, heart.index, t)
    ctx.save()
    ctx.translate(heart.x, heart.y)
    ctx.rotate(heart.rotation)
    ctx.globalAlpha = n(layer, 'opacity') * heart.alpha
    heartPath(ctx, heart.size * pulse)
    ctx.shadowColor = color
    ctx.shadowBlur = base * 0.025 * glow
    if (style === 'neon') {
      ctx.strokeStyle = color
      ctx.lineWidth = Math.max(1.5, heart.size * 0.14)
      ctx.stroke()
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'
      ctx.lineWidth = Math.max(0.75, heart.size * 0.05)
      ctx.stroke()
    } else {
      ctx.fillStyle = color
      ctx.fill()
      if (style === 'glossy') {
        // A small white shine at the upper left, like a candy heart.
        ctx.shadowBlur = 0
        ctx.fillStyle = 'rgba(255,255,255,0.55)'
        ctx.beginPath()
        ctx.ellipse(
          -heart.size * 0.4,
          -heart.size * 0.35,
          heart.size * 0.18,
          heart.size * 0.1,
          -0.6,
          0,
          Math.PI * 2
        )
        ctx.fill()
      }
    }
    ctx.restore()
  }
}
