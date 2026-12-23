// Several layers selected at once in the Layers panel (Cmd/Ctrl-click or Shift-click), for Merge.
export const multi = $state({ ids: [] as string[] })

export function clearMulti(): void {
  multi.ids = []
}

/** The clip picked on the timeline, in a split layer (Delete removes just that part). */
export const clipPick = $state({ layerId: '', index: -1 })

/** The block picked on the Transitions row (only while no layer is selected). */
export const transitionPick = $state({ id: '' })
