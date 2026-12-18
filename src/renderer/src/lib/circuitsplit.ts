// Split a circuit frame (or its corner brackets) into separate layers: one per corner, plus
// the frame's two data bars, in the same places and with the same look. Each corner gets
// its own design number, so they can be changed one at a time.
import { FORMATS, maxLayers, makeLayer, project, toast, type Layer } from './project.svelte'
import { masks, touched } from './masks'

/** The look a piece keeps from the frame it came from. */
const KEEP = [
  'style',
  'color',
  'color2',
  'thickness',
  'glow',
  'opacity',
  'blend',
  'motion',
  'speed',
  'detail',
  'pulse',
  'every',
  'cornerStyle'
]

function copyMask(from: string, to: string): void {
  const m = masks.get(from)
  if (!m) return
  const out = document.createElement('canvas')
  out.width = m.width
  out.height = m.height
  out.getContext('2d')!.drawImage(m, 0, 0)
  masks.set(to, out)
  touched.add(to)
}

export function canSplit(layer: Layer): boolean {
  return (
    layer.kind === 'circuit' &&
    (layer.props.circuit === 'frame' || layer.props.circuit === 'corners')
  )
}

export function splitFrame(layer: Layer): void {
  if (!canSplit(layer)) return
  const withBars = layer.props.circuit === 'frame'
  const count = withBars ? 6 : 4
  if (project.layers.length - 1 + count > maxLayers()) {
    toast(`Not enough room: a project can have up to ${maxLayers()} layers.`)
    return
  }
  const look = Object.fromEntries(KEEP.map((k) => [k, layer.props[k]]))
  // Where the frame puts its corners: margin in from each edge (margin is of the short side).
  const { width: w, height: h } = FORMATS[project.format]
  const m = Number(layer.props.margin) * Math.min(w, h)
  const seed = Number(layer.props.seed) || 1
  const spots: [string, string, number, number][] = [
    ['tl', 'top left', m / w, m / h],
    ['tr', 'top right', 1 - m / w, m / h],
    ['bl', 'bottom left', m / w, 1 - m / h],
    ['br', 'bottom right', 1 - m / w, 1 - m / h]
  ]
  const pieces: Layer[] = spots.map(([corner, name, x, y], i) =>
    makeLayer('circuit', `Corner, ${name}`, {
      ...look,
      circuit: 'corner',
      corner,
      x,
      y,
      size: 1,
      seed: seed + i
    })
  )
  if (withBars) {
    // The frame's data bars sit just inside the top and bottom edges, off center.
    const lw = Math.max(0.7, (Number(layer.props.thickness) || 0.3) * Math.min(w, h) * 0.004)
    const inset = (m + lw * 12) / h
    pieces.push(
      makeLayer('circuit', 'Data bar, top', {
        ...look,
        circuit: 'bar',
        x: 0.375,
        y: inset,
        size: 0.4,
        seed: seed + 4
      }),
      makeLayer('circuit', 'Data bar, bottom', {
        ...look,
        circuit: 'bar',
        x: 0.625,
        y: 1 - inset,
        size: 0.375,
        seed: seed + 5
      })
    )
  }
  for (const piece of pieces) {
    piece.start = layer.start
    piece.end = layer.end
    if (layer.clips) piece.clips = layer.clips.map((c) => ({ ...c }))
    copyMask(layer.id, piece.id)
  }
  // The pieces take the frame's place in the Layers list.
  const i = project.layers.findIndex((l) => l.id === layer.id)
  project.layers.splice(i, 1, ...pieces)
  masks.delete(layer.id)
  project.maskVersion++
  project.selectedId = pieces[0].id
  toast(
    `Split into ${count} layers. Each corner has its own Design number and Corner design, so you can change them one at a time.`
  )
}
