// Per-layer masks for the eraser and brush. White = visible, transparent = erased.
// Masks are stored at the image's own resolution (capped), so they stay put when
// the layer is moved or resized.
import { project } from './project.svelte'

const MAX_SIDE = 2048

/**
 * Draw one segment. Hard edges use a plain stroke; soft edges stamp feathered dabs
 * (a radial gradient from solid to clear) along the segment, like Photoshop's brush.
 */
function segment(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  color: string
): void {
  const soft = project.brushSoftness
  if (soft < 0.02) {
    ctx.strokeStyle = color
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = r * 2
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
    return
  }
  const dist = Math.hypot(x1 - x0, y1 - y0)
  const spacing = Math.max(1, r * 0.2)
  const steps = Math.max(1, Math.ceil(dist / spacing))
  // Fainter dabs as softness rises, so overlapping dabs build up smoothly.
  const alpha = 1 - soft * 0.75
  for (let i = 0; i <= steps; i++) {
    if (i === 0 && dist > 0) continue
    const x = x0 + ((x1 - x0) * i) / steps
    const y = y0 + ((y1 - y0) * i) / steps
    const g = ctx.createRadialGradient(x, y, r * (1 - soft) * 0.98, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, withAlpha(color, 0))
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r * (1 - soft), 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function withAlpha(color: string, a: number): string {
  // Hex color -> rgba, for the transparent end of soft dabs.
  const m = /^#([0-9a-f]{6})$/i.exec(color)
  if (!m) return color
  const v = parseInt(m[1], 16)
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`
}
export const masks = new Map<string, HTMLCanvasElement>()

/** Layers whose mask or paint changed since undo last copied them. */
export const touched = new Set<string>()

export function hasMask(layerId: string): boolean {
  return masks.has(layerId)
}

function ensureMask(layerId: string, width: number, height: number): HTMLCanvasElement {
  let mask = masks.get(layerId)
  if (!mask) {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
    mask = document.createElement('canvas')
    mask.width = Math.max(1, Math.round(width * scale))
    mask.height = Math.max(1, Math.round(height * scale))
    const ctx = mask.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, mask.width, mask.height)
    masks.set(layerId, mask)
  }
  return mask
}

/**
 * Paint a stroke segment on a layer's mask. Points are in 0..1 image coordinates;
 * `radius` is a fraction of the image width.
 */
export function paintMask(
  layerId: string,
  imageWidth: number,
  imageHeight: number,
  from: { u: number; v: number },
  to: { u: number; v: number },
  radius: number,
  erase: boolean
): void {
  const mask = ensureMask(layerId, imageWidth, imageHeight)
  const ctx = mask.getContext('2d')!
  ctx.save()
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
  segment(
    ctx,
    from.u * mask.width,
    from.v * mask.height,
    to.u * mask.width,
    to.v * mask.height,
    radius * mask.width,
    '#ffffff'
  )
  ctx.restore()
  touched.add(layerId)
  project.maskVersion++
}

/**
 * Erase a whole shape at once: white in `stencil` is erased. The stencil covers the whole
 * image and is stretched to the mask. Used to cut a part of a drawing out (undoable).
 */
export function eraseWith(
  layerId: string,
  imageWidth: number,
  imageHeight: number,
  stencil: CanvasImageSource
): void {
  const mask = ensureMask(layerId, imageWidth, imageHeight)
  const ctx = mask.getContext('2d')!
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.drawImage(stencil, 0, 0, mask.width, mask.height)
  ctx.restore()
  touched.add(layerId)
  project.maskVersion++
}

export function clearMask(layerId: string): void {
  masks.delete(layerId)
  touched.add(layerId)
  project.maskVersion++
}

// ---- Paint on blank layers -------------------------------------------------------
// A blank layer is a transparent sheet: the brush paints color on it, the eraser removes it.

export const paints = new Map<string, HTMLCanvasElement>()

export function paintStroke(
  layerId: string,
  width: number,
  height: number,
  from: { u: number; v: number },
  to: { u: number; v: number },
  radius: number,
  color: string,
  erase: boolean
): void {
  let sheet = paints.get(layerId)
  if (!sheet) {
    if (erase) return
    sheet = document.createElement('canvas')
    sheet.width = width
    sheet.height = height
    paints.set(layerId, sheet)
  }
  const ctx = sheet.getContext('2d')!
  ctx.save()
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
  segment(
    ctx,
    from.u * sheet.width,
    from.v * sheet.height,
    to.u * sheet.width,
    to.v * sheet.height,
    radius * sheet.width,
    erase ? '#ffffff' : color
  )
  ctx.restore()
  touched.add(layerId)
  project.maskVersion++
}

/**
 * Draw something (a shape or line) into an empty layer's paint, so it becomes part of
 * that drawing instead of a layer of its own. `draw` gets the sheet's size.
 */
export function stampOnPaint(
  layerId: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): void {
  let sheet = paints.get(layerId)
  if (!sheet) {
    sheet = document.createElement('canvas')
    sheet.width = width
    sheet.height = height
    paints.set(layerId, sheet)
  }
  const ctx = sheet.getContext('2d')!
  ctx.save()
  draw(ctx, sheet.width, sheet.height)
  ctx.restore()
  touched.add(layerId)
  project.maskVersion++
}

/** Slide a drawing's paint by a part of the canvas (0.1 = a tenth of its width or height). */
export function shiftPaint(layerId: string, dx: number, dy: number): void {
  const sheet = paints.get(layerId)
  if (!sheet) return
  const moved = document.createElement('canvas')
  moved.width = sheet.width
  moved.height = sheet.height
  moved.getContext('2d')!.drawImage(sheet, dx * sheet.width, dy * sheet.height)
  paints.set(layerId, moved)
  touched.add(layerId)
  project.maskVersion++
}

export function clearPaint(layerId: string): void {
  paints.delete(layerId)
  touched.add(layerId)
  project.maskVersion++
}

// ---- Saving and loading -----------------------------------------------------------

/** Erased areas and paint as PNG data URLs, by layer id, for the project file. */
export function exportSheets(): { masks: Record<string, string>; paints: Record<string, string> } {
  const out = { masks: {} as Record<string, string>, paints: {} as Record<string, string> }
  for (const [id, c] of masks) out.masks[id] = c.toDataURL('image/png')
  for (const [id, c] of paints) out.paints[id] = c.toDataURL('image/png')
  return out
}

async function toCanvas(dataUrl: string): Promise<HTMLCanvasElement> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c
}

/** Replace all erased areas and paint with the ones from a project file. */
export async function importSheets(data: {
  masks?: Record<string, string>
  paints?: Record<string, string>
}): Promise<void> {
  masks.clear()
  paints.clear()
  for (const [id, url] of Object.entries(data.masks ?? {})) masks.set(id, await toCanvas(url))
  for (const [id, url] of Object.entries(data.paints ?? {})) paints.set(id, await toCanvas(url))
  project.maskVersion++
}
