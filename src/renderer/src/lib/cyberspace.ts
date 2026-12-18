// Cyberspace: a neon wireframe city of data, flown through. An homage to cyberpunk
// stories, drawn with math: towers stand on a grid that runs to a glowing horizon, each
// one placed and sized by seeded random numbers from its spot on the grid, so the city
// goes on forever and is the same every time you play it.
import { seeded } from './random'
import type { Layer } from './project.svelte'

const n = (l: Layer, k: string): number => Number(l.props[k])
const s = (l: Layer, k: string): string => String(l.props[k] ?? '')

/** Grid spacing between tower spots, in world units. */
const CELL = 1.6
/** How far ahead it draws (in cells), and how many spots to each side. */
const ROWS = 34
const COLS = 7

interface Tower {
  /** Where its bottom is: 0 for towers on the ground, higher for floating blocks. */
  y0: number
  x0: number
  x1: number
  z0: number
  z1: number
  h: number
  hue: number
  beam: boolean
}

/** The tower at grid spot (col, row), or null if that spot is empty. Same every time. */
function towerAt(col: number, row: number, density: number, tall: number): Tower | null {
  // A road runs down the middle.
  if (col === 0) return null
  const r = seeded(col * 9973 + row * 7919 + 17)
  if (r() > density) return null
  const half = CELL * (0.22 + r() * 0.16)
  const cx = col * CELL + (r() - 0.5) * CELL * 0.2
  const cz = row * CELL
  // Mostly low blocks, a few skyscrapers, taller away from the road.
  const h = (0.35 + r() ** 3 * 5 * (0.6 + Math.min(Math.abs(col), 4) * 0.15)) * tall
  return {
    y0: 0,
    x0: cx - half,
    x1: cx + half,
    z0: cz - half,
    z1: cz + half,
    h,
    hue: r(),
    beam: r() < 0.08
  }
}

/** A patch of neon net floating flat over the city, fading out at its edges. */
interface Lattice {
  x0: number
  x1: number
  z0: number
  z1: number
  y: number
  /** Lines per world unit: how fine the net is. */
  step: number
  hue: number
}

/** Rows of grid between one floating lattice spot and the next. */
const LATTICE_ROWS = 4
/** Rows of grid between one floating block spot and the next. */
const BLOCK_ROWS = 2

/**
 * The lattices at spot `slot` (none, one or two). Each covers a few squares at its own
 * height between the ground and the rooftops; spots take turns leaning left and right,
 * so one fades out and the next shows up further on, on the other side.
 */
function latticesAt(slot: number, tall: number): Lattice[] {
  const r = seeded(slot * 6113 + 29)
  const out: Lattice[] = []
  const lean = slot % 2 === 0 ? -1 : 1
  for (let j = 0; j < 2; j++) {
    if (r() > (j === 0 ? 0.85 : 0.35)) continue
    const nx = 2 + Math.floor(r() * 3)
    const nz = 2 + Math.floor(r() * 3)
    // Mostly off to one side, sometimes right over the road.
    const side = r() < 0.2 ? 0 : (j === 0 ? lean : -lean) * (1 + r() * 3)
    const cx = side * CELL
    const cz = (slot * LATTICE_ROWS + r() * LATTICE_ROWS) * CELL
    out.push({
      x0: cx - (nx * CELL) / 2,
      x1: cx + (nx * CELL) / 2,
      z0: cz - (nz * CELL) / 2,
      z1: cz + (nz * CELL) / 2,
      y: (0.9 + r() * 2.6) * tall,
      step: r() < 0.5 ? 3 : 4,
      hue: r()
    })
  }
  return out
}

/**
 * A block floating near the camera's height at spot (col, row), or null. Some float above
 * the camera and some below; none sit in the camera's path, so it flies between them.
 */
function blockAt(col: number, row: number, camH: number, tall: number): Tower | null {
  const r = seeded(col * 4241 + row * 3571 + 101)
  if (r() > 0.1) return null
  const half = CELL * (0.08 + r() * 0.14)
  const cx = col * CELL * 0.8 + (r() - 0.5) * CELL * 0.5
  const tallness = (0.2 + r() * 0.6) * Math.min(1.5, tall)
  const mid = camH + (r() - 0.5) * 5
  // Keep clear of the path down the middle at the camera's height.
  if (Math.abs(cx) - half < 1.4 && Math.abs(mid - camH) < tallness / 2 + 0.9) return null
  const cz = row * CELL + (r() - 0.5) * CELL
  return {
    y0: mid - tallness / 2,
    x0: cx - half,
    x1: cx + half,
    z0: cz - half,
    z1: cz + half,
    h: mid + tallness / 2,
    hue: r(),
    beam: false
  }
}

export function drawCyberspace(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number,
  /** For the beam sparks: a slow clock that ticks every other beat. */
  slow: { tick: number; age: number } | null = null
): void {
  const T = t * (n(layer, 'speed') || 1)
  const fly = s(layer, 'camera') === 'fly'
  const camH = fly ? 6.3 : 0.55
  const horizon = h * (fly ? 0.26 : 0.46)
  const f = h * 0.85
  const camZ = T * 2.2
  const camX = Math.sin(T * 0.23) * 0.35
  const density = n(layer, 'density')
  const tall = n(layer, 'height') || 1
  const glow = n(layer, 'glow') || 0
  // The city doesn't pulse on the beat (that just flickers). Flying over, a spark climbs a
  // few of the data beams instead: slowly, over two beats, three at a time (see below).
  const spark = fly && slow ? { rise: slow.age / 2, bright: 0.85 } : null
  const c1 = s(layer, 'color') || '#3ff0ff'
  const c2 = s(layer, 'color2') || '#ff2fa6'
  const rainbow = s(layer, 'colors') === 'rainbow'
  const base = n(layer, 'opacity')
  const lw = Math.max(1, h / 720)

  ctx.globalAlpha = base
  ctx.globalCompositeOperation = (s(layer, 'blend') || 'source-over') as GlobalCompositeOperation

  // Sky: deep night with the city's glow along the horizon.
  if (n(layer, 'background') !== 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#03020a')
    sky.addColorStop(Math.max(0.01, horizon / h - 0.12), '#0a0620')
    sky.addColorStop(horizon / h, '#1a0a33')
    sky.addColorStop(Math.min(1, horizon / h + 0.01), '#05030d')
    sky.addColorStop(1, '#020107')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
  }
  const haze = ctx.createRadialGradient(w / 2, horizon, 0, w / 2, horizon, w * 0.6)
  haze.addColorStop(0, withAlpha(c2, 0.35))
  haze.addColorStop(1, withAlpha(c2, 0))
  ctx.fillStyle = haze
  ctx.fillRect(0, 0, w, h)

  /** World point to screen; null when it's behind the camera. */
  const proj = (x: number, y: number, z: number): [number, number] | null => {
    const dz = z - camZ
    if (dz < 0.25) return null
    return [w / 2 + ((x - camX) * f) / dz, horizon - ((y - camH) * f) / dz]
  }
  const far = ROWS * CELL
  const fog = (z: number): number => Math.max(0, 1 - (z - camZ) / far) ** 0.8

  // The floor grid: lines running away to the horizon, and lines across that rush past.
  ctx.lineWidth = lw
  for (let i = -COLS * 2; i <= COLS * 2; i++) {
    const x = (i + 0.5) * CELL
    const a = proj(x, 0, camZ + 0.3)
    const b = proj(x, 0, camZ + far)
    if (!a || !b) continue
    ctx.strokeStyle = withAlpha(c2, 0.45)
    line(ctx, a, b)
  }
  for (let r = Math.ceil(camZ / CELL); r * CELL < camZ + far; r++) {
    const z = (r + 0.5) * CELL
    const a = proj(-COLS * 2 * CELL, 0, z)
    const b = proj(COLS * 2 * CELL, 0, z)
    if (!a || !b) continue
    ctx.strokeStyle = withAlpha(c2, 0.55 * fog(z))
    line(ctx, a, b)
  }

  // Towers (and, flying over, floating lattices and blocks), far to near and outside in,
  // so nearer ones hide the ones behind.
  const first = Math.floor(camZ / CELL) + 1
  const items: { z: number; draw: () => void }[] = []
  const paint = (hue: number): string =>
    rainbow ? `hsl(${Math.round(hue * 360)} 100% 62%)` : hue < 0.75 ? c1 : c2
  const beams: { tw: Tower; key: number }[] = []
  const sparked = new Set<Tower>()
  for (let row = first + ROWS; row >= first; row--) {
    for (const col of colsOutsideIn()) {
      const tw = towerAt(col, row, density, tall)
      if (tw && tw.z0 - camZ > 0.6) {
        if (tw.beam && fog(tw.z0) > 0.3) beams.push({ tw, key: col * 131 + row * 977 })
        items.push({
          z: row * CELL,
          draw: () =>
            drawTower(
              ctx,
              tw,
              proj,
              camH,
              camX,
              paint(tw.hue),
              fog(tw.z0),
              glow,
              lw,
              sparked.has(tw) ? spark : null
            )
        })
      }
    }
  }
  if (fly) {
    const firstSlot = Math.floor(first / LATTICE_ROWS) - 2
    for (let slot = firstSlot; slot * LATTICE_ROWS <= first + ROWS; slot++) {
      for (const lt of latticesAt(slot, tall)) {
        if (lt.z1 - camZ < 0.5 || lt.z0 > camZ + far) continue
        // Sorted by its near edge, so it glows across the towers it floats between.
        items.push({
          z: lt.z0 - CELL,
          draw: () => drawLattice(ctx, lt, proj, camZ, fog, paint(lt.hue), lw)
        })
      }
    }
    for (let row = first + ROWS; row >= first; row -= 1) {
      if (row % BLOCK_ROWS !== 0) continue
      for (const col of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
        const b = blockAt(col, row, camH, tall)
        if (!b || b.z0 - camZ < 0.6) continue
        // Bobs gently up and down, each at its own pace.
        const bob = Math.sin(T * 0.9 + b.hue * 40) * 0.18
        const fb = { ...b, y0: b.y0 + bob, h: b.h + bob }
        items.push({
          z: row * CELL,
          draw: () =>
            drawTower(ctx, fb, proj, camH, camX, paint(fb.hue), fog(fb.z0), glow, lw, null)
        })
      }
    }
  }
  // No more than three sparks at a time: each tick picks three beams (a different few each
  // time), the same every play.
  if (spark && slow) {
    const order = beams
      .map((b) => ({ b, r: seeded(b.key + slow.tick * 7349)() }))
      .sort((a, b) => a.r - b.r)
    for (const { b } of order.slice(0, 3)) sparked.add(b.tw)
  }
  // Stable sort: things on the same row keep their outside-in order.
  items.sort((a, b) => b.z - a.z)
  for (const it of items) it.draw()
}

/**
 * A floating lattice: a fine net of thin neon lines, brightest in its middle and fading
 * out toward its edges. The lines are cut into short pieces and drawn in a few batches
 * by brightness, so it fades smoothly but stays light to draw.
 */
function drawLattice(
  ctx: CanvasRenderingContext2D,
  lt: Lattice,
  proj: (x: number, y: number, z: number) => [number, number] | null,
  camZ: number,
  fog: (z: number) => number,
  color: string,
  lw: number
): void {
  const LEVELS = 4
  const paths: Path2D[] = Array.from({ length: LEVELS }, () => new Path2D())
  const cx = (lt.x0 + lt.x1) / 2
  const cz = (lt.z0 + lt.z1) / 2
  const rx = (lt.x1 - lt.x0) / 2
  const rz = (lt.z1 - lt.z0) / 2
  const gap = CELL / lt.step
  const near = camZ + 0.3
  const add = (x0: number, z0: number, x1: number, z1: number): void => {
    if (Math.max(z0, z1) < near) return
    if (z0 < near) [x0, z0] = [x0 + ((x1 - x0) * (near - z0)) / (z1 - z0), near]
    if (z1 < near) [x1, z1] = [x1 + ((x0 - x1) * (near - z1)) / (z0 - z1), near]
    const mx = (x0 + x1) / 2
    const mz = (z0 + z1) / 2
    const d = Math.hypot((mx - cx) / rx, (mz - cz) / rz)
    const bright = Math.max(0, 1 - d) * fog(mz)
    const level = Math.floor(bright * LEVELS)
    if (level <= 0) return
    const a = proj(x0, lt.y, z0)
    const b = proj(x1, lt.y, z1)
    if (!a || !b) return
    const path = paths[Math.min(LEVELS - 1, level - 1)]
    path.moveTo(a[0], a[1])
    path.lineTo(b[0], b[1])
  }
  for (let x = lt.x0; x <= lt.x1 + 1e-6; x += gap) {
    for (let z = lt.z0; z < lt.z1 - 1e-6; z += gap) add(x, z, x, Math.min(lt.z1, z + gap))
  }
  for (let z = lt.z0; z <= lt.z1 + 1e-6; z += gap) {
    for (let x = lt.x0; x < lt.x1 - 1e-6; x += gap) add(x, z, Math.min(lt.x1, x + gap), z)
  }
  // A soft wide pass under each thin line, so the net glows (no blur: light on the GPU).
  for (let i = 0; i < LEVELS; i++) {
    const a = ((i + 1) / LEVELS) * 0.85
    ctx.lineWidth = lw * 4.5
    ctx.strokeStyle = withAlpha(color, a * 0.18)
    ctx.stroke(paths[i])
    ctx.lineWidth = lw * 1.7
    ctx.strokeStyle = withAlpha(color, a)
    ctx.stroke(paths[i])
  }
}

/** Columns from the outside in, alternating sides. */
function colsOutsideIn(): number[] {
  const out: number[] = []
  for (let c = COLS; c >= 1; c--) out.push(-c, c)
  return out
}

function drawTower(
  ctx: CanvasRenderingContext2D,
  tw: Tower,
  proj: (x: number, y: number, z: number) => [number, number] | null,
  camH: number,
  camX: number,
  color: string,
  fade: number,
  glow: number,
  lw: number,
  /** A spark climbing the beam: `rise` goes from 0 (just launched) to 1 (gone). */
  spark: { rise: number; bright: number } | null
): void {
  const P = (x: number, y: number, z: number): [number, number] => proj(x, y, z)!
  const { x0, x1, z0, z1, h, y0 } = tw
  if (!proj(x0, y0, z0)) return
  // The faces you can see: the front, the side facing the road, the roof from above and,
  // for a block floating above the camera, its underside.
  const front = [P(x0, y0, z0), P(x1, y0, z0), P(x1, h, z0), P(x0, h, z0)]
  const sideX = x0 > camX ? x0 : x1 < camX ? x1 : null
  const side =
    sideX === null ? null : [P(sideX, y0, z0), P(sideX, y0, z1), P(sideX, h, z1), P(sideX, h, z0)]
  const roof = h < camH ? [P(x0, h, z0), P(x1, h, z0), P(x1, h, z1), P(x0, h, z1)] : null
  const under = y0 > camH ? [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)] : null
  const faces = [side, roof, under, front].filter((q): q is [number, number][] => q !== null)

  // Solid dark faces first, so towers behind are hidden.
  ctx.fillStyle = '#05030c'
  for (const q of faces) poly(ctx, q, true)

  const a = fade * 0.75
  const edges = (width: number, alpha: number): void => {
    ctx.lineWidth = width
    ctx.strokeStyle = withAlpha(color, alpha)
    for (const q of faces) poly(ctx, q, false)
  }
  if (glow > 0) edges(lw * (3 + glow * 4), a * 0.18 * glow)
  edges(lw, a)

  // Some towers send a beam of data up into the sky, flashing on the beat.
  if (tw.beam) {
    const top = P((x0 + x1) / 2, h, (z0 + z1) / 2)
    ctx.lineWidth = lw * 1.5
    ctx.strokeStyle = withAlpha(color, fade * 0.5)
    line(ctx, top, [top[0], 0])
    if (spark && top[1] > 0) {
      // Eases up from the rooftop toward the top of the frame, fading as it goes.
      const up = 1 - (1 - spark.rise) ** 2
      const y = top[1] * (1 - up)
      const a = fade * spark.bright * (1 - spark.rise)
      const r = lw * 2.2
      ctx.fillStyle = withAlpha(color, a * 0.25)
      ctx.beginPath()
      ctx.arc(top[0], y, r * 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = withAlpha('#ffffff', a)
      ctx.beginPath()
      ctx.arc(top[0], y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function line(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number]): void {
  ctx.beginPath()
  ctx.moveTo(a[0], a[1])
  ctx.lineTo(b[0], b[1])
  ctx.stroke()
}

function poly(ctx: CanvasRenderingContext2D, q: [number, number][], fill: boolean): void {
  ctx.beginPath()
  ctx.moveTo(q[0][0], q[0][1])
  for (let i = 1; i < q.length; i++) ctx.lineTo(q[i][0], q[i][1])
  ctx.closePath()
  if (fill) ctx.fill()
  else ctx.stroke()
}

/** A color (hex or hsl) at some see-through amount. */
function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha))
  if (color.startsWith('hsl(')) return color.replace(')', ` / ${a.toFixed(3)})`)
  const hex = color.replace('#', '')
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  const v = parseInt(full, 16)
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a.toFixed(3)})`
}
