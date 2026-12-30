// Opening a flipbook saved before the Flipbook screen existed: its drawings become pages.
import { project, makeLayer, layerEnd, type Layer } from '../project.svelte'
import { masks } from '../masks'
import { passLength } from './timing'

/**
 * Drawings (empty layers) become pages. If they had already been made into one Flipbook
 * layer, it's taken apart again: a page for each drawing, looking just as it did, at the
 * same speed and for the same length of video.
 */
export function adoptOldFlipbook(): void {
  const books = project.layers.filter((l) => l.props.frames && l.visible)
  const book = books.length === 1 ? books[0] : undefined
  const whole = book && !book.clips && book.start <= 0.01 && layerEnd(book) >= project.clipLength
  if (book && whole) {
    const mask = masks.get(book.id)
    const { frames, fps, flipMode, ...props } = book.props
    const pages: Layer[] = String(frames)
      .split(',')
      .filter(Boolean)
      .map((assetId, i) =>
        makeLayer('media', `Drawing ${i + 1}`, { ...props, assetId }, { page: true })
      )
    // Erased parts were shared by every drawing.
    if (mask)
      for (const p of pages) {
        const own = document.createElement('canvas')
        own.width = mask.width
        own.height = mask.height
        own.getContext('2d')!.drawImage(mask, 0, 0)
        masks.set(p.id, own)
      }
    // Empty layers left over weren't part of what played.
    const at = project.layers.findIndex((l) => l.id === book.id)
    project.layers.splice(at, 1, ...pages.reverse())
    project.layers = project.layers.filter((l) => l.page || l.kind !== 'blank')
    project.flip.fps = Number(fps) || 8
    project.flip.play = flipMode === 'bounce' ? 'bounce' : 'loop'
    if (flipMode !== 'once' && project.clipLength)
      project.flip.times = Math.min(20, Math.max(1, Math.round(project.clipLength / passLength())))
  } else {
    for (const l of project.layers) if (l.kind === 'blank' && l.visible) l.page = true
  }
  if (!project.layers.some((l) => l.page))
    project.layers.unshift(makeLayer('blank', 'Drawing 1', {}, { page: true }))
}
