// Cut a shape out of the layer under it, once: the shape becomes a hole in that layer,
// showing the layers further down. The shape is used up; the hole stays where it was cut.
// Undo puts both back.
import { keys } from './keys'
import { FORMATS, layerAsset, project, removeLayer, toast, type Layer } from './project.svelte'
import { mediaRect, shapePath, tiltOf, turnsOf } from './render'
import { eraseWith } from './masks'

/** Matches the size masks are kept at (see masks.ts). */
const MAX_SIDE = 2048

/** Shapes with an inside to cut out (not lines or ladders). */
export function canCutOut(layer: Layer): boolean {
  return layer.kind === 'shape' && !['line', 'ladder'].includes(String(layer.props.shape))
}

/** The layer drawn just under this one, if any (the list runs top to bottom). */
export function layerBelow(layer: Layer): Layer | null {
  const i = project.layers.findIndex((l) => l.id === layer.id)
  return i === -1 ? null : (project.layers[i + 1] ?? null)
}

export function cutOutOfLayerBelow(shape: Layer): void {
  const target = layerBelow(shape)
  if (!target) {
    toast('Nothing under this shape to cut. In Layers, put the shape just above the one to cut')
    return
  }
  const { width: W, height: H } = FORMATS[project.format]

  // The stencil: the shape in white, on a sheet the size of the target's mask. Most
  // layers' masks cover the canvas; a picture's or video's covers the picture itself.
  let sheetW = W
  let sheetH = H
  let place = (ctx: CanvasRenderingContext2D, s: number): void => ctx.scale(s, s)
  if (target.kind === 'media') {
    const rect = mediaRect(target, W, H)
    const asset = layerAsset(target)
    if (!rect || !asset) {
      toast(`“${target.name}” has no picture to cut yet`)
      return
    }
    sheetW = asset.width
    sheetH = asset.height
    place = (ctx, s) => {
      // From the canvas to the picture, turned back if it's shown sideways.
      const turns = turnsOf(target)
      const [shownW, shownH] = turns % 2 ? [sheetH, sheetW] : [sheetW, sheetH]
      ctx.scale(s, s)
      ctx.translate(sheetW / 2, sheetH / 2)
      ctx.rotate((-turns * Math.PI) / 2)
      ctx.scale(shownW / rect.w, shownH / rect.h)
      ctx.rotate(-tiltOf(target))
      ctx.translate(-rect.x - rect.w / 2, -rect.y - rect.h / 2)
    }
  }
  const s = Math.min(1, MAX_SIDE / Math.max(sheetW, sheetH))
  const stencil = document.createElement('canvas')
  stencil.width = Math.max(1, Math.round(sheetW * s))
  stencil.height = Math.max(1, Math.round(sheetH * s))
  const ctx = stencil.getContext('2d')!
  place(ctx, s)
  const p = shape.props
  ctx.translate(Number(p.x) * W, Number(p.y) * H)
  ctx.rotate((Number(p.rotation || 0) * Math.PI) / 180)
  shapePath(
    ctx,
    String(p.shape),
    (Number(p.w) * W) / 2,
    (Number(p.h) * H) / 2,
    Number(p.perspective) || 0,
    Number(p.rungs) || 8,
    Number(p.round) || 0
  )
  ctx.fillStyle = '#fff'
  ctx.fill()

  eraseWith(target.id, sheetW, sheetH, stencil)
  removeLayer(shape.id)
  project.selectedId = target.id
  toast(`Cut out of “${target.name}”. ${keys('Undo (⌘Z)')} puts it back`)
}
