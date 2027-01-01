// The Assets library (imported files), the song, the playback clock and video sync.
import { flipLength } from './flipbook/timing'
import {
  songLength,
  songOffset,
  addLayer,
  assetById,
  clipRange,
  clipsOf,
  FORMATS,
  isActive,
  joined,
  LAST_FRAME,
  lastEnd,
  lastMediaEnd,
  layerEnd,
  loops,
  makeLayer,
  newId,
  project,
  shiftLayer,
  toast,
  VIDEO_EDIT_MAX,
  videoTime,
  type Asset,
  type Layer,
  nextLayerName
} from './project.svelte'
import { captionRows, slideCaptions } from './captions'
import { loudness, songLoudness, soundPieces } from './sound'
import { holdHistory } from './history.svelte'
import { clearMask, paints } from './masks'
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

/** Largest video file V1 imports (1 GB). A 5-minute 1080p phone video is well under it. */
export const MAX_VIDEO_BYTES = 1024 ** 3

const TOO_LARGE = 'Video too large. Use a shorter video, or a lower resolution like 1080p or lower'

async function loadVideo(file: File): Promise<Asset> {
  // Checked before loading, so a huge file never starts to load.
  if (file.size > MAX_VIDEO_BYTES)
    throw new Error(
      `${TOO_LARGE} (this one is ${(file.size / 1024 ** 3).toFixed(1)} GB; the most is 1 GB).`
    )
  const asset = await loadVideoFrom(URL.createObjectURL(file), file.name)
  // No 4K (or 1440p) in V1: the app leans lo-fi. 4K import is on the roadmap.
  if (isLarge(asset)) {
    const el = mediaElements.get(asset.id) as HTMLVideoElement
    el.removeAttribute('src')
    el.load()
    mediaElements.delete(asset.id)
    URL.revokeObjectURL(asset.url)
    throw new Error(`${TOO_LARGE} (this one is ${asset.width}×${asset.height}).`)
  }
  // Read only if the video's sound becomes the song (see makeVideoReel), for the waveform.
  audioData.set(asset.id, () => file.arrayBuffer())
  return asset
}

const CANT_PLAY = "This kind of video can't be shown. Save it as an MP4 (H.264) first"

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
    video.onerror = (): void => reject(new Error(CANT_PLAY))
  })
  // Some kinds (ProRes, for example) load with sound but no picture: say so, don't add black.
  if (!video.videoWidth || !video.videoHeight) {
    video.removeAttribute('src')
    video.load()
    throw new Error(CANT_PLAY)
  }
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

/** Photos bigger than this on their longest side are shrunk when loaded (keeps memory low). */
export const MAX_IMAGE_SIDE = 2048

/**
 * A copy of `img` no bigger than MAX_IMAGE_SIDE, or `img` itself if it's small enough.
 * The file on disk is untouched; masks and sizes use 0..1 coordinates, so they still fit.
 * PNG/WebP keep their see-through parts; GIFs are left alone (they may be animated).
 */
async function shrinkImage(img: HTMLImageElement, fileName: string): Promise<HTMLImageElement> {
  const side = Math.max(img.naturalWidth, img.naturalHeight)
  if (side <= MAX_IMAGE_SIDE || /\.gif$/i.test(fileName)) return img
  const k = MAX_IMAGE_SIDE / side
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k))
  c.height = Math.max(1, Math.round(img.naturalHeight * k))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, c.width, c.height)
  const clear = /\.(png|webp)$/i.test(fileName) || img.src.startsWith('data:image/png')
  const blob = await new Promise<Blob | null>((resolve) =>
    c.toBlob(resolve, clear ? 'image/png' : 'image/jpeg', 0.92)
  )
  if (!blob) return img
  const small = new Image()
  small.src = URL.createObjectURL(blob)
  await small.decode()
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src)
  return small
}

async function loadImageFrom(src: string, fileName: string, id?: string): Promise<Asset> {
  const original = new Image()
  allowCanvas(original, src)
  original.src = src
  await original.decode()
  const img = await shrinkImage(original, fileName)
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

/** Open a photo to look at, without adding it to Assets (iPhone photos are converted). */
export async function openPhoto(file: File): Promise<HTMLImageElement> {
  const heic = /\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/.test(file.type)
  const src = heic
    ? mediaUrl(await window.api.convertHeic(pathFor(file)))
    : URL.createObjectURL(file)
  const img = new Image()
  allowCanvas(img, src)
  img.src = src
  await img.decode()
  return img
}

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
  /** quiet: no "Added to Assets" message per file (the caller says what happened).
   *  keepSong: a sound doesn't become the song, even if there's none yet. */
  opts: { quiet?: boolean; keepSong?: boolean } = {}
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
      } else if (/\.(aiff?|aifc)$/i.test(file.name)) {
        // Sound from Logic: convert to WAV first (the WAV goes next to the original).
        const wav = await window.api.convertAiff(pathFor(file))
        asset = await loadAssetFromPath(newId('asset'), 'audio', wav)
        toast(`Converted ${file.name} to WAV`)
      } else if (file.type.startsWith('audio/') || /\.(wav|mp3|m4a|flac|ogg)$/i.test(file.name))
        asset = await loadAudio(file)
      else if (file.type.startsWith('video/')) asset = await loadVideo(file)
      else if (file.type.startsWith('image/')) asset = await loadImage(file)
      else {
        toast(`Can't use ${file.name} yet: try a video, image or audio file`)
        continue
      }
      // (A converted photo or sound already points to its copy.)
      if (!sourcePaths.has(asset.id)) sourcePaths.set(asset.id, pathFor(file))
      project.assets.push(asset)
      added.push(asset)
      if (asset.kind === 'audio' && !project.audio && !opts.keepSong) await useAsSong(asset)
      else if (!opts.quiet) {
        const over = asset.kind === 'audio' && assetById(project.audio?.assetId)?.kind === 'video'
        toast(
          `Added to Assets: ${file.name}${over ? ". Click Use to play it instead of the video's sound" : ''}`
        )
      }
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
// Each video decodes live during preview, but only while it's on screen. The limit
// counts videos playing at the same moment: four at once. Clips one after another don't
// add up, so a long edit can string together as many as it likes. V1 imports no videos
// bigger than 1080p; one in an older project still counts as two.
export const VIDEO_SLOTS = 4

export function videoSlots(asset: Asset): number {
  return asset.width * asset.height > 1920 * 1080 * 1.2 ? 2 : 1
}

export function isLarge(asset: Asset): boolean {
  return videoSlots(asset) > 1
}

/** A video and the times it plays. */
interface VideoUse {
  asset: Asset
  ranges: { start: number; end: number }[]
}

function videoUses(except?: Layer): VideoUse[] {
  const uses: VideoUse[] = []
  for (const l of project.layers) {
    if (l === except || l.kind !== 'media' || !l.visible) continue
    const a = assetById(String(l.props.assetId))
    if (a?.kind === 'video') uses.push({ asset: a, ranges: clipsOf(l) })
  }
  return uses
}

/**
 * The most slots in use at any one moment. A video shown by two layers at once counts
 * once (they share one player). The busiest moment is always when some clip starts.
 */
function peakSlots(uses: VideoUse[]): number {
  let peak = 0
  for (const u of uses)
    for (const r of u.ranges) {
      const t = r.start
      const on = new Set<Asset>()
      for (const v of uses)
        if (v.ranges.some((c) => c.start <= t + 1e-6 && t < c.end - 1e-6)) on.add(v.asset)
      let used = 0
      for (const a of on) used += videoSlots(a)
      peak = Math.max(peak, used)
    }
  return peak
}

/** The most slots videos use at the same moment, not counting `except` (a layer about to change). */
export function videoSlotsUsed(except?: Layer): number {
  return peakSlots(videoUses(except))
}

/**
 * Whether a video fits, playing during `ranges` (default: where `replacing` is, or the
 * whole song for a new layer); explains why not if it doesn't.
 */
export function canUseVideo(
  asset: Asset,
  replacing?: Layer,
  ranges?: { start: number; end: number }[]
): boolean {
  if (asset.kind !== 'video') return true
  const at = ranges ?? (replacing ? clipsOf(replacing) : [{ start: 0, end: project.duration }])
  if (peakSlots([...videoUses(replacing), { asset, ranges: at }]) <= VIDEO_SLOTS) return true
  toast(
    'That is the most videos the preview can play at the same time: four. Put this one after the others on the timeline, or remove a video layer.'
  )
  return false
}

/**
 * After clips move or change length: warn if more videos now play at the same time
 * than the preview can handle (the move still happens).
 */
export function warnIfTooManyVideos(): void {
  if (videoSlotsUsed() > VIDEO_SLOTS)
    toast(
      'More than four videos now play at the same time, so the preview may stutter. Spread them out on the timeline.'
    )
}

type Spot = { start: number; end: number | null }

/** How long a picture stays on when it's added in Video Editor Mode, in seconds. */
const PICTURE_LENGTH = 5

/**
 * When a newly added video or picture plays. Video Editor Mode: after the last one.
 * Otherwise a video starts at the playhead (or `from`) and a picture fills the timeline.
 * A picture dropped on the canvas goes on top at the playhead. Null (with a message) if full.
 */
function spotFor(asset: Asset, dropped: boolean, from?: number): Spot | null {
  const video = asset.kind === 'video'
  if (project.flipbook) return { start: 0, end: null }
  const most = mostLength()
  const length = video ? asset.duration || PICTURE_LENGTH : PICTURE_LENGTH
  let start = from ?? project.time
  if (project.videoEdit) {
    if (video || !dropped) start = lastMediaEnd()
    if (start > most - 0.5) {
      toast(
        project.audio
          ? 'There is no more song left under the timeline. Shorten or remove a clip, or slide the song to the right.'
          : `The timeline is full: ${VIDEO_EDIT_MAX / 60} minutes at most. Shorten or remove a clip to add more.`
      )
      return null
    }
  } else if (!video) return { start: from ?? 0, end: null }
  else if (start > most - 0.5) start = 0
  return { start, end: Math.min(most, start + length) }
}

/** The longest the timeline can get: 5 minutes, or to the end of the song. */
export function mostLength(): number {
  if (!project.audio) return VIDEO_EDIT_MAX
  if (!project.videoEdit) return project.duration
  return Math.min(VIDEO_EDIT_MAX, songLength() - songOffset())
}

/** An edit with a song is as long as its videos plus some room; with none yet, the song. */
function editLength(): number {
  const length = lastEnd() ? noSongLength() : VIDEO_EDIT_MAX
  return Math.min(mostLength(), length)
}

/** Make the timeline as long as what's on it (a visualizer with a song: as long as the song). */
export function fitTimeline(): void {
  if (!project.audio) project.duration = noSongLength()
  else if (project.videoEdit) project.duration = editLength()
}

/** After dragging a clip: more room if it needs it. Never shorter, so nothing jumps. */
export function growTimeline(): void {
  const before = project.duration
  fitTimeline()
  project.duration = Math.min(mostLength(), Math.max(before, project.duration))
}

/** How far into the song an edit can start and still have song under all of it. */
export function lastSongStart(): number {
  return Math.max(0, songLength() - Math.max(lastEnd(), 1))
}

/** Switch between Visualizer Mode and Video Editor Mode. Nothing on the timeline moves. */
export function setVideoEditor(on: boolean): void {
  if (project.videoEdit === on) return
  pause()
  project.videoEdit = on
  if (project.audio && !on) project.duration = audio.duration
  else fitTimeline()
  seek(Math.min(project.time, clipRange().end))
}

/** After Loop or Speed changes: keep a video that plays once the length of its footage. */
export function fitVideo(layer: Layer, key: string, before: unknown): void {
  const asset = assetById(layer.props.assetId)
  if (asset?.kind !== 'video' || layer.clips?.length) return
  // Layers joined after it by transitions slide along, so they stay joined.
  const after = joined(layer, 'after')
  const endBefore = layerEnd(layer)
  const tail = after.length ? layerEnd(after.at(-1)!) : endBefore
  const rate = Number(layer.props.speed) || 1
  const natural = (asset.duration - (Number(layer.props.trimIn) || 0)) / rate
  if (key === 'loop') {
    if (!loops(layer)) layer.end = Math.min(layerEnd(layer), layer.start + natural)
    // Looping in a visualizer is for filling the song; in an edit, stretch it by hand.
    else if (!project.videoEdit) layer.end = null
  } else if (key === 'speed' && !loops(layer)) {
    // The same part of the video, played faster or slower.
    const length = ((layerEnd(layer) - layer.start) * (Number(before) || 1)) / rate
    const most = mostLength()
    layer.end = Math.min(most, layer.start + Math.min(length, natural))
  }
  if (layer.end !== null && after.length) {
    const by = layer.end - endBefore
    for (const l of after) shiftLayer(l, by)
    slideCaptions(captionRows(), endBefore, tail, by)
  }
  fitTimeline()
}

export function useAssetInLayer(
  layer: Layer,
  asset: Asset,
  at?: { x: number; y: number },
  spot?: Spot
): void {
  if (asset.kind === 'audio') {
    void useAsSong(asset)
    return
  }
  const wasMedia = layer.kind === 'media'
  const video = asset.kind === 'video'
  const wasVideo = wasMedia && layer.props.isVideo === 1
  let place: Spot | null
  if (wasMedia) place = { start: layer.start, end: layer.end }
  else {
    // An empty layer already moved on the timeline says when it should start.
    const moved = !project.flipbook && (layer.start > 0 || layer.end !== null)
    place = spot ?? spotFor(asset, !!at)
    if (place && !spot && moved && !project.videoEdit)
      place = video
        ? {
            start: layer.start,
            end: Math.min(mostLength(), layer.start + (asset.duration || PICTURE_LENGTH))
          }
        : { start: layer.start, end: layer.end }
  }
  if (!place) return
  const reel = video && !wasMedia && videoIsReel(layer)
  const loop = video && (project.flipbook || (wasVideo && loops(layer))) ? 1 : 0
  // A replaced video keeps its place, but doesn't outlast the new one.
  if (wasMedia && video && !loop) {
    const trim = wasVideo ? Number(layer.props.trimIn) || 0 : 0
    if (trim >= asset.duration - 0.2) layer.props.trimIn = 0
    const left = asset.duration - (Number(layer.props.trimIn) || 0)
    const end = place.start + left / (Number(layer.props.speed) || 1)
    if (!layer.clips?.length) place.end = Math.min(place.end ?? Infinity, end)
  }
  const { start, end } = place
  const until = end ?? project.duration
  if (!canUseVideo(asset, layer, wasMedia ? undefined : [{ start, end: until }])) return
  // The first picture at its time fills the frame; one over another starts smaller.
  const covered = project.layers.some(
    (l) =>
      l !== layer &&
      l.id !== layer.id &&
      l.kind === 'media' &&
      l.props.fit === 'cover' &&
      l.start < until - 0.05 &&
      layerEnd(l) > start + 0.05
  )
  const fillsFrame = project.videoEdit ? video || !at : video && !at && !covered
  const keep = wasMedia ? layer.props : {}
  layer.kind = 'media'
  layer.props = {
    ...makeLayer('media', '').props,
    ...keep,
    assetId: asset.id,
    turn: 0,
    rotation: 0,
    isVideo: video ? 1 : 0,
    loop,
    cut: 1,
    // Heard in an edit; silent in a visualizer, so it doesn't talk over the song.
    muted: wasVideo ? layer.props.muted : video && project.videoEdit ? 0 : 1,
    fit: fillsFrame ? 'cover' : 'free',
    // Effect loops (sparkles, light leaks) usually sit on black: Screen hides the black.
    blend: video && !fillsFrame ? 'screen' : 'source-over',
    scale: defaultScale(asset),
    x: at?.x ?? 0.5,
    y: at?.y ?? 0.5
  }
  layer.start = start
  layer.end = end
  fitTimeline()
  // A picture or video names its layer. A cut-out drawing doesn't: Layer 2 stays Layer 2.
  if (layer.name === 'Empty layer') layer.name = asset.cleared ? nextLayerName() : asset.name
  else if (!wasMedia && !asset.cleared) layer.name = asset.name
  clearMask(layer.id)
  project.selectedId = layer.id
  syncVideos(true)
  if (reel) void makeVideoReel(layer, asset)
  if (asset.kind === 'image' && !drawingTipShown) {
    drawingTipShown = true
    toast(
      'Photo of a drawing? Properties has a pink "Remove white background" button to make the paper see-through.'
    )
  }
}

/** A video going into an empty Portrait project with no song: most likely a finished video. */
function videoIsReel(into: Layer): boolean {
  return (
    project.type === 'reel' &&
    !project.audio &&
    !project.flipbook &&
    project.layers.every((l) => l.id === into.id || (l.kind === 'blank' && !paints.has(l.id)))
  )
}

/**
 * Make a reel of a finished video: it fills the frame for all of its length, and its sound
 * is the song. Then pick the 30 to 60 seconds, and add text and effects on top.
 */
async function makeVideoReel(layer: Layer, asset: Asset): Promise<void> {
  const { id } = layer
  Object.assign(layer.props, { fit: 'cover', blend: 'source-over', x: 0.5, y: 0.5 })
  layer.start = 0
  holdHistory(true)
  try {
    await useAsSong(asset)
    const placed = project.layers.find((l) => l.id === id)
    if (placed?.props.assetId !== asset.id) {
      // Undone or replaced while the sound was being read.
      if (project.audio?.assetId === asset.id) removeAudio()
      return
    }
    placed.end = null
    project.clipStart = 0
    seek(0)
    if (project.audio?.peaks.length)
      toast(
        "The video's sound is now the song. Drag the pink clip bar to pick the part you want, and drag the video sideways to choose what shows."
      )
  } catch {
    toast(`Couldn't play the sound in ${asset.name}. Add the song from Assets instead`)
  } finally {
    holdHistory(false)
  }
}

/** The tip about removing a drawing's paper shows once per session. */
let drawingTipShown = false

/** Add an asset as a new layer above the selected one (`from`: when it starts, in Visualizer Mode). */
export function addAssetLayer(asset: Asset, at?: { x: number; y: number }, from?: number): void {
  if (asset.kind === 'audio') {
    void useAsSong(asset)
    return
  }
  const spot = spotFor(asset, !!at, from)
  if (!spot) return
  const range = { start: spot.start, end: spot.end ?? project.duration }
  if (!canUseVideo(asset, undefined, [range])) return
  const layer = makeLayer('blank', asset.cleared ? nextLayerName() : asset.name)
  const drawing = project.selectedId
  if (!addLayer(layer)) return
  // Work on the reactive copy now stored in project.layers.
  useAssetInLayer(
    project.layers.find((l) => l.id === layer.id)!,
    asset,
    at,
    spot
  )
  if (project.flipbook) {
    // In a flipbook a picture or video is the background: behind every page, and
    // the page you were on stays selected so you can keep drawing.
    const i = project.layers.findIndex((l) => l.id === layer.id)
    const [background] = project.layers.splice(i, 1)
    background.page = undefined
    project.layers.push(background)
    if (drawing) project.selectedId = drawing
  }
}

export function removeAsset(id: string): void {
  const asset = assetById(id)
  if (!asset) return
  project.layers = project.layers.filter((l) => !(l.kind === 'narration' && l.props.assetId === id))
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
  // A Video edit stops at 5 minutes even with a longer song (the song is cut there).
  project.duration = audio.duration
  // A different song starts from its beginning (opening a project keeps its place).
  if (!keepTempo) project.songStart = 0
  fitTimeline()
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

/** Empty room after the last clip in Video Editor Mode, to drag clips into (seconds). */
const EDIT_ROOM = 10

/**
 * Without a song, the timeline is 30 seconds, or long enough for the clip or the videos on
 * it, up to 5 minutes. Video Editor Mode leaves some room after the last video, but plays
 * and exports only as far as that video (see clipRange).
 */
export function noSongLength(): number {
  const last = lastEnd()
  if (project.videoEdit) return Math.min(VIDEO_EDIT_MAX, Math.max(30, last ? last + EDIT_ROOM : 0))
  const clip = project.flipbook ? flipLength() : project.type === 'video' ? 0 : project.clipLength
  return Math.max(30, clip, Math.min(VIDEO_EDIT_MAX, last))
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

// ---- Narration ----

/** One player per narration layer, made when it's first needed. */
const voices = new Map<string, { url: string; el: HTMLAudioElement }>()

/** Add a sound to the timeline as narration, starting at `from` (or the playhead). */
export function addNarration(asset: Asset, from = project.time): void {
  if (asset.kind !== 'audio') return
  // A recording imported first was taken for the song: it can't be both.
  if (project.audio?.assetId === asset.id) removeAudio()
  const most = mostLength()
  const start = from > most - 0.5 ? 0 : from
  const layer = makeLayer(
    'narration',
    stripExtension(asset.name),
    { assetId: asset.id },
    { start, end: Math.min(most, start + asset.duration) }
  )
  if (!addLayer(layer)) return
  // At the bottom of Layers, next to the song.
  const i = project.layers.findIndex((l) => l.id === layer.id)
  project.layers.push(...project.layers.splice(i, 1))
  fitTimeline()
  if (start + asset.duration > most + 0.05)
    toast(
      `${asset.name} is longer than the room left on the timeline, so its end is cut off. Start it earlier to hear more`
    )
}

/** Import sound files straight onto the Narration row. */
export async function importNarration(files: FileList | File[], from?: number): Promise<void> {
  const added = await importFiles(files, { quiet: true, keepSong: true })
  let at = from ?? project.time
  for (const asset of added) {
    if (asset.kind !== 'audio') {
      toast(`${asset.name} is in Assets. Narration takes sound files: WAV, MP3, M4A or AIFF`)
      continue
    }
    addNarration(asset, at)
    at += asset.duration
  }
}

function syncNarration(force: boolean): void {
  for (const [id, { el }] of voices) {
    if (project.layers.some((l) => l.id === id)) continue
    el.pause()
    el.removeAttribute('src')
    voices.delete(id)
  }
  const t = project.time
  for (const layer of project.layers) {
    if (layer.kind !== 'narration') continue
    const url = assetById(layer.props.assetId)?.url
    if (!url) continue
    let voice = voices.get(layer.id)
    if (voice?.url !== url) {
      voice?.el.pause()
      voice = { url, el: new Audio(url) }
      voices.set(layer.id, voice)
    }
    const { el } = voice
    const piece = soundPieces(layer).find((p) => t >= p.start && t < p.end)
    if (!piece || !project.playing) {
      if (!el.paused) el.pause()
      continue
    }
    const target = piece.from + (t - piece.start)
    if (force || el.paused || Math.abs(el.currentTime - target) > 0.2) el.currentTime = target
    el.volume = loudness(layer, t)
    if (el.paused) void el.play()
  }
}

export function syncVideos(force = false): void {
  audio.volume = songLoudness(project.time)
  syncNarration(force)
  for (const [id, { layer, showing }] of videoLeads(project.time)) {
    const el = mediaElements.get(id) as HTMLVideoElement
    el.playbackRate = Number(layer.props.speed) || 1
    const target = videoTime(layer, project.time, el.duration)
    if (force || Math.abs(el.currentTime - target) > 0.25) el.currentTime = target
    // Off screen, it waits paused on the clip's first frame; one that plays once stops
    // on its last (playing on would start it over).
    const again = loops(layer)
    el.loop = again
    const over = !again && (el.ended || target >= el.duration - LAST_FRAME)
    // A crossfade can show the first frame before the video starts: wait on it.
    const first = clipsOf(layer)[0]
    const early =
      project.time < first.start &&
      first.trimIn + (project.time - first.start) * el.playbackRate < 0
    const run = project.playing && showing && !over && !early
    const volume = run ? loudness(layer, project.time) : 0
    el.muted = volume === 0
    el.volume = volume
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
    project.time = Math.max(0, audio.currentTime - songOffset())
    if (loops && project.time >= end) {
      audio.currentTime = start
      project.time = start
      syncVideos(true)
    } else if (audio.ended || (project.videoEdit && project.time >= end)) pause()
  } else {
    project.time += (now - lastTick) / 1000
    if (project.time >= end) {
      if (project.videoEdit) {
        project.time = end
        pause()
        return
      } else project.time = start
    }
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
    audio.currentTime = project.time + songOffset()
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
  return project.audio && project.playing ? audio.currentTime - songOffset() : project.time
}

export function seek(t: number): void {
  project.time = Math.min(Math.max(0, t), project.duration)
  if (project.audio) audio.currentTime = project.time + songOffset()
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
  useAssetInLayer(live, asset, undefined, { start: 0, end: null })
  // A background always fills the frame and sits under everything else.
  live.props.fit = 'cover'
  live.props.blend = 'source-over'
  // ...and loops for the whole song.
  live.props.loop = 1
  live.start = 0
  live.end = null
  fitTimeline()
  live.name = bg.title
  // In a flipbook it's behind every page, not a page itself.
  live.page = undefined
  project.layers.splice(project.layers.indexOf(live), 1)
  project.layers.push(live)
  toast(`${bg.title} added as the bottom layer`)
}
