// Which page of a flipbook shows when. Pages are layers marked `page`; everything else in
// the project (a background, text, effects) shows on every page.
import { project, type Layer } from '../project.svelte'

/** Pages a second, how they play, and how many times over in the video. */
export interface FlipSettings {
  fps: number
  play: 'loop' | 'bounce'
  times: number
  /** The color behind the drawings. */
  paper: string
}

export function flipDefaults(): FlipSettings {
  return { fps: 8, play: 'loop', times: 1, paper: '#000000' }
}

/** The pages in playing order. (Layers are kept top first, and the bottom page plays first.) */
export function pages(): Layer[] {
  if (!project.flipbook) return []
  return project.layers.filter((l) => l.page).reverse()
}

/** How many counts a page stays (1 = one flip at the flipbook's speed). */
export function holdOf(page: Layer): number {
  return Math.max(1, Math.round(page.hold ?? 1))
}

/** The pages as one time through plays them: back and forth adds the way back. */
function sequence(): Layer[] {
  const all = pages()
  if (project.flip.play !== 'bounce' || all.length < 3) return all
  return [...all, ...all.slice(1, -1).reverse()]
}

const countOf = (list: Layer[]): number => list.reduce((sum, p) => sum + holdOf(p), 0)

/** Seconds one time through takes. */
export function passLength(): number {
  return countOf(sequence()) / project.flip.fps
}

/** Seconds the finished video lasts. */
export function flipLength(): number {
  return passLength() * project.flip.times
}

/** Where in the song the flipbook starts (0 without one). */
export function flipStart(): number {
  if (!project.audio) return 0
  return Math.min(Math.max(0, project.clipStart), Math.max(0, project.duration - 1))
}

/** The page showing at time `t`. */
export function pageAt(t: number): Layer | undefined {
  const list = sequence()
  const total = countOf(list)
  if (!total) return undefined
  // (The tiny extra keeps 3/8 of a second from landing a hair before page 4.)
  const count = Math.floor(Math.max(0, t - flipStart()) * project.flip.fps + 1e-6) % total
  let end = 0
  for (const page of list) {
    end += holdOf(page)
    if (count < end) return page
  }
  return undefined
}

/** When a page first shows. */
export function startOf(page: Layer): number {
  let counts = 0
  for (const p of pages()) {
    if (p.id === page.id) break
    counts += holdOf(p)
  }
  return flipStart() + counts / project.flip.fps
}

/** Whether a layer is on screen as far as pages go: the page showing now, or not a page. */
export function onThisPage(layer: Layer, t: number): boolean {
  return !project.flipbook || !layer.page || pageAt(t)?.id === layer.id
}
