// Draws one frame of the project. The live preview uses this now; export will
// render frames with the same code so the preview and the video always match.
import { beatEnvelope, isActive, project, type Layer } from './project.svelte'
import { mediaElements } from './media'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

function num(layer: Layer, key: string): number {
  return Number(layer.props[key])
}

function str(layer: Layer, key: string): string {
  return String(layer.props[key])
}

function drawMedia(
  ctx: CanvasRenderingContext2D,
  el: HTMLVideoElement | HTMLImageElement,
  w: number,
  h: number,
  fit: string
): void {
  const sw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth
  const sh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight
  if (!sw || !sh) return
  const scale = fit === 'contain' ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh)
  const dw = sw * scale
  const dh = sh * scale
  ctx.drawImage(el, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

/** Where a positioned layer sits on the canvas, in canvas pixels. */
export function layerBox(layer: Layer, w: number, h: number): Box | null {
  const base = Math.min(w, h)
  if (layer.kind === 'pulse') {
    const r = (num(layer, 'size') * base) / 2
    const pad = r * 0.2
    return {
      x: num(layer, 'x') * w - r - pad,
      y: num(layer, 'y') * h - r - pad,
      w: (r + pad) * 2,
      h: (r + pad) * 2
    }
  }
  if (layer.kind === 'text') {
    const size = num(layer, 'size') * base * 1.6
    const width = Math.max(size, str(layer, 'text').length * size * 0.55)
    return {
      x: num(layer, 'x') * w - width / 2,
      y: num(layer, 'y') * h - size * 0.7,
      w: width,
      h: size * 1.4
    }
  }
  return null
}

function drawPulse(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  w: number,
  h: number,
  t: number
): void {
  const env = beatEnvelope(t, num(layer, 'every'))
  const base = Math.min(w, h)
  const cx = num(layer, 'x') * w
  const cy = num(layer, 'y') * h
  const r = ((num(layer, 'size') * base) / 2) * (1 + num(layer, 'strength') * 0.35 * env)
  const color = str(layer, 'color')
  const glow = num(layer, 'glow')

  ctx.globalCompositeOperation = str(layer, 'blend') as GlobalCompositeOperation
  ctx.globalAlpha = num(layer, 'opacity') * (0.75 + 0.25 * env)

  if (str(layer, 'shape') === 'orb') {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, color)
    g.addColorStop(0.35 + 0.2 * env, color + 'aa')
    g.addColorStop(1, color + '00')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  const lineWidth = Math.max(1, num(layer, 'thickness') * base * 0.03)
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.shadowColor = color
  // Two passes: a wide soft glow, then a crisp core.
  ctx.shadowBlur = base * 0.06 * glow * (0.6 + 0.6 * env)
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.shadowBlur = base * 0.015 * glow
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = lineWidth * 0.35
  ctx.globalAlpha *= 0.8
  ctx.stroke()
}

function drawText(ctx: CanvasRenderingContext2D, layer: Layer, w: number, h: number): void {
  const base = Math.min(w, h)
  const size = num(layer, 'size') * base
  ctx.globalAlpha = num(layer, 'opacity')
  ctx.font = `600 ${size}px "Avenir Next", "Segoe UI", Inter, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = str(layer, 'color')
  ctx.shadowColor = str(layer, 'glowColor')
  ctx.shadowBlur = size * 0.6 * num(layer, 'glow')
  const x = num(layer, 'x') * w
  const y = num(layer, 'y') * h
  ctx.fillText(str(layer, 'text'), x, y)
  if (num(layer, 'glow') > 0.3) ctx.fillText(str(layer, 'text'), x, y)
}

export function renderFrame(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)

  // Draw bottom layer first.
  for (let i = project.layers.length - 1; i >= 0; i--) {
    const layer = project.layers[i]
    if (!isActive(layer, t)) continue
    ctx.save()
    switch (layer.kind) {
      case 'video':
      case 'image': {
        const el = mediaElements.get(layer.id)
        if (el) {
          ctx.globalAlpha = num(layer, 'opacity')
          drawMedia(ctx, el, w, h, str(layer, 'fit'))
        }
        break
      }
      case 'dark':
        ctx.globalAlpha = num(layer, 'opacity')
        ctx.fillStyle = str(layer, 'color')
        ctx.fillRect(0, 0, w, h)
        break
      case 'pulse':
        drawPulse(ctx, layer, w, h, t)
        break
      case 'text':
        drawText(ctx, layer, w, h)
        break
    }
    ctx.restore()
  }
}
