// Export to MP4: draw every frame of the clip with the same code as the preview, at full
// size, and hand the pixels to ffmpeg (in the main process), which adds the song.
import { clipRange, PROJECT_TYPES, project, videoTime, type Format } from './project.svelte'
import { mediaElements, pause, seek, sourcePaths } from './media'
import { renderFrame } from './render'

export const FPS = 30

export type Quality = '720p' | '1080p' | '4k'

/** The short side of the video for each quality: 720p is 1280×720 wide or 720×1280 tall. */
const SHORT_SIDE: Record<Quality, number> = { '720p': 720, '1080p': 1080, '4k': 2160 }

export const QUALITY_LABEL: Record<Quality, string> = {
  '720p': '720p',
  '1080p': '1080p',
  '4k': '4K'
}

/** 4K files get very large, so it's for clips up to this long. */
export const MAX_4K_SECONDS = 60

export function sizeFor(format: Format, quality: Quality): { width: number; height: number } {
  const s = SHORT_SIDE[quality]
  const long = Math.round((s * 16) / 9)
  if (format === '16:9') return { width: long, height: s }
  if (format === '9:16') return { width: s, height: long }
  return { width: s, height: s }
}

export const exporter = $state({
  running: false,
  frame: 0,
  total: 0,
  /** Seconds left, estimated from the speed so far. */
  eta: 0,
  /** Set when an export finishes: where the file is. */
  savedTo: '',
  error: ''
})

let cancelled = false

export function cancelExport(): void {
  cancelled = true
}

/** Show each video layer's frame for time `t` (same timing as playback), and wait for it. */
async function seekVideos(t: number): Promise<void> {
  const waits: Promise<void>[] = []
  // A local helper set, never shown in the page, so a plain Set is right.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const done = new Set<string>()
  for (const layer of project.layers) {
    if (layer.kind !== 'media' || !layer.visible) continue
    const id = String(layer.props.assetId)
    const el = mediaElements.get(id)
    if (!(el instanceof HTMLVideoElement) || done.has(id)) continue
    done.add(id)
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

function fileName(quality: Quality, story: boolean): string {
  const type = story ? 'Story' : PROJECT_TYPES[project.type].short.replace(/[/\\]/g, '-')
  const safe = project.name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Visualizer'
  return `${safe} - ${type} ${QUALITY_LABEL[quality]}.mp4`
}

/**
 * Export the project. Asks where to save; returns when done, failed or cancelled.
 * `withSong` is for a Canvas project: a silent Canvas (false) or a Story with the song (true).
 */
export async function exportVideo(quality: Quality, to?: string, withSong = false): Promise<void> {
  if (exporter.running) return
  const story = project.type === 'canvas' && withSong
  // `to` skips the save dialog (automated tests only).
  const path = to ?? (await window.api.exportDialog(fileName(quality, story)))
  if (!path) return

  pause()
  const resumeAt = project.time
  const { start, end } = clipRange()
  const length = end - start
  const { width, height } = sizeFor(project.format, quality)
  const total = Math.max(1, Math.round(length * FPS))

  const songPath = project.audio ? (sourcePaths.get(project.audio.assetId) ?? '') : ''
  const withSound = (project.type !== 'canvas' || story) && !!songPath
  // A clip of a song ends with a short fade instead of a sudden cut (shorter for a Story).
  const fadeOut = project.type === 'reel' || project.type === 'square' ? 1.5 : story ? 0.75 : 0

  Object.assign(exporter, { running: true, frame: 0, total, eta: 0, savedTo: '', error: '' })
  cancelled = false

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  // A normal (graphics card) canvas: drawing is several times faster than a
  // willReadFrequently one, which more than pays for reading the pixels back.
  const ctx = canvas.getContext('2d')!

  try {
    await document.fonts.ready
    await window.api.exportStart({
      path,
      width,
      height,
      fps: FPS,
      title: project.name,
      audio: withSound ? { path: songPath, start, length, fadeOut } : null
    })
    const began = performance.now()
    // Draw the next frames while ffmpeg encodes earlier ones, a few at a time.
    const inFlight: Promise<boolean>[] = []
    let stopped = false
    for (let i = 0; i < total; i++) {
      if (cancelled) break
      const t = start + i / FPS
      await seekVideos(t)
      renderFrame(ctx, width, height, t)
      const pixels = ctx.getImageData(0, 0, width, height).data
      inFlight.push(
        window.api.exportFrame(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength))
      )
      if (inFlight.length >= 3 && !(await inFlight.shift()!)) {
        stopped = true
        break
      }
      exporter.frame = i + 1
      const perFrame = (performance.now() - began) / (i + 1)
      exporter.eta = ((total - i - 1) * perFrame) / 1000
    }
    if (!stopped) stopped = !(await Promise.all(inFlight)).every(Boolean)
    if (cancelled) {
      await window.api.exportCancel()
    } else {
      const result = await window.api.exportFinish()
      if (result.ok) exporter.savedTo = path
      else exporter.error = result.error ?? 'The export failed'
    }
  } catch (err) {
    exporter.error = (err as Error).message
    await window.api.exportCancel()
  } finally {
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
  const safe = project.name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'Visualizer'
  const type = PROJECT_TYPES[project.type].short.replace(/[/\\]/g, '-')
  const path = await window.api.pictureDialog(`${safe} - ${type} ${QUALITY_LABEL[quality]}.png`)
  if (!path) return
  pause()
  const t = project.time
  const { width, height } = sizeFor(project.format, quality)
  Object.assign(exporter, { savedTo: '', error: '' })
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
  Object.assign(window, { __rwExport: { exportVideo, exporter, cancelExport } })
}
