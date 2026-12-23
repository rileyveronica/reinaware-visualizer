// Video frames for export, decoded by ffmpeg in order.
//
// Export used to make each video jump to every frame's exact time and wait: every jump
// decodes again from the last key frame, which took about 50 ms a frame. Here one ffmpeg
// per video decodes straight through and hands over raw frames as the export asks for
// them. It only starts over when the timeline jumps (a background looping round, a clip
// starting further on).
import { ipcMain } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { findFfmpeg } from './export'

interface Decoder {
  path: string
  width: number
  height: number
  /** The video's own frame rate. */
  fps: number
  frameSize: number
  ff: ChildProcessWithoutNullStreams | null
  /** Bytes read from ffmpeg and not yet used. */
  chunks: Buffer[]
  buffered: number
  ended: boolean
  /** Someone waiting for more bytes. */
  wake: (() => void) | null
  /** Time, in the video, of the next frame ffmpeg will hand over. */
  next: number
  /** The last frame handed over, and its time. */
  last: Buffer | null
  lastTime: number
}

const decoders = new Map<number, Decoder>()
let nextHandle = 1

/**
 * The video's frame rate, from ffmpeg's description of the file. 0 if this ffmpeg can't
 * decode it (AV1, on some computers), found out by decoding one frame.
 */
function probeFps(ffmpeg: string, path: string): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, [
      ...['-hide_banner', '-nostdin', '-i', path],
      ...['-map', '0:v:0', '-frames:v', '1', '-f', 'null', '-']
    ])
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('error', () => resolve(0))
    p.on('close', () => {
      if (!/frame=\s*1\b/.test(err)) return resolve(0)
      const m = /Video:.*?(\d+(?:\.\d+)?) fps/.exec(err) ?? /(\d+(?:\.\d+)?) tbr/.exec(err)
      resolve(m ? Number(m[1]) : 0)
    })
  })
}

function stop(d: Decoder): void {
  if (d.ff) {
    d.ff.stdout.removeAllListeners()
    d.ff.kill('SIGKILL')
  }
  d.ff = null
  d.chunks = []
  d.buffered = 0
  d.ended = true
  d.wake?.()
}

/** (Re)start decoding at video time `at`. */
function startAt(d: Decoder, at: number): void {
  stop(d)
  const ffmpeg = findFfmpeg()!
  const ff = spawn(ffmpeg, [
    '-hide_banner',
    '-loglevel',
    'error',
    ...['-ss', Math.max(0, at).toFixed(3), '-i', d.path],
    '-an',
    ...['-vf', `scale=${d.width}:${d.height}:flags=bicubic`],
    ...['-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']
  ])
  d.ff = ff
  d.ended = false
  d.next = Math.max(0, at)
  ff.stdout.on('data', (b: Buffer) => {
    d.chunks.push(b)
    d.buffered += b.length
    // Plenty ahead: let ffmpeg wait, so memory stays flat.
    if (d.buffered > d.frameSize * 8) ff.stdout.pause()
    d.wake?.()
  })
  ff.stdout.on('end', () => {
    d.ended = true
    d.wake?.()
  })
  ff.on('error', () => {
    d.ended = true
    d.wake?.()
  })
}

/** The next whole frame from ffmpeg, or null at the end of the video. */
async function readFrame(d: Decoder): Promise<Buffer | null> {
  while (d.buffered < d.frameSize) {
    if (d.ended || !d.ff) return null
    d.ff.stdout.resume()
    await new Promise<void>((r) => (d.wake = r))
    d.wake = null
  }
  const out = Buffer.allocUnsafe(d.frameSize)
  let filled = 0
  while (filled < d.frameSize) {
    const c = d.chunks[0]
    const take = Math.min(c.length, d.frameSize - filled)
    c.copy(out, filled, 0, take)
    filled += take
    if (take === c.length) d.chunks.shift()
    else d.chunks[0] = c.subarray(take)
  }
  d.buffered -= d.frameSize
  if (d.buffered < d.frameSize * 4) d.ff?.stdout.resume()
  return out
}

/** The frame showing at video time `t`. */
async function frameAt(d: Decoder, t: number): Promise<Buffer | null> {
  const step = 1 / d.fps
  // Same frame as last time (a slowed-down video, or a still moment).
  if (d.last && t >= d.lastTime - 1e-6 && t < d.lastTime + step - 1e-6) return d.last
  // Backwards, or far ahead: start over there instead of decoding everything between.
  if (!d.ff || t < d.next - step * 0.5 - 1e-6 || t > d.next + 2) startAt(d, t)
  // Read up to the frame whose time span holds `t`.
  for (;;) {
    if (d.next > t + 1e-6 && d.last) return d.last
    const f = await readFrame(d)
    if (!f) return d.last
    d.last = f
    d.lastTime = d.next
    d.next += step
  }
}

export function setUpVideoFrames(): void {
  // Open a decoder for one video, at the size it should come out. Null if it can't.
  ipcMain.handle(
    'videoframes:open',
    async (e, path: string, width: number, height: number): Promise<number | null> => {
      const ffmpeg = findFfmpeg()
      if (!ffmpeg) return null
      const fps = await probeFps(ffmpeg, path)
      if (!(fps > 0)) return null
      const w = Math.max(2, Math.round(width / 2) * 2)
      const h = Math.max(2, Math.round(height / 2) * 2)
      const handle = nextHandle++
      decoders.set(handle, {
        path,
        width: w,
        height: h,
        fps,
        frameSize: w * h * 4,
        ff: null,
        chunks: [],
        buffered: 0,
        ended: true,
        wake: null,
        next: 0,
        last: null,
        lastTime: -1
      })
      // Closing the window mid-export stops its decoders.
      const sender = e.sender
      sender.once('destroyed', () => {
        const d = decoders.get(handle)
        if (d) stop(d)
        decoders.delete(handle)
      })
      return handle
    }
  )
  ipcMain.handle('videoframes:frame', async (_e, handle: number, t: number) => {
    const d = decoders.get(handle)
    if (!d) return null
    const f = await frameAt(d, t)
    return f
      ? {
          width: d.width,
          height: d.height,
          pixels: new Uint8Array(f.buffer, f.byteOffset, f.length)
        }
      : null
  })
  // Off screen (a clip that's over, or not started yet): free its ffmpeg and frames.
  ipcMain.handle('videoframes:pause', (_e, handle: number) => {
    const d = decoders.get(handle)
    if (d?.ff) stop(d)
  })
  ipcMain.handle('videoframes:close', (_e, handle: number) => {
    const d = decoders.get(handle)
    if (d) stop(d)
    decoders.delete(handle)
  })
}
