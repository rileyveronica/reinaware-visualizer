// A box you place and size, for effects that were made to fill the whole frame
// (fly-throughs, cyberspace). x, y are its center and w, h its size, all as parts of the
// frame; 1 × 1, the default, fills it. Never bigger than the frame: a bigger box is drawn
// in full, which is heavy on the GPU.
import type { Layer } from './project.svelte'

export type Box = { x: number; y: number; w: number; h: number }

const part = (layer: Layer, k: string, fallback: number): number => {
  const v = Number(layer.props[k])
  return layer.props[k] === undefined || !Number.isFinite(v) ? fallback : v
}

export function placedBox(layer: Layer, w: number, h: number): Box {
  const bw = Math.min(1, part(layer, 'w', 1)) * w
  const bh = Math.min(1, part(layer, 'h', 1)) * h
  const cx = part(layer, 'x', 0.5) * w
  const cy = part(layer, 'y', 0.5) * h
  return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }
}

/** Draws `draw` inside the layer's box: clipped to it, with (0, 0) at its corner. */
export function drawInBox(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  frameW: number,
  frameH: number,
  draw: (w: number, h: number) => void
): void {
  const box = placedBox(layer, frameW, frameH)
  if (box.w < 1 || box.h < 1) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()
  ctx.translate(box.x, box.y)
  draw(box.w, box.h)
  ctx.restore()
}
