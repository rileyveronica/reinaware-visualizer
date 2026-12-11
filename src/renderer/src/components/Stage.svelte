<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from './Icon.svelte'
  import { ICONS, TOOL_INFO } from '../lib/icons'
  import { SWATCHES } from '../lib/controls'
  import {
    addLayer,
    assetById,
    FORMATS,
    formatTime,
    layerAsset,
    makeLayer,
    project,
    selectedLayer,
    SHAPES,
    toast,
    type Layer
  } from '../lib/project.svelte'
  import { addAssetLayer, importFiles, seek, tapTempo, togglePlay } from '../lib/media'
  import { layerBox, mediaRect, renderFrame, shapePath } from '../lib/render'
  import { preview } from '../lib/preview.svelte'
  import { hasMask, paintMask, paintStroke } from '../lib/masks'

  let area: HTMLElement
  let canvas: HTMLCanvasElement
  let overlay: HTMLCanvasElement
  let frameW = $state(0)
  let frameH = $state(0)

  const size = $derived(FORMATS[project.format])
  const selected = $derived(selectedLayer())
  // The drop hint shows only on a truly empty project, so it never covers effects.
  const empty = $derived(!project.audio && project.layers.every((l) => l.kind === 'blank'))

  const SHAPE_LABEL: Record<string, string> = {
    circle: 'Circle',
    square: 'Square',
    triangle: 'Triangle',
    star: '5-point star',
    diamond: 'Diamond',
    hexagon: 'Hexagon',
    octagon: 'Octagon',
    heart: 'Heart'
  }

  function fit(): void {
    if (!area) return
    const availW = area.clientWidth - 40
    const availH = area.clientHeight - 130
    const scale = Math.min(availW / size.width, availH / size.height)
    frameW = Math.max(100, Math.floor(size.width * scale))
    frameH = Math.max(100, Math.floor(size.height * scale))
  }

  $effect(() => {
    void project.format
    fit()
  })

  // ---- Overlay: selection box and brush cursor (never exported) ----
  let pointer: { x: number; y: number } | null = null

  function brushPx(): number {
    return project.brushSize * size.height
  }

  function drawOverlay(): void {
    const ctx = overlay.getContext('2d')!
    ctx.clearRect(0, 0, overlay.width, overlay.height)
    const painting = project.tool === 'brush' || project.tool === 'eraser'
    if (painting && pointer) {
      ctx.save()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.shadowColor = '#000'
      ctx.shadowBlur = 4
      ctx.beginPath()
      ctx.arc(pointer.x, pointer.y, brushPx(), 0, Math.PI * 2)
      ctx.stroke()
      // Inner dashed ring: where the soft edge starts fading.
      if (project.brushSoftness >= 0.02) {
        ctx.setLineDash([6, 6])
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(pointer.x, pointer.y, brushPx() * (1 - project.brushSoftness), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.restore()
    }
    const layer = selectedLayer()
    if (!layer || painting) return
    const box = layerBox(layer, size.width, size.height)
    if (!box) return
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 2
    ctx.setLineDash([10, 8])
    ctx.strokeRect(box.x, box.y, box.w, box.h)
    ctx.setLineDash([])
    ctx.fillStyle = '#fff'
    const hs = 5 * screenScale()
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'
    ctx.lineWidth = screenScale()
    for (const [x, y] of corners(box)) {
      ctx.fillRect(x - hs, y - hs, hs * 2, hs * 2)
      ctx.strokeRect(x - hs, y - hs, hs * 2, hs * 2)
    }
    ctx.restore()
  }

  // ---- Preview speed ----
  // Lighter preview renders at half resolution. It only affects the preview, never the export.
  let light = $state(localStorage.getItem('lightPreview') === '1')
  let slow = $state(false)
  let slowDismissed = false
  let fps = $state(60)
  const quality = $derived(light ? 0.5 : 1)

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
      renderFrame(ctx, size.width * quality, size.height * quality, project.time, extra)
      drawOverlay()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const ro = new ResizeObserver(fit)
    ro.observe(area)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  })

  // ---- Pointer tools ----
  type Box = { x: number; y: number; w: number; h: number }

  /** Canvas pixels per screen pixel (the canvas is drawn smaller than 1920 wide). */
  function screenScale(): number {
    const r = overlay?.getBoundingClientRect()
    return r && r.width ? size.width / r.width : 1
  }

  function corners(b: Box): [number, number][] {
    return [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x, b.y + b.h],
      [b.x + b.w, b.y + b.h]
    ]
  }

  /** Which size properties a layer has, so a corner drag can scale them. */
  function sizeKeys(layer: Layer): string[] {
    switch (layer.kind) {
      case 'media':
        return ['scale']
      case 'shape':
        return ['w', 'h']
      case 'hearts':
        return layer.props.mode === 'orbit' ? ['spread'] : ['size']
      default:
        return ['size']
    }
  }

  /** The corner handle under the pointer on the selected layer, if any (index 0-3). */
  function handleAt(p: {
    x: number
    y: number
  }): { layer: Layer; box: Box; corner: number } | null {
    const layer = selectedLayer()
    if (!layer) return null
    const box = layerBox(layer, size.width, size.height)
    if (!box) return null
    const reach = 10 * screenScale()
    const i = corners(box).findIndex(
      ([x, y]) => Math.abs(p.x - x) <= reach && Math.abs(p.y - y) <= reach
    )
    return i < 0 ? null : { layer, box, corner: i }
  }

  const CURSORS = ['nwse-resize', 'nesw-resize', 'nesw-resize', 'nwse-resize']
  let hoverCursor = $state('')

  type Drag =
    | { mode: 'move'; layer: Layer; dx: number; dy: number }
    | {
        mode: 'resize'
        layer: Layer
        cx: number
        cy: number
        startDist: number
        start: Record<string, number>
      }
    | { mode: 'paint'; layer: Layer }
    | { mode: 'shape'; layer: Layer; sx: number; sy: number }
    | { mode: 'line'; layer: Layer; sx: number; sy: number }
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
      const uv = (p: { x: number; y: number }): { u: number; v: number } => ({
        u: (p.x - rect.x) / rect.w,
        v: (p.y - rect.y) / rect.h
      })
      paintMask(layer.id, asset.width, asset.height, uv(a), uv(b), brushPx() / rect.w, erase)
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

  function onPointerDown(e: PointerEvent): void {
    const p = toCanvas(e)
    const tool = project.tool

    if (tool === 'move' && handleAt(p)) {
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
        start: Object.fromEntries(sizeKeys(layer).map((k) => [k, Number(layer.props[k])]))
      }
    } else if (tool === 'move') {
      const hit = project.layers.find((l) => {
        if (!l.visible) return false
        const b = layerBox(l, size.width, size.height)
        return b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
      })
      if (!hit) return
      project.selectedId = hit.id
      drag = {
        mode: 'move',
        layer: hit,
        dx: Number(hit.props.x) - p.x / size.width,
        dy: Number(hit.props.y) - p.y / size.height
      }
    } else if (tool === 'brush' || tool === 'eraser') {
      const layer = selectedLayer()
      if (!layer) {
        toast('Select a layer first, then paint or erase on it')
        return
      }
      if (tool === 'brush' && layer.kind !== 'blank' && !hasMask(layer.id)) {
        toast('The brush paints on blank layers, or paints back parts you erased')
        return
      }
      lastPoint = p
      drag = { mode: 'paint', layer }
      strokeOn(layer, p, p)
    } else if (tool === 'line') {
      const added = addLayer(
        makeLayer('shape', 'Line', {
          shape: 'line',
          fill: 0,
          stroke: 0.25,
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
      drag = { mode: 'line', layer: selectedLayer()!, sx: p.x, sy: p.y }
    } else if (tool === 'text') {
      // Drop a text layer where clicked, then jump to its text box so typing replaces it.
      if (!addLayer(makeLayer('text', 'Text', { x: p.x / size.width, y: p.y / size.height })))
        return
      project.panel = 'Properties'
      project.tool = 'move'
      setTimeout(() => {
        const input = document.querySelector<HTMLInputElement>('.prop input.text')
        input?.focus()
        input?.select()
      }, 60)
      return
    } else if (tool === 'shape') {
      const added = addLayer(
        makeLayer('shape', SHAPE_LABEL[project.shapeType] ?? 'Shape', {
          shape: project.shapeType,
          fill: project.shapeFilled ? 1 : 0,
          stroke: project.shapeFilled ? 0 : 0.5,
          fillColor: project.brushColor,
          strokeColor: project.brushColor,
          x: p.x / size.width,
          y: p.y / size.height,
          w: 0.001,
          h: 0.001
        })
      )
      if (!added) return
      drag = { mode: 'shape', layer: selectedLayer()!, sx: p.x, sy: p.y }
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
      const h = project.tool === 'move' ? handleAt(p) : null
      hoverCursor = h ? CURSORS[h.corner] : ''
      return
    }
    if (drag.mode === 'resize') {
      const factor = Math.max(0.02, Math.hypot(p.x - drag.cx, p.y - drag.cy) / drag.startDist)
      for (const [k, v] of Object.entries(drag.start)) {
        drag.layer.props[k] = Math.min(6, Math.max(0.005, v * factor))
      }
    } else if (drag.mode === 'move') {
      drag.layer.props.x = Math.min(1, Math.max(0, p.x / size.width + drag.dx))
      drag.layer.props.y = Math.min(1, Math.max(0, p.y / size.height + drag.dy))
    } else if (drag.mode === 'paint') {
      strokeOn(drag.layer, lastPoint, p)
      lastPoint = p
    } else if (drag.mode === 'line') {
      let dx = p.x - drag.sx
      let dy = p.y - drag.sy
      if (e.shiftKey) {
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

  function onPointerUp(): void {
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
    drag = null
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
    shapePath(ctx, type, 13, 13)
    ctx.strokeStyle = '#ece8ff'
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.stroke()
  }

  const toolName = $derived(TOOL_INFO[project.tool].label.split(':')[0])
</script>

<section class="stage" bind:this={area}>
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
          Painting on <b>{selected.name}</b>
        {:else}
          Painting back erased parts of <b>{selected.name}</b>
        {/if}
      </span>
    {:else if project.tool === 'line'}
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
        Drag on the canvas to draw a line · hold Shift for straight angles · press Delete to remove
        the selected line
      </span>
    {:else if project.tool === 'text'}
      <span class="note">Click on the canvas where you want the words, then type them</span>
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
      <div class="swatches">
        {#each SWATCHES.slice(0, 7) as s (s)}
          <button
            class="sw"
            class:on={project.brushColor === s}
            style="background:{s}"
            aria-label="Shape color {s}"
            onclick={() => (project.brushColor = s)}
          ></button>
        {/each}
      </div>
      <span class="note">
        Drag on the canvas to draw · hold Shift for equal sides · press Delete to remove the
        selected shape
      </span>
    {:else}
      <span class="note">
        Drag images, shapes, text and rings to move them. Drop files or assets on the canvas to add
        them.
      </span>
    {/if}
  </div>

  <div
    class="frame"
    class:drop={dropHover}
    style="width:{frameW}px;height:{frameH}px"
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
    <canvas bind:this={canvas} width={size.width * quality} height={size.height * quality}></canvas>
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
    ></canvas>
    {#if empty && !preview.layer}
      <div class="hint">
        <strong>Drop images, videos or a song here</strong>
        <span>or use Add layer → Blank layer, then pick an asset. Space plays.</span>
      </div>
    {/if}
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
    <button class="btn icon ghost" title="Back to start (Home)" onclick={() => seek(0)}>
      <Icon path={ICONS.start} />
    </button>
    <button
      class="play"
      title={project.playing ? 'Pause (Space)' : 'Play (Space)'}
      onclick={togglePlay}
    >
      <Icon path={project.playing ? ICONS.pause : ICONS.play} size={18} />
    </button>
    <span class="tc">{formatTime(project.time)}</span>
    <span class="dur">/ {formatTime(project.duration)}</span>

    <label class="bpm" title="Tempo of the song">
      <input type="number" min="40" max="240" bind:value={project.bpm} />
      BPM
    </label>
    <button class="btn" title="Tap along to the beat to set the tempo" onclick={tapTempo}>
      Tap
    </button>
    <button
      class="btn"
      title="Line the pulses up: set the current time as the first beat"
      onclick={() => (project.firstBeat = project.time)}
    >
      Beat 1 here
    </button>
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

  .seg {
    display: flex;
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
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

  .frame {
    position: relative;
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

  .overlay.tool-move {
    cursor: move;
  }

  .overlay.tool-brush,
  .overlay.tool-eraser {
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

  .dur {
    margin-left: -6px;
    margin-right: 8px;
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
