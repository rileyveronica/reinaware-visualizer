// Export to MP4: draw every frame of the clip with the same code as the preview, at full
// size, and hand the pixels to ffmpeg (in the main process), which adds the song.
import {
  songOffset,
  clipRange,
  FORMATS,
  makesPictures,
  project,
  videoTime,
  type Format,
  type Resolution
} from './project.svelte'
import { mediaElements, pause, seek, sourcePaths, videoLeads } from './media'
import { songEnd, soundPieces } from './sound'
import { layerTiming, mediaRect, renderFrame, turnsOf, videoOverride } from './render'
import { glowOnce } from './glowonce'

export type Quality = Resolution

/** The short side of the video for each quality: 720p is 1280×720 wide or 720×1280 tall. */
export const SHORT_SIDE: Record<Quality, number> = {
  '480p': 480,
  '720p': 720,
  '1080p': 1080
}

export const QUALITY_LABEL: Record<Quality, string> = {
  '480p': '480p',
  '720p': '720p',
  '1080p': '1080p'
}

export function sizeFor(format: Format, quality: Quality): { width: number; height: number } {
  const s = SHORT_SIDE[quality]
  const { width, height } = FORMATS[format]
  // The short side is the quality's size; the long side keeps the shape (an even number,
  // which video files need).
  const long = (k: number): number => Math.round((s * k) / 2) * 2
  return width >= height
    ? { width: long(width / height), height: s }
    : { width: s, height: long(height / width) }
}

export const exporter = $state({
  running: false,
  frame: 0,
  total: 0,
  /** Seconds left, estimated from the speed so far. */
  eta: 0,
  /** Set when an export finishes: where the file is. */
  savedTo: '',
  /** The saved video should have sound, but the song's file had none. */
  silent: false,
  error: ''
})

let cancelled = false

export function cancelExport(): void {
  cancelled = true
}

/** Show each video layer's frame for time `t` (same timing as playback), and wait for it. */
async function seekVideos(t: number, skip?: Map<string, unknown>): Promise<void> {
  const waits: Promise<void>[] = []
  for (const [id, { layer }] of videoLeads(t)) {
    if (skip?.has(id)) continue
    const el = mediaElements.get(id) as HTMLVideoElement
    if (!el.paused) el.pause()
    const target = videoTime(layer, t, el.duration)
    if (Math.abs(el.currentTime - target) < 0.001) continue
    waits.push(
      new Promise<void>((resolve) => {
        // Don't hang forever on a video that won't seek.
        const timer = setTimeout(resolve, 2000)
        el.addEventListener(
          'seeked',
          () => {
            clearTimeout(timer)
            resolve()
          },
          { once: true }
        )
        el.currentTime = target
      })
    )
  }
  await Promise.all(waits)
}

/** A video decoded straight through by ffmpeg for this export, and where its frame goes. */
interface Decoded {
  handle: number
  canvas: HTMLCanvasElement
  /** Its ffmpeg is decoding (it was on screen last time we looked). */
  running: boolean
}

/**
 * Start a decoder for each video in the project that has a file on disk, at the size it's
 * drawn (never bigger than the video itself). Videos that can't be decoded this way are
 * left out, and export seeks them frame by frame as before.
 */
async function openDecoders(width: number, height: number): Promise<Map<string, Decoded>> {
  // Only used during one export, never shown: it needn't be reactive.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const out = new Map<string, Decoded>()
  for (const asset of project.assets) {
    if (asset.kind !== 'video' || !(mediaElements.get(asset.id) instanceof HTMLVideoElement))
      continue
    const path = sourcePaths.get(asset.id)
    const users = project.layers.filter(
      (l) => l.kind === 'media' && l.visible && String(l.props.assetId) === asset.id
    )
    if (!path || !users.length || !asset.width || !asset.height) continue
    // As big as it's ever drawn (a little extra for pulsing), but no bigger than the video.
    let drawn = 0
    for (const l of users) {
      const r = mediaRect(l, width, height)
      if (r) drawn = Math.max(drawn, ((turnsOf(l) % 2 ? r.h : r.w) / asset.width) * 1.15)
    }
    const k = Math.min(1, drawn || 1)
    const handle = await window.api.videoFramesOpen(path, asset.width * k, asset.height * k)
    if (handle === null) continue
    out.set(asset.id, { handle, canvas: document.createElement('canvas'), running: false })
  }
  return out
}

/**
 * Put each decoded video's frame for time `t` in place of its player. Only videos on
 * screen are decoded: one that's off screen has its ffmpeg stopped, so a long edit of
 * many clips back to back only ever runs the few that play at once.
 */
async function decodedFrames(t: number, decoded: Map<string, Decoded>): Promise<void> {
  const waits: Promise<void>[] = []
  for (const [id, { layer, showing }] of videoLeads(t)) {
    const d = decoded.get(id)
    if (!d) continue
    if (!showing) {
      if (d.running) void window.api.videoFramesPause(d.handle)
      d.running = false
      continue
    }
    d.running = true
    const el = mediaElements.get(id) as HTMLVideoElement
    const target = videoTime(layer, t, el.duration)
    waits.push(
      window.api.videoFrame(d.handle, target).then((f) => {
        if (!f) {
          videoOverride.delete(id)
          return
        }
        if (d.canvas.width !== f.width || d.canvas.height !== f.height) {
          d.canvas.width = f.width
          d.canvas.height = f.height
        }
        const pixels = new Uint8ClampedArray(
          f.pixels.buffer as ArrayBuffer,
          f.pixels.byteOffset,
          f.pixels.length
        )
        d.canvas.getContext('2d')!.putImageData(new ImageData(pixels, f.width, f.height), 0, 0)
        videoOverride.set(id, d.canvas)
      })
    )
  }
  await Promise.all(waits)
}

/** "My_song_Portrait_1080p.mp4": the name, the shape and the resolution. */
function fileName(quality: Quality, ending: 'mp4' | 'png'): string {
  const { width, height } = FORMATS[project.format]
  const shape = width === height ? 'Square' : width > height ? 'Landscape' : 'Portrait'
  // "Make reel" adds (Reel) to the project's name; the shape already says it here.
  const name = project.name.replace(/\s*\(Reel\)\s*$/, '')
  // No spaces, or signs that computers or web links trip over: one _ in their place.
  const safe = name.replace(/[\s\\/:*?"<>|#%&+_]+/g, '_').replace(/^_|_$/g, '') || 'Visualizer'
  return `${safe}_${shape}_${QUALITY_LABEL[quality]}.${ending}`
}

/**
 * Export the project. Asks where to save; returns when done, failed or cancelled.
 * `withSong` is for a Canvas project: a silent Canvas (false) or a Story with the song (true).
 */
export async function exportVideo(quality: Quality, to?: string, withSong = false): Promise<void> {
  if (exporter.running) return
  const story = project.type === 'canvas' && withSong
  const heard = project.type !== 'canvas' || story
  const songPath = project.audio ? (sourcePaths.get(project.audio.assetId) ?? '') : ''
  // Say so now, instead of saving a silent video.
  if (heard && project.audio && !(songPath && (await window.api.mediaExists(songPath)))) {
    exporter.error = `Can't find the song "${project.audio.name}". It may have been moved or renamed. Add it again from Assets, or remove it to export without it.`
    return
  }
  // `to` skips the save dialog (automated tests only).
  const path = to ?? (await window.api.exportDialog(fileName(quality, 'mp4')))
  if (!path) return

  pause()
  const resumeAt = project.time
  const { start, end } = clipRange()
  const length = end - start
  const { width, height } = sizeFor(project.format, quality)
  const fps = project.fps || 30
  const total = Math.max(1, Math.round(length * fps))

  const videos = heard
    ? project.layers.flatMap((l) => {
        // Videos and narration.
        const file = sourcePaths.get(String(l.props.assetId))
        return file ? soundPieces(l).map((p) => ({ path: file, ...p })) : []
      })
    : []
  const withSound = heard && (!!songPath || videos.length > 0)
  // Only the song, at full volume and to its end: it goes straight into the video. Otherwise all are mixed.
  const song = { path: songPath, start: 0, ...songEnd(), from: songOffset(), rate: 1 }
  const sounds =
    !videos.length && project.songVolume === 1 && !song.fadeOut
      ? undefined
      : songPath
        ? [{ ...song, volume: project.songVolume, loop: 0, fadeIn: 0 }, ...videos]
        : videos
  // A clip of a song ends with a short fade instead of a sudden cut (shorter for a Story).
  const fadeOut = project.type === 'reel' || makesPictures(project.type) ? 1.5 : story ? 0.75 : 0

  Object.assign(exporter, {
    ...{ running: true, frame: 0, total, eta: 0 },
    ...{ savedTo: '', silent: false, error: '' }
  })
  cancelled = false

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  // A normal (graphics card) canvas: drawing is several times faster than a
  // willReadFrequently one, which more than pays for reading the pixels back.
  const ctx = canvas.getContext('2d')!
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  let decoded = new Map<string, Decoded>()

  try {
    await document.fonts.ready
    // Videos play straight through, decoded by ffmpeg, instead of seeking every frame.
    decoded = await openDecoders(width, height)
    await window.api.exportStart({
      path,
      width,
      height,
      fps,
      title: project.name,
      audio: withSound
        ? { path: songPath, start: sounds ? start : start + songOffset(), length, fadeOut }
        : null,
      sounds
    })
    const began = performance.now()
    // Where the time goes, per step, to find what makes an export slow.
    const spent = { seek: 0, draw: 0, read: 0, wait: 0 }
    let mark = began
    layerTiming.ms.clear()
    layerTiming.on = true
    const lap = (step: keyof typeof spent): void => {
      const now = performance.now()
      spent[step] += now - mark
      mark = now
    }
    // Draw the next frames while ffmpeg encodes earlier ones, a few at a time.
    const inFlight: Promise<boolean>[] = []
    let stopped = false
    for (let i = 0; i < total; i++) {
      if (cancelled) break
      const t = start + i / fps
      mark = performance.now()
      await Promise.all([decodedFrames(t, decoded), seekVideos(t, decoded)])
      lap('seek')
      renderFrame(ctx, width, height, t)
      lap('draw')
      const pixels = ctx.getImageData(0, 0, width, height).data
      lap('read')
      inFlight.push(
        window.api.exportFrame(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength))
      )
      if (inFlight.length >= 3 && !(await inFlight.shift()!)) {
        stopped = true
        break
      }
      lap('wait')
      exporter.frame = i + 1
      const perFrame = (performance.now() - began) / (i + 1)
      exporter.eta = ((total - i - 1) * perFrame) / 1000
    }
    if (!stopped) stopped = !(await Promise.all(inFlight)).every(Boolean)
    const secs = (performance.now() - began) / 1000
    const per = (ms: number): string => (ms / Math.max(1, exporter.frame)).toFixed(1)
    const layers = project.layers.filter((l) => l.visible).map((l) => l.kind)
    const timing =
      `${exporter.frame} frames ${width}x${height} in ${secs.toFixed(1)} s ` +
      `(${(exporter.frame / secs).toFixed(1)} fps). Per frame, ms: seek videos ${per(spent.seek)}, ` +
      `draw ${per(spent.draw)}, read pixels ${per(spent.read)}, wait for ffmpeg ${per(spent.wait)}. ` +
      `Layers: ${layers.join(', ')}. Slowest layers, ms per frame: ` +
      [...layerTiming.ms]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, ms]) => `${name} ${per(ms)}`)
        .join(', ')
    layerTiming.on = false
    console.log(`[export] ${timing}`)
    if (cancelled) {
      await window.api.exportCancel(timing)
    } else {
      const result = await window.api.exportFinish(timing)
      if (result.ok) {
        exporter.silent = !!result.silent
        exporter.savedTo = path
      } else exporter.error = result.error ?? 'The export failed'
    }
  } catch (err) {
    exporter.error = (err as Error).message
    await window.api.exportCancel()
  } finally {
    layerTiming.on = false
    videoOverride.clear()
    for (const d of decoded.values()) void window.api.videoFramesClose(d.handle)
    exporter.running = false
    // Back to where you were, with videos lined up again.
    seek(resumeAt)
  }
}

/**
 * Save the frame at the playhead as a PNG picture (a song cover, a show flyer, a thumbnail).
 * Needs no ffmpeg. Asks where to save.
 */
export async function exportPicture(quality: Quality): Promise<void> {
  if (exporter.running) return
  const path = await window.api.pictureDialog(fileName(quality, 'png'))
  if (!path) return
  pause()
  const t = project.time
  const { width, height } = sizeFor(project.format, quality)
  Object.assign(exporter, { savedTo: '', silent: false, error: '' })
  try {
    await document.fonts.ready
    await seekVideos(t)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    renderFrame(canvas.getContext('2d')!, width, height, t)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error("Couldn't make the picture")
    await window.api.writePicture(path, new Uint8Array(await blob.arrayBuffer()))
    exporter.savedTo = path
  } catch (err) {
    exporter.error = (err as Error).message
  } finally {
    seek(t)
  }
}

// Test builds only (VITE_TEST_HOOKS=1): export without the native save dialog.
if (import.meta.env.VITE_TEST_HOOKS === '1') {
  Object.assign(window, {
    __rwExport: {
      exportVideo,
      exporter,
      cancelExport,
      fileName,
      layerTiming,
      glowOnce,
      /** One frame at time t, as a PNG data URL, for comparing looks. */
      frame: async (t: number, quality: Quality = '720p') => {
        await seekVideos(t)
        const { width, height } = sizeFor(project.format, quality)
        const c = Object.assign(document.createElement('canvas'), { width, height })
        renderFrame(c.getContext('2d')!, width, height, t)
        return c.toDataURL('image/png')
      }
    }
  })
}
