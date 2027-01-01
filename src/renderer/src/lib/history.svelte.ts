// Undo and redo.
//
// After each change settles (a slider drag, a brush stroke, adding a layer), a snapshot
// of the project is kept: layers, settings, selection, and the erased areas and paint.
// Undo puts the previous snapshot back. Assets in the library aren't part of it: undo
// never re-imports or forgets files.
import { untrack } from 'svelte'
import {
  project,
  type Format,
  type Layer,
  type ProjectType,
  type Transition
} from './project.svelte'
import type { FlipSettings } from './flipbook/timing'
import { masks, paints, touched } from './masks'
import { fitTimeline, removeAudio, syncVideos, useAsSong } from './media'

/** How many steps back you can go. */
const LIMIT = 60
/** Changes this close together count as one step (a whole slider drag or stroke). */
const SETTLE_MS = 450

interface Snapshot {
  key: string
  name: string
  format: Format
  type: ProjectType
  clipStart: number
  clipLength: number
  flip: FlipSettings
  bpm: number
  firstBeat: number
  layers: Layer[]
  transitions: Transition[]
  songVolume: number
  songStart: number
  /** The video whose sound is the song (see videoIsReel in media.ts), or null. */
  videoSong: string | null
  selectedId: string | null
  /** Copies of each sheet. Unchanged sheets share the copy from the step before. */
  masks: Map<string, HTMLCanvasElement>
  paints: Map<string, HTMLCanvasElement>
}

export const history = $state({ canUndo: false, canRedo: false })

const past: Snapshot[] = []
const future: Snapshot[] = []
let current: Snapshot | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let restoring = false
let held = false

/** Hold undo steps while something slow finishes, so all of it is one step. */
export function holdHistory(on: boolean): void {
  held = on
  if (!on) noteHistory()
}

/** The song, if it's the sound of a video. Undo brings that and its video back together. */
function videoSong(): string | null {
  const id = project.audio?.assetId
  return project.assets.some((a) => a.id === id && a.kind === 'video') ? id! : null
}

/** Everything an undo step covers, as a string, to tell whether anything changed. */
export function historyKey(): string {
  return JSON.stringify([
    project.name,
    project.format,
    project.type,
    project.clipStart,
    project.clipLength,
    project.flip,
    project.bpm,
    project.firstBeat,
    project.layers,
    project.transitions,
    project.songVolume,
    project.songStart,
    project.maskVersion
  ])
}

function copy(c: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = c.width
  out.height = c.height
  out.getContext('2d')!.drawImage(c, 0, 0)
  return out
}

function copySheets(
  live: Map<string, HTMLCanvasElement>,
  before: Map<string, HTMLCanvasElement> | undefined
): Map<string, HTMLCanvasElement> {
  // Snapshots are never shown directly, so a plain (non-reactive) Map is right here.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const out = new Map<string, HTMLCanvasElement>()
  for (const [id, c] of live) {
    const prev = before?.get(id)
    out.set(id, prev && !touched.has(id) ? prev : copy(c))
  }
  return out
}

function take(): Snapshot {
  const snap: Snapshot = {
    key: historyKey(),
    name: project.name,
    format: project.format,
    type: project.type,
    clipStart: project.clipStart,
    clipLength: project.clipLength,
    flip: { ...project.flip },
    bpm: project.bpm,
    firstBeat: project.firstBeat,
    layers: $state.snapshot(project.layers) as Layer[],
    transitions: $state.snapshot(project.transitions),
    songVolume: project.songVolume,
    songStart: project.songStart,
    videoSong: videoSong(),
    selectedId: project.selectedId,
    masks: copySheets(masks, current?.masks),
    paints: copySheets(paints, current?.paints)
  }
  touched.clear()
  return snap
}

function update(): void {
  history.canUndo = past.length > 0
  history.canRedo = future.length > 0
}

/** Keep a new step now, if anything changed since the last one. */
function commit(): void {
  clearTimeout(timer)
  timer = undefined
  if (!current) return
  if (historyKey() === current.key) return
  past.push(current)
  if (past.length > LIMIT) past.shift()
  future.length = 0
  current = take()
  update()
}

/** Called whenever the project changes; groups quick changes into one step. */
export function noteHistory(): void {
  if (restoring || held) return
  if (!current) {
    current = take()
    return
  }
  clearTimeout(timer)
  timer = setTimeout(commit, SETTLE_MS)
}

/** Start over with no history (new project, opened project, restored work). */
export function resetHistory(): void {
  clearTimeout(timer)
  timer = undefined
  past.length = 0
  future.length = 0
  touched.clear()
  current = take()
  update()
}

function apply(snap: Snapshot): void {
  restoring = true
  project.name = snap.name
  project.format = snap.format
  project.type = snap.type
  project.clipStart = snap.clipStart
  project.clipLength = snap.clipLength
  project.flip = { ...snap.flip }
  project.bpm = snap.bpm
  project.firstBeat = snap.firstBeat
  project.layers = structuredClone(snap.layers)
  project.transitions = structuredClone(snap.transitions)
  project.songVolume = snap.songVolume
  project.songStart = snap.songStart
  const now = videoSong()
  if (now && now !== snap.videoSong) removeAudio()
  const back = project.assets.find((a) => a.id === snap.videoSong)
  if (back && !project.audio) {
    // (Making it the song renames the project.)
    void useAsSong(back, { keepTempo: true }).then(() => (project.name = snap.name))
  }
  fitTimeline()
  // Keep the selection only if that layer still exists.
  project.selectedId = project.layers.some((l) => l.id === snap.selectedId) ? snap.selectedId : null
  // The live sheets get drawn on, so they're fresh copies of the saved ones.
  masks.clear()
  paints.clear()
  for (const [id, c] of snap.masks) masks.set(id, copy(c))
  for (const [id, c] of snap.paints) paints.set(id, copy(c))
  touched.clear()
  project.maskVersion++
  // maskVersion moved on, so store the key as it is now.
  snap.key = untrack(historyKey)
  current = snap
  restoring = false
  update()
  // Video layers may have come back or gone: start or stop their playback to match.
  syncVideos(true)
}

export function undo(): void {
  commit()
  const snap = past.pop()
  if (!snap || !current) return
  future.push(current)
  apply(snap)
}

export function redo(): void {
  commit()
  const snap = future.pop()
  if (!snap || !current) return
  past.push(current)
  apply(snap)
}
