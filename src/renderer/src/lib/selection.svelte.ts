// Several layers selected at once in the Layers panel (Cmd/Ctrl-click or Shift-click), for Merge.
export const multi = $state({ ids: [] as string[] })

export function clearMulti(): void {
  multi.ids = []
}
