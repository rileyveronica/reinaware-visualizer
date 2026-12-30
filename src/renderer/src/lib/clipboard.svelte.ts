// Copy, cut, paste and duplicate layers. Works on the selected layer, or on every layer
// picked in the Layers panel (Cmd/Ctrl-click or Shift-click), so a group such as two lines
// making a V is copied, pasted and moved as one piece.
import { maxLayers, newId, project, toast, type Layer } from './project.svelte'
import { masks, paints, touched } from './masks'
import { multi } from './selection.svelte'

interface Copied {
  layer: Layer
  mask?: HTMLCanvasElement
  paint?: HTMLCanvasElement
}

interface Clip {
  items: Copied[]
  /** What goes on the system clipboard, so a paste can tell it's still our copy. */
  token: string
  /** Each paste lands a little further down and right, so copies don't hide each other. */
  pastes: number
}

let clip: Clip = { items: [], token: '', pastes: 0 }
const NUDGE = 0.03

function cloneCanvas(c: HTMLCanvasElement | undefined): HTMLCanvasElement | undefined {
  if (!c) return undefined
  const out = document.createElement('canvas')
  out.width = c.width
  out.height = c.height
  out.getContext('2d')!.drawImage(c, 0, 0)
  return out
}

/** The layers a copy would take, top to bottom as in the Layers panel. */
function chosenLayers(): Layer[] {
  const ids = multi.ids.length ? multi.ids : project.selectedId ? [project.selectedId] : []
  return project.layers.filter((l) => ids.includes(l.id))
}

/** Copy the chosen layers. Returns the text for the system clipboard, or '' if none. */
export function copyLayers(): string {
  const chosen = chosenLayers()
  if (!chosen.length) return ''
  clip = {
    items: chosen.map((l) => ({
      layer: $state.snapshot(l) as Layer,
      mask: cloneCanvas(masks.get(l.id)),
      paint: cloneCanvas(paints.get(l.id))
    })),
    token: `ReinaWare layers: ${chosen.map((l) => l.name).join(', ')}`,
    pastes: 0
  }
  return clip.token
}

export function cutLayers(): string {
  const text = copyLayers()
  if (!text) return ''
  const ids = clip.items.map((c) => c.layer.id)
  project.layers = project.layers.filter((l) => !ids.includes(l.id))
  project.selectedId = null
  multi.ids = []
  // Pasted after a cut, the layers go back exactly where they were.
  clip.pastes = -1
  return text
}

/** True when the system clipboard text is the one our last copy put there. */
export function isOurCopy(text: string): boolean {
  return !!clip.token && text === clip.token
}

/** In a flipbook: pages go after the selected page, anything else in front of them all. */
function pasteAroundPages(fresh: Layer[]): void {
  const selected = project.layers.findIndex((l) => l.id === project.selectedId && l.page)
  const at = selected >= 0 ? selected : project.layers.findIndex((l) => l.page)
  project.layers.splice(Math.max(0, at), 0, ...fresh.filter((l) => l.page))
  project.layers.unshift(...fresh.filter((l) => !l.page))
}

/** Paste the copied layers above the selected one, slightly offset, and select them all. */
export function pasteLayers(): void {
  if (!clip.items.length) return
  if (project.layers.length + clip.items.length > maxLayers()) {
    toast(`A project can have up to ${maxLayers()} layers. Remove some to paste these.`)
    return
  }
  clip.pastes++
  const nudge = clip.pastes * NUDGE
  let sheets = false
  const fresh = clip.items.map(({ layer, mask, paint }) => {
    const copy: Layer = structuredClone(layer)
    copy.id = newId()
    // (A copied page keeps its drawing in the same spot.)
    const shift = copy.page ? 0 : nudge
    if (typeof copy.props.x === 'number') copy.props.x = Math.min(1, copy.props.x + shift)
    if (typeof copy.props.y === 'number') copy.props.y = Math.min(1, copy.props.y + shift)
    const m = cloneCanvas(mask)
    const p = cloneCanvas(paint)
    if (m) masks.set(copy.id, m)
    if (p) paints.set(copy.id, p)
    if (m || p) {
      touched.add(copy.id)
      sheets = true
    }
    return copy
  })
  if (sheets) project.maskVersion++

  // Above the topmost selected layer, so a pasted group stays together in the Layers panel.
  const ids = [...multi.ids, project.selectedId]
  const i = project.layers.findIndex((l) => ids.includes(l.id))
  if (project.flipbook) pasteAroundPages(fresh)
  else project.layers.splice(i === -1 ? 0 : i, 0, ...fresh)
  project.selectedId = fresh[0].id
  multi.ids = fresh.length > 1 ? fresh.map((l) => l.id) : []
}

/** Copy and paste in one step, keeping whatever was copied before. */
export function duplicateLayers(): void {
  const before = clip
  if (!copyLayers()) return
  pasteLayers()
  if (before.items.length) clip = before
}
