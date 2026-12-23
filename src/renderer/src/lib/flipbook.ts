// Flipbook: several layers (drawings) become one picture layer that shows them in turn.
// Each drawing is flattened into a picture once, cropped to the area they all share, so
// playing it only swaps which ready-made picture is drawn: as fast as a still image.
// It stays a normal picture layer, so moving, resizing, glow and filters all work
// (no pulse or float in V1: see noBeatMotion).
import { keys } from './keys'
import {
  addLayer,
  FLIPBOOK_MAX_DRAWINGS,
  flipbookLength,
  FORMATS,
  formatSeconds,
  makeLayer,
  project,
  removeLayer,
  toast,
  type Layer
} from './project.svelte'
import { importFiles, useAssetInLayer } from './media'
import { renderLayers } from './render'
import { clearMulti } from './selection.svelte'

/** Box around everything drawn on any of the canvases (alpha above a whisper). */
function sharedBox(
  canvases: HTMLCanvasElement[],
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } | null {
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (const c of canvases) {
    const data = c.getContext('2d')!.getImageData(0, 0, w, h).data
    for (let y = 0; y < h; y++) {
      const row = y * w * 4
      for (let x = 0; x < w; x++) {
        if (data[row + x * 4 + 3] > 6) {
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      }
    }
  }
  if (x1 < 0) return null
  // A little room, so glows and soft edges aren't clipped.
  const pad = Math.round(Math.min(w, h) * 0.01)
  x0 = Math.max(0, x0 - pad)
  y0 = Math.max(0, y0 - pad)
  x1 = Math.min(w - 1, x1 + pad)
  y1 = Math.min(h - 1, y1 + pad)
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

export async function makeFlipbook(ids: string[]): Promise<void> {
  // Panel order is top first; a flipbook plays from the bottom drawing up, which is
  // usually the order they were added in.
  const layers = project.layers
    .filter((l) => ids.includes(l.id) && l.visible && l.kind !== 'narration')
    .reverse()
  if (layers.length < 2) {
    toast('Select at least two visible layers (drawings) to make a flipbook')
    return
  }
  if (layers.length > FLIPBOOK_MAX_DRAWINGS) {
    toast(
      `A Flipbook can have up to ${FLIPBOOK_MAX_DRAWINGS} drawings (8 seconds). Select fewer drawings.`
    )
    return
  }
  const { width: w, height: h } = FORMATS[project.format]
  const full = layers.map((l) => renderLayers([l], w, h, project.time))
  const box = sharedBox(full, w, h)
  if (!box) {
    toast('Those layers are empty, so there is nothing to flip through')
    return
  }

  const files: File[] = []
  for (let i = 0; i < full.length; i++) {
    const crop = document.createElement('canvas')
    crop.width = box.w
    crop.height = box.h
    crop.getContext('2d')!.drawImage(full[i], box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
    const blob = await new Promise<Blob | null>((resolve) => crop.toBlob(resolve, 'image/png'))
    if (!blob) {
      toast('Could not make the flipbook')
      return
    }
    files.push(new File([blob], `Flipbook drawing ${i + 1}.png`, { type: 'image/png' }))
  }
  const assets = await importFiles(files, { quiet: true })
  if (assets.length !== files.length) return

  // Put it where the top selected layer is.
  project.selectedId = layers[layers.length - 1].id
  const book: Layer = makeLayer('blank', 'Flipbook')
  if (!addLayer(book)) return
  useAssetInLayer(book, assets[0])
  Object.assign(book.props, {
    frames: assets.map((a) => a.id).join(','),
    fps: 8,
    flipMode: 'loop',
    flipOn: 'time',
    fit: 'free',
    blend: 'source-over',
    // Exactly where the drawings were.
    scale: box.h / h,
    x: (box.x + box.w / 2) / w,
    y: (box.y + box.h / 2) / h
  })
  book.name = 'Flipbook'
  book.start = Math.min(...layers.map((l) => l.start))
  book.end = layers.some((l) => l.end === null) ? null : Math.max(...layers.map((l) => l.end ?? 0))

  // The drawings are now frames of the flipbook: only the one Flipbook layer stays.
  // (Undo brings them back.)
  for (const l of layers) removeLayer(l.id)
  clearMulti()
  project.selectedId = book.id
  // The export plays every drawing once: drawings ÷ 8 a second (at least 1 s).
  if (project.flipbook) project.clipLength = flipbookLength(layers.length)
  toast(
    `Made a flipbook of ${layers.length} drawings, bottom layer first${project.flipbook ? ` (${formatSeconds(project.clipLength)} long)` : ''}. ${keys('Press ⌘Z')} to get the drawings back.`
  )
}

/**
 * "+ Layer" in a flipbook project: a new empty drawing on top (it plays last), named
 * Drawing N with the next number, with the brush picked.
 */
export function addDrawingLayer(): void {
  const used = project.layers.map((l) => Number(/^Drawing (\d+)$/.exec(l.name)?.[1]) || 0)
  const next = Math.max(0, ...used) + 1
  const drawings = project.layers.filter((l) => l.kind === 'blank').length
  if (drawings >= FLIPBOOK_MAX_DRAWINGS) {
    toast(
      `A Flipbook can have up to ${FLIPBOOK_MAX_DRAWINGS} drawings (8 seconds). Tip: make each Flipbook about 5 seconds (40 drawings), export it and save it. Later, string several together in the Video editor for a 20 or 30 second animation.`
    )
    return
  }
  // addLayer puts it above the selected layer: select the top one first.
  if (project.layers.length) project.selectedId = project.layers[0].id
  if (!addLayer(makeLayer('blank', `Drawing ${next}`))) return
  project.tool = 'brush'
}
