// Importing files, the playback clock and keeping videos in sync with the song.
import { addLayer, makeLayer, project, toast, type Layer } from './project.svelte'

/** Loaded media elements, kept outside reactive state (DOM elements shouldn't be proxied). */
export const mediaElements = new Map<string, HTMLVideoElement | HTMLImageElement>()

/** File paths on disk, by layer id or 'audio'. Needed later for ffmpeg export. */
export const sourcePaths = new Map<string, string>()

const audio = new Audio()
audio.preload = 'auto'

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

function pathFor(file: File): string {
  try {
    return window.api.getPathForFile(file)
  } catch {
    return ''
  }
}

async function computePeaks(buffer: ArrayBuffer, buckets = 2400): Promise<number[]> {
  const ctx = new AudioContext()
  try {
    const decoded = await ctx.decodeAudioData(buffer)
    const data = decoded.getChannelData(0)
    const size = Math.max(1, Math.floor(data.length / buckets))
    const peaks: number[] = []
    for (let i = 0; i < buckets; i++) {
      let max = 0
      const end = Math.min(data.length, (i + 1) * size)
      for (let j = i * size; j < end; j += 4) {
        const v = Math.abs(data[j])
        if (v > max) max = v
      }
      peaks.push(max)
    }
    const top = Math.max(...peaks, 0.0001)
    return peaks.map((p) => p / top)
  } finally {
    void ctx.close()
  }
}

async function importAudio(file: File): Promise<void> {
  if (/\.aiff?$/i.test(file.name)) {
    throw new Error("AIFF isn't supported yet. Bounce a WAV or MP3 from Logic instead")
  }
  pause()
  const url = URL.createObjectURL(file)
  audio.src = url
  await new Promise<void>((resolve, reject) => {
    audio.onloadedmetadata = (): void => resolve()
    audio.onerror = (): void => reject(new Error('Could not read this audio file'))
  })
  const peaks = await computePeaks(await file.arrayBuffer())
  if (project.audio) URL.revokeObjectURL(project.audio.url)
  project.audio = { name: file.name, url, peaks }
  project.duration = audio.duration
  project.name = stripExtension(file.name)
  sourcePaths.set('audio', pathFor(file))
  seek(0)
  toast(`Song loaded: ${file.name}`)
}

/** Remove the song. Playback falls back to a 30-second timer. */
export function removeAudio(): void {
  pause()
  if (project.audio) URL.revokeObjectURL(project.audio.url)
  audio.removeAttribute('src')
  audio.load()
  project.audio = null
  project.duration = 30
  sourcePaths.delete('audio')
  seek(Math.min(project.time, project.duration))
  toast('Song removed')
}

async function importVideo(file: File): Promise<void> {
  const video = document.createElement('video')
  video.src = URL.createObjectURL(file)
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.preload = 'auto'
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = (): void => resolve()
    video.onerror = (): void => reject(new Error('Could not play this video file'))
  })
  const layer = makeLayer('video', stripExtension(file.name))
  mediaElements.set(layer.id, video)
  sourcePaths.set(layer.id, pathFor(file))
  addLayer(layer)
  syncVideos(true)
  toast(`Video added: ${file.name}`)
}

async function importImage(file: File): Promise<void> {
  const img = new Image()
  img.src = URL.createObjectURL(file)
  await img.decode()
  const layer = makeLayer('image', stripExtension(file.name))
  mediaElements.set(layer.id, img)
  sourcePaths.set(layer.id, pathFor(file))
  addLayer(layer)
  toast(`Image added: ${file.name}`)
}

export async function importFiles(files: FileList | File[]): Promise<void> {
  for (const file of Array.from(files)) {
    try {
      if (file.type.startsWith('audio/')) await importAudio(file)
      else if (file.type.startsWith('video/')) await importVideo(file)
      else if (file.type.startsWith('image/')) await importImage(file)
      else toast(`Can't use ${file.name} yet: try a video, image or audio file`)
    } catch (err) {
      toast(`${file.name}: ${(err as Error).message}`)
    }
  }
}

export function forgetLayerMedia(layer: Layer): void {
  const el = mediaElements.get(layer.id)
  if (el instanceof HTMLVideoElement) el.pause()
  if (el) URL.revokeObjectURL(el.src)
  mediaElements.delete(layer.id)
  sourcePaths.delete(layer.id)
}

// ---- Playback clock -------------------------------------------------------
// With a song loaded, the <audio> element is the master clock. Without one,
// a simple timer drives playback so effects can still be previewed.

let lastTick = 0

function videoTimeFor(video: HTMLVideoElement, t: number): number {
  return video.duration > 0 ? t % video.duration : 0
}

function syncVideos(force = false): void {
  for (const layer of project.layers) {
    const el = mediaElements.get(layer.id)
    if (!(el instanceof HTMLVideoElement)) continue
    el.playbackRate = Number(layer.props.speed) || 1
    const local = (project.time - layer.start) * el.playbackRate
    const target = videoTimeFor(el, Math.max(0, local))
    if (force || Math.abs(el.currentTime - target) > 0.25) el.currentTime = target
    if (project.playing && el.paused) void el.play()
    if (!project.playing && !el.paused) el.pause()
  }
}

function tick(now: number): void {
  if (!project.playing) return
  if (project.audio) {
    project.time = audio.currentTime
    if (audio.ended) pause()
  } else {
    project.time += (now - lastTick) / 1000
    if (project.time >= project.duration) project.time = 0
  }
  lastTick = now
  syncVideos()
  requestAnimationFrame(tick)
}

export function play(): void {
  if (project.playing) return
  project.playing = true
  if (project.audio) {
    if (project.time >= project.duration - 0.05) seek(0)
    audio.currentTime = project.time
    void audio.play()
  }
  lastTick = performance.now()
  syncVideos(true)
  requestAnimationFrame(tick)
}

export function pause(): void {
  project.playing = false
  audio.pause()
  syncVideos()
}

export function togglePlay(): void {
  if (project.playing) pause()
  else play()
}

export function seek(t: number): void {
  project.time = Math.min(Math.max(0, t), project.duration)
  if (project.audio) audio.currentTime = project.time
  syncVideos(true)
}

// ---- Tap tempo -------------------------------------------------------------
let taps: number[] = []
export function tapTempo(): void {
  const now = performance.now()
  taps = taps.filter((t) => now - t < 2500)
  taps.push(now)
  if (taps.length >= 3) {
    const gaps = taps.slice(1).map((t, i) => t - taps[i])
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length
    project.bpm = Math.round(60000 / avg)
  }
}
