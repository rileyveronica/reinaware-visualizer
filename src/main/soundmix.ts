// Mix the song and the videos' own sound into one track for an export.
//
// ffmpeg decodes each piece to plain samples; they're added together here, with the same
// volume and fades as the preview (see renderer/lib/sound.ts), and written to a temporary
// file that the export then encodes.
import { app } from 'electron'
import { spawn } from 'child_process'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'

export interface MixPiece {
  path: string
  start: number
  end: number
  from: number
  rate: number
  volume: number
  loop: number
  fadeIn: number
  fadeOut: number
}

export const MIX_RATE = 48000
const CHANNELS = 2
/** Pieces decoded at the same time. */
const AT_ONCE = 3

/** atempo (speed without changing the pitch, like the preview) takes at least 0.5 at a time. */
function tempo(rate: number): string {
  const steps: number[] = []
  let left = rate
  while (left < 0.5) {
    steps.push(0.5)
    left /= 0.5
  }
  steps.push(left)
  return steps.map((s) => `atempo=${s.toFixed(4)}`).join(',')
}

/**
 * Decode `seconds` of a file's sound (as played at `rate`), handing over samples as they
 * come. A file without sound hands over nothing. `at`: how many samples came before.
 */
function decode(
  ffmpeg: string,
  path: string,
  from: number,
  seconds: number,
  rate: number,
  take: (samples: Float32Array, at: number) => void
): Promise<void> {
  // Sound that starts later than the picture in the file keeps its delay (first_pts=0).
  const filters = [`aresample=${MIX_RATE}:async=1:first_pts=0`]
  if (Math.abs(rate - 1) > 1e-3) filters.push(tempo(rate))
  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpeg, [
      ...['-hide_banner', '-loglevel', 'error'],
      ...['-ss', from.toFixed(4), '-t', (seconds * rate).toFixed(4), '-i', path],
      ...['-map', '0:a:0?', '-vn', '-af', filters.join(',')],
      ...['-f', 'f32le', '-ar', String(MIX_RATE), '-ac', String(CHANNELS), 'pipe:1']
    ])
    let rest: Buffer = Buffer.alloc(0)
    let at = 0
    ff.stdout.on('data', (b: Buffer) => {
      const all = rest.length ? Buffer.concat([rest, b]) : b
      const whole = all.length - (all.length % (4 * CHANNELS))
      // Copied, so the samples start on a 4-byte boundary.
      const samples = new Float32Array(new Uint8Array(all.subarray(0, whole)).buffer)
      rest = all.subarray(whole)
      take(samples, at)
      at += samples.length
    })
    ff.stderr.resume()
    ff.on('error', reject)
    // A silent video makes ffmpeg stop with an error (nothing to write): that's fine here.
    ff.on('close', () => resolve())
  })
}

/** Mix the pieces heard from `start` for `length` seconds. Returns the file (raw samples). */
export async function mixSound(
  ffmpeg: string,
  pieces: MixPiece[],
  start: number,
  length: number
): Promise<string> {
  const mix = new Float32Array(Math.ceil(length * MIX_RATE) * CHANNELS)

  /** Add samples of piece `p`, the first of them heard at timeline second `t0`. */
  const add = (p: MixPiece, samples: Float32Array, at: number, t0: number): void => {
    const first = Math.round((t0 - start) * MIX_RATE) + at / CHANNELS
    for (let i = 0; i < samples.length / CHANNELS; i++) {
      const frame = first + i
      if (frame < 0) continue
      if (frame * CHANNELS >= mix.length) break
      const t = start + frame / MIX_RATE
      if (t < p.start) continue
      if (t >= p.end) break
      const rise = p.fadeIn > 0 ? Math.min(1, (t - p.start) / p.fadeIn) : 1
      const fall = p.fadeOut > 0 ? Math.min(1, (p.end - t) / p.fadeOut) : 1
      const gain = p.volume * rise * fall
      for (let ch = 0; ch < CHANNELS; ch++)
        mix[frame * CHANNELS + ch] += samples[i * CHANNELS + ch] * gain
    }
  }

  const one = async (p: MixPiece): Promise<void> => {
    if (!p.loop) {
      // Only the part inside the export.
      const t0 = Math.max(p.start, start)
      const seconds = Math.min(p.end, start + length) - t0
      const from = p.from + (t0 - p.start) * p.rate
      await decode(ffmpeg, p.path, from, seconds, p.rate, (s, at) => add(p, s, at, t0))
      return
    }
    // Starts over when it runs out: decode it once and lay it down again and again.
    const pass = p.loop / p.rate
    const heard: Float32Array[] = []
    const keep = Math.min(pass, p.from / p.rate + (p.end - p.start))
    await decode(ffmpeg, p.path, 0, keep, p.rate, (s) => heard.push(s))
    const last = Math.round(pass * MIX_RATE) * CHANNELS
    for (let t0 = p.start - p.from / p.rate; t0 < Math.min(p.end, start + length); t0 += pass) {
      if (t0 + pass < start) continue
      let at = 0
      for (const s of heard) {
        if (at >= last) break
        add(p, s.subarray(0, last - at), at, t0)
        at += s.length
      }
    }
  }

  const waiting = pieces.filter((p) => p.start < start + length && p.end > start)
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let p = waiting.shift(); p; p = waiting.shift()) await one(p)
    })
  )

  // Several loud sounds together can go past full volume: turn it all down instead of crackling.
  let peak = 0
  for (const v of mix) peak = Math.max(peak, Math.abs(v))
  if (peak > 0.99) for (let i = 0; i < mix.length; i++) mix[i] *= 0.99 / peak

  const file = join(app.getPath('temp'), `reinaware-mix-${randomUUID()}.f32`)
  await fs.writeFile(file, Buffer.from(mix.buffer))
  return file
}
