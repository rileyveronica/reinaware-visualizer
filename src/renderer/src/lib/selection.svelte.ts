// Several layers selected at once in the Layers panel (Cmd/Ctrl-click or Shift-click), for Merge.
import { keys } from './keys'
import { project, removeLayer, toast } from './project.svelte'

export const multi = $state({ ids: [] as string[] })

export function clearMulti(): void {
  multi.ids = []
}

/** Delete every layer picked in the Layers panel. Undo brings them all back. */
export function deletePicked(): void {
  const ids = multi.ids.filter((id) => project.layers.some((l) => l.id === id))
  for (const id of ids) removeLayer(id)
  project.selectedId = null
  clearMulti()
  toast(keys(`Deleted ${ids.length} layers. Undo (⌘Z) brings them back`))
}

/** The clip picked on the timeline, in a split layer (Delete removes just that part). */
export const clipPick = $state({ layerId: '', index: -1 })

/** The block picked on the Transitions row (only while no layer is selected). */
export const transitionPick = $state({ id: '' })
