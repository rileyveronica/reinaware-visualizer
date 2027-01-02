// Merge: flatten several layers into one image layer, like Photoshop's "Merge Layers".
// The originals are hidden, not deleted, so nothing is lost while there's no Undo yet.
import {
  addLayer,
  FORMATS,
  layerAsset,
  makeLayer,
  noBeatMotion,
  project,
  toast,
  type Layer
} from './project.svelte'
import { importFiles, useAssetInLayer } from './media'
import { renderLayers } from './render'
import { filterOf } from './filters'
import { clearMulti } from './selection.svelte'

/** Whether a layer changes over time, so merging would freeze it. */
function moves(l: Layer): boolean {
  // Circuits and ornament frames stand still, and fly-throughs and cyberspace no longer pulse (an old project
  // may still have a pulse saved on them).
  if (l.kind === 'circuit' || l.kind === 'ornament') return false
  const noPulse = l.kind === 'flythrough' || l.kind === 'cyber'
  if (!noPulse && !noBeatMotion(l) && Number(l.props.pulse) > 0) return true
  if (!noBeatMotion(l) && (Number(l.props.float) > 0 || Number(l.props.floatSide) > 0)) return true
  if (Number(l.props.glowBeat) > 0) return true
  if (
    l.kind === 'pulse' ||
    l.kind === 'hearts' ||
    l.kind === 'overlay' ||
    l.kind === 'lyrics' ||
    l.kind === 'captions'
  )
    return true
  if (
    (l.kind === 'math' ||
      l.kind === 'flower' ||
      l.kind === 'fractal' ||
      l.kind === 'antler' ||
      l.kind === 'wire' ||
      l.kind === 'landscape' ||
      l.kind === 'clouds' ||
      l.kind === 'crop' ||
      l.kind === 'crown' ||
      l.kind === 'wings' ||
      l.kind === 'ringheart' ||
      l.kind === 'flythrough' ||
      l.kind === 'sea' ||
      l.kind === 'retro' ||
      l.kind === 'pixel' ||
      l.kind === 'fx' ||
      l.kind === 'snow' ||
      l.kind === 'bars' ||
      l.kind === 'lasers' ||
      l.kind === 'cyber' ||
      l.kind === 'city' ||
      l.kind === 'code') &&
    l.props.motion !== 'static'
  )
    return true
  if (l.kind === 'media') {
    if (layerAsset(l)?.kind === 'video' || l.props.frames) return true
    const f = filterOf(l).filter
    if (f === 'glitch' || f === 'vhs' || f === 'rainbow') return true
  }
  return false
}

export async function mergeLayers(ids: string[]): Promise<void> {
  // Keep panel order (top first) and skip hidden layers, as Photoshop does.
  const layers = project.layers.filter(
    (l) => ids.includes(l.id) && l.visible && l.kind !== 'narration'
  )
  if (layers.length < 2) {
    toast('Select at least two visible layers to merge')
    return
  }
  const moving = layers.filter(moves)
  if (moving.length) {
    const names = moving.map((l) => l.name).join(', ')
    const ok = window.confirm(
      `Merging turns the layers into one still image.\n\nThese layers move or play, and will freeze as they look right now: ${names}.\n\nMerge anyway?`
    )
    if (!ok) return
  }

  const { width, height } = FORMATS[project.format]
  const canvas = renderLayers(layers, width, height, project.time)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) {
    toast('Could not merge those layers')
    return
  }
  const [asset] = await importFiles([new File([blob], 'Merged layers.png', { type: 'image/png' })])
  if (!asset) return

  // Put the merged layer where the top selected layer is.
  project.selectedId = layers[0].id
  const merged = makeLayer('blank', 'Merged layers')
  if (!addLayer(merged)) return
  useAssetInLayer(merged, asset)
  merged.name = 'Merged layers'
  merged.props.fit = 'cover' // the image is exactly frame-sized
  merged.props.blend = 'source-over'
  // Show it for as long as any of the originals showed.
  merged.start = Math.min(...layers.map((l) => l.start))
  merged.end = layers.some((l) => l.end === null)
    ? null
    : Math.max(...layers.map((l) => l.end ?? 0))

  for (const l of layers) l.visible = false
  clearMulti()
  project.selectedId = merged.id
  toast(
    `Merged ${layers.length} layers into one. The originals are hidden below it (eye icon off); delete them once you're happy.`
  )
}
