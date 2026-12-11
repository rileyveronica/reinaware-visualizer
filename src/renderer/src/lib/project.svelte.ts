// Shared editor state. Svelte 5 runes make every field reactive for all components.

export type LayerKind = 'video' | 'image' | 'pulse' | 'dark' | 'text'

export type Props = Record<string, number | string>

export interface Layer {
  id: string
  kind: LayerKind
  name: string
  visible: boolean
  /** Seconds on the timeline. `end` of null means "until the end of the song". */
  start: number
  end: number | null
  props: Props
}

export interface AudioTrack {
  name: string
  url: string
  peaks: number[]
}

export type Format = '16:9' | '9:16' | '1:1'

export const FORMATS: Record<Format, { width: number; height: number; label: string }> = {
  '16:9': { width: 1920, height: 1080, label: 'YouTube 16:9' },
  '9:16': { width: 1080, height: 1920, label: 'Reel 9:16' },
  '1:1': { width: 1080, height: 1080, label: 'Square 1:1' }
}

export const TOOLS = [
  'move',
  'select',
  'lasso',
  'brush',
  'eraser',
  'line',
  'shape',
  'text',
  'neon',
  'eyedropper',
  'zoom'
] as const
export type Tool = (typeof TOOLS)[number]

let nextId = 1
export function newId(): string {
  return `layer-${nextId++}`
}

export const DEFAULT_PROPS: Record<LayerKind, Props> = {
  video: { opacity: 1, fit: 'cover', speed: 1 },
  image: { opacity: 1, fit: 'cover' },
  pulse: {
    shape: 'ring',
    x: 0.5,
    y: 0.5,
    size: 0.45,
    thickness: 0.35,
    glow: 0.7,
    strength: 0.5,
    every: 1,
    color: '#ff2fa6',
    blend: 'screen',
    opacity: 1
  },
  dark: { opacity: 0.45, color: '#000000' },
  text: {
    text: 'Song Title by Artist',
    x: 0.5,
    y: 0.88,
    size: 0.055,
    color: '#ffffff',
    glow: 0.6,
    glowColor: '#3ff0ff',
    opacity: 1
  }
}

export function makeLayer(kind: LayerKind, name: string, extra: Partial<Layer> = {}): Layer {
  return {
    id: newId(),
    kind,
    name,
    visible: true,
    start: 0,
    end: null,
    props: { ...DEFAULT_PROPS[kind] },
    ...extra
  }
}

export const project = $state({
  name: 'Untitled visualizer',
  format: '16:9' as Format,
  /** Index 0 is the top layer, like Photoshop's Layers panel. */
  layers: [makeLayer('text', 'Title text'), makeLayer('pulse', 'Pulse ring')] as Layer[],
  selectedId: null as string | null,
  tool: 'move' as Tool,
  bpm: 120,
  /** Time of the first downbeat, so pulses line up with the song. */
  firstBeat: 0,
  time: 0,
  duration: 30,
  playing: false,
  audio: null as AudioTrack | null,
  toast: '' as string
})

project.selectedId = project.layers[1].id

export function selectedLayer(): Layer | undefined {
  return project.layers.find((l) => l.id === project.selectedId)
}

export function layerEnd(layer: Layer): number {
  return layer.end ?? project.duration
}

export function isActive(layer: Layer, t: number): boolean {
  return layer.visible && t >= layer.start && t <= layerEnd(layer)
}

/**
 * 0..1 envelope that jumps to 1 on each pulse and decays quickly.
 * `every` is how many beats between pulses (1 = every beat, 2 = half time, 4 = every bar).
 */
export function beatEnvelope(t: number, every: number): number {
  const beatLength = 60 / project.bpm
  const period = beatLength * every
  const since = t - project.firstBeat
  if (since < 0) return 0
  const phase = (since % period) / beatLength
  return Math.exp(-phase * 5)
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(message: string): void {
  project.toast = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (project.toast = ''), 2600)
}

export function addLayer(layer: Layer): void {
  // New effect layers go on top; backgrounds (video/image) go to the bottom.
  if (layer.kind === 'video' || layer.kind === 'image') project.layers.push(layer)
  else project.layers.unshift(layer)
  project.selectedId = layer.id
}

export function removeLayer(id: string): void {
  const i = project.layers.findIndex((l) => l.id === id)
  if (i === -1) return
  project.layers.splice(i, 1)
  // Don't auto-select another layer, so pressing Delete twice can't remove a second one.
  if (project.selectedId === id) project.selectedId = null
}

export function moveLayer(id: string, delta: -1 | 1): void {
  const i = project.layers.findIndex((l) => l.id === id)
  const j = i + delta
  if (i === -1 || j < 0 || j >= project.layers.length) return
  const [layer] = project.layers.splice(i, 1)
  project.layers.splice(j, 0, layer)
}

export function formatTime(t: number, withFraction = true): string {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  const whole = Math.floor(s).toString().padStart(2, '0')
  if (!withFraction) return `${m}:${whole}`
  const frac = Math.floor((s % 1) * 100)
    .toString()
    .padStart(2, '0')
  return `${m.toString().padStart(2, '0')}:${whole}.${frac}`
}
