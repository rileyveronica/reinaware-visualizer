// Laser show: looking at a stage in the dark, with fans of laser beams shooting out over
// the audience. A small 3D scene: the lasers hang high above the stage (or stand on it),
// the camera is in the crowd, and each beam is a straight line out of its laser, so beams
// aimed at the crowd spread past the edges of the frame like real ones. The fans swing
// gently between two angles from vertical (straight down from above, straight up from the
// stage) and a little side to side: no flashing, no pulsing on the beat.
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

type RGB = [number, number, number]

let lastHex = ''
let lastRGB: RGB = [0, 255, 102]
function hexRGB(hex: string): RGB {
  if (hex === lastHex) return lastRGB
  const probe = document.createElement('canvas').getContext('2d')!
  probe.fillStyle = hex
  const c = String(probe.fillStyle) // normalized to #rrggbb
  lastHex = hex
  lastRGB = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as RGB
  return lastRGB
}

/**
 * Where a beam from (x0, y0) toward (x1, y1) leaves the frame (with a small margin for
 * the glow), or null if it never crosses it.
 */
function clipEnd(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w: number,
  h: number
): [number, number] | null {
  const m = 20
  const dx = x1 - x0
  const dy = y1 - y0
  let lo = 0
  let hi = 1
  const edges: [number, number][] = [
    [-dx, x0 + m],
    [dx, w + m - x0],
    [-dy, y0 + m],
    [dy, h + m - y0]
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null
    } else {
      const r = q / p
      if (p < 0) lo = Math.max(lo, r)
      else hi = Math.min(hi, r)
    }
  }
  if (lo > hi) return null
  return [x0 + dx * hi, y0 + dy * hi]
}

function hueRGB(hue: number): RGB {
  const f = (k: number): number => {
    const a = (k + hue / 30) % 12
    return Math.round(255 * (0.55 - 0.45 * Math.max(-1, Math.min(a - 3, 9 - a, 1))))
  }
  return [f(0), f(8), f(4)]
}

const rgba = (c: RGB, a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`

export function drawLasers(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const base = n(layer, 'opacity')
  // The black of the room (turn it down to put the lasers over a picture).
  const dark = layer.props.dark === undefined ? 1 : n(layer, 'dark')
  if (dark > 0) {
    ctx.globalAlpha = base * dark
    ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
  }

  // Slow, smooth motion in seconds (not beats): one sweep up and down about every six
  // seconds, and side to side about every nine. Speed changes both.
  const speed = n(layer, 'speed') || 1
  const phase = (t * speed * Math.PI * 2) / 6
  const sidePhase = (t * speed * Math.PI * 2) / 9
  const side = layer.props.side === undefined ? 0.3 : n(layer, 'side')
  const mode = s(layer, 'mode')
  const glow = 1

  // The scene: the stage is 10 units away; the camera sits at height 0.
  const f = w * 0.63
  const D = 10
  const count = Math.max(1, Math.round(n(layer, 'lasers') || 12))
  const beams = Math.max(1, Math.round(n(layer, 'beams') || 7))
  const spread = (n(layer, 'spread') || 0.6) * 1.2 // half the fan's width, in radians
  const stageY = layer.props.stageY === undefined ? 0.1 : n(layer, 'stageY')
  // The swing, in degrees from straight down (or straight up for lasers down on the
  // stage): each fan tilts from the lower angle out toward the crowd to the higher, and back.
  const deg = (k: string, d: number): number =>
    ((layer.props[k] === undefined ? d : n(layer, k)) * Math.PI) / 180
  const angA = deg('tiltFrom', 0)
  const angB = deg('tiltTo', 30)
  // Lasers hung in the top half shoot down; lasers in the bottom half shoot up.
  const vert = stageY < 0.5 ? -1 : 1
  // Slid all the way up or down, the lasers stop 15px from the edge (on a 1080 frame;
  // scaled with the frame, so the preview and every export size match).
  const edge = (15 * Math.min(w, h)) / 1080
  const rowY = Math.max(edge, Math.min(h - edge, stageY * h))
  const Y0 = ((h / 2 - rowY) * D) / f
  const colors = s(layer, 'colors') || 'rainbow'
  const one = hexRGB(s(layer, 'color') || '#00ff66')
  // Beam thickness: 1× is a fine line; up to 4× for bold beams.
  const thin = Math.max(1, w / 900) * (n(layer, 'thickness') || 1)
  // Glow: a soft wide pass under each laser's beams (one extra stroke per laser).
  const glowAmount = n(layer, 'glow') || 0
  const project3 = (x: number, y: number, z: number): [number, number] => [
    w / 2 + (f * x) / z,
    h / 2 - (f * y) / z
  ]

  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : i / (count - 1) - 0.5 // -0.5 … 0.5 across the stage
    const ex = u * 7 // a row of lasers, close together
    // Where the fan is in its swing: -1 at the "from" angle, 1 at the "to" angle.
    let tilt = Math.sin(phase)
    let yaw = Math.sin(sidePhase) * side * 0.6
    if (mode === 'cross') {
      // Lasers next to each other swing opposite ways.
      tilt = i % 2 ? Math.sin(phase) : -Math.sin(phase)
      yaw = (i % 2 ? 1 : -1) * Math.sin(sidePhase) * side * 0.6
    } else if (mode === 'wave') {
      // The sweep rolls across the row, one laser a moment after the next.
      tilt = Math.sin(phase - u * Math.PI * 1.5)
      yaw = Math.sin(sidePhase - u * Math.PI) * side * 0.6
    }
    // tilt runs -1 … 1; map it onto the swing between the two angles.
    const lean = angA + (angB - angA) * (tilt + 1) * 0.5
    const cosL = Math.cos(lean)
    const sinL = Math.sin(lean)
    const color: RGB =
      colors === 'one'
        ? one
        : colors === 'rgb'
          ? (
              [
                [255, 30, 40],
                [40, 255, 90],
                [40, 90, 255]
              ] as RGB[]
            )[i % 3]
          : hueRGB((i / count) * 360 + t * 12)
    const [sx, sy] = project3(ex, Y0, D)
    // All of a laser's beams go in one path, drawn in one stroke per laser. One round fade, centered on the laser, dims every
    // beam the farther it gets from it.
    ctx.beginPath()
    for (let j = 0; j < beams; j++) {
      const a = yaw + (beams === 1 ? 0 : (j / (beams - 1) - 0.5) * 2 * spread)
      // The fan is a flat curtain of beams. Pointing straight down (or up) it hangs
      // across the stage; leaning tips it out toward the crowd.
      const dx = Math.sin(a)
      const dy = vert * Math.cos(a) * cosL
      const dz = -Math.cos(a) * sinL
      // Long enough to leave the frame, but never past the camera.
      let len = 40
      if (dz < 0) len = Math.min(len, (D - 0.4) / -dz)
      const [tx, ty] = project3(ex + dx * len, Y0 + dy * len, D + dz * len)
      // Cut at the frame's edge: a beam aimed at the camera ends far off screen, and a
      // line that long is slow to draw for nothing.
      const end = clipEnd(sx, sy, tx, ty, w, h)
      if (!end) continue
      ctx.moveTo(sx, sy)
      ctx.lineTo(end[0], end[1])
    }
    const reach = Math.hypot(w, h)
    const fade = ctx.createRadialGradient(sx, sy, 0, sx, sy, reach)
    fade.addColorStop(0, rgba(color, glow))
    fade.addColorStop(1, rgba(color, glow * 0.12))
    ctx.strokeStyle = fade
    if (glowAmount > 0) {
      ctx.globalAlpha = base * glowAmount * 0.25
      ctx.lineWidth = thin * 6
      ctx.stroke()
    }
    ctx.globalAlpha = base
    ctx.lineWidth = thin
    ctx.stroke()
    // The laser itself: a bright spot on the stage.
    const r = w * 0.018
    const spot = ctx.createRadialGradient(sx, sy, 0, sx, sy, r)
    spot.addColorStop(0, rgba([255, 255, 255], glow))
    spot.addColorStop(0.25, rgba(color, glow * 0.8))
    spot.addColorStop(1, rgba(color, 0))
    ctx.globalAlpha = base
    ctx.fillStyle = spot
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2)
  }
  ctx.globalAlpha = 1
}
