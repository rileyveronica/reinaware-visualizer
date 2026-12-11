// Lyrics layers: the words of a song, shown in time with the singing.
//
// Timing is done by hand (tap along as each line starts), never by listening to the
// audio. Lyrics are stored in the layer as LRC text, the common synced-lyrics format:
//   [00:12.34]First line          a timed line
//   Second line                   not timed yet
//   [00:20.00]                    an empty timed line: a pause (nothing shown)
import { cssFont } from './fonts'
import { beatEnvelope, type Layer } from './project.svelte'

export interface LyricLine {
  /** Seconds into the song, or null when the line hasn't been timed yet. */
  time: number | null
  /** Empty text with a time marks a pause (an instrumental break). */
  text: string
}

/** A line stays on screen at most this long when nothing comes after it. */
const MAX_HOLD = 8

const TAG = /\[(\d+):(\d+(?:\.\d+)?)\]/g

/** Read LRC text (or plain lyrics, one line per row). */
export function parseLyrics(source: string): LyricLine[] {
  const out: LyricLine[] = []
  for (const raw of source.split(/\r?\n/)) {
    // Metadata like [ar:Artist] or [offset:+100] isn't lyrics.
    if (/^\s*\[[a-z]+:.*\]\s*$/i.test(raw)) continue
    const times: number[] = []
    for (const m of raw.matchAll(TAG)) times.push(Number(m[1]) * 60 + Number(m[2]))
    // Word-by-word tags <00:12.34> from "enhanced" LRC files are dropped.
    const text = raw
      .replace(TAG, '')
      .replace(/<\d+:\d+(?:\.\d+)?>/g, '')
      .trim()
    if (!times.length) {
      if (text) out.push({ time: null, text })
      continue
    }
    // A chorus written once with several times: [00:30.00][01:30.00]Chorus line
    for (const time of times) out.push({ time, text })
  }
  // Timed lines go in time order; untimed ones keep their place after the line before them.
  if (out.every((l) => l.time !== null)) out.sort((a, b) => a.time! - b.time!)
  return out
}

function stamp(t: number): string {
  const m = Math.floor(t / 60)
  const s = (t - m * 60).toFixed(2).padStart(5, '0')
  return `[${String(m).padStart(2, '0')}:${s}]`
}

export function formatLyrics(lines: LyricLine[]): string {
  return lines.map((l) => (l.time === null ? l.text : stamp(l.time) + l.text)).join('\n')
}

export function linesOf(layer: Layer): LyricLine[] {
  return parseLyrics(String(layer.props.lyrics ?? ''))
}

export function setLines(layer: Layer, lines: LyricLine[]): void {
  layer.props.lyrics = formatLyrics(lines)
}

/**
 * New text from the paste box, keeping the timing of lines that are still there.
 * Fixing a typo keeps the line's time; adding or removing lines keeps the rest.
 */
export function retext(old: LyricLine[], text: string): LyricLine[] {
  const rows = text
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean)
  const words = old.filter((l) => l.text)
  // Same number of lines: the user edited words, so keep every time by position.
  if (rows.length === words.length) {
    let i = 0
    return old.map((l) => (l.text ? { time: l.time, text: rows[i++] } : l))
  }
  // Otherwise match lines by their words, carrying pauses along with them.
  const out: LyricLine[] = []
  let p = 0
  for (const row of rows) {
    let found = -1
    for (let k = p; k < Math.min(old.length, p + 12); k++) {
      if (old[k].text === row) {
        found = k
        break
      }
    }
    if (found === -1) {
      out.push({ time: null, text: row })
      continue
    }
    for (let k = p; k < found; k++) if (!old[k].text && old[k].time !== null) out.push(old[k])
    out.push(old[found])
    p = found + 1
  }
  return out
}

// ---- What's on screen at a moment -------------------------------------------------------

interface Timed {
  text: string
  start: number
  /** When the line stops being "the one being sung". */
  end: number
}

/** Timed lines with words, each with its end: the next timed line (or pause), or MAX_HOLD. */
export function timedLines(lines: LyricLine[]): Timed[] {
  const timed = lines.filter((l) => l.time !== null) as { time: number; text: string }[]
  const out: Timed[] = []
  timed.forEach((l, i) => {
    if (!l.text) return
    const next = timed[i + 1]?.time ?? Infinity
    out.push({ text: l.text, start: l.time, end: Math.min(next, l.time + MAX_HOLD) })
  })
  return out
}

/** Index of the last line that has started by time t (-1 before the first). */
function lastStarted(lines: Timed[], t: number): number {
  let i = -1
  while (i + 1 < lines.length && lines[i + 1].start <= t) i++
  return i
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const ease = (v: number): number => 1 - (1 - v) ** 3

// ---- Drawing --------------------------------------------------------------------------

function num(layer: Layer, key: string): number {
  return Number(layer.props[key])
}

function str(layer: Layer, key: string): string {
  return String(layer.props[key])
}

/** Font size in pixels, before shrinking long lines to fit. */
export function lyricPx(layer: Layer, w: number, h: number): number {
  return num(layer, 'size') * Math.min(w, h)
}

function setFont(ctx: CanvasRenderingContext2D, layer: Layer, px: number): void {
  ctx.font = cssFont(str(layer, 'font'), px)
  ctx.letterSpacing = '0px'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
}

/** Font size that keeps a line inside the frame. */
function fitPx(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  text: string,
  px: number,
  maxW: number
): number {
  setFont(ctx, layer, px)
  const width = ctx.measureText(text).width
  return width > maxW ? (px * maxW) / width : px
}

/** Words with the layer's glow, in a color. */
function words(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  text: string,
  x: number,
  y: number,
  px: number,
  color: string,
  glow: number
): void {
  ctx.fillStyle = color
  ctx.shadowColor = str(layer, 'glowColor')
  ctx.shadowBlur = px * 0.6 * glow
  ctx.fillText(text, x, y)
  if (glow > 0.3) ctx.fillText(text, x, y)
  ctx.shadowBlur = 0
}

export function drawLyrics(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const lines = timedLines(linesOf(layer))
  if (!lines.length) return
  const beat = 1 + (num(layer, 'pulse') || 0) * 0.3 * beatEnvelope(t, num(layer, 'every'))
  const px = lyricPx(layer, w, h) * beat
  const cx = num(layer, 'x') * w
  const cy = num(layer, 'y') * h
  const glow = num(layer, 'glow')
  const color = str(layer, 'color')
  const sung = str(layer, 'highlight')
  const maxW = w * 0.92
  ctx.globalAlpha = num(layer, 'opacity')
  const base = ctx.globalAlpha

  switch (str(layer, 'style')) {
    case 'across': {
      // One long strip of lines sliding right to left. Each line reaches the "now"
      // mark as it starts; the part that has passed the mark is lit.
      setFont(ctx, layer, px)
      ctx.textAlign = 'left'
      const gap = px * 2
      const anchor = cx - w * 0.15
      const lefts: number[] = []
      let run = 0
      for (const l of lines) {
        lefts.push(run)
        run += ctx.measureText(l.text).width + gap
      }
      const i = lastStarted(lines, t)
      let offset: number
      if (i === -1) {
        // Before the first line: slide in from the right edge over the last 3 seconds.
        const lead = 3
        const from = -(w - anchor + px)
        offset = from + clamp01(1 - (lines[0].start - t) / lead) * -from
        offset = Math.min(offset, 0)
      } else if (i < lines.length - 1) {
        const k = (t - lines[i].start) / (lines[i + 1].start - lines[i].start)
        offset = lefts[i] + (lefts[i + 1] - lefts[i]) * k
      } else {
        // After the last line: keep going at the speed it was sung.
        const width = run - lefts[i]
        const speed = width / Math.max(lines[i].end - lines[i].start, 2)
        offset = lefts[i] + (t - lines[i].start) * speed
      }
      const x0 = anchor - offset
      const draw = (col: string, g: number): void => {
        lines.forEach((l, j) => {
          const x = x0 + lefts[j]
          if (x > w || x + (lefts[j + 1] ?? run) - lefts[j] < 0) return
          words(ctx, layer, l.text, x, cy, px, col, g)
        })
      }
      ctx.save()
      ctx.globalAlpha = base * 0.55
      draw(color, glow * 0.4)
      ctx.globalAlpha = base
      ctx.beginPath()
      ctx.rect(0, 0, anchor, h)
      ctx.clip()
      draw(sung, glow)
      ctx.restore()
      break
    }

    case 'scroll': {
      // Lines roll upward; the one being sung sits in the middle, lit.
      ctx.textAlign = 'center'
      const step = px * 1.6
      const i = lastStarted(lines, t)
      const pos = i === -1 ? -1 : i - 1 + ease(clamp01((t - lines[i].start) / 0.35))
      for (let j = Math.max(0, i - 2); j <= Math.min(lines.length - 1, i + 3); j++) {
        const d = j - pos - 1
        const y = cy + d * step
        const active = j === i && t < lines[j].end
        const lpx = fitPx(ctx, layer, lines[j].text, px * (active ? 1 : 0.8), maxW)
        setFont(ctx, layer, lpx)
        ctx.globalAlpha = base * (active ? 1 : Math.max(0, 0.45 - Math.abs(d) * 0.12))
        words(ctx, layer, lines[j].text, cx, y, lpx, active ? sung : color, active ? glow : 0)
      }
      break
    }

    case 'karaoke': {
      // The line being sung, filled with color from left to right as it goes; the next
      // line waits underneath.
      ctx.textAlign = 'left'
      const i = lastStarted(lines, t)
      const nextIdx = i + 1
      const current = i >= 0 && t < lines[i].end + 0.4 ? lines[i] : null
      if (current) {
        const lpx = fitPx(ctx, layer, current.text, px, maxW)
        setFont(ctx, layer, lpx)
        const width = ctx.measureText(current.text).width
        const x = cx - width / 2
        const fade = clamp01((current.end + 0.4 - t) / 0.4)
        const progress = clamp01((t - current.start) / ((current.end - current.start) * 0.9))
        ctx.globalAlpha = base * fade
        words(ctx, layer, current.text, x, cy, lpx, color, 0)
        ctx.save()
        ctx.beginPath()
        ctx.rect(x - lpx, cy - lpx * 2, lpx + width * progress, lpx * 4)
        ctx.clip()
        words(ctx, layer, current.text, x, cy, lpx, sung, glow)
        ctx.restore()
      }
      const next = lines[nextIdx]
      if (next && next.start - t < MAX_HOLD) {
        const npx = fitPx(ctx, layer, next.text, px * 0.7, maxW)
        setFont(ctx, layer, npx)
        ctx.textAlign = 'center'
        ctx.globalAlpha = base * 0.45 * clamp01((MAX_HOLD - (next.start - t)) / 1)
        words(ctx, layer, next.text, cx, cy + px * 1.3, npx, color, 0)
      }
      break
    }

    default: {
      // 'line': one line at a time, fading and rising in.
      ctx.textAlign = 'center'
      const i = lastStarted(lines, t)
      if (i === -1) break
      const l = lines[i]
      if (t >= l.end) break
      const fin = ease(clamp01((t - l.start) / 0.25))
      const fout = clamp01((l.end - t) / 0.25)
      const lpx = fitPx(ctx, layer, l.text, px, maxW)
      setFont(ctx, layer, lpx)
      ctx.globalAlpha = base * Math.min(fin, fout)
      words(ctx, layer, l.text, cx, cy + (1 - fin) * lpx * 0.35, lpx, color, glow)
    }
  }
}

/** Where a lyrics layer sits, for the Move tool's box. */
export function lyricsBox(
  layer: Layer,
  w: number,
  h: number
): { x: number; y: number; w: number; h: number } {
  const px = lyricPx(layer, w, h)
  const cy = num(layer, 'y') * h
  const style = str(layer, 'style')
  if (style === 'across') return { x: 0, y: cy - px * 0.9, w, h: px * 1.8 }
  const bw = w * 0.92
  const x = num(layer, 'x') * w - bw / 2
  if (style === 'scroll') return { x, y: cy - px * 2.6, w: bw, h: px * 5.4 }
  if (style === 'karaoke') return { x, y: cy - px * 0.9, w: bw, h: px * 2.6 }
  return { x, y: cy - px * 0.9, w: bw, h: px * 1.8 }
}
