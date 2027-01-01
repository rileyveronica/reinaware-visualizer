<script lang="ts">
  import { keys } from '../lib/keys'
  import { canRotate } from '../lib/circuits'
  import { ornamentTurns } from '../lib/ornaments'
  import { onMount, untrack } from 'svelte'
  import Icon from './Icon.svelte'
  import { ICONS, TOOL_INFO } from '../lib/icons'
  import { SWATCHES } from '../lib/controls'
  import {
    formatSeconds,
    addLayer,
    removeLayer,
    assetById,
    clipRange,
    FORMATS,
    formatTime,
    layerAsset,
    makeLayer,
    PROJECT_TYPES,
    project,
    selectedLayer,
    SHAPES,
    sizeKeys,
    stretchKeys,
    toast,
    type Layer
  } from '../lib/project.svelte'
  import { addAssetLayer, importFiles, seek, setVideoEditor, togglePlay } from '../lib/media'
  import {
    drawLayer,
    layerBox,
    mediaRect,
    renderFrame,
    shapePath,
    turnsOf,
    unturn,
    spinPoint,
    tiltOf
  } from '../lib/render'
  import { preview } from '../lib/preview.svelte'
  import { exporter, SHORT_SIDE } from '../lib/exporter.svelte'
  import { hasMask, paintMask, paints, paintStroke, stampOnPaint } from '../lib/masks'
  import { clearMulti, multi } from '../lib/selection.svelte'
  import { pickPainted, pickPart } from '../lib/drawing'
  import { onThisPage, pages, pageAt } from '../lib/flipbook/timing'
  import { currentPage, faintPage, stopOnPage } from '../lib/flipbook/pages.svelte'
  import { MAX_BPM, MIN_BPM } from '../lib/tempo'

  let view: HTMLElement

  let canvas: HTMLCanvasElement
  let overlay: HTMLCanvasElement
  let frameW = $state(0)
  let frameH = $state(0)

  const size = $derived(FORMATS[project.format])
  const selected = $derived(selectedLayer())
  // The drop hint shows only on a truly empty project, so it never covers effects.
  const empty = $derived(!project.audio && project.layers.every((l) => l.kind === 'blank'))
  /** Any drawing has paint yet (maskVersion changes whenever paint does). */
  const inked = $derived(project.maskVersion >= 0 && project.layers.some((l) => paints.has(l.id)))

  const SHAPE_LABEL: Record<string, string> = {
    circle: 'Circle',
    square: 'Square / rectangle',
    triangle: 'Triangle',
    star: '5-point star',
    diamond: 'Diamond',
    hexagon: 'Hexagon',
    octagon: 'Octagon',
    heart: 'Heart',
    ladder: 'Ladder'
  }

  function fit(): void {
    if (!view) return
    const availW = view.clientWidth - 40
    const availH = view.clientHeight - 24
    const scale = Math.min(availW / size.width, availH / size.height)
    frameW = Math.max(100, Math.floor(size.width * scale))
    frameH = Math.max(100, Math.floor(size.height * scale))
    clampPan()
  }

  // A new canvas shape (16:9, 9:16, 1:1) starts back at "fit". Only the format is tracked:
  // fit() reads the zoom and pan, and tracking those would undo every zoom straight away.
  $effect(() => {
    void project.format
    untrack(() => {
      zoom = 1
      panX = panY = 0
      fit()
    })
  })

  // ---- Zoom and pan (view only: never changes the picture or the export) ----
  // zoom 1 = the whole canvas fits the window. The frame is scaled with a CSS transform, so
  // toCanvas() and screenScale() (which read its on-screen rectangle) stay right at any zoom.
  const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16]
  const MIN_ZOOM = ZOOM_STEPS[0]
  const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1]
  let zoom = $state(1)
  let panX = $state(0)
  let panY = $state(0)

  /** Keep some of the canvas in view: its edge can come to the middle, no further. */
  function clampPan(): void {
    if (zoom <= 1) {
      panX = panY = 0
      return
    }
    const limX = (frameW * zoom) / 2
    const limY = (frameH * zoom) / 2
    panX = Math.min(limX, Math.max(-limX, panX))
    panY = Math.min(limY, Math.max(-limY, panY))
  }

  /** Zoom to `next`, keeping the point under the screen position (clientX, clientY) still. */
  function zoomTo(next: number, clientX?: number, clientY?: number): void {
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))
    const r = view.getBoundingClientRect()
    // The point, measured from the middle of the view (where the frame's center sits unpanned).
    const sx = clientX === undefined ? 0 : clientX - (r.left + r.width / 2)
    const sy = clientY === undefined ? 0 : clientY - (r.top + r.height / 2)
    const k = z / zoom
    panX = sx - (sx - panX) * k
    panY = sy - (sy - panY) * k
    zoom = z
    clampPan()
  }

  function zoomStep(dir: 1 | -1, clientX?: number, clientY?: number): void {
    const next =
      dir > 0
        ? (ZOOM_STEPS.find((s) => s > zoom + 1e-3) ?? MAX_ZOOM)
        : ([...ZOOM_STEPS].reverse().find((s) => s < zoom - 1e-3) ?? MIN_ZOOM)
    zoomTo(next, clientX, clientY)
  }

  function zoomFit(): void {
    zoom = 1
    panX = panY = 0
  }

  /** Pinch or ⌘/Ctrl + scroll zooms at the pointer; plain scroll moves around when zoomed in. */
  function onWheel(e: WheelEvent): void {
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
    const dx = e.deltaX * unit
    const dy = e.deltaY * unit
    if (e.ctrlKey || e.metaKey || e.altKey) {
      // Trackpad pinches send small steps; a mouse wheel notch sends ~100. Cap it so both feel even.
      const d = Math.max(-60, Math.min(60, dy))
      zoomTo(zoom * Math.exp(-d * 0.01), e.clientX, e.clientY)
    } else if (zoom > 1) {
      panX -= dx
      panY -= dy
      clampPan()
    }
  }

  function onZoomKey(e: KeyboardEvent): void {
    const el = e.target as HTMLElement
    const typing =
      el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === '=' || e.key === '+') zoomStep(1)
    else if (e.key === '-' || e.key === '_') zoomStep(-1)
    else if (e.key === '0') zoomFit()
    else return
    e.preventDefault()
  }

  // ---- Overlay: selection box and brush cursor (never exported) ----
  let pointer: { x: number; y: number } | null = null

  function brushPx(): number {
    return project.brushSize * size.height
  }

  function drawOverlay(): void {
    const ctx = overlay.getContext('2d')!
    ctx.clearRect(0, 0, overlay.width, overlay.height)
    const painting =
      project.tool === 'brush' || project.tool === 'eraser' || project.tool === 'select'
    // Overlay lines are sized in screen pixels, so they stay thin when zoomed in.
    const k = screenScale()
    if (drag?.mode === 'pick' && drag.moved && drag.points.length) {
      // Select tool, painting over a part: show what's covered so far.
      ctx.save()
      ctx.strokeStyle = 'rgba(255, 47, 166, 0.4)'
      ctx.lineWidth = brushPx() * 2
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      drag.points.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
      ctx.stroke()
      ctx.restore()
    }
    if (painting && pointer) {
      ctx.save()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = k
      ctx.shadowColor = '#000'
      ctx.shadowBlur = 2 * k
      ctx.beginPath()
      ctx.arc(pointer.x, pointer.y, brushPx(), 0, Math.PI * 2)
      ctx.stroke()
      // Inner dashed ring: where the soft edge starts fading.
      if (project.brushSoftness >= 0.02) {
        ctx.setLineDash([3 * k, 3 * k])
        ctx.lineWidth = 0.75 * k
        ctx.beginPath()
        ctx.arc(pointer.x, pointer.y, brushPx() * (1 - project.brushSoftness), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
    }
    const layer = selectedLayer()
    if (!layer || painting) return
    if (project.playing && layer.page) return
    // The rest of a picked group: pink outlines, to show they move along.
    ctx.save()
    ctx.strokeStyle = 'rgba(255,47,166,0.9)'
    ctx.lineWidth = k
    ctx.setLineDash([5 * k, 4 * k])
    for (const other of project.layers) {
      if (other.id === layer.id || !multi.ids.includes(other.id) || other.page) continue
      const b = layerBox(other, size.width, size.height)
      if (!b) continue
      ctx.save()
      tiltWith(ctx, other, b)
      ctx.strokeRect(b.x, b.y, b.w, b.h)
      ctx.restore()
    }
    ctx.restore()
    const box = layerBox(layer, size.width, size.height)
    if (!box) return
    ctx.save()
    tiltWith(ctx, layer, box)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = k
    ctx.setLineDash([5 * k, 4 * k])
    ctx.strokeRect(box.x, box.y, box.w, box.h)
    ctx.setLineDash([])
    ctx.fillStyle = '#fff'
    const hs = 5 * k
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'
    ctx.lineWidth = k
    if (isLine(layer)) {
      // Round handles on both ends: drag one to pivot around the other.
      for (const q of lineEnds(layer)) {
        ctx.beginPath()
        ctx.arc(q.x, q.y, hs * 1.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    } else {
      for (const [x, y] of corners(box)) {
        ctx.fillRect(x - hs, y - hs, hs * 2, hs * 2)
        ctx.strokeRect(x - hs, y - hs, hs * 2, hs * 2)
      }
      // Side handles stretch: wider/narrower from the left and right, taller/shorter from top and bottom.
      if (stretchKeys(layer)) {
        for (const [x, y] of sides(box)) {
          ctx.beginPath()
          ctx.arc(x, y, hs * 0.9, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        }
      }
    }
    const rot = rotateHandle(layer, box)
    if (rot) drawRotateHandle(ctx, rot.x, rot.y)
    ctx.restore()
  }

  /** Draw a tilted picture's outline and handles tilted along with it. */
  function tiltWith(ctx: CanvasRenderingContext2D, layer: Layer, b: Box): void {
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.rotate(tiltOf(layer))
    ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2)
  }

  /** A pink circle with two curved arrows: the rotate handle. */
  function drawRotateHandle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const k = screenScale()
    const r = 10 * k
    ctx.save()
    ctx.setLineDash([])
    ctx.fillStyle = '#ff2fa6'
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 4 * k
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = '#fff'
    ctx.fillStyle = '#fff'
    ctx.lineWidth = 1.8 * k
    const ar = r * 0.55
    for (const start of [-Math.PI * 0.15, Math.PI * 0.85]) {
      const end = start + Math.PI * 0.7
      ctx.beginPath()
      ctx.arc(x, y, ar, start, end)
      ctx.stroke()
      // Arrowhead at the end of each arc, pointing along it.
      const ex = x + Math.cos(end) * ar
      const ey = y + Math.sin(end) * ar
      const tx = -Math.sin(end)
      const ty = Math.cos(end)
      const nx = Math.cos(end)
      const ny = Math.sin(end)
      const a = 3.2 * k
      ctx.beginPath()
      ctx.moveTo(ex + tx * a, ey + ty * a)
      ctx.lineTo(ex + nx * a * 0.9, ey + ny * a * 0.9)
      ctx.lineTo(ex - nx * a * 0.9, ey - ny * a * 0.9)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }

  // ---- Outline / line thickness (top bar) ----
  let thickness = $state(Number(localStorage.getItem('lineThickness')) || 0.25)

  /** Sets the thickness for new outlines and lines, and for the selected one. */
  function setThickness(v: number): void {
    thickness = v
    localStorage.setItem('lineThickness', String(v))
    const l = selectedLayer()
    if (l?.kind === 'shape' && (l.props.shape === 'line' || Number(l.props.fill) === 0)) {
      l.props.stroke = v
    }
  }

  // ---- Preview speed ----
  // Lighter preview renders at half resolution. It only affects the preview, never the export.
  let light = $state(localStorage.getItem('lightPreview') === '1')
  let slow = $state(false)
  let slowDismissed = false
  let fps = $state(60)
  // The project's resolution sets how sharp the preview is (480p looks chunky, on
  // purpose). The preview never goes past 1080p.
  const quality = $derived(Math.min(1, SHORT_SIDE[project.resolution] / 1080) * (light ? 0.5 : 1))
  // Past 2 screen pixels per canvas pixel, show crisp pixels so erased edges are easy to judge.
  const pixelated = $derived((frameW * zoom) / (size.width * quality) >= 2)

  function setLight(on: boolean): void {
    light = on
    localStorage.setItem('lightPreview', on ? '1' : '0')
    slow = false
  }

  let lastFrame = 0
  let slowSince = 0
  function measure(now: number): void {
    const dt = now - lastFrame
    lastFrame = now
    // Only judge speed while playing, and ignore gaps (tab hidden, window moved).
    if (!project.playing || dt <= 0 || dt > 500) {
      slowSince = 0
      return
    }
    fps = fps * 0.95 + (1000 / dt) * 0.05
    if (fps < 28) {
      slowSince ||= now
      if (now - slowSince > 3000 && !light && !slowDismissed) slow = true
    } else {
      slowSince = 0
    }
  }

  onMount(() => {
    const ctx = canvas.getContext('2d')!
    let raf = 0
    const loop = (now: number): void => {
      // While exporting, the export draws every frame; the preview rests so it goes faster.
      if (exporter.running) {
        raf = requestAnimationFrame(loop)
        return
      }
      measure(now)
      // A previewed effect keeps moving even when the song is paused.
      const extra = preview.layer
        ? {
            layer: preview.layer,
            t: project.playing
              ? project.time
              : project.time + (performance.now() - preview.started) / 1000
          }
        : undefined
      renderFrame(
        ctx,
        size.width * quality,
        size.height * quality,
        project.time,
        extra,
        faintPage()
      )
      drawOverlay()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const ro = new ResizeObserver(fit)
    ro.observe(view)
    // Not passive, so a pinch zooms the canvas instead of the page.
    view.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      view.removeEventListener('wheel', onWheel)
    }
  })

  // ---- Pointer tools ----
  type Box = { x: number; y: number; w: number; h: number }

  /** Canvas pixels per screen pixel (the canvas is drawn smaller than 1920 wide). */
  function screenScale(): number {
    const r = overlay?.getBoundingClientRect()
    return r && r.width ? size.width / r.width : 1
  }

  /** Middle of each side: top, right, bottom, left. */
  function sides(b: Box): [number, number][] {
    return [
      [b.x + b.w / 2, b.y],
      [b.x + b.w, b.y + b.h / 2],
      [b.x + b.w / 2, b.y + b.h],
      [b.x, b.y + b.h / 2]
    ]
  }

  function corners(b: Box): [number, number][] {
    return [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x, b.y + b.h],
      [b.x + b.w, b.y + b.h]
    ]
  }

  /** Where the rotate handle sits (just outside the top-right corner), for layers that can rotate. */
  function rotateHandle(layer: Layer, box: Box): { x: number; y: number } | null {
    if (layer.props.rotation === undefined) return null
    if (layer.kind === 'circuit' && !canRotate(layer)) return null
    if (layer.kind === 'ornament' && !ornamentTurns(layer)) return null
    const off = 18 * screenScale()
    const spot = { x: box.x + box.w + off, y: box.y - off }
    if (layer.kind !== 'media') return spot
    // A picture can reach the frame's edge or past it: keep its handle inside, in reach.
    const tilt = tiltOf(layer)
    const seen = spinPoint(spot, box, tilt)
    const inside = {
      x: Math.min(size.width - off, Math.max(off, seen.x)),
      y: Math.min(size.height - off, Math.max(off, seen.y))
    }
    return spinPoint(inside, box, -tilt)
  }

  function rotateAt(p: { x: number; y: number }): Layer | null {
    const layer = selectedLayer()
    if (!layer) return null
    const box = layerBox(layer, size.width, size.height)
    const h = box && rotateHandle(layer, box)
    if (!h) return null
    const q = spinPoint(p, box, -tiltOf(layer))
    return Math.hypot(q.x - h.x, q.y - h.y) <= 13 * screenScale() ? layer : null
  }

  type Pt = { x: number; y: number }
  const isCover = (l: Layer): boolean => l.kind === 'media' && l.props.fit === 'cover'
  const isLine = (l: Layer): boolean => l.kind === 'shape' && l.props.shape === 'line'

  /** The two ends of a line layer, in canvas pixels. */
  function lineEnds(l: Layer): [Pt, Pt] {
    const cx = Number(l.props.x) * size.width
    const cy = Number(l.props.y) * size.height
    const half = (Number(l.props.w) * size.width) / 2
    const a = (Number(l.props.rotation) * Math.PI) / 180
    const dx = Math.cos(a) * half
    const dy = Math.sin(a) * half
    return [
      { x: cx - dx, y: cy - dy },
      { x: cx + dx, y: cy + dy }
    ]
  }

  /** Which end of the selected line is under the pointer (0 or 1). */
  function endAt(p: Pt): { layer: Layer; end: 0 | 1 } | null {
    const layer = selectedLayer()
    if (!layer || !isLine(layer)) return null
    const reach = 12 * screenScale()
    const ends = lineEnds(layer)
    for (const i of [0, 1] as const) {
      if (Math.hypot(p.x - ends[i].x, p.y - ends[i].y) <= reach) return { layer, end: i }
    }
    return null
  }

  /** Snap a point onto a nearby end of another visible line, so lines join cleanly. */
  function snapToLineEnds(p: Pt, except: Layer): Pt {
    const reach = 14 * screenScale()
    for (const l of project.layers) {
      if (l === except || !l.visible || !isLine(l)) continue
      for (const q of lineEnds(l)) if (Math.hypot(p.x - q.x, p.y - q.y) <= reach) return q
    }
    return p
  }

  /** Set a line from two points. */
  function setLine(l: Layer, a: Pt, b: Pt): void {
    l.props.x = (a.x + b.x) / 2 / size.width
    l.props.y = (a.y + b.y) / 2 / size.height
    l.props.w = Math.max(0.002, Math.hypot(b.x - a.x, b.y - a.y) / size.width)
    l.props.rotation = Math.round(((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) * 10) / 10
  }

  // A curved-arrow cursor for rotating (CSS has no built-in rotate cursor).
  const ROTATE_CURSOR =
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M19 12a7 7 0 1 1-2.05-4.95' fill='none' stroke='black' stroke-width='4'/><path d='M19 12a7 7 0 1 1-2.05-4.95' fill='none' stroke='white' stroke-width='2'/><path d='M14 3l5 2-2 5z' fill='white' stroke='black'/></svg>\") 12 12, crosshair"

  /** The corner handle under the pointer on the selected layer, if any (index 0-3). */
  function handleAt(p: {
    x: number
    y: number
  }): { layer: Layer; box: Box; corner: number } | null {
    const layer = selectedLayer()
    if (!layer || isLine(layer)) return null // lines resize from their ends instead
    const box = layerBox(layer, size.width, size.height)
    if (!box) return null
    const reach = 10 * screenScale()
    const q = spinPoint(p, box, -tiltOf(layer))
    const near = ([x, y]: [number, number]): boolean =>
      Math.abs(q.x - x) <= reach && Math.abs(q.y - y) <= reach
    const i = corners(box).findIndex(near)
    if (i >= 0) return { layer, box, corner: i }
    // Side handles are 4 (top) to 7 (left).
    const j = stretchKeys(layer) ? sides(box).findIndex(near) : -1
    return j < 0 ? null : { layer, box, corner: 4 + j }
  }

  const CURSORS = [
    'nwse-resize',
    'nesw-resize',
    'nesw-resize',
    'nwse-resize',
    'ns-resize',
    'ew-resize',
    'ns-resize',
    'ew-resize'
  ]
  let hoverCursor = $state('')

  type Drag =
    | {
        mode: 'move'
        /** Every layer that moves: the one grabbed, plus the rest of a picked group. */
        group: { layer: Layer; x: number; y: number }[]
        /** A Fill-frame picture: the drag slides which part shows (canvas pixels it can slide). */
        crop?: { layer: Layer; x: number; y: number; slackX: number; slackY: number }
        px: number
        py: number
      }
    | { mode: 'end'; layer: Layer; fixed: Pt; end: 0 | 1 }
    | {
        mode: 'rotate'
        layer: Layer
        cx: number
        cy: number
        startAngle: number
        startRotation: number
      }
    | {
        mode: 'resize'
        layer: Layer
        cx: number
        cy: number
        startDist: number
        start: Record<string, number>
        /** How many times bigger it may grow before it would outgrow the frame. */
        room: number
      }
    | {
        mode: 'stretch'
        layer: Layer
        key: string
        /** 'x' for the left/right handles, 'y' for top/bottom. */
        axis: 'x' | 'y'
        center: number
        startDist: number
        start: number
        /** How many times wider (or taller) it may grow before it would outgrow the frame. */
        room: number
      }
    | { mode: 'paint'; layer: Layer }
    /** `into`: in a flipbook, the drawing it goes into when let go (no layer of its own). */
    | { mode: 'shape'; layer: Layer; sx: number; sy: number; into: Layer | null }
    | { mode: 'line'; layer: Layer; sx: number; sy: number; into: Layer | null }
    /** Select tool: a click picks a part; a drag paints over one. Points in canvas pixels. */
    | { mode: 'pick'; points: Pt[]; cx: number; cy: number; moved: boolean }
    /** Moving the view around (middle mouse button, or the Zoom tool). In screen pixels. */
    | { mode: 'pan'; cx: number; cy: number; px: number; py: number; moved: boolean }
  let drag: Drag | null = null
  let lastPoint = { x: 0, y: 0 }

  function toCanvas(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const r = overlay.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * size.width,
      y: ((e.clientY - r.top) / r.height) * size.height
    }
  }

  /** Paint or erase one segment on a layer. Points are in canvas pixels. */
  function strokeOn(layer: Layer, a: { x: number; y: number }, b: { x: number; y: number }): void {
    const erase = project.tool === 'eraser'
    const W = size.width
    const H = size.height
    if (layer.kind === 'media') {
      const rect = mediaRect(layer, W, H)
      const asset = layerAsset(layer)
      if (!rect || !asset) return
      const turns = turnsOf(layer)
      const uv = (at: { x: number; y: number }): { u: number; v: number } => {
        const p = spinPoint(at, rect, -tiltOf(layer))
        return unturn(turns, (p.x - rect.x) / rect.w, (p.y - rect.y) / rect.h)
      }
      // The brush is measured against the picture's own width, wherever that side is now.
      const radius = brushPx() / (turns % 2 ? rect.h : rect.w)
      paintMask(layer.id, asset.width, asset.height, uv(a), uv(b), radius, erase)
    } else if (layer.kind === 'blank') {
      paintStroke(
        layer.id,
        W,
        H,
        { u: a.x / W, v: a.y / H },
        { u: b.x / W, v: b.y / H },
        brushPx() / W,
        project.brushColor,
        erase
      )
    } else {
      paintMask(
        layer.id,
        W,
        H,
        { u: a.x / W, v: a.y / H },
        { u: b.x / W, v: b.y / H },
        brushPx() / W,
        erase
      )
    }
  }

  /**
   * Effects grow at most to fill the frame (bigger is heavy on the GPU and never seen).
   * `fit` is how many times bigger the grabbed box can get before it outgrows the frame.
   * One that is already bigger can shrink but not grow. Pictures and videos may still
   * go past the frame, to crop them.
   */
  function growRoom(layer: Layer, fit: number): number {
    return layer.kind === 'media' ? Infinity : Math.max(1, fit)
  }

  function onPointerDown(e: PointerEvent): void {
    const p = toCanvas(e)
    const tool = project.tool
    // Work on the page you see, not on one that has already flipped past.
    if (project.flipbook && project.playing && tool !== 'zoom' && e.button === 0) stopOnPage()

    if (e.button === 1 || tool === 'zoom') {
      // Middle button with any tool, or the Zoom tool: drag moves the view; a click zooms.
      e.preventDefault()
      drag = { mode: 'pan', cx: e.clientX, cy: e.clientY, px: panX, py: panY, moved: false }
      hoverCursor = 'grabbing'
    } else if (e.button !== 0) {
      return
    } else if (tool === 'select') {
      drag = { mode: 'pick', points: [p], cx: e.clientX, cy: e.clientY, moved: false }
    } else if (tool === 'move' && endAt(p)) {
      // Grab a line end: the other end stays put as the anchor.
      const { layer, end } = endAt(p)!
      drag = { mode: 'end', layer, end, fixed: lineEnds(layer)[end === 0 ? 1 : 0] }
    } else if (tool === 'move' && rotateAt(p)) {
      // Grab the rotate handle: spin around the layer's center.
      const layer = rotateAt(p)!
      const cx = Number(layer.props.x) * size.width
      const cy = Number(layer.props.y) * size.height
      drag = {
        mode: 'rotate',
        layer,
        cx,
        cy,
        startAngle: Math.atan2(p.y - cy, p.x - cx),
        startRotation: Number(layer.props.rotation)
      }
    } else if (tool === 'move' && handleAt(p) && handleAt(p)!.corner >= 4) {
      // Grab a side: stretch the layer wider or taller.
      const { layer, box, corner } = handleAt(p)!
      const axis = corner === 5 || corner === 7 ? 'x' : 'y'
      const key = stretchKeys(layer)![axis]
      const center = axis === 'x' ? box.x + box.w / 2 : box.y + box.h / 2
      drag = {
        mode: 'stretch',
        layer,
        key,
        axis,
        center,
        startDist: Math.max(1, Math.abs((axis === 'x' ? p.x : p.y) - center)),
        start: Number(layer.props[key]) || 1,
        room: growRoom(layer, axis === 'x' ? size.width / box.w : size.height / box.h)
      }
    } else if (tool === 'move' && handleAt(p)) {
      // Grab a corner: scale the layer around its center.
      const { layer, box } = handleAt(p)!
      const cx = box.x + box.w / 2
      const cy = box.y + box.h / 2
      drag = {
        mode: 'resize',
        layer,
        cx,
        cy,
        startDist: Math.max(1, Math.hypot(p.x - cx, p.y - cy)),
        start: Object.fromEntries(sizeKeys(layer).map((k) => [k, Number(layer.props[k])])),
        room: growRoom(layer, Math.min(size.width / box.w, size.height / box.h))
      }
    } else if (tool === 'move') {
      const under = (l: Layer): boolean => {
        if (!l.visible || !onThisPage(l, project.time)) return false
        const b = layerBox(l, size.width, size.height)
        if (!b) return isCover(l) && l.id === project.selectedId
        const q = spinPoint(p, b, -tiltOf(l))
        return q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h
      }
      // Where layers overlap, keep hold of what's already selected (or picked as a group).
      const hit =
        project.layers.find(
          (l) => (l.id === project.selectedId || multi.ids.includes(l.id)) && under(l)
        ) ?? project.layers.find(under)
      if (!hit) return
      // Layers picked together in the Layers panel (or pasted together) move as one.
      const inGroup = multi.ids.includes(hit.id) && !hit.page
      if (!inGroup) clearMulti()
      project.selectedId = hit.id
      const members = inGroup ? project.layers.filter((l) => multi.ids.includes(l.id)) : [hit]
      // A selected Fill-frame picture fills the whole canvas: dragging it picks what part shows.
      const rect = !inGroup && isCover(hit) ? mediaRect(hit, size.width, size.height) : null
      if (rect) {
        drag = {
          mode: 'move',
          group: [],
          crop: {
            layer: hit,
            x: Number(hit.props.cropX ?? 0.5),
            y: Number(hit.props.cropY ?? 0.5),
            slackX: rect.w - size.width,
            slackY: rect.h - size.height
          },
          px: p.x / size.width,
          py: p.y / size.height
        }
        overlay.setPointerCapture(e.pointerId)
        return
      }
      drag = {
        mode: 'move',
        group: members
          .filter((l) => typeof l.props.x === 'number' && typeof l.props.y === 'number')
          .map((l) => ({ layer: l, x: Number(l.props.x), y: Number(l.props.y) })),
        px: p.x / size.width,
        py: p.y / size.height
      }
    } else if (tool === 'brush' || tool === 'eraser') {
      const layer = selectedLayer()
      if (!layer) {
        toast('Select a layer first, then paint or erase on it')
        return
      }
      if (tool === 'brush' && layer.kind !== 'blank' && !hasMask(layer.id)) {
        toast(
          layer.page
            ? 'This page is a picture, so the brush only paints back what you erased. To draw, click + for an empty page'
            : 'The brush paints on blank layers, or paints back parts you erased'
        )
        return
      }
      lastPoint = p
      drag = { mode: 'paint', layer }
      strokeOn(layer, p, p)
    } else if (tool === 'line') {
      const into = drawingTarget()
      const added = addLayer(
        makeLayer('shape', 'Line', {
          shape: 'line',
          fill: 0,
          stroke: thickness,
          strokeColor: project.brushColor,
          glow: 0.8,
          x: p.x / size.width,
          y: p.y / size.height,
          w: 0.001,
          h: 0.02,
          rotation: 0
        })
      )
      if (!added) return
      const start = snapToLineEnds(p, selectedLayer()!)
      drag = { mode: 'line', layer: selectedLayer()!, sx: start.x, sy: start.y, into }
    } else if (tool === 'text') {
      // Drop a text layer where clicked, then jump to its text box so typing replaces it.
      if (!addLayer(makeLayer('text', 'Text', { x: p.x / size.width, y: p.y / size.height })))
        return
      project.panel = 'Properties'
      project.tool = 'move'
      setTimeout(() => {
        const input = document.querySelector<HTMLTextAreaElement>('.prop .text')
        input?.focus()
        input?.select()
      }, 60)
      return
    } else if (tool === 'shape') {
      const into = drawingTarget()
      const added = addLayer(
        makeLayer('shape', SHAPE_LABEL[project.shapeType] ?? 'Shape', {
          shape: project.shapeType,
          // A ladder is lines only, so it always gets an outline; it starts in perspective.
          fill: project.shapeFilled && project.shapeType !== 'ladder' ? 1 : 0,
          stroke: project.shapeFilled && project.shapeType !== 'ladder' ? 0 : thickness,
          perspective: project.shapeType === 'ladder' ? 0.85 : 0,
          fillColor: project.brushColor,
          strokeColor: project.brushColor,
          x: p.x / size.width,
          y: p.y / size.height,
          w: 0.001,
          h: 0.001
        })
      )
      if (!added) return
      drag = { mode: 'shape', layer: selectedLayer()!, sx: p.x, sy: p.y, into }
    } else {
      toast(`${TOOL_INFO[tool].label} is coming in a later version`)
      return
    }
    overlay.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: PointerEvent): void {
    const p = toCanvas(e)
    pointer = p
    if (!drag) {
      if (project.tool === 'zoom') hoverCursor = e.altKey ? 'zoom-out' : ''
      else if (project.tool !== 'move') hoverCursor = ''
      else if (endAt(p)) hoverCursor = 'grab'
      else if (rotateAt(p)) hoverCursor = ROTATE_CURSOR
      else {
        const h = handleAt(p)
        hoverCursor = h ? CURSORS[h.corner] : ''
      }
      return
    }
    if (drag.mode === 'pick') {
      if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) > 4) drag.moved = true
      drag.points.push(p)
    } else if (drag.mode === 'pan') {
      const dx = e.clientX - drag.cx
      const dy = e.clientY - drag.cy
      if (Math.hypot(dx, dy) > 3) drag.moved = true
      if (drag.moved) {
        panX = drag.px + dx
        panY = drag.py + dy
        clampPan()
      }
    } else if (drag.mode === 'end') {
      let q = snapToLineEnds(p, drag.layer)
      if (q === p && e.shiftKey) {
        // Snap the angle to 45° steps around the anchor.
        const len = Math.hypot(p.x - drag.fixed.x, p.y - drag.fixed.y)
        const a =
          Math.round(Math.atan2(p.y - drag.fixed.y, p.x - drag.fixed.x) / (Math.PI / 4)) *
          (Math.PI / 4)
        q = { x: drag.fixed.x + Math.cos(a) * len, y: drag.fixed.y + Math.sin(a) * len }
      }
      // Keep the ends in order so the end being dragged stays the same handle.
      if (drag.end === 1) setLine(drag.layer, drag.fixed, q)
      else setLine(drag.layer, q, drag.fixed)
    } else if (drag.mode === 'rotate') {
      const a = Math.atan2(p.y - drag.cy, p.x - drag.cx)
      let deg = drag.startRotation + ((a - drag.startAngle) * 180) / Math.PI
      if (e.shiftKey) deg = Math.round(deg / 15) * 15 // snap to 15° steps
      deg = ((((deg + 180) % 360) + 360) % 360) - 180 // keep within -180..180
      drag.layer.props.rotation = Math.round(deg * 10) / 10
    } else if (drag.mode === 'stretch') {
      const d = Math.abs((drag.axis === 'x' ? p.x : p.y) - drag.center)
      const factor = Math.min(drag.room, Math.max(0.02, d / drag.startDist))
      const v = drag.start * factor
      drag.layer.props[drag.key] =
        Math.round(Math.min(drag.key.startsWith('stretch') ? 4 : 6, Math.max(0.05, v)) * 1000) /
        1000
    } else if (drag.mode === 'resize') {
      const factor = Math.min(
        drag.room,
        Math.max(0.02, Math.hypot(p.x - drag.cx, p.y - drag.cy) / drag.startDist)
      )
      for (const [k, v] of Object.entries(drag.start)) {
        drag.layer.props[k] = Math.min(6, Math.max(0.005, v * factor))
      }
    } else if (drag.mode === 'move') {
      const dx = p.x / size.width - drag.px
      const dy = p.y / size.height - drag.py
      for (const m of drag.group) {
        m.layer.props.x = Math.min(1, Math.max(0, m.x + dx))
        m.layer.props.y = Math.min(1, Math.max(0, m.y + dy))
      }
      const c = drag.crop
      if (c) {
        // The picture follows the pointer: moving right shows more of its left side.
        const clamp = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000
        if (c.slackX > 1) c.layer.props.cropX = clamp(c.x - (dx * size.width) / c.slackX)
        if (c.slackY > 1) c.layer.props.cropY = clamp(c.y - (dy * size.height) / c.slackY)
      }
    } else if (drag.mode === 'paint') {
      strokeOn(drag.layer, lastPoint, p)
      lastPoint = p
    } else if (drag.mode === 'line') {
      const target = snapToLineEnds(p, drag.layer)
      let dx = target.x - drag.sx
      let dy = target.y - drag.sy
      if (e.shiftKey && target === p) {
        // Snap to 45° steps.
        const len = Math.hypot(dx, dy)
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
        dx = Math.cos(a) * len
        dy = Math.sin(a) * len
      }
      drag.layer.props.w = Math.hypot(dx, dy) / size.width
      drag.layer.props.rotation = (Math.atan2(dy, dx) * 180) / Math.PI
      drag.layer.props.x = (drag.sx + dx / 2) / size.width
      drag.layer.props.y = (drag.sy + dy / 2) / size.height
    } else {
      let w = Math.abs(p.x - drag.sx)
      let h = Math.abs(p.y - drag.sy)
      if (e.shiftKey) w = h = Math.max(w, h)
      const x = p.x < drag.sx ? drag.sx - w : drag.sx
      const y = p.y < drag.sy ? drag.sy - h : drag.sy
      drag.layer.props.w = w / size.width
      drag.layer.props.h = h / size.height
      drag.layer.props.x = (x + w / 2) / size.width
      drag.layer.props.y = (y + h / 2) / size.height
    }
  }

  function onPointerUp(e: PointerEvent): void {
    if (drag?.mode === 'pick') {
      // A click picks the part under it (and everything joined to it); a drag picks
      // just the ink painted over.
      if (drag.moved) void pickPainted(drag.points, brushPx())
      else void pickPart(drag.points[0], 18 * screenScale())
    }
    if (drag?.mode === 'pan') {
      // A click (no drag) with the Zoom tool zooms in there; Option/Alt-click zooms out.
      if (!drag.moved && project.tool === 'zoom' && e.button === 0) {
        zoomStep(e.altKey ? -1 : 1, e.clientX, e.clientY)
      }
      hoverCursor = ''
    }
    if (drag?.mode === 'line' && Number(drag.layer.props.w) * size.width < 10) {
      // A click without dragging places a default-length horizontal line.
      drag.layer.props.w = 0.25
      drag.layer.props.rotation = 0
    }
    if (drag?.mode === 'shape') {
      // A click without dragging places a default-size shape.
      const l = drag.layer
      if (Number(l.props.w) * size.width < 10) {
        const side = size.height * 0.25
        l.props.w = side / size.width
        l.props.h = side / size.height
      }
    }
    if ((drag?.mode === 'shape' || drag?.mode === 'line') && drag.into) {
      stampIntoDrawing(drag.layer, drag.into)
    } else if (drag?.mode === 'shape') {
      // Back to Move, so the new shape can be resized or dragged right away.
      project.tool = 'move'
    }
    drag = null
  }

  /** In a flipbook, shapes and lines drawn on a drawing layer become part of it. */
  function drawingTarget(): Layer | null {
    const l = selectedLayer()
    return project.flipbook && l?.kind === 'blank' ? l : null
  }

  /**
   * The shape (or line) just drawn goes into the drawing's paint, as it looks now but
   * without beat pulsing, and its own layer goes away. The drawing stays selected.
   */
  function stampIntoDrawing(shape: Layer, into: Layer): void {
    const still = { ...shape, props: { ...shape.props, pulse: 0, float: 0, floatSide: 0 } }
    stampOnPaint(into.id, size.width, size.height, (ctx, w, h) =>
      drawLayer(ctx, still, w, h, project.time)
    )
    removeLayer(shape.id)
    project.selectedId = into.id
  }

  // ---- Drop files or assets onto the canvas ----
  let dropHover = $state(false)

  function accepts(e: DragEvent): boolean {
    const types = e.dataTransfer?.types ?? []
    return types.includes('Files') || types.includes('application/x-asset')
  }

  async function onDrop(e: DragEvent): Promise<void> {
    if (!accepts(e)) return
    e.preventDefault()
    e.stopPropagation()
    dropHover = false
    const p = toCanvas(e)
    const at = { x: p.x / size.width, y: p.y / size.height }
    const assetId = e.dataTransfer?.getData('application/x-asset')
    if (assetId) {
      const asset = assetById(assetId)
      if (asset) addAssetLayer(asset, at)
      return
    }
    const files = e.dataTransfer?.files
    if (!files?.length) return
    const added = await importFiles(files)
    for (const asset of added) if (asset.kind !== 'audio') addAssetLayer(asset, at)
  }

  function shapeIcon(node: HTMLCanvasElement, type: string): void {
    const ctx = node.getContext('2d')!
    ctx.translate(20, 20)
    // The ladder's icon shows it in perspective, the way it is drawn by default.
    shapePath(ctx, type, 13, 13, type === 'ladder' ? 0.85 : 0)
    ctx.strokeStyle = '#ece8ff'
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.stroke()
  }

  /** The page being worked on, counting from 1. */
  const pageNumber = $derived(pages().findIndex((p) => p.id === currentPage()?.id) + 1)
  const showing = $derived(pages().findIndex((p) => p.id === pageAt(project.time)?.id) + 1)

  const toolName = $derived(TOOL_INFO[project.tool].label.split(':')[0])

  /** The shape bar is short on room: a few colors, then the picker for any other. */
  const SHAPE_SWATCHES = SWATCHES.slice(0, 5)
</script>

<svelte:window onkeydown={onZoomKey} />

<section class="stage">
  <div class="options">
    <span class="tool-name">{toolName}</span>
    {#if project.tool === 'brush' || project.tool === 'eraser'}
      <label class="size">
        Size
        <input
          type="range"
          min="0.005"
          max="0.25"
          step="0.001"
          bind:value={project.brushSize}
          style="--fill:{((project.brushSize - 0.005) / 0.245) * 100}%"
        />
      </label>
      <label class="size" title="Hard edge (left) to soft, feathered edge (right)">
        Edge
        <span class="edge-label">Hard</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          bind:value={project.brushSoftness}
          style="--fill:{project.brushSoftness * 100}%"
        />
        <span class="edge-label">Soft</span>
      </label>
      {#if project.tool === 'brush'}
        <div class="swatches">
          {#each SWATCHES as s (s)}
            <button
              class="sw"
              class:on={project.brushColor === s}
              style="background:{s}"
              aria-label="Brush color {s}"
              onclick={() => (project.brushColor = s)}
            ></button>
          {/each}
          <label class="sw custom" title="Pick any color">
            <input type="color" bind:value={project.brushColor} />
          </label>
        </div>
      {/if}
      <span class="note">
        {#if !selected}
          Select a layer to {project.tool === 'eraser' ? 'erase' : 'paint'} on
        {:else if project.tool === 'eraser'}
          Erasing <b>{selected.name}</b>: drag over the parts to remove
        {:else if selected.kind === 'blank'}
          Painting on <b>{project.flipbook ? `page ${pageNumber}` : selected.name}</b>
        {:else}
          Painting back erased parts of <b>{selected.name}</b>
        {/if}
      </span>
    {:else if project.tool === 'line'}
      <label class="size" title="How thick outlines and lines are">
        Thickness
        <input
          type="range"
          min="0.03"
          max="1"
          step="0.01"
          value={thickness}
          oninput={(e) => setThickness(Number(e.currentTarget.value))}
          style="--fill:{((thickness - 0.03) / 0.97) * 100}%"
        />
      </label>
      <div class="swatches">
        {#each SWATCHES.slice(0, 7) as s (s)}
          <button
            class="sw"
            class:on={project.brushColor === s}
            style="background:{s}"
            aria-label="Line color {s}"
            onclick={() => (project.brushColor = s)}
          ></button>
        {/each}
      </div>
      <span class="note">
        Drag to draw a line · ends snap to other lines · drag an end to pivot · Shift for straight
        angles · Delete removes the selected line
      </span>
    {:else if project.tool === 'text'}
      <span class="note">Click on the canvas where you want the words, then type them</span>
    {:else if project.tool === 'select'}
      <label class="size" title="How wide the paint-over brush is">
        Paint size
        <input
          type="range"
          min="0.005"
          max="0.25"
          step="0.001"
          bind:value={project.brushSize}
          style="--fill:{((project.brushSize - 0.005) / 0.245) * 100}%"
        />
      </label>
      <span class="note">
        Click a line in a drawing to give that part its own layer · parts that touch or cross: paint
        over just that part · remove the background first (Properties)
      </span>
    {:else if project.tool === 'zoom'}
      <span class="note">
        Click to zoom in · Option/Alt-click to zoom out · drag to move around · 0 fits the canvas.
        With any tool: pinch or {keys('⌘ + scroll')} to zoom, scroll to move around
      </span>
    {:else if project.tool === 'shape'}
      <div class="shapes">
        {#each SHAPES as s (s)}
          <button
            class="shape-btn"
            class:on={project.shapeType === s}
            title={SHAPE_LABEL[s]}
            onclick={() => (project.shapeType = s)}
          >
            <canvas width="40" height="40" use:shapeIcon={s}></canvas>
          </button>
        {/each}
      </div>
      <div class="seg">
        <button class:on={project.shapeFilled} onclick={() => (project.shapeFilled = true)}>
          Filled
        </button>
        <button class:on={!project.shapeFilled} onclick={() => (project.shapeFilled = false)}>
          Outline
        </button>
      </div>
      {#if !project.shapeFilled}
        <label class="size" title="How thick outlines and lines are">
          Thickness
          <input
            type="range"
            min="0.03"
            max="1"
            step="0.01"
            value={thickness}
            oninput={(e) => setThickness(Number(e.currentTarget.value))}
            style="--fill:{((thickness - 0.03) / 0.97) * 100}%"
          />
        </label>
      {/if}
      <div class="swatches">
        {#each SHAPE_SWATCHES as s (s)}
          <button
            class="sw"
            class:on={project.brushColor === s}
            style="background:{s}"
            aria-label="Shape color {s}"
            onclick={() => (project.brushColor = s)}
          ></button>
        {/each}
        <label
          class="sw custom"
          class:on={!SHAPE_SWATCHES.includes(project.brushColor)}
          title="Pick any color"
        >
          <input type="color" aria-label="Pick any color" bind:value={project.brushColor} />
        </label>
      </div>
    {:else}
      <span class="note">
        Drag images, shapes, text and rings to move them. Drop files or assets on the canvas to add
        them.
      </span>
    {/if}
    {#if project.type === 'video' && !project.flipbook}
      <div
        class="seg modes"
        class:crowded={['brush', 'shape', 'line'].includes(project.tool)}
        role="group"
        aria-label="Mode"
      >
        <button
          class:on={!project.videoEdit}
          aria-pressed={!project.videoEdit}
          title="New videos start at the playhead, so layers can play on top of each other"
          onclick={() => setVideoEditor(false)}
        >
          Visualizer Mode
        </button>
        <button
          class:on={project.videoEdit}
          aria-pressed={project.videoEdit}
          title="New videos go after the last one, one after another"
          onclick={() => setVideoEditor(true)}
        >
          Video Editor Mode
        </button>
      </div>
    {/if}
  </div>

  <div class="view" bind:this={view}>
    <div
      class="frame"
      class:drop={dropHover}
      class:pixelated
      style="width:{frameW}px;height:{frameH}px;transform:translate({panX}px, {panY}px) scale({zoom})"
      role="region"
      aria-label="Canvas"
      ondragover={(e) => {
        if (!accepts(e)) return
        e.preventDefault()
        e.stopPropagation()
        dropHover = true
      }}
      ondragleave={() => (dropHover = false)}
      ondrop={onDrop}
    >
      <canvas bind:this={canvas} width={size.width * quality} height={size.height * quality}
      ></canvas>
      <canvas
        bind:this={overlay}
        class="overlay tool-{project.tool}"
        style:cursor={hoverCursor || null}
        width={size.width}
        height={size.height}
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointerleave={() => (pointer = null)}
        onauxclick={(e) => e.preventDefault()}
      ></canvas>
      {#if empty && !preview.layer && project.flipbook}
        <!-- Shown until the first ink: the drawing layers start empty. -->
        {#if !inked}
          <div class="hint">
            <strong>Draw your first page with the brush or a shape</strong>
            <span>Then click + below for the next page. Space plays them.</span>
          </div>
        {/if}
      {:else if empty && !preview.layer}
        <div class="hint">
          <strong>Drop images, videos or a song here</strong>
          <span>or click an effect in the Effects tab to add a layer. Space plays.</span>
        </div>
      {/if}
    </div>

    <div
      class="zoomctl"
      title={keys(
        'Zoom: pinch or ⌘ + scroll on the canvas · scroll or middle-drag to move around · = and - keys · 0 to fit'
      )}
    >
      <button aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onclick={() => zoomStep(-1)}>
        −
      </button>
      <button class="pct" aria-label="Fit canvas to window" onclick={zoomFit}>
        {Math.round(zoom * 100)}%
      </button>
      <button aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onclick={() => zoomStep(1)}>
        +
      </button>
      {#if zoom !== 1 || panX || panY}
        <button class="fit" onclick={zoomFit}>Fit</button>
      {/if}
    </div>
  </div>

  {#if slow}
    <div class="perf">
      <span>
        Preview is running slowly ({Math.round(fps)} fps). Your exported video will still be full quality
        and smooth.
      </span>
      <button class="btn small primary" onclick={() => setLight(true)}>Use lighter preview</button>
      <button
        class="btn small"
        onclick={() => {
          slow = false
          slowDismissed = true
        }}
      >
        Dismiss
      </button>
    </div>
  {:else if light}
    <div class="perf quiet">
      <span>Lighter preview is on (half resolution). Export is unaffected.</span>
      <button class="btn small" onclick={() => setLight(false)}>Full quality preview</button>
    </div>
  {/if}

  <div class="transport">
    <button
      class="btn icon ghost"
      title="Back to start (Home)"
      onclick={() => seek(clipRange().start)}
    >
      <Icon path={ICONS.start} />
    </button>
    <button
      class="play"
      title={project.playing ? 'Pause (Space)' : 'Play (Space)'}
      onclick={togglePlay}
    >
      <Icon path={project.playing ? ICONS.pause : ICONS.play} size={18} />
    </button>
    {#if project.flipbook}
      <span class="tc page">Page {showing}</span>
      <span class="dur">
        of {pages().length} · {formatSeconds(clipRange().end - clipRange().start)}
      </span>
    {:else}
      <span class="tc">{formatTime(project.time)}</span>
      <span class="dur">/ {formatTime(project.duration)}</span>

      <label class="bpm has-tip">
        <input type="number" min={MIN_BPM} max={MAX_BPM} step="any" bind:value={project.bpm} />
        BPM
        <span class="tip-bubble wrap">
          Raise or lower the BPM to adjust the pulse timing; the song plays at the same speed.
        </span>
      </label>

      {#if project.type !== 'video'}
        {@const clip = clipRange()}
        <div
          class="clipctl"
          title={`The part of the song this ${PROJECT_TYPES[project.type].label} uses`}
        >
          <span class="cliptime">
            Clip {formatTime(clip.start, false)}–{formatTime(clip.end, false)}
          </span>
          <select
            aria-label="Clip length"
            value={project.clipLength}
            onchange={(e) => (project.clipLength = Number(e.currentTarget.value))}
          >
            {#each PROJECT_TYPES[project.type].lengths as s (s)}
              <option value={s}>{formatSeconds(s)}</option>
            {/each}
          </select>
        </div>
      {/if}
    {/if}
  </div>
</section>

<style>
  .stage {
    grid-area: stage;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    position: relative;
    padding-top: 44px;
    padding-bottom: 12px;
    background:
      radial-gradient(circle at 50% 40%, rgba(155, 92, 255, 0.08), transparent 60%), var(--bg);
  }

  .options {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 44px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 14px;
    border-bottom: 1px solid var(--line);
    background: var(--panel);
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
  }

  .tool-name {
    color: var(--pink);
    font-weight: 600;
  }

  .note {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .note b {
    color: var(--text);
  }

  .size {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .size input {
    width: 110px;
  }

  .edge-label {
    font-size: 11px;
    opacity: 0.7;
  }

  .swatches {
    display: flex;
    gap: 5px;
  }

  .sw {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.15);
    padding: 0;
    position: relative;
    overflow: hidden;
  }

  .sw.on {
    border-color: #fff;
    box-shadow: 0 0 8px var(--pink);
  }

  .sw.custom {
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
    cursor: pointer;
  }

  .sw.custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .shapes {
    display: flex;
    gap: 2px;
  }

  .shape-btn {
    width: 32px;
    height: 32px;
    padding: 4px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
  }

  .shape-btn canvas {
    position: static;
    width: 100%;
    height: 100%;
    display: block;
  }

  .shape-btn.on {
    border-color: var(--pink);
    background: rgba(255, 47, 166, 0.15);
  }

  /* Controls in the top bar keep their size; only the hint text trims itself. */
  .options > :global(*) {
    flex-shrink: 0;
  }

  .options > .note {
    flex-shrink: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .seg {
    display: flex;
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }

  /* Which mode the project is in, always at the right end of the bar. */
  .options {
    container-type: inline-size;
  }

  .options > .modes {
    margin-left: auto;
  }

  /* A small laptop, with a tool that has many settings: just the current mode's name. */
  @container (max-width: 1000px) {
    .modes.crowded button:not(.on) {
      display: none;
    }
  }

  .seg button {
    border: 0;
    background: none;
    padding: 5px 10px;
    color: var(--muted);
  }

  .seg button.on {
    background: rgba(63, 240, 255, 0.15);
    color: var(--cyan);
  }

  /* The window onto the canvas: fills the space, and clips the canvas when zoomed in. */
  .view {
    flex: 1 1 0;
    min-height: 0;
    align-self: stretch;
    position: relative;
    overflow: hidden;
    display: grid;
    place-items: center;
  }

  .frame {
    position: relative;
    flex-shrink: 0;
    transform-origin: center;
    border-radius: 4px;
    overflow: hidden;
    box-shadow:
      0 0 0 1px var(--line),
      0 20px 60px rgba(0, 0, 0, 0.6);
    background: #000;
  }

  .frame.drop {
    box-shadow:
      0 0 0 2px var(--cyan),
      0 0 40px rgba(63, 240, 255, 0.4);
  }

  .frame canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  /* Zoomed in close: show the picture's real pixels, crisp, not smoothed. */
  .frame.pixelated canvas:not(.overlay) {
    image-rendering: pixelated;
  }

  .overlay.tool-move {
    cursor: move;
  }

  .overlay.tool-zoom {
    cursor: zoom-in;
  }

  .zoomctl {
    position: absolute;
    left: 12px;
    bottom: 8px;
    display: flex;
    align-items: center;
    padding: 2px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: rgba(10, 8, 20, 0.75);
    color: var(--muted);
    font-size: 12px;
    opacity: 0.8;
    transition: opacity 0.15s;
  }

  .zoomctl:hover {
    opacity: 1;
  }

  .zoomctl button {
    border: 0;
    background: none;
    color: inherit;
    min-width: 24px;
    height: 22px;
    padding: 0 6px;
    border-radius: 999px;
    font-size: 14px;
    line-height: 1;
  }

  .zoomctl button:hover:not(:disabled) {
    background: var(--panel-2);
    color: var(--text);
  }

  .zoomctl button:disabled {
    opacity: 0.35;
  }

  .zoomctl .pct {
    min-width: 46px;
    font:
      600 12px ui-monospace,
      Menlo,
      monospace;
    color: var(--cyan);
  }

  .zoomctl .fit {
    font-size: 12px;
    color: var(--pink);
  }

  .overlay.tool-brush,
  .overlay.tool-eraser,
  .overlay.tool-select {
    cursor: none;
  }

  .overlay.tool-shape {
    cursor: crosshair;
  }

  .perf {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 auto 8px;
    padding: 8px 12px;
    max-width: 760px;
    border: 1px solid #ffb84d;
    border-radius: var(--radius);
    background: rgba(255, 184, 77, 0.1);
    font-size: 12px;
  }

  .perf span {
    flex: 1;
  }

  .perf.quiet {
    border-color: var(--line);
    background: transparent;
    color: var(--muted);
  }

  .btn.small {
    padding: 4px 10px;
    font-size: 12px;
  }

  .btn.primary {
    background: var(--pink);
    border-color: var(--pink);
    color: #fff;
  }

  .hint {
    pointer-events: none;
    position: absolute;
    left: 50%;
    top: 6%;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 12px 18px;
    border: 1px dashed rgba(63, 240, 255, 0.5);
    border-radius: 12px;
    background: rgba(10, 8, 20, 0.6);
    color: var(--muted);
    pointer-events: none;
    white-space: nowrap;
  }

  .hint strong {
    color: var(--cyan);
  }

  .transport {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--muted);
  }

  .ghost {
    background: transparent;
    border-color: transparent;
  }

  .play {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border: 0;
    background: var(--pink);
    color: #fff;
    display: grid;
    place-items: center;
    box-shadow: 0 0 14px rgba(255, 47, 166, 0.6);
  }

  .tc {
    font:
      600 15px ui-monospace,
      Menlo,
      monospace;
    color: var(--text);
    min-width: 80px;
  }

  .tc.page {
    min-width: 0;
    margin-right: 8px;
  }

  .dur {
    margin-left: -6px;
    margin-right: 8px;
  }

  .clipctl {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: 6px;
    padding-left: 14px;
    border-left: 1px solid var(--line);
  }

  .cliptime {
    color: var(--pink);
    white-space: nowrap;
  }

  .has-tip {
    position: relative;
  }

  /* Opens above, since this bar is at the bottom of the canvas. */
  .tip-bubble {
    display: none;
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    padding: 6px 10px;
    background: var(--panel-3);
    border: 1px solid var(--cyan);
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    color: var(--text);
    font-size: 12px;
    white-space: nowrap;
    z-index: 40;
  }

  .tip-bubble.wrap {
    width: 240px;
    white-space: normal;
    line-height: 1.4;
  }

  .has-tip:hover .tip-bubble {
    display: block;
  }

  .clipctl select {
    background: var(--panel-2);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 4px 6px;
  }

  .bpm {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 4px 3px 3px;
    border: 1px solid rgba(63, 240, 255, 0.4);
    border-radius: 999px;
    color: var(--cyan);
  }

  .bpm input {
    width: 52px;
    background: transparent;
    border: 0;
    text-align: right;
    color: var(--cyan);
    font-weight: 600;
    outline: none;
  }
</style>
