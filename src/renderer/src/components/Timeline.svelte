<script lang="ts">
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import { clipRange, formatTime, layerEnd, project, type Layer } from '../lib/project.svelte'
  import { seek } from '../lib/media'
  import { linesOf, setLines } from '../lib/lyrics'

  /** Each timed lyric line, as a mark on its layer's row that can be dragged. */
  function lyricMarks(layer: Layer): { index: number; time: number; text: string }[] {
    return linesOf(layer)
      .map((l, index) => ({ index, time: l.time, text: l.text }))
      .filter((m): m is { index: number; time: number; text: string } => m.time !== null)
  }

  let markDrag: { layer: Layer; index: number; x0: number; time0: number } | null = null

  function startMarkDrag(e: PointerEvent, layer: Layer, index: number, time: number): void {
    e.stopPropagation()
    project.selectedId = layer.id
    markDrag = { layer, index, x0: e.clientX, time0: time }
  }

  function dragMark(e: PointerEvent): void {
    if (!markDrag) return
    const { layer, index, x0, time0 } = markDrag
    const all = linesOf(layer)
    // Stay between the lines before and after, so the order never changes.
    const prev = all.slice(0, index).findLast((l) => l.time !== null)?.time ?? 0
    const next = all.slice(index + 1).find((l) => l.time !== null)?.time ?? project.duration
    const t = time0 + (e.clientX - x0) / pxPerSec
    all[index] = { ...all[index], time: Math.min(Math.max(prev + 0.05, t), next - 0.05) }
    setLines(layer, all)
    seek(all[index].time!)
  }

  let width = $state(800)
  let beatCanvas: HTMLCanvasElement
  let waveCanvas: HTMLCanvasElement = $state()!
  let tracksEl: HTMLDivElement

  const pxPerSec = $derived(width / Math.max(project.duration, 0.001))

  // Ruler ticks: pick a step that leaves ~80px between labels.
  const ticks = $derived.by(() => {
    const steps = [1, 2, 5, 10, 15, 20, 30, 60, 120]
    const step = steps.find((s) => s * pxPerSec >= 80) ?? 300
    const out: number[] = []
    for (let t = 0; t <= project.duration; t += step) out.push(t)
    return out
  })

  const COLORS: Record<Layer['kind'], string> = {
    blank: 'rgba(255,255,255,.08)',
    media: 'rgba(63,240,255,.18)',
    pulse: 'rgba(255,47,166,.32)',
    dark: 'rgba(155,92,255,.22)',
    text: 'rgba(255,255,255,.14)',
    shape: 'rgba(255,210,63,.22)',
    overlay: 'rgba(61,255,139,.16)',
    math: 'rgba(63,240,255,.26)',
    hearts: 'rgba(255,47,166,.3)',
    flower: 'rgba(61,220,151,.28)',
    fractal: 'rgba(155,92,255,.3)',
    antler: 'rgba(232,220,200,.25)',
    wire: 'rgba(63,240,255,.22)',
    landscape: 'rgba(255,47,166,.22)',
    crop: 'rgba(61,220,151,.22)',
    circuit: 'rgba(63,240,255,.22)',
    crown: 'rgba(255,210,63,.28)',
    wings: 'rgba(255,194,226,.25)',
    ringheart: 'rgba(224,24,45,.3)',
    flythrough: 'rgba(155,92,255,.26)',
    sea: 'rgba(63,240,255,.24)',
    retro: 'rgba(255,17,88,.26)',
    pixel: 'rgba(255,210,63,.26)',
    fx: 'rgba(255,255,255,.18)',
    lyrics: 'rgba(255,255,255,.16)'
  }

  // Beat grid
  $effect(() => {
    const bpm = project.bpm
    const first = project.firstBeat
    const h = tracksEl?.scrollHeight ?? 200
    if (!beatCanvas) return
    beatCanvas.width = width
    beatCanvas.height = h
    const ctx = beatCanvas.getContext('2d')!
    ctx.clearRect(0, 0, width, h)
    const beat = 60 / bpm
    let n = 0
    // When beats are packed tightly, only draw the bar lines (every 4th beat).
    const barsOnly = beat * pxPerSec < 6
    for (let t = first; t <= project.duration; t += beat, n++) {
      if (barsOnly && n % 4 !== 0) continue
      const x = Math.round(t * pxPerSec) + 0.5
      ctx.fillStyle = n % 4 === 0 ? 'rgba(255,47,166,.28)' : 'rgba(255,47,166,.1)'
      ctx.fillRect(x, 0, 1, h)
    }
    void project.layers.length
  })

  // Waveform
  $effect(() => {
    const peaks = project.audio?.peaks
    if (!waveCanvas || !peaks) return
    const h = 30
    waveCanvas.width = width
    waveCanvas.height = h
    const ctx = waveCanvas.getContext('2d')!
    ctx.clearRect(0, 0, width, h)
    ctx.fillStyle = 'rgba(63,240,255,.8)'
    for (let x = 0; x < width; x += 2) {
      const p = peaks[Math.floor((x / width) * peaks.length)] ?? 0
      const bar = Math.max(1, p * h)
      ctx.fillRect(x, (h - bar) / 2, 1.5, bar)
    }
  })

  // ---- Scrubbing ----
  let scrubbing = false
  function timeAt(clientX: number): number {
    const r = tracksEl.getBoundingClientRect()
    return ((clientX - r.left) / r.width) * project.duration
  }
  function startScrub(e: PointerEvent): void {
    scrubbing = true
    seek(timeAt(e.clientX))
  }

  // ---- Dragging clips ----
  let clipDrag: {
    layer: Layer
    mode: 'move' | 'start' | 'end'
    x0: number
    start0: number
    end0: number
    trim0: number
  } | null = null

  function startClipDrag(e: PointerEvent, layer: Layer, mode: 'move' | 'start' | 'end'): void {
    e.stopPropagation()
    project.selectedId = layer.id
    clipDrag = {
      layer,
      mode,
      x0: e.clientX,
      start0: layer.start,
      end0: layerEnd(layer),
      trim0: Number(layer.props.trimIn) || 0
    }
  }

  // ---- Dragging the Canvas / TikTok clip window ----
  const clip = $derived(clipRange())
  let windowDrag: { x0: number; start0: number } | null = null
  /** Hovered or being dragged: the clip lights up white so it's easy to see what moves. */
  let windowHover = $state(false)
  let windowDragging = $state(false)

  function startWindowDrag(e: PointerEvent): void {
    e.stopPropagation()
    windowDrag = { x0: e.clientX, start0: clip.start }
    windowDragging = true
  }

  function onMove(e: PointerEvent): void {
    if (windowDrag) {
      const s = windowDrag.start0 + (e.clientX - windowDrag.x0) / pxPerSec
      project.clipStart = Math.max(0, Math.min(s, project.duration - project.clipLength))
      seek(project.clipStart)
    }
    if (scrubbing) seek(timeAt(e.clientX))
    dragMark(e)
    if (!clipDrag) return
    const d = (e.clientX - clipDrag.x0) / pxPerSec
    const { layer, start0, end0 } = clipDrag
    const len = end0 - start0
    if (clipDrag.mode === 'move') {
      const s = Math.min(Math.max(0, start0 + d), project.duration - len)
      layer.start = s
      layer.end = s + len
    } else if (clipDrag.mode === 'start') {
      if (layer.kind === 'media') {
        // Trim a video: the left edge cuts its start (it can't go before the first frame).
        const rate = Number(layer.props.speed) || 1
        const earliest = Math.max(0, start0 - clipDrag.trim0 / rate)
        layer.start = Math.min(Math.max(earliest, start0 + d), end0 - 0.5)
        layer.props.trimIn = Math.max(0, clipDrag.trim0 + (layer.start - start0) * rate)
      } else {
        layer.start = Math.min(Math.max(0, start0 + d), end0 - 0.5)
      }
    } else {
      layer.end = Math.max(Math.min(project.duration, end0 + d), start0 + 0.5)
    }
  }

  function onUp(): void {
    scrubbing = false
    windowDrag = null
    windowDragging = false
    clipDrag = null
    markDrag = null
  }
</script>

<svelte:window onpointermove={onMove} onpointerup={onUp} />

<footer>
  <div class="names">
    <div class="ruler-pad"></div>
    {#each project.layers as layer (layer.id)}
      <div class="name" class:sel={project.selectedId === layer.id}>{layer.name}</div>
    {/each}
    <div class="name song-name">
      <Icon path={ICONS.song} size={14} />
      {project.audio ? 'Song' : 'No song yet'}
    </div>
  </div>

  <div class="tracks" bind:this={tracksEl} bind:clientWidth={width}>
    <canvas class="beats" bind:this={beatCanvas}></canvas>

    <div
      class="ruler"
      role="slider"
      aria-label="Timeline"
      aria-valuenow={project.time}
      tabindex="-1"
      onpointerdown={startScrub}
    >
      {#each ticks as t (t)}
        <span style="left:{t * pxPerSec}px">{formatTime(t, false)}</span>
      {/each}
    </div>

    {#each project.layers as layer (layer.id)}
      <div class="row" role="presentation" onpointerdown={startScrub}>
        <div
          class="clip"
          class:sel={project.selectedId === layer.id}
          class:off={!layer.visible}
          style="left:{layer.start * pxPerSec}px;width:{(layerEnd(layer) - layer.start) *
            pxPerSec}px;background:{COLORS[layer.kind]}"
          role="presentation"
          onpointerdown={(e) => startClipDrag(e, layer, 'move')}
        >
          <i
            class="edge l"
            role="presentation"
            onpointerdown={(e) => startClipDrag(e, layer, 'start')}
          ></i>
          <span>{layer.name}</span>
          <i
            class="edge r"
            role="presentation"
            onpointerdown={(e) => startClipDrag(e, layer, 'end')}
          ></i>
        </div>
        {#if layer.kind === 'lyrics'}
          {#each lyricMarks(layer) as m (m.index)}
            <i
              class="mark"
              class:pause={!m.text}
              style="left:{m.time * pxPerSec}px"
              title="{m.text || '(pause)'} · drag to change when it starts"
              role="presentation"
              onpointerdown={(e) => startMarkDrag(e, layer, m.index, m.time)}
            ></i>
          {/each}
        {/if}
      </div>
    {/each}

    <div class="row audio" role="presentation" onpointerdown={startScrub}>
      {#if project.audio}
        <canvas class="wave" bind:this={waveCanvas}></canvas>
      {:else}
        <span class="hint">Drop a song (WAV or MP3) to see its waveform and sync to it</span>
      {/if}
    </div>

    {#if project.type !== 'video'}
      <!-- Outside the clip is dimmed; the bar on the ruler drags the clip along the song. -->
      <div class="outside" style="left:0;width:{clip.start * pxPerSec}px"></div>
      <div
        class="outside"
        style="left:{clip.end * pxPerSec}px;width:{Math.max(0, project.duration - clip.end) *
          pxPerSec}px"
      ></div>
      <!-- Lines down the whole timeline at both ends of the clip. -->
      <div
        class="window-edges"
        class:lit={windowHover || windowDragging}
        style="left:{clip.start * pxPerSec}px;width:{(clip.end - clip.start) * pxPerSec}px"
      ></div>
      <div
        class="window"
        class:lit={windowHover || windowDragging}
        style="left:{clip.start * pxPerSec}px;width:{(clip.end - clip.start) * pxPerSec}px"
        title="The clip ({Math.round(
          clip.end - clip.start
        )} s): drag it along the song to choose which part it uses"
        role="presentation"
        onpointerdown={startWindowDrag}
        onpointerenter={() => (windowHover = true)}
        onpointerleave={() => (windowHover = false)}
      ></div>
    {/if}

    <div class="playhead" style="left:{project.time * pxPerSec}px"></div>
  </div>
</footer>

<style>
  .mark {
    position: absolute;
    top: 3px;
    bottom: 3px;
    width: 3px;
    margin-left: -1px;
    border-radius: 2px;
    background: var(--pink);
    cursor: ew-resize;
    z-index: 2;
  }

  .mark::after {
    content: '';
    position: absolute;
    inset: 0 -4px;
  }

  .mark.pause {
    background: var(--muted);
  }

  .mark:hover {
    background: #fff;
  }

  footer {
    grid-area: timeline;
    display: grid;
    grid-template-columns: 170px minmax(0, 1fr);
    background: var(--panel);
    border-top: 1px solid var(--line);
    overflow-y: auto;
    overflow-x: hidden;
  }

  .ruler-pad,
  .ruler {
    height: 26px;
    border-bottom: 1px solid var(--line);
    position: sticky;
    top: 0;
    background: var(--panel);
    z-index: 2;
  }

  .name,
  .row {
    height: 36px;
    border-bottom: 1px solid var(--line);
  }

  .name {
    display: flex;
    align-items: center;
    padding: 0 14px;
    color: var(--muted);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .name.sel {
    color: var(--text);
  }

  .tracks {
    position: relative;
    margin-right: 14px;
  }

  .beats {
    position: absolute;
    left: 0;
    top: 26px;
    pointer-events: none;
  }

  .ruler {
    cursor: ew-resize;
  }

  .ruler span {
    position: absolute;
    top: 6px;
    font-size: 10.5px;
    color: var(--muted);
    padding-left: 5px;
    border-left: 1px solid var(--line);
    height: 20px;
  }

  .row {
    position: relative;
  }

  .clip {
    position: absolute;
    top: 6px;
    bottom: 6px;
    border-radius: 6px;
    border: 1px solid transparent;
    font-size: 11.5px;
    display: flex;
    align-items: center;
    overflow: hidden;
    white-space: nowrap;
    cursor: grab;
  }

  .clip span {
    padding: 0 10px;
    overflow: hidden;
    text-overflow: ellipsis;
    pointer-events: none;
  }

  .clip.sel {
    border-color: var(--pink);
  }

  .clip.off {
    opacity: 0.35;
  }

  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 7px;
    cursor: ew-resize;
  }

  .edge.l {
    left: 0;
  }

  .edge.r {
    right: 0;
  }

  .clip.sel .edge {
    background: rgba(255, 47, 166, 0.5);
  }

  .audio {
    display: flex;
    align-items: center;
  }

  .wave {
    width: 100%;
    height: 30px;
    pointer-events: none;
  }

  .hint {
    color: var(--muted);
    font-size: 12px;
    padding-left: 10px;
  }

  .outside {
    position: absolute;
    top: 26px;
    bottom: 0;
    background: rgba(5, 4, 10, 0.62);
    pointer-events: none;
    z-index: 2;
  }

  .song-name {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .window {
    position: absolute;
    top: 0;
    height: 26px;
    min-width: 6px;
    box-sizing: border-box;
    border-radius: 4px;
    /* Solid, so the ruler's time labels don't show through. */
    background: var(--pink);
    border: 2px solid var(--pink);
    box-shadow: 0 0 10px rgba(255, 47, 166, 0.6);
    cursor: grab;
    z-index: 3;
  }

  .window.lit {
    border-color: #fff;
    box-shadow:
      0 0 0 1px #fff,
      0 0 14px rgba(255, 255, 255, 0.7);
  }

  .window:active {
    cursor: grabbing;
  }

  .window-edges {
    position: absolute;
    top: 0;
    bottom: 0;
    box-sizing: border-box;
    border-left: 2px solid rgba(255, 47, 166, 0.8);
    border-right: 2px solid rgba(255, 47, 166, 0.8);
    pointer-events: none;
    z-index: 2;
  }

  .window-edges.lit {
    border-color: #fff;
  }

  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: #fff;
    box-shadow: 0 0 8px #fff;
    pointer-events: none;
    z-index: 3;
  }

  .playhead::before {
    content: '';
    position: absolute;
    top: 0;
    left: -6px;
    border: 7px solid transparent;
    border-top-color: #fff;
  }
</style>
