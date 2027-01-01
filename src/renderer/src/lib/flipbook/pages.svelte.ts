// Working with a flipbook's pages: add, copy, delete, reorder, line up.
import { keys } from '../keys'
import {
  FLIPBOOK_MAX_DRAWINGS,
  FORMATS,
  makeLayer,
  newId,
  nextLayerName,
  project,
  toast,
  type Asset,
  type Layer
} from '../project.svelte'
import { importFiles, pause, seek } from '../media'
import { masks, paints, shiftPaint, touched } from '../masks'
import { clearMulti, multi } from '../selection.svelte'
import { pageAt, pages, startOf } from './timing'

/** The faint copy of the page before, under the one being drawn. Never in the video. */
export const faint = $state({ on: localStorage.getItem('faintPage') !== '0' })

export function setFaint(on: boolean): void {
  faint.on = on
  localStorage.setItem('faintPage', on ? '1' : '0')
}

/** The window for making pages from a photo. */
export const pageImport = $state({ file: null as File | null })

/** The page being worked on: the selected one, or the one showing. */
export function currentPage(): Layer | undefined {
  const all = pages()
  return all.find((p) => p.id === project.selectedId) ?? pageAt(project.time) ?? all[0]
}

/** The page to show faintly under the current one, or undefined. */
export function faintPage(): Layer | undefined {
  if (!project.flipbook || !faint.on || project.playing) return undefined
  const all = pages()
  return all[all.findIndex((p) => p.id === pageAt(project.time)?.id) - 1]
}

// ---- Moving between pages ------------------------------------------------------------

/** Show a page and select it. */
export function goToPage(page: Layer): void {
  if (project.playing) pause()
  project.selectedId = page.id
  seek(startOf(page) + 1e-4)
}

export function stepPage(by: 1 | -1): void {
  const all = pages()
  const now = pageAt(project.time)
  const next = all[all.findIndex((p) => p.id === now?.id) + by]
  if (next) goToPage(next)
}

/** Stop playing on the page that's showing, so a brush stroke lands on the page you see. */
export function stopOnPage(): void {
  pause()
  const page = pageAt(project.time)
  if (page) goToPage(page)
}

// ---- The order of the layers ----------------------------------------------------------

/** Everything that shows on every page: what's in front of the pages, and what's behind. */
export function everyPage(): { front: Layer[]; behind: Layer[] } {
  const last = project.layers.findLastIndex((l) => l.page)
  const rest = project.layers.map((l, i) => ({ l, i })).filter(({ l }) => !l.page)
  return {
    front: rest.filter(({ i }) => i < last).map(({ l }) => l),
    behind: rest.filter(({ i }) => i >= last).map(({ l }) => l)
  }
}

function arrange(order: Layer[], front: Layer[], behind: Layer[]): void {
  project.layers = [...front, ...[...order].reverse(), ...behind]
}

/** Put pages in this order (playing order). */
function setPages(order: Layer[]): void {
  const { front, behind } = everyPage()
  arrange(order, front, behind)
}

/** Put a layer that shows on every page in front of the drawings, or behind them. */
export function setBehind(layer: Layer, behindPages: boolean): void {
  const { front, behind } = everyPage()
  const without = (list: Layer[]): Layer[] => list.filter((l) => l.id !== layer.id)
  if (behindPages) arrange(pages(), without(front), [layer, ...without(behind)])
  else arrange(pages(), [...without(front), layer], without(behind))
}

/**
 * Move a layer that shows on every page one step up or down. The drawings count as one
 * step: going down from the last one in front puts it behind them, and back up again.
 */
export function moveShared(layer: Layer, by: 1 | -1): void {
  const { front, behind } = everyPage()
  const list: (Layer | null)[] = [...front, null, ...behind] // null: the drawings
  const at = list.findIndex((l) => l?.id === layer.id)
  const to = at + by
  if (at < 0 || to < 0 || to >= list.length) return
  ;[list[at], list[to]] = [list[to], list[at]]
  const drawings = list.indexOf(null)
  arrange(pages(), list.slice(0, drawings) as Layer[], list.slice(drawings + 1) as Layer[])
}

/** Move pages (all of `ids`, keeping their order) so they land at `index`. */
export function movePages(ids: string[], index: number): void {
  const all = pages()
  const moving = all.filter((p) => ids.includes(p.id))
  const before = all.slice(0, index).filter((p) => !ids.includes(p.id))
  const after = all.slice(index).filter((p) => !ids.includes(p.id))
  setPages([...before, ...moving, ...after])
}

// ---- Adding ---------------------------------------------------------------------------

function roomFor(count: number): boolean {
  if (pages().length + count <= FLIPBOOK_MAX_DRAWINGS) return true
  toast(
    `A Flipbook can have up to ${FLIPBOOK_MAX_DRAWINGS} pages. For a longer animation, export this one, then string several together in the Video editor.`
  )
  return false
}

/** Put new pages after the page being worked on, and go to the first of them. */
function insertPages(fresh: Layer[]): void {
  const all = pages()
  const at = all.findIndex((p) => p.id === currentPage()?.id) + 1
  for (const l of fresh) l.page = true
  setPages([...all.slice(0, at), ...fresh, ...all.slice(at)])
  clearMulti()
  const first = project.layers.find((l) => l.id === fresh[0].id)
  if (first) goToPage(first)
}

/** An empty page after this one, with the brush ready. */
export function addEmptyPage(): void {
  if (!roomFor(1)) return
  insertPages([makeLayer('blank', nextLayerName())])
  project.tool = 'brush'
}

/** Empty pages nobody has drawn on. */
const untouched = (p: Layer): boolean => p.kind === 'blank' && !paints.has(p.id)

/** Give new pages numbered names, continuing from the last Drawing number. */
function numbered(layers: Layer[]): void {
  const first = Number(/\d+$/.exec(nextLayerName())?.[0]) || 1
  layers.forEach((l, i) => (l.name = `Drawing ${first + i}`))
}

/**
 * Pages made of pictures, in order. `scale` gives each one's height as a part of the
 * frame's; without it each picture fits the frame. A flipbook with nothing drawn yet
 * loses its empty starting pages.
 */
export function addPictures(assets: Asset[], scale?: (a: Asset) => number): boolean {
  if (pages().every(untouched)) {
    if (assets.length > FLIPBOOK_MAX_DRAWINGS) return roomFor(assets.length)
    const empty = pages().map((p) => p.id)
    project.layers = project.layers.filter((l) => !empty.includes(l.id))
  } else if (!roomFor(assets.length)) return false
  const { width: W, height: H } = FORMATS[project.format]
  const fresh = assets.map((a) =>
    makeLayer('media', '', {
      assetId: a.id,
      fit: 'free',
      blend: 'source-over',
      x: 0.5,
      y: 0.5,
      scale: scale?.(a) ?? Math.min(1, W / H / (a.width / a.height))
    })
  )
  numbered(fresh)
  insertPages(fresh)
  // Ready to move, resize and tilt them.
  project.tool = 'move'
  return true
}

/** Import pictures, each on a page of its own. */
export async function importPictures(files: File[]): Promise<void> {
  const added = (await importFiles(files, { quiet: true })).filter((a) => a.kind === 'image')
  if (!added.length) {
    if (files.length) toast('Pages are made from pictures. Add videos in Assets, as a background')
    return
  }
  if (addPictures(added)) toast(`Added ${added.length} page${added.length === 1 ? '' : 's'}`)
}

/** Make a picture that shows on every page into a page of its own. */
export function makePage(layer: Layer): void {
  if (!roomFor(1)) return
  const all = pages()
  const { front, behind } = everyPage()
  const at = all.findIndex((p) => p.id === pageAt(project.time)?.id) + 1
  layer.page = true
  const rest = (list: Layer[]): Layer[] => list.filter((l) => l.id !== layer.id)
  arrange([...all.slice(0, at), layer, ...all.slice(at)], rest(front), rest(behind))
  goToPage(layer)
}

// ---- Copying and deleting -------------------------------------------------------------

/** The pages picked in the strip, or else the page being worked on. */
export function pickedPages(): Layer[] {
  const picked = pages().filter((p) => multi.ids.includes(p.id))
  if (picked.length > 1) return picked
  const one = currentPage()
  return one ? [one] : []
}

function cloneSheet(c: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = c.width
  out.height = c.height
  out.getContext('2d')!.drawImage(c, 0, 0)
  return out
}

/** A copy of the picked pages right after the last of them. */
export function copyPages(): void {
  const from = pickedPages()
  if (!from.length || !roomFor(from.length)) return
  const fresh = from.map((page) => {
    const copy = { ...($state.snapshot(page) as Layer), id: newId() }
    for (const sheets of [masks, paints]) {
      const sheet = sheets.get(page.id)
      if (sheet) sheets.set(copy.id, cloneSheet(sheet))
    }
    touched.add(copy.id)
    return copy
  })
  numbered(fresh)
  project.maskVersion++
  project.selectedId = from[from.length - 1].id
  insertPages(fresh)
}

/** Delete pages. The next page comes up; the last one left is swapped for an empty one. */
export function deletePages(list: Layer[]): void {
  const ids = list.map((p) => p.id)
  const all = pages()
  const at = all.findIndex((p) => ids.includes(p.id))
  if (at < 0) return
  const left = all.filter((p) => !ids.includes(p.id))
  if (!left.length) left.push(makeLayer('blank', 'Drawing 1', {}, { page: true }))
  setPages(left)
  clearMulti()
  goToPage(pages()[Math.min(at, left.length - 1)])
  if (ids.length > 1) toast(keys(`Deleted ${ids.length} pages. Undo (⌘Z) brings them back`))
}

// ---- Lining up ------------------------------------------------------------------------

/** The middle of what's on a page, in canvas pixels, or null if it's empty. */
function middleOf(page: Layer): { x: number; y: number } | null {
  const { width: W, height: H } = FORMATS[project.format]
  if (page.kind !== 'blank') {
    if (page.props.fit !== 'free') return { x: W / 2, y: H / 2 }
    return { x: Number(page.props.x) * W, y: Number(page.props.y) * H }
  }
  const sheet = paints.get(page.id)
  if (!sheet) return null
  // A small copy is plenty to find the edges of the ink.
  const k = Math.min(1, 480 / Math.max(sheet.width, sheet.height))
  const w = Math.max(1, Math.round(sheet.width * k))
  const h = Math.max(1, Math.round(sheet.height * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(sheet, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  let [x0, y0, x1, y1] = [w, h, -1, -1]
  for (let i = 0; i < w * h; i++) {
    if (px[i * 4 + 3] < 20) continue
    const x = i % w
    const y = (i - x) / w
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  return x1 < 0 ? null : { x: ((x0 + x1 + 1) / 2 / w) * W, y: ((y0 + y1 + 1) / 2 / h) * H }
}

/** Move what's on a page so its middle sits where the page before has its middle. */
export function lineUp(page: Layer): void {
  const all = pages()
  const before = all[all.findIndex((p) => p.id === page.id) - 1]
  if (!before) return
  const to = middleOf(before)
  const from = middleOf(page)
  if (!to || !from) {
    toast('Draw on both pages first, then line them up')
    return
  }
  const { width: W, height: H } = FORMATS[project.format]
  if (page.kind === 'blank') {
    shiftPaint(page.id, (to.x - from.x) / W, (to.y - from.y) / H)
    return
  }
  page.props.fit = 'free'
  page.props.x = to.x / W
  page.props.y = to.y / H
}
