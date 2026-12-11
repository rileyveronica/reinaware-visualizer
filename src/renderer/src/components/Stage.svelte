<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import { FORMATS, formatTime, project, selectedLayer } from '../lib/project.svelte'
  import { seek, tapTempo, togglePlay } from '../lib/media'
  import { layerBox, renderFrame } from '../lib/render'

  let area: HTMLElement
  let canvas: HTMLCanvasElement
  let overlay: HTMLCanvasElement
  let frameW = $state(0)
  let frameH = $state(0)

  const size = $derived(FORMATS[project.format])
  const empty = $derived(
    !project.audio && !project.layers.some((l) => l.kind === 'video' || l.kind === 'image')
  )

  function fit(): void {
    if (!area) return
    const availW = area.clientWidth - 40
    const availH = area.clientHeight - 90
    const scale = Math.min(availW / size.width, availH / size.height)
    frameW = Math.max(100, Math.floor(size.width * scale))
    frameH = Math.max(100, Math.floor(size.height * scale))
  }

  $effect(() => {
    void project.format
    fit()
  })

  function drawOverlay(): void {
    const ctx = overlay.getContext('2d')!
    ctx.clearRect(0, 0, overlay.width, overlay.height)
    const layer = selectedLayer()
    if (!layer || project.playing) return
    const box = layerBox(layer, size.width, size.height)
    if (!box) return
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 2
    ctx.setLineDash([10, 8])
    ctx.strokeRect(box.x, box.y, box.w, box.h)
    ctx.setLineDash([])
    ctx.fillStyle = '#fff'
    for (const [x, y] of [
      [box.x, box.y],
      [box.x + box.w, box.y],
      [box.x, box.y + box.h],
      [box.x + box.w, box.y + box.h]
    ]) {
      ctx.fillRect(x - 6, y - 6, 12, 12)
    }
    ctx.restore()
  }

  onMount(() => {
    const ctx = canvas.getContext('2d')!
    let raf = 0
    const loop = (): void => {
      renderFrame(ctx, size.width, size.height, project.time)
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

  // ---- Move tool: drag a positioned layer (pulse, text) on the canvas ----
  let drag: { id: string; dx: number; dy: number } | null = null

  function toCanvas(e: PointerEvent): { x: number; y: number } {
    const r = overlay.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * size.width,
      y: ((e.clientY - r.top) / r.height) * size.height
    }
  }

  function onPointerDown(e: PointerEvent): void {
    if (project.tool !== 'move') return
    const p = toCanvas(e)
    // Pick the top-most positioned layer under the pointer.
    const hit = project.layers.find((l) => {
      if (!l.visible) return false
      const b = layerBox(l, size.width, size.height)
      return b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
    })
    if (!hit) return
    project.selectedId = hit.id
    drag = {
      id: hit.id,
      dx: Number(hit.props.x) - p.x / size.width,
      dy: Number(hit.props.y) - p.y / size.height
    }
    overlay.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: PointerEvent): void {
    if (!drag) return
    const layer = project.layers.find((l) => l.id === drag!.id)
    if (!layer) return
    const p = toCanvas(e)
    layer.props.x = Math.min(1, Math.max(0, p.x / size.width + drag.dx))
    layer.props.y = Math.min(1, Math.max(0, p.y / size.height + drag.dy))
  }

  function onPointerUp(): void {
    drag = null
  }
</script>

<section class="stage" bind:this={area}>
  <div class="frame" style="width:{frameW}px;height:{frameH}px">
    <canvas bind:this={canvas} width={size.width} height={size.height}></canvas>
    <canvas
      bind:this={overlay}
      class="overlay"
      class:move={project.tool === 'move'}
      width={size.width}
      height={size.height}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
    ></canvas>
    {#if empty}
      <div class="hint">
        <strong>Drop a video, image or song here</strong>
        <span>or click Import. Press Space to play.</span>
      </div>
    {/if}
  </div>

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
    gap: 14px;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    background:
      radial-gradient(circle at 50% 40%, rgba(155, 92, 255, 0.08), transparent 60%), var(--bg);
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

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .overlay.move {
    cursor: move;
  }

  .hint {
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
