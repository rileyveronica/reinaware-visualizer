// Captions: many short pieces of text on one timeline row, all sharing one look.
//
// A captions layer keeps its words in its clips (Clip.text), so splitting, dragging,
// snapping, deleting, undo and saving work the same as for any cut-up layer.
import {
  addLayer,
  clipsOf,
  makeLayer,
  project,
  toast,
  type Clip,
  type Layer
} from './project.svelte'

/** How long a new caption stays on, in seconds. */
const LENGTH = 3
/** The shortest a caption gets when others push against it. */
const LEAST = 0.3

export const NEW_CAPTION = 'Your words here'

/** The caption showing at `t`, or else the one coming next (or the last). */
export function captionAt(layer: Layer, t: number): Clip | undefined {
  const clips = clipsOf(layer)
  return clips.find((c) => t <= c.end) ?? clips.at(-1)
}

/** A captions layer with its first caption at `t`. */
export function makeCaptions(t: number): Layer {
  const start = Math.max(0, Math.min(t, project.duration - LENGTH))
  const end = Math.min(project.duration, start + LENGTH)
  return makeLayer(
    'captions',
    'Captions',
    {},
    { start, end, clips: [{ start, end, trimIn: 0, text: NEW_CAPTION }] }
  )
}

/** Add a caption at `t` (starting a captions layer if there's none). Says which one it is. */
export function addCaption(layer: Layer | null, t: number): { layer: Layer; index: number } | null {
  if (!layer) {
    const made = makeCaptions(t)
    project.selectedId = null
    // With nothing selected it lands on top, so nothing covers the words.
    if (!addLayer(made)) return null
    return { layer: project.layers.find((l) => l.id === made.id)!, index: 0 }
  }
  const clips = clipsOf(layer)
  const next = clips.find((c) => c.start > t)?.start ?? project.duration
  if (next - t < LEAST) {
    toast('There is no room for a caption there. Shorten or move the one next to it')
    return null
  }
  const added: Clip = { start: t, end: Math.min(next, t + LENGTH), trimIn: 0, text: NEW_CAPTION }
  layer.clips = [...clips.map((c) => ({ ...c })), added].sort((a, b) => a.start - b.start)
  layer.start = layer.clips[0].start
  layer.end = layer.clips.at(-1)!.end
  return { layer, index: layer.clips.findIndex((c) => c.start === t) }
}

export interface CaptionRow {
  layer: Layer
  clips: Clip[]
}

/** Every caption as it is now, to slide them from (see slideCaptions). */
export function captionRows(): CaptionRow[] {
  return project.layers
    .filter((l) => l.kind === 'captions')
    .map((layer) => ({ layer, clips: clipsOf(layer).map((c) => ({ ...c })) }))
}

/**
 * Slide the captions that start between `from` and `to` along with the videos under them.
 * Captions they run into get shorter, then move over, so none overlap or get lost.
 */
export function slideCaptions(rows: CaptionRow[], from: number, to: number, by: number): void {
  for (const { layer, clips } of rows) {
    const out = clips.map((c) => {
      const moves = c.start >= from - 1e-6 && c.start < to - 1e-6
      return moves ? { ...c, start: c.start + by, end: c.end + by } : { ...c }
    })
    if (by < 0) {
      let next = Infinity
      for (const c of out.toReversed()) {
        const length = c.end - c.start
        c.end = Math.min(c.end, next)
        if (c.end - c.start < LEAST) c.start = c.end - Math.min(length, LEAST)
        next = c.start
      }
      // Pushed past the very beginning: line them up from there.
      let prev = 0
      for (const c of out) {
        c.start = Math.max(c.start, prev)
        c.end = Math.max(c.end, c.start + 0.1)
        prev = c.end
      }
    } else if (by > 0) {
      let prev = 0
      for (const c of out) {
        const length = c.end - c.start
        c.start = Math.max(c.start, prev)
        c.end = Math.max(c.end, c.start + Math.min(length, LEAST))
        prev = c.end
      }
    }
    if (!out.length) continue
    layer.clips = out
    layer.start = out[0].start
    layer.end = out.at(-1)!.end
  }
}
