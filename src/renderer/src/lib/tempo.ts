// Finds a song's tempo (BPM) and where its beats fall, so beat effects pulse in time
// without tapping. Runs once when a song is added, on the decoded sound, offline.
//
// How: listen for hits (kicks, snares, strong attacks) as sudden rises in loudness, find
// the gap between hits that repeats most steadily, then slide a grid of beats along the
// whole song to fine-tune that gap and line the grid up with the hits. Beat 1 goes on the
// beat with the most bass (usually the kick at the start of each bar). A BPM tag in the
// file, when there is one, settles whether it's half or double time.
//
// Songs with a steady beat (pop, dance, hip-hop, rock) come out right. Songs that change
// speed, or have no clear beat (ambient), may not: Tap and "Beat 1 here" fix those.

export interface Tempo {
  /** Beats per minute, to 2 decimals (most produced songs land on a whole number). */
  bpm: number
  /** Seconds from the start of the song to the first beat of a bar. */
  firstBeat: number
}

/** The range the BPM box allows. */
export const MIN_BPM = 40
export const MAX_BPM = 240

/** The sound is boiled down to this many samples a second first: plenty to hear hits. */
const RATE = 11025
/** Samples in each slice that's checked for a rise in loudness. */
const WINDOW = 512
/** Slices a second. */
const FPS = 100
/** Below this, hits don't line up with any steady grid: no tempo rather than a wrong one. */
const MIN_CONTRAST = 1.6
/** Tempos near this are favored when the hits fit half or double time just as well. */
const CENTER_BPM = 120
/** Delay from a hit to the slice that shows it, in slices (measured on click tracks). */
const LAG = 0.5

/**
 * The tempo and first beat of a song, or null when it has no steady beat.
 * `channels` are the decoded samples; `hint` is a BPM read from the file's tags.
 */
export function detectTempo(
  channels: Float32Array[],
  sampleRate: number,
  hint?: number | null
): Tempo | null {
  const env = onsets(channels, sampleRate)
  if (!env) return null
  const { all, low, fps, seconds } = env

  const rough =
    hint && hint >= MIN_BPM && hint <= MAX_BPM
      ? hint
      : roughTempo(autocorrelate(all, Math.ceil(((fps * 60) / MIN_BPM) * 4) + 2), fps)
  if (!rough) return null

  const smooth = blur(all, 2)
  let fit = refine(smooth, fps, rough)
  if (!hint) {
    // A grid 2 or 3 beats to the other's 3 or 4 (triplets, dotted rhythms) can also fit.
    // A faster one that fits better is the real beat: slower grids fit more easily.
    for (const ratio of [3 / 2, 4 / 3]) {
      if (rough * ratio > MAX_BPM) continue
      const other = refine(smooth, fps, rough * ratio)
      if (other.contrast > fit.contrast) fit = other
    }
  }
  if (fit.contrast < MIN_CONTRAST) return null

  // Of the four beats in a bar, beat 1 is the one with the most bass.
  const period = (fps * 60) / fit.bpm
  const bass = blur(low, 2)
  let downbeat = 0
  let most = -1
  for (let j = 0; j < 4; j++) {
    const s = gridMean(bass, fit.phase + j * period, period * 4)
    if (s > most) {
      most = s
      downbeat = j
    }
  }
  const frame = fit.phase + downbeat * period
  return { bpm: fit.bpm, firstBeat: Math.round(seconds(frame) * 1000) / 1000 }
}

/**
 * A BPM stored in an MP3's ID3 tag (TBPM), or null. Read it before decoding: decoding
 * hands the bytes over and leaves the buffer empty.
 */
export function readTagBpm(bytes: ArrayBuffer): number | null {
  try {
    const b = new Uint8Array(bytes)
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null // "ID3"
    const version = b[3]
    if (version < 3 || version > 4) return null
    const syncsafe = (i: number): number =>
      (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3]
    const end = Math.min(b.length, 10 + syncsafe(6))
    let i = 10
    if (b[5] & 0x40) i += version === 4 ? syncsafe(10) : 4 + syncsafe(10) // extended header
    while (i + 10 <= end) {
      const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3])
      if (!/^[A-Z0-9]{4}$/.test(id)) break // padding
      const size =
        version === 4
          ? syncsafe(i + 4)
          : ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]) >>> 0
      const body = i + 10
      if (id === 'TBPM' && size > 1 && body + size <= end) {
        // The text is digits in any of the tag's encodings (UTF-16 puts a zero byte beside
        // each one): keep only the digits and the point.
        let text = ''
        for (let k = body + 1; k < body + size; k++) text += String.fromCharCode(b[k])
        const bpm = parseFloat(text.replace(/[^0-9.]/g, ''))
        return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : null
      }
      i = body + size
    }
  } catch {
    // A damaged tag: go by the sound instead.
  }
  return null
}

// ---- Hits ------------------------------------------------------------------------

interface Onsets {
  /** How much louder each slice got than the one before, across all frequencies. */
  all: Float32Array
  /** The same, for the bass only (kick drums). */
  low: Float32Array
  fps: number
  /** The time in the song, in seconds, of a slice (fractions allowed). */
  seconds: (frame: number) => number
}

function onsets(channels: Float32Array[], sampleRate: number): Onsets | null {
  if (!channels.length) return null
  // Mix to mono and drop to about RATE samples a second (averaging keeps the lows).
  const step = Math.max(1, Math.round(sampleRate / RATE))
  const rate = sampleRate / step
  const n = Math.floor(channels[0].length / step)
  const mono = new Float32Array(n)
  const scale = 1 / (step * channels.length)
  for (const ch of channels) {
    for (let i = 0, k = 0; i < n; i++) {
      let s = 0
      for (let j = 0; j < step; j++) s += ch[k++]
      mono[i] += s * scale
    }
  }

  const hop = Math.max(1, Math.round(rate / FPS))
  const fps = rate / hop
  const frames = Math.floor((n - WINDOW) / hop) + 1
  if (frames < fps * 8) return null // under about 8 seconds: too short to judge

  const half = WINDOW / 2
  const lowBins = Math.max(2, Math.round(150 / (rate / WINDOW)))
  const hann = new Float64Array(WINDOW)
  for (let i = 0; i < WINDOW; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW)
  const fft = makeFft(WINDOW)
  const re = new Float64Array(WINDOW)
  const im = new Float64Array(WINDOW)
  const prev = new Float64Array(half + 1)
  const all = new Float32Array(frames)
  const low = new Float32Array(frames)
  let peak = 0

  for (let f = 0; f < frames; f++) {
    const start = f * hop
    for (let i = 0; i < WINDOW; i++) {
      re[i] = mono[start + i] * hann[i]
      im[i] = 0
    }
    fft(re, im)
    let rise = 0
    let riseLow = 0
    for (let k = 1; k <= half; k++) {
      // Loudness on a log scale, so quiet parts of the song count too.
      const m = Math.log1p(10 * Math.sqrt(re[k] * re[k] + im[k] * im[k]))
      const d = m - prev[k]
      if (d > 0 && f > 0) {
        rise += d
        if (k <= lowBins) riseLow += d
      }
      prev[k] = m
    }
    all[f] = rise
    low[f] = riseLow
    if (rise > peak) peak = rise
  }
  if (peak < 1e-3) return null // silence

  // Take away the slow swell of loudness, so only sudden rises count.
  keepRises(all, Math.round(fps))
  keepRises(low, Math.round(fps))
  return { all, low, fps, seconds: (frame) => ((frame + LAG) * hop + WINDOW / 2) / rate }
}

/** Subtract the average over about `width` slices around each one; keep what's above it. */
function keepRises(x: Float32Array, width: number): void {
  const sums = new Float64Array(x.length + 1)
  for (let i = 0; i < x.length; i++) sums[i + 1] = sums[i] + x[i]
  const r = Math.floor(width / 2)
  for (let i = 0; i < x.length; i++) {
    const a = Math.max(0, i - r)
    const b = Math.min(x.length, i + r + 1)
    x[i] = Math.max(0, x[i] - (sums[b] - sums[a]) / (b - a))
  }
}

/** Soften each hit over a few slices, so a beat played a hair early or late still counts. */
function blur(x: Float32Array, sigma: number): Float32Array {
  const r = Math.ceil(sigma * 3)
  const kernel: number[] = []
  for (let i = -r; i <= r; i++) kernel.push(Math.exp(-(i * i) / (2 * sigma * sigma)))
  const out = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) {
    let s = 0
    for (let j = -r; j <= r; j++) {
      const k = i + j
      if (k >= 0 && k < x.length) s += x[k] * kernel[j + r]
    }
    out[i] = s
  }
  return out
}

// ---- Tempo -----------------------------------------------------------------------

/** How alike the hits are to themselves shifted by each gap (0..maxLag slices). */
function autocorrelate(x: Float32Array, maxLag: number): Float64Array {
  const ac = new Float64Array(maxLag + 1)
  for (let lag = 0; lag <= maxLag && lag < x.length; lag++) {
    let s = 0
    for (let i = 0; i + lag < x.length; i++) s += x[i] * x[i + lag]
    ac[lag] = s / (x.length - lag)
  }
  return ac
}

/** The tempo whose beat gap (and 2, 3, 4 beats on) repeats best, to the nearest half BPM. */
function roughTempo(ac: Float64Array, fps: number): number | null {
  let best = 0
  let bestScore = 0
  for (let bpm = MIN_BPM; bpm <= MAX_BPM; bpm += 0.5) {
    const lag = (fps * 60) / bpm
    let s = 0
    for (let k = 1; k <= 4; k++) s += at(ac, lag * k)
    // Half and double time fit the same hits; lean toward everyday tempos.
    const octaves = Math.log2(bpm / CENTER_BPM)
    s *= Math.exp(-0.5 * (octaves / 0.9) ** 2)
    if (s > bestScore) {
      bestScore = s
      best = bpm
    }
  }
  return bestScore > 0 ? best : null
}

interface Fit {
  bpm: number
  /** The slice of the first beat (before picking which beat is beat 1). */
  phase: number
  /** How much better the hits line up with the grid than with a grid between beats. */
  contrast: number
}

/** Fine-tune the tempo near `rough` by lining a beat grid up with the whole song. */
function refine(x: Float32Array, fps: number, rough: number): Fit {
  let best = { bpm: rough, phase: 0, score: -1, contrast: 0 }
  for (let bpm = rough - 1.5; bpm <= rough + 1.5 + 1e-9; bpm += 0.02) {
    if (bpm < MIN_BPM || bpm > MAX_BPM) continue
    const g = bestPhase(x, (fps * 60) / bpm)
    if (g.score > best.score) best = { bpm, ...g }
  }
  // Most songs are made at a whole-number tempo: use it when it fits just as well.
  const whole = Math.round(best.bpm)
  if (Math.abs(whole - best.bpm) < 0.2 && whole >= MIN_BPM && whole <= MAX_BPM) {
    const g = bestPhase(x, (fps * 60) / whole)
    if (g.score >= best.score * 0.95) best = { bpm: whole, ...g }
  }
  return { bpm: Math.round(best.bpm * 100) / 100, phase: best.phase, contrast: best.contrast }
}

/** Where a grid with this beat gap lines up best with the hits, and how well. */
function bestPhase(
  x: Float32Array,
  period: number
): { phase: number; score: number; contrast: number } {
  let phase = 0
  let score = -1
  let total = 0
  let count = 0
  for (let p = 0; p < period; p += 0.5) {
    const s = gridMean(x, p, period)
    total += s
    count++
    if (s > score) {
      score = s
      phase = p
    }
  }
  const mean = total / count
  return { phase, score, contrast: mean > 0 ? score / mean : 0 }
}

/** The average of `x` at start, start + step, start + 2 × step… */
function gridMean(x: Float32Array, start: number, step: number): number {
  let s = 0
  let n = 0
  for (let t = start; t < x.length - 1; t += step) {
    s += at(x, t)
    n++
  }
  return n ? s / n : 0
}

/** `x` at a fractional index, in a straight line between its neighbors. */
function at(x: ArrayLike<number>, t: number): number {
  const i = Math.floor(t)
  if (i < 0 || i + 1 >= x.length) return 0
  const f = t - i
  return x[i] * (1 - f) + x[i + 1] * f
}

// ---- FFT -------------------------------------------------------------------------

/** An in-place FFT for one size (a power of two), with its tables made once. */
function makeFft(size: number): (re: Float64Array, im: Float64Array) => void {
  const bits = Math.log2(size)
  const rev = new Uint32Array(size)
  for (let i = 0; i < size; i++) {
    let r = 0
    for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1)
    rev[i] = r
  }
  const cos = new Float64Array(size / 2)
  const sin = new Float64Array(size / 2)
  for (let i = 0; i < size / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / size)
    sin[i] = -Math.sin((2 * Math.PI * i) / size)
  }
  return (re, im) => {
    for (let i = 0; i < size; i++) {
      const j = rev[i]
      if (j > i) {
        let t = re[i]
        re[i] = re[j]
        re[j] = t
        t = im[i]
        im[i] = im[j]
        im[j] = t
      }
    }
    for (let len = 2; len <= size; len <<= 1) {
      const halfLen = len >> 1
      const stride = size / len
      for (let i = 0; i < size; i += len) {
        for (let j = 0; j < halfLen; j++) {
          const wr = cos[j * stride]
          const wi = sin[j * stride]
          const a = i + j
          const b = a + halfLen
          const tr = re[b] * wr - im[b] * wi
          const ti = re[b] * wi + im[b] * wr
          re[b] = re[a] - tr
          im[b] = im[a] - ti
          re[a] += tr
          im[a] += ti
        }
      }
    }
  }
}
