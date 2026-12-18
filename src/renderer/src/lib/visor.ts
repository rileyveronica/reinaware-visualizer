// Mirror visor: a cyberpunk goggle HUD overlay, drawn entirely with math. Two tinted,
// mirrored lenses (rounded superellipses with a notch for the nose), a dark shell and
// nose bridge around them, and inside the lenses thin rims, a reticle, a waveform,
// meters and lines of squiggles that read like text from far away. It's all seen
// through a worn VHS tape: color fringes, scanlines, a little jitter and a rolling
// tracking band. No shadow blur, so it stays light to draw every frame.
import { seeded } from './random'
import type { Layer } from './project.svelte'

const num = (l: Layer, k: string, d: number): number => {
  const v = Number(l.props[k])
  return Number.isFinite(v) ? v : d
}

/** '#rrggbb' (or '#rgb') with an alpha, as rgba(). */
function rgba(hex: string, a: number): string {
  let h = hex.replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  const v = parseInt(h.slice(0, 6), 16) || 0
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`
}

type Lens = { cx: number; cy: number; rx: number; ry: number; side: number }

/** The two lenses, side by side with a gap for the bridge of the nose. */
function lenses(w: number, h: number): Lens[] {
  const gap = w * 0.035
  const rx = Math.min(w * 0.22, h * 0.42)
  const ry = Math.min(h * 0.27, rx * 0.72)
  const cy = h * 0.46
  return [-1, 1].map((side) => ({ cx: w / 2 + side * (gap + rx), cy, rx, ry, side }))
}

/**
 * Adds one lens outline to the current path (no beginPath): a superellipse
 * |x|^4 + |y|^4 = 1, with the corner by the nose pulled up and the outer edge
 * lifted a little, like goggles that wrap around. `grow` pushes it out (or in).
 */
function lensPath(ctx: CanvasRenderingContext2D, l: Lens, grow: number): void {
  const steps = 72
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    const x = Math.sign(c) * Math.abs(c) ** 0.5
    let y = Math.sign(s) * Math.abs(s) ** 0.5
    const inner = Math.max(0, -l.side * x)
    const outer = Math.max(0, l.side * x)
    y -= 0.9 * inner ** 2.5 * Math.max(0, y) // the nose notch
    y -= 0.1 * outer // wraparound lift
    const px = l.cx + x * (l.rx + grow)
    const py = l.cy + y * (l.ry + grow)
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

/**
 * Rows of squiggles that look like text: each "word" is a sine wave whose height
 * swells and shrinks. Rows type in one after another, pause, then a new block types.
 */
function squiggles(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  rows: number,
  rowH: number,
  seed: number,
  t: number
): void {
  const cycle = 7
  const clock = t / cycle + seed * 0.37
  const round = Math.floor(clock)
  const typed = (clock - round) * (rows + 2)
  const a0 = ctx.globalAlpha
  for (let i = 0; i < rows; i++) {
    const reveal = Math.max(0, Math.min(1, typed - i))
    if (reveal <= 0) break
    const r = seeded(seed * 131 + i * 17 + round * 7919)
    const yy = y + i * rowH
    const limit = x + width * (0.45 + r() * 0.55) * reveal
    ctx.globalAlpha = a0 * (i === 0 ? 1 : 0.75)
    ctx.beginPath()
    let wx = x
    while (wx < limit) {
      const wl = rowH * (1.2 + r() * 3.5)
      const ph = r() * Math.PI * 2
      const f = 1.6 + r() * 1.4
      const end = Math.min(wx + wl, limit)
      const at = (px: number): number => {
        const k = (px - wx) / rowH
        return (
          yy +
          Math.sin(k * f * Math.PI + ph) * rowH * 0.28 * (0.55 + 0.45 * Math.sin(k * 1.3 + ph * 2))
        )
      }
      ctx.moveTo(wx, at(wx))
      for (let px = wx; px <= end; px += rowH * 0.12) ctx.lineTo(px, at(px))
      wx += wl + rowH * 0.7
    }
    ctx.stroke()
    // A blinking block cursor on the row that is typing.
    if (reveal < 1 && Math.floor(t * 4) % 2 === 0)
      ctx.fillRect(limit + rowH * 0.2, yy - rowH * 0.3, rowH * 0.35, rowH * 0.6)
  }
  ctx.globalAlpha = a0
}

/** The HUD inside one lens, in the current stroke and fill color. */
function hudLens(ctx: CanvasRenderingContext2D, l: Lens, t: number, env: number, s: number): void {
  ctx.save()
  ctx.beginPath()
  lensPath(ctx, l, 0)
  ctx.clip()
  const u = l.ry
  const a0 = ctx.globalAlpha
  ctx.lineWidth = Math.max(1, s * 0.0022)
  ctx.lineCap = 'round'

  // Dashed inner rim.
  ctx.globalAlpha = a0 * 0.45
  ctx.setLineDash([u * 0.05, u * 0.035])
  ctx.beginPath()
  lensPath(ctx, l, -u * 0.07)
  ctx.stroke()
  ctx.setLineDash([])

  // Heading ticks along the top, sliding sideways.
  const y0 = l.cy - l.ry * 0.62
  const step = u * 0.07
  const shift = t * u * 0.12 * l.side
  const base = Math.floor(shift / step)
  const off = shift - base * step
  ctx.globalAlpha = a0 * 0.7
  ctx.beginPath()
  for (let i = -24; i <= 24; i++) {
    const px = l.cx + i * step - off
    const tall = (((i + base) % 4) + 4) % 4 === 0 ? u * 0.06 : u * 0.03
    ctx.moveTo(px, y0)
    ctx.lineTo(px, y0 + tall)
  }
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(l.cx, y0 + u * 0.08)
  ctx.lineTo(l.cx - u * 0.025, y0 + u * 0.12)
  ctx.lineTo(l.cx + u * 0.025, y0 + u * 0.12)
  ctx.fill()
  ctx.globalAlpha = a0

  if (l.side < 0) {
    // Left lens: a target reticle that breathes on the beat, and a block of "text".
    const rcx = l.cx + l.rx * 0.18
    const rcy = l.cy + l.ry * 0.08
    const R = u * 0.36 * (1 + env * 0.06)
    ctx.beginPath()
    ctx.arc(rcx, rcy, R, 0, Math.PI * 2)
    for (let q = 0; q < 4; q++) {
      const a = t * 0.5 + (q * Math.PI) / 2
      ctx.moveTo(rcx + Math.cos(a) * R * 0.82, rcy + Math.sin(a) * R * 0.82)
      ctx.lineTo(rcx + Math.cos(a) * R * 1.12, rcy + Math.sin(a) * R * 1.12)
    }
    ctx.stroke()
    ctx.globalAlpha = a0 * 0.7
    for (let q = 0; q < 3; q++) {
      const a = -t * 0.9 + (q * Math.PI * 2) / 3
      ctx.beginPath()
      ctx.arc(rcx, rcy, R * 0.62, a, a + Math.PI / 2.2)
      ctx.stroke()
    }
    ctx.globalAlpha = a0
    const c = R * 0.12
    ctx.beginPath()
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]) {
      ctx.moveTo(rcx + dx * c, rcy + dy * c)
      ctx.lineTo(rcx + dx * c * 2.5, rcy + dy * c * 2.5)
    }
    // Lock brackets close in on the beat.
    const b = R * (1.35 - env * 0.15)
    const bl = R * 0.25
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1]
    ]) {
      ctx.moveTo(rcx + sx * b, rcy + sy * (b - bl))
      ctx.lineTo(rcx + sx * b, rcy + sy * b)
      ctx.lineTo(rcx + sx * (b - bl), rcy + sy * b)
    }
    ctx.stroke()
    squiggles(ctx, l.cx - l.rx * 0.82, l.cy - l.ry * 0.38, l.rx * 0.48, 7, u * 0.095, 11, t)
  } else {
    // Right lens: a waveform, a block of "text", a ring gauge and meters.
    const wx0 = l.cx - l.rx * 0.7
    const wx1 = l.cx + l.rx * 0.55
    const wy = l.cy - l.ry * 0.3
    const amp = u * 0.07 * (0.5 + env)
    ctx.globalAlpha = a0 * 0.3
    ctx.beginPath()
    ctx.moveTo(wx0, wy)
    ctx.lineTo(wx1, wy)
    ctx.stroke()
    ctx.globalAlpha = a0
    ctx.beginPath()
    for (let k = 0; k <= 80; k++) {
      const px = wx0 + ((wx1 - wx0) * k) / 80
      const v =
        Math.sin(k * 0.35 + t * 3) * 0.6 +
        Math.sin(k * 0.9 - t * 5) * 0.3 +
        Math.sin(k * 2.1 + t * 7) * 0.15
      if (k === 0) ctx.moveTo(px, wy + v * amp)
      else ctx.lineTo(px, wy + v * amp)
    }
    ctx.stroke()
    squiggles(ctx, l.cx - l.rx * 0.72, l.cy - l.ry * 0.1, l.rx * 0.6, 4, u * 0.095, 29, t)

    // Ring gauge: 24 segments, some lit, the count drifting.
    const gx = l.cx - l.rx * 0.5
    const gy = l.cy + l.ry * 0.45
    const gr = u * 0.14
    const lit = 8 + Math.floor(16 * (0.5 + 0.5 * Math.sin(t * 0.7)))
    for (let i = 0; i < 24; i++) {
      const a = -Math.PI / 2 + (i / 24) * Math.PI * 2
      ctx.globalAlpha = a0 * (i < lit ? 0.9 : 0.2)
      ctx.beginPath()
      ctx.arc(gx, gy, gr, a, a + ((Math.PI * 2) / 24) * 0.7)
      ctx.stroke()
    }

    // Meters jumping with the beat.
    const bw = u * 0.045
    const mx = l.cx + l.rx * 0.1
    const yb = l.cy + l.ry * 0.55
    for (let i = 0; i < 9; i++) {
      const hgt =
        u *
        0.28 *
        (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + t * (2 + i * 0.3)))) *
        (0.6 + 0.4 * env)
      ctx.globalAlpha = a0 * 0.7
      ctx.fillRect(mx + i * bw * 1.6, yb - hgt, bw, hgt)
    }
    ctx.globalAlpha = a0
  }
  ctx.restore()
}

let scanTile: HTMLCanvasElement | null = null

export function drawVisor(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  env: number
): void {
  const s = Math.min(w, h)
  const color = String(layer.props.color || '#3ff0ff')
  const tint = String(layer.props.tint || '#ff2fa6')
  const shade = num(layer, 'shade', 0.88)
  const vhs = num(layer, 'vhs', 0.6)
  const opacity = num(layer, 'opacity', 1)
  const L = lenses(w, h)
  const r = seeded(Math.floor(t * 30) * 7919 + 3)

  ctx.save()
  ctx.globalAlpha = opacity

  // The shell: everything outside the lenses is dark, the bridge of the nose too.
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  for (const l of L) lensPath(ctx, l, 0)
  ctx.fillStyle = `rgba(5,4,12,${shade})`
  ctx.fill('evenodd')

  // Frame rims, and the bar across the bridge of the nose.
  for (const l of L) {
    ctx.beginPath()
    lensPath(ctx, l, s * 0.012)
    ctx.lineWidth = s * 0.018
    ctx.strokeStyle = '#1a1726'
    ctx.stroke()
    ctx.beginPath()
    lensPath(ctx, l, s * 0.02)
    ctx.lineWidth = Math.max(1, s * 0.0025)
    ctx.strokeStyle = 'rgba(255,255,255,.16)'
    ctx.stroke()
  }
  const gap = w * 0.035
  const by = L[0].cy - L[0].ry * 0.6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(w / 2 - gap * 1.6, by)
  ctx.quadraticCurveTo(w / 2, by - L[0].ry * 0.12, w / 2 + gap * 1.6, by)
  ctx.lineWidth = s * 0.035
  ctx.strokeStyle = '#14121c'
  ctx.stroke()
  ctx.lineWidth = Math.max(1, s * 0.003)
  ctx.strokeStyle = 'rgba(255,255,255,.2)'
  ctx.stroke()

  // Lenses: a mirrored tint, darker at the edges, with a light streak gliding across.
  for (const l of L) {
    ctx.save()
    ctx.beginPath()
    lensPath(ctx, l, 0)
    ctx.clip()
    const g = ctx.createLinearGradient(l.cx, l.cy - l.ry, l.cx, l.cy + l.ry)
    g.addColorStop(0, rgba(tint, 0.32))
    g.addColorStop(0.55, rgba(tint, 0.1))
    g.addColorStop(1, rgba(color, 0.12))
    ctx.fillStyle = g
    ctx.fillRect(l.cx - l.rx * 1.1, l.cy - l.ry * 1.3, l.rx * 2.2, l.ry * 2.6)
    const e = ctx.createRadialGradient(l.cx, l.cy, l.ry * 0.5, l.cx, l.cy, l.rx * 1.15)
    e.addColorStop(0, 'rgba(0,0,0,0)')
    e.addColorStop(1, 'rgba(0,0,0,.45)')
    ctx.fillStyle = e
    ctx.fillRect(l.cx - l.rx * 1.1, l.cy - l.ry * 1.3, l.rx * 2.2, l.ry * 2.6)
    const p = ((t * 0.04 + (l.side > 0 ? 0.08 : 0)) % 1.6) - 0.3
    if (p > 0.06 && p < 0.94) {
      const st = ctx.createLinearGradient(l.cx - l.rx, l.cy - l.ry, l.cx + l.rx, l.cy + l.ry)
      st.addColorStop(p - 0.06, 'rgba(255,255,255,0)')
      st.addColorStop(p, 'rgba(255,255,255,.14)')
      st.addColorStop(p + 0.06, 'rgba(255,255,255,0)')
      ctx.fillStyle = st
      ctx.fillRect(l.cx - l.rx * 1.1, l.cy - l.ry * 1.3, l.rx * 2.2, l.ry * 2.6)
    }
    ctx.restore()
  }

  // The HUD, drawn three times for VHS color fringes: red left, cyan right, then true.
  const jitter = r() < 0.1 * vhs ? (r() - 0.5) * s * 0.012 : 0
  const dx = vhs * s * 0.0035
  const passes: [number, string, number][] =
    vhs > 0
      ? [
          [-dx, '#ff2a4a', 0.55],
          [dx, '#22d8ff', 0.55],
          [0, color, 1]
        ]
      : [[0, color, 1]]
  ctx.globalCompositeOperation = 'lighter'
  for (const [ox, c, a] of passes) {
    ctx.save()
    ctx.translate(ox + jitter, 0)
    ctx.globalAlpha = opacity * a
    ctx.strokeStyle = c
    ctx.fillStyle = c
    for (const l of L) hudLens(ctx, l, t, env, s)
    ctx.restore()
  }
  ctx.globalCompositeOperation = 'source-over'

  if (vhs > 0) {
    // Scanlines.
    if (!scanTile) {
      scanTile = document.createElement('canvas')
      scanTile.width = 1
      scanTile.height = 3
      const sc = scanTile.getContext('2d')!
      sc.fillStyle = '#000'
      sc.fillRect(0, 0, 1, 1)
    }
    const pat = ctx.createPattern(scanTile, 'repeat')!
    pat.setTransform(new DOMMatrix().scale(1, Math.max(2, s / 300) / 3))
    ctx.globalAlpha = opacity * vhs * 0.45
    ctx.fillStyle = pat
    ctx.fillRect(0, 0, w, h)

    // The tracking band rolling down, full of static.
    const ty = (((t * 0.09) % 1.25) - 0.12) * h
    const th = h * 0.035
    ctx.fillStyle = '#fff'
    ctx.globalAlpha = opacity * vhs * 0.1
    ctx.fillRect(0, ty, w, th)
    ctx.globalAlpha = opacity * vhs * 0.55
    for (let i = 0; i < 40; i++)
      ctx.fillRect(r() * w, ty + r() * th, s * (0.01 + r() * 0.06), Math.max(1, s * 0.0015))
    if (r() < 0.06 * vhs) {
      ctx.globalAlpha = opacity * 0.25
      ctx.fillRect(0, r() * h, w, Math.max(1, s * 0.002))
    }

    // The tape player's on-screen text.
    const fs = s * 0.045
    ctx.globalAlpha = opacity * 0.85
    ctx.fillStyle = '#f2f2f2'
    ctx.font = `${fs}px "VT323", ui-monospace, monospace`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText('PLAY ▶', s * 0.06, s * 0.08)
    const sec = Math.floor(t)
    const clock = `${Math.floor(sec / 3600)}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
    ctx.textAlign = 'right'
    ctx.fillText(`SP  ${clock}`, w - s * 0.06, h - s * 0.08)
  }
  ctx.restore()
}
