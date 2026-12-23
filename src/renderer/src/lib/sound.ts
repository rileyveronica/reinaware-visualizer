// The sound of the videos on the timeline: when each one is heard, and how loud.
// The preview (media.ts) and the export (main/soundmix.ts) both follow these pieces.
import {
  songLength,
  songOffset,
  clipEdges,
  clipRange,
  clipsOf,
  FADE_DEFAULT,
  layerAsset,
  loops,
  project,
  shownClips,
  transitionsOf,
  type Edge,
  type Layer
} from './project.svelte'

export interface SoundPiece {
  /** When it's heard, in timeline seconds. */
  start: number
  end: number
  /** Where in the video's own sound it starts, in seconds, and how fast it plays. */
  from: number
  rate: number
  /** 0..1 */
  volume: number
  /** The video's length if it starts over when it runs out, else 0. */
  loop: number
  /** Seconds it takes to rise at the start and die away at the end. */
  fadeIn: number
  fadeOut: number
}

/** Whether a layer can be heard: a narration, or a video (a Flipbook's background is silent). */
export function hasSound(layer: Layer): boolean {
  if (layer.kind === 'narration') return true
  return layer.kind === 'media' && layer.props.isVideo === 1 && !project.flipbook
}

export function isMuted(layer: Layer): boolean {
  return Number(layer.props.muted ?? 1) === 1
}

/** The parts of a layer's sound that are heard. It fades wherever the picture does. */
export function soundPieces(layer: Layer): SoundPiece[] {
  const duration = layerAsset(layer)?.duration ?? 0
  const volume = Math.min(1, Math.max(0, Number(layer.props.volume ?? 1)))
  if (!hasSound(layer) || !layer.visible || isMuted(layer) || !volume || !duration) return []
  const rate = Number(layer.props.speed) || 1
  const again = loops(layer)
  const clips = clipsOf(layer)
  const shown = shownClips(layer)
  const { in: before, out: after } = transitionsOf(layer)
  const length = layer.props.fade === undefined ? FADE_DEFAULT : Number(layer.props.fade) || 0
  const fade = (e: Edge): number => {
    const fx = e === 'open' ? (layer.props.edgeFx ?? 'fade') : (layer.props.joinFx ?? 'none')
    return (e === 'open' || e === 'join') && fx !== 'none' ? length : 0
  }
  const out: SoundPiece[] = []
  clips.forEach((c, i) => {
    let { start, end } = shown[i]
    let from = c.trimIn + (start - c.start) * rate
    // A crossfade shows the first frame early when nothing was trimmed: no sound yet.
    if (from < 0) {
      start -= from / rate
      from = 0
    }
    if (!again) end = Math.min(end, start + (duration - from) / rate)
    if (end - start < 0.01) return
    const edge = clipEdges(layer, i)
    const rises = i === 0 && before ? before[1].to - start : fade(edge.start)
    const falls = i === clips.length - 1 && after ? end - after[1].from : fade(edge.end)
    out.push({
      start,
      end,
      from: again ? from % duration : from,
      rate,
      volume,
      loop: again ? duration : 0,
      fadeIn: Math.max(0, rises),
      fadeOut: Math.max(0, falls)
    })
  })
  return out
}

/** Seconds the song takes to die away when an edit ends before it does. */
const SONG_FADE = 2

/** When the song stops, and how long it fades before that (0: it plays to its own end). */
export function songEnd(): { end: number; fadeOut: number } {
  const { end } = clipRange()
  const own = project.videoEdit ? songLength() - songOffset() : project.duration
  const cut = project.videoEdit && !!project.audio && end < own - 0.05
  return cut ? { end, fadeOut: Math.min(SONG_FADE, end) } : { end: own, fadeOut: 0 }
}

/** How loud the song is at `t`: 0 to 1. */
export function songLoudness(t: number): number {
  const { end, fadeOut } = songEnd()
  const fall = fadeOut > 0 ? Math.min(1, Math.max(0, (end - t) / fadeOut)) : 1
  return project.songVolume * fall
}

/** How loud a layer is at `t`: 0 (silent) to 1. */
export function loudness(layer: Layer, t: number): number {
  const p = soundPieces(layer).find((p) => t >= p.start && t < p.end)
  if (!p) return 0
  const rise = p.fadeIn > 0 ? Math.min(1, (t - p.start) / p.fadeIn) : 1
  const fall = p.fadeOut > 0 ? Math.min(1, (p.end - t) / p.fadeOut) : 1
  return p.volume * rise * fall
}
