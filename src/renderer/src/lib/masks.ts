// Per-layer masks for the eraser and brush. White = visible, transparent = erased.
// Masks are stored at the image's own resolution (capped), so they stay put when
// the layer is moved or resized.
import { project } from './project.svelte'

const MAX_SIDE = 2048
export const masks = new Map<string, HTMLCanvasElement>()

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
  ctx.strokeStyle = '#fff'
  ctx.fillStyle = '#fff'
  ctx.lineCap = 'round'
  ctx.lineWidth = radius * 2 * mask.width
  ctx.beginPath()
  ctx.moveTo(from.u * mask.width, from.v * mask.height)
  ctx.lineTo(to.u * mask.width, to.v * mask.height)
  ctx.stroke()
  ctx.restore()
  project.maskVersion++
}

export function clearMask(layerId: string): void {
  masks.delete(layerId)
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
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = radius * 2 * sheet.width
  ctx.beginPath()
  ctx.moveTo(from.u * sheet.width, from.v * sheet.height)
  ctx.lineTo(to.u * sheet.width, to.v * sheet.height)
  ctx.stroke()
  ctx.restore()
  project.maskVersion++
}

export function clearPaint(layerId: string): void {
  paints.delete(layerId)
  project.maskVersion++
}
