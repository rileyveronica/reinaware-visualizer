// Effect preview: a layer shown on top of the canvas while browsing effects,
// without adding it to the project until the user clicks "Add as layer".
import type { Layer } from './project.svelte'
import type { Template } from './templates'

export const preview = $state({
  template: null as Template | null,
  layer: null as Layer | null,
  /** performance.now() when the preview started, so it animates even while paused. */
  started: 0
})

export function showPreview(t: Template): void {
  if (!t.make) return
  preview.template = t
  preview.layer = t.make()
  preview.started = performance.now()
}

export function clearPreview(): void {
  preview.template = null
  preview.layer = null
}
