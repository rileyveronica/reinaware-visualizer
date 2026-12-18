// The Assets library (imported files), the song, the playback clock and video sync.
import {
  addLayer,
  assetById,
  clipRange,
  clipsOf,
  FORMATS,
  isActive,
  makeLayer,
  newId,
  project,
  toast,
  videoTime,
  type Asset,
  type Layer
} from './project.svelte'
import { clearMask } from './masks'
import { detectTempo, readTagBpm, type Tempo } from './tempo'

/** Loaded media elements by asset id, kept outside reactive state. */
export const mediaElements = new Map<string, HTMLVideoElement | HTMLImageElement>()

/** File paths on disk by asset id. Needed later for ffmpeg export. */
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

function thumbnail(el: CanvasImageSource, w: number, h: number): string {
  const c = document.createElement('canvas')
  const scale = 240 / Math.max(w, h)
  c.width = Math.max(1, Math.round(w * scale))
  c.height = Math.max(1, Math.round(h * scale))
  c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height)
  // PNG keeps transparency (e.g. a heart cut-out); JPEG is smaller for videos.
  return c.toDataURL(el instanceof HTMLImageElement ? 'image/png' : 'image/jpeg', 0.8)
}

/** What's read from a song once: its waveform, and its tempo (null if no steady beat). */
interface SongInfo {
  peaks: number[]
  tempo: Tempo | null
}

async function analyzeSong(buffer: ArrayBuffer): Promise<SongInfo> {
  // Before decoding, which empties the buffer.
  const tagBpm = readTagBpm(buffer)
  const decoded = await decodeSong(buffer)
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
    decoded.getChannelData(i)
  )
  let tempo: Tempo | null = null
  try {
    tempo = detectTempo(channels, decoded.sampleRate, tagBpm)
  } catch {
    // No tempo: the BPM stays as it was, and Tap still works.
  }
  return { peaks: computePeaks(decoded), tempo }
}

async function decodeSong(buffer: ArrayBuffer): Promise<AudioBuffer> {
  const ctx = new AudioContext()
  try {
    return await ctx.decodeAudioData(buffer)
  } finally {
    void ctx.close()
  }
}

function computePeaks(decoded: AudioBuffer, buckets = 2400): number[] {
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
}

/** Waveform and tempo per audio asset, so switching songs back and forth is instant. */
const songCache = new Map<string, SongInfo>()
/** How to read each song's bytes (for its waveform), whether it came from a drop or a saved project. */
const audioData = new Map<string, () => Promise<ArrayBuffer>>()

/** A URL that streams a file on disk into the page (see the main process). */
export function mediaUrl(path: string): string {
  return `reina-media://file/${encodeURIComponent(path)}`
}

/** Streamed files come from another origin; this keeps canvases that draw them usable. */
function allowCanvas(el: HTMLMediaElement | HTMLImageElement, src: string): void {
  if (src.startsWith('reina-media:')) el.crossOrigin = 'anonymous'
}

async function loadVideo(file: File): Promise<Asset> {
  const asset = await loadVideoFrom(URL.createObjectURL(file), file.name)
  // Read only if the video's sound becomes the song (Reel from a video), for the waveform.
  audioData.set(asset.id, () => file.arrayBuffer())
  return asset
}

async function loadVideoFrom(src: string, fileName: string, id?: string): Promise<Asset> {
  const video = document.createElement('video')
  allowCanvas(video, src)
  video.src = src
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.preload = 'auto'
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = (): void => resolve()
    video.onerror = (): void => reject(new Error('Could not play this video file'))
  })
  // Grab a preview frame a little way in (the first frame is often black).
  await new Promise<void>((resolve) => {
    video.onseeked = (): void => resolve()
    video.currentTime = Math.min(1, video.duration / 3)
  })
  const asset: Asset = {
    id: id ?? newId('asset'),
    kind: 'video',
    name: stripExtension(fileName),
    url: video.src,
    thumb: thumbnail(video, video.videoWidth, video.videoHeight),
    width: video.videoWidth,
    height: video.videoHeight,
    duration: video.duration
  }
  video.onseeked = null
  video.currentTime = 0
  mediaElements.set(asset.id, video)
  return asset
}

async function loadImage(file: File): Promise<Asset> {
  return loadImageFrom(URL.createObjectURL(file), file.name)
}

async function loadImageFrom(src: string, fileName: string, id?: string): Promise<Asset> {
  const img = new Image()
  allowCanvas(img, src)
  img.src = src
  await img.decode()
  const asset: Asset = {
    id: id ?? newId('asset'),
    kind: 'image',
    name: stripExtension(fileName),
    url: img.src,
    thumb: thumbnail(img, img.naturalWidth, img.naturalHeight),
    width: img.naturalWidth,
    height: img.naturalHeight,
    duration: 0
  }
  mediaElements.set(asset.id, img)
  return asset
}

async function loadAudio(file: File): Promise<Asset> {
  if (/\.aiff?$/i.test(file.name)) {
    throw new Error("AIFF isn't supported yet. Bounce a WAV or MP3 from Logic instead")
  }
  const asset = await loadAudioFrom(URL.createObjectURL(file), file.name)
  audioData.set(asset.id, () => file.arrayBuffer())
  return asset
}

async function loadAudioFrom(src: string, fileName: string, id?: string): Promise<Asset> {
  const probe = new Audio()
  allowCanvas(probe, src)
  probe.src = src
  await new Promise<void>((resolve, reject) => {
    probe.onloadedmetadata = (): void => resolve()
    probe.onerror = (): void => reject(new Error('Could not read this audio file'))
  })
  const asset: Asset = {
    id: id ?? newId('asset'),
    kind: 'audio',
    name: fileName,
    url: probe.src,
    thumb: '',
    width: 0,
    height: 0,
    duration: probe.duration
  }
  return asset
}

// ---- Loading media for a saved project -----------------------------------------

/** Load a saved asset from its file on disk, keeping its id so layers still point to it. */
export async function loadAssetFromPath(
  id: string,
  kind: Asset['kind'],
  path: string
): Promise<Asset> {
  const src = mediaUrl(path)
  const fileName = path.split(/[\\/]/).pop() ?? path
  let asset: Asset
  if (kind === 'video') {
    asset = await loadVideoFrom(src, fileName, id)
    audioData.set(id, async () => (await fetch(src)).arrayBuffer())
  } else if (kind === 'image') asset = await loadImageFrom(src, fileName, id)
  else {
    asset = await loadAudioFrom(src, fileName, id)
    audioData.set(id, async () => (await fetch(src)).arrayBuffer())
  }
  sourcePaths.set(id, path)
  return asset
}

/** Load an image stored inside the project file (e.g. merged layers). */
export async function loadEmbeddedImage(id: string, name: string, dataUrl: string): Promise<Asset> {
  const asset = await loadImageFrom(dataUrl, name, id)
  sourcePaths.set(id, '')
  return asset
}

/** An image asset as a PNG data URL, for images that only exist in memory (merged layers). */
export function imageAsDataUrl(id: string): string | null {
  const el = mediaElements.get(id)
  if (!(el instanceof HTMLImageElement)) return null
  const c = document.createElement('canvas')
  c.width = el.naturalWidth
  c.height = el.naturalHeight
  c.getContext('2d')!.drawImage(el, 0, 0)
  return c.toDataURL('image/png')
}

/** Drop every loaded file, before opening another project. */
export function forgetAllMedia(): void {
  removeAudio()
  for (const [id, el] of mediaElements) {
    if (el instanceof HTMLVideoElement) {
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
    const asset = assetById(id)
    if (asset?.url.startsWith('blob:')) URL.revokeObjectURL(asset.url)
  }
  mediaElements.clear()
  sourcePaths.clear()
  audioData.clear()
  songCache.clear()
  project.assets = []
}

/** Import files into the Assets library. The first song imported becomes the project's song. */
export async function importFiles(
  files: FileList | File[],
  /** quiet: no "Added to Assets" message per file (the caller says what happened). */
  opts: { quiet?: boolean } = {}
): Promise<Asset[]> {
  const added: Asset[] = []
  for (const file of Array.from(files)) {
    try {
      let asset: Asset
      if (/\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/.test(file.type)) {
        // iPhone photo: convert to JPG first (the JPG goes next to the photo).
        const jpg = await window.api.convertHeic(pathFor(file))
        asset = await loadAssetFromPath(newId('asset'), 'image', jpg)
        toast(`Converted ${file.name} to JPG`)
      } else if (
        file.type.startsWith('audio/') ||
        /\.(wav|mp3|m4a|flac|ogg|aiff?)$/i.test(file.name)
      )
        asset = await loadAudio(file)
      else if (file.type.startsWith('video/')) asset = await loadVideo(file)
      else if (file.type.startsWith('image/')) asset = await loadImage(file)
      else {
        toast(`Can't use ${file.name} yet: try a video, image or audio file`)
        continue
      }
      // (A converted photo already points to its JPG.)
      if (!sourcePaths.has(asset.id)) sourcePaths.set(asset.id, pathFor(file))
      project.assets.push(asset)
      added.push(asset)
      if (asset.kind === 'audio' && !project.audio) await useAsSong(asset)
      else if (!opts.quiet) toast(`Added to Assets: ${file.name}`)
    } catch (err) {
      toast(`${file.name}: ${(err as Error).message}`)
    }
  }
  return added
}

// ---- Using assets in layers --------------------------------------------------

/** Size an image or video so it fits nicely the first time it's placed. */
function defaultScale(asset: Asset): number {
  const frame = FORMATS[project.format]
  // `scale` is the layer's height as a fraction of the canvas height.
  const fitH = Math.min(1, (frame.width / frame.height) * (asset.height / asset.width))
  return Math.min(0.5, fitH)
}

/** Put an image or video into a layer (turning an empty layer into a media layer). */
// ---- Video limit ----
// Each video decodes live during preview. 1080p uses one slot, anything bigger
// (1440p, 4K) uses two, so four 1080p videos or two 4K videos fit at a time.
export const VIDEO_SLOTS = 4

export function videoSlots(asset: Asset): number {
  return asset.width * asset.height > 1920 * 1080 * 1.2 ? 2 : 1
}

export function isLarge(asset: Asset): boolean {
  return videoSlots(asset) > 1
}

/** Slots used by videos in layers, not counting `except` (a layer about to change). */
export function videoSlotsUsed(except?: Layer): number {
  let used = 0
  for (const l of project.layers) {
    if (l === except || l.kind !== 'media') continue
    const a = assetById(String(l.props.assetId))
    if (a?.kind === 'video') used += videoSlots(a)
  }
  return used
}

/** Whether a video fits in the remaining slots; explains why not if it doesn't. */
export function canUseVideo(asset: Asset, replacing?: Layer): boolean {
  if (asset.kind !== 'video') return true
  if (videoSlotsUsed(replacing) + videoSlots(asset) <= VIDEO_SLOTS) return true
  toast(
    isLarge(asset)
      ? 'No room for another 4K video: the limit is two 4K or four 1080p videos at a time. Remove a video layer, or use a 1080p version (4K counts as two).'
      : 'That is the most videos the preview can play smoothly: four 1080p, or two 4K. Remove a video layer to add this one.'
  )
  return false
}

export function useAssetInLayer(layer: Layer, asset: Asset, at?: { x: number; y: number }): void {
  if (asset.kind === 'audio') {
    void useAsSong(asset)
    return
  }
  if (!canUseVideo(asset, layer)) return
  const wasMedia = layer.kind === 'media'
  const fillsFrame =
    asset.kind === 'video' &&
    !at &&
    !project.layers.some((l) => l !== layer && l.kind === 'media' && l.props.fit === 'cover')
  const keep = wasMedia ? layer.props : {}
  layer.kind = 'media'
  layer.props = {
    ...makeLayer('media', '').props,
    ...keep,
    assetId: asset.id,
    isVideo: asset.kind === 'video' ? 1 : 0,
    fit: fillsFrame ? 'cover' : 'free',
    // Effect loops (sparkles, light leaks) usually sit on black: Screen hides the black.
    blend: asset.kind === 'video' && !fillsFrame ? 'screen' : 'source-over',
    scale: defaultScale(asset),
    x: at?.x ?? 0.5,
    y: at?.y ?? 0.5
  }
  if (!wasMedia || layer.name === 'Empty layer') layer.name = asset.name
  clearMask(layer.id)
  project.selectedId = layer.id
  syncVideos(true)
  if (asset.kind === 'image' && !drawingTipShown) {
    drawingTipShown = true
    toast(
      'Photo of a drawing? Properties has a pink "Remove white background" button to make the paper see-through.'
    )
  }
}

/** The tip about removing a drawing's paper shows once per session. */
let drawingTipShown = false

/** Add an asset as a new layer above the selected one. */
export function addAssetLayer(asset: Asset, at?: { x: number; y: number }): void {
  if (asset.kind === 'audio') {
    void useAsSong(asset)
    return
  }
  if (!canUseVideo(asset)) return
  const layer = makeLayer('blank', asset.name)
  const drawing = project.selectedId
  if (!addLayer(layer)) return
  // Work on the reactive copy now stored in project.layers.
  useAssetInLayer(
    project.layers.find((l) => l.id === layer.id)!,
    asset,
    at
  )
  if (project.flipbook) {
    // In a flipbook a picture or video is the background: under every drawing, and
    // the drawing you were on stays selected so you can keep drawing.
    const i = project.layers.findIndex((l) => l.id === layer.id)
    project.layers.push(...project.layers.splice(i, 1))
    if (drawing) project.selectedId = drawing
  }
}

export function removeAsset(id: string): void {
  const asset = assetById(id)
  if (!asset) return
  for (const layer of project.layers) {
    if (layer.kind === 'media' && layer.props.assetId === id) {
      layer.kind = 'blank'
      layer.props = makeLayer('blank', '').props
    }
  }
  if (project.audio?.assetId === id) removeAudio()
  const el = mediaElements.get(id)
  if (el instanceof HTMLVideoElement) el.pause()
  URL.revokeObjectURL(asset.url)
  mediaElements.delete(id)
  sourcePaths.delete(id)
  audioData.delete(id)
  songCache.delete(id)
  project.assets = project.assets.filter((a) => a.id !== id)
}

// ---- The song -------------------------------------------------------------------

/**
 * Make an asset the song. Its tempo and first beat are found and set, unless `keepTempo`
 * (opening a saved project keeps the tempo saved with it).
 */
export async function useAsSong(asset: Asset, { keepTempo = false } = {}): Promise<void> {
  pause()
  allowCanvas(audio, asset.url)
  audio.src = asset.url
  await new Promise<void>((resolve, reject) => {
    audio.onloadedmetadata = (): void => resolve()
    audio.onerror = (): void => reject(new Error('Could not read this audio file'))
  })
  let info = songCache.get(asset.id)
  if (!info) {
    const read = audioData.get(asset.id)
    try {
      info = read ? await analyzeSong(await read()) : { peaks: [], tempo: null }
    } catch {
      // No waveform (e.g. a video without a sound track): the song still plays and exports.
      info = { peaks: [], tempo: null }
    }
    songCache.set(asset.id, info)
  }
  const { peaks, tempo } = info
  if (tempo && !keepTempo) {
    project.bpm = tempo.bpm
    project.firstBeat = tempo.firstBeat
  }
  project.audio = { assetId: asset.id, name: asset.name, peaks }
  project.duration = audio.duration
  project.name = stripExtension(asset.name)
  seek(clipRange().start)
  if (asset.kind === 'video' && !peaks.length) {
    toast(
      `${asset.name} seems to have no sound. Add the song from Assets, or drop it on the timeline`
    )
  } else if (keepTempo) toast(`Song: ${asset.name}`)
  else if (tempo) toast(`Song: ${asset.name} · ${tempo.bpm} BPM`)
  else toast(`Song: ${asset.name} · no steady beat found: press Tap along with it to set the BPM`)
}

/** Remove the song. Playback falls back to a 30-second timer. */
export function removeAudio(): void {
  pause()
  audio.removeAttribute('src')
  audio.load()
  project.audio = null
  project.duration = noSongLength()
  seek(Math.min(project.time, project.duration))
}

// ---- Playback clock -------------------------------------------------------
// With a song loaded, the <audio> element is the master clock. Without one,
// a simple timer drives playback so effects can still be previewed.

let lastTick = 0

/** Without a song, the timeline is 30 seconds, or long enough for the clip. */
export function noSongLength(): number {
  return Math.max(30, project.type === 'video' ? 0 : project.clipLength)
}

/**
 * Which layer each video follows at time `t`. One video file has one player, so when
 * several layers use the same video (a clip copied to play again later), the player
 * follows the one on screen; with none on screen, the next one coming up, so it's
 * already waiting at that clip's first frame when the cut arrives.
 */
export function videoLeads(t: number): Map<string, { layer: Layer; showing: boolean }> {
  const leads = new Map<string, { layer: Layer; showing: boolean }>()
  const next = (l: Layer): number => clipsOf(l).find((c) => c.start > t)?.start ?? Infinity
  for (const layer of project.layers) {
    if (layer.kind !== 'media' || !layer.visible) continue
    const id = String(layer.props.assetId)
    if (!(mediaElements.get(id) instanceof HTMLVideoElement)) continue
    const showing = isActive(layer, t)
    const best = leads.get(id)
    const better =
      !best ||
      (showing && !best.showing) ||
      (!showing && !best.showing && next(layer) < next(best.layer))
    if (better) leads.set(id, { layer, showing })
  }
  return leads
}

export function syncVideos(force = false): void {
  for (const [id, { layer, showing }] of videoLeads(project.time)) {
    const el = mediaElements.get(id) as HTMLVideoElement
    el.playbackRate = Number(layer.props.speed) || 1
    const target = videoTime(layer, project.time, el.duration)
    if (force || Math.abs(el.currentTime - target) > 0.25) el.currentTime = target
    // Off screen, it waits paused on the clip's first frame.
    const run = project.playing && showing
    if (run && el.paused) void el.play()
    if (!run && !el.paused) el.pause()
  }
}

function tick(now: number): void {
  if (!project.playing) return
  const { start, end } = clipRange()
  // A Canvas or TikTok/Reel loops its clip, like it will play on the phone.
  const loops = project.type !== 'video'
  if (project.audio) {
    project.time = audio.currentTime
    if (loops && project.time >= end) {
      audio.currentTime = start
      project.time = start
      syncVideos(true)
    } else if (audio.ended) pause()
  } else {
    project.time += (now - lastTick) / 1000
    if (project.time >= end) project.time = start
  }
  lastTick = now
  syncVideos()
  requestAnimationFrame(tick)
}

export function play(): void {
  if (project.playing) return
  project.playing = true
  const { start, end } = clipRange()
  if (project.time < start || project.time >= end - 0.05) seek(start)
  if (project.audio) {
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

/** The song's exact position right now (more precise than the last drawn frame). */
export function songTime(): number {
  return project.audio && project.playing ? audio.currentTime : project.time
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

// ---- Built-in backgrounds ---------------------------------------------------------
// Looping mist videos that ship with the app, drawn with math in ffmpeg
// (scripts/make-backgrounds.py). Using one adds it to Assets like an imported file.

export interface Background {
  title: string
  path: string
  thumb: string
}

/** Add a built-in background as the bottom layer, filling the frame. */
export async function addBackground(bg: Background): Promise<void> {
  let asset = project.assets.find((a) => sourcePaths.get(a.id) === bg.path && !a.missing)
  if (!asset) {
    try {
      asset = await loadAssetFromPath(newId('asset'), 'video', bg.path)
    } catch (err) {
      toast(`${bg.title}: ${(err as Error).message}`)
      return
    }
    asset.name = bg.title
    project.assets.push(asset)
  }
  if (!canUseVideo(asset)) return
  const layer = makeLayer('blank', bg.title)
  if (!addLayer(layer)) return
  const live = project.layers.find((l) => l.id === layer.id)!
  useAssetInLayer(live, asset)
  // A background always fills the frame and sits under everything else.
  live.props.fit = 'cover'
  live.props.blend = 'source-over'
  live.name = bg.title
  project.layers.splice(project.layers.indexOf(live), 1)
  project.layers.push(live)
  toast(`${bg.title} added as the bottom layer`)
}
