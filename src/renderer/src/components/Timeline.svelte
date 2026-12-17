<script lang="ts">
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import {
    clipEdges,
    clipRange,
    clipsOf,
    FADE_DEFAULT,
    fitToClips,
    formatTime,
    project,
    type Clip,
    type Layer
  } from '../lib/project.svelte'
  import { seek } from '../lib/media'
  import { linesOf, setLines } from '../lib/lyrics'
  import { clipPick } from '../lib/selection.svelte'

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

  // ---- Zoom: the timeline shows `duration / zoom` seconds, from `view` on ----
  // Only what's on screen is drawn, so zooming in on a long song stays quick.
  const MAX_ZOOM = 40
  let zoom = $state(1)
  let view = $state(0)
  const viewLen = $derived(project.duration / zoom)
  const pxPerSec = $derived((width * zoom) / Math.max(project.duration, 0.001))
  /** Where a time is, in pixels from the left of the tracks. */
  const X = (t: number): number => (t - view) * pxPerSec

  function clampView(v: number): number {
    return Math.max(0, Math.min(v, project.duration - project.duration / zoom))
  }

  /** Zoom by `factor`, keeping the time at `anchor` (default: the playhead) in place. */
  function zoomBy(factor: number, anchor = project.time): void {
    const z = Math.max(1, Math.min(MAX_ZOOM, zoom * factor))
    const frac = (anchor - view) / viewLen
    zoom = z
    view = clampView(anchor - frac * (project.duration / z))
  }

  function onWheel(e: WheelEvent): void {
    if (e.ctrlKey || e.metaKey) {
      // Pinch, or ⌘-scroll: zoom around the pointer.
      e.preventDefault()
      zoomBy(Math.exp(-e.deltaY * 0.01), timeAt(e.clientX))
    } else if (zoom > 1) {
      const dx = e.shiftKey ? e.deltaY : e.deltaX
      if (Math.abs(dx) < 0.5) return
      e.preventDefault()
      view = clampView(view + dx / pxPerSec)
    }
  }

  // While playing zoomed in, keep the playhead on screen.
  $effect(() => {
    const t = project.time
    if (zoom === 1 || !project.playing) return
    if (t < view || t > view + viewLen) view = clampView(t - viewLen * 0.1)
  })

  // A new song length (or format) changes what "fit" means: keep the view valid.
  $effect(() => {
    void project.duration
    view = clampView(view)
  })

  // Ruler ticks: pick a step that leaves ~80px between labels.
  const ticks = $derived.by(() => {
    const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120]
    const step = steps.find((s) => s * pxPerSec >= 80) ?? 300
    const out: number[] = []
    for (let t = Math.floor(view / step) * step; t <= view + viewLen; t += step) {
      if (t >= 0) out.push(Math.round(t * 1000) / 1000)
    }
    return out
  })
  const tickLabel = (t: number): string =>
    t % 1 === 0
      ? formatTime(t, false)
      : `${formatTime(Math.floor(t), false)}.${Math.round((t % 1) * 100)}`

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
    snow: 'rgba(255,255,255,.2)',
    cyber: 'rgba(63,240,255,.26)',
    code: 'rgba(63,240,255,.2)',
    lyrics: 'rgba(255,255,255,.16)'
  }

  // Beat grid (only the beats on screen)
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
    // When beats are packed tightly, only draw the bar lines (every 4th beat).
    const barsOnly = beat * pxPerSec < 6
    let n = Math.max(0, Math.floor((view - first) / beat))
    for (
      let t = first + n * beat;
      t <= Math.min(project.duration, view + viewLen);
      t += beat, n++
    ) {
      if (barsOnly && n % 4 !== 0) continue
      const x = Math.round(X(t)) + 0.5
      ctx.fillStyle = n % 4 === 0 ? 'rgba(255,47,166,.28)' : 'rgba(255,47,166,.1)'
      ctx.fillRect(x, 0, 1, h)
    }
    void project.layers.length
  })

  // Waveform (the part on screen)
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
      const t = view + x / pxPerSec
      const p = peaks[Math.floor((t / project.duration) * peaks.length)] ?? 0
      const bar = Math.max(1, p * h)
      ctx.fillRect(x, (h - bar) / 2, 1.5, bar)
    }
  })

  // ---- Scrubbing ----
  let scrubbing = false
  function timeAt(clientX: number): number {
    const r = tracksEl.getBoundingClientRect()
    return Math.max(0, Math.min(project.duration, view + (clientX - r.left) / pxPerSec))
  }
  function startScrub(e: PointerEvent): void {
    scrubbing = true
    seek(timeAt(e.clientX))
  }

  // ---- Picking and dragging clips ----
  // A split layer has several clips on its row; clicking one picks it (Delete removes it).
  $effect(() => {
    if (clipPick.layerId && clipPick.layerId !== project.selectedId) {
      clipPick.layerId = ''
      clipPick.index = -1
    }
  })

  let clipDrag: {
    layer: Layer
    index: number
    mode: 'move' | 'start' | 'end'
    x0: number
    start0: number
    end0: number
    trim0: number
    /** The room it has: the clips either side of it, or the song's ends. */
    lo: number
    hi: number
  } | null = null

  function startClipDrag(
    e: PointerEvent,
    layer: Layer,
    index: number,
    mode: 'move' | 'start' | 'end'
  ): void {
    e.stopPropagation()
    project.selectedId = layer.id
    clipPick.layerId = layer.id
    clipPick.index = index
    const clips = clipsOf(layer)
    const c = clips[index]
    clipDrag = {
      layer,
      index,
      mode,
      x0: e.clientX,
      start0: c.start,
      end0: c.end,
      trim0: c.trimIn,
      lo: clips[index - 1]?.end ?? 0,
      hi: clips[index + 1]?.start ?? project.duration
    }
  }

  /** Where the dragged edge snapped to, drawn as a line; null when it didn't snap. */
  let snapLine = $state<number | null>(null)

  /**
   * Snap a time to the nearest beat, the playhead, the song's ends, or the edge of
   * another clip, when it's within a few pixels. Hold Alt (⌥) to place it freely.
   */
  function snapTarget(t: number, skip: Clip): number | null {
    const near = 8 / pxPerSec
    let best: number | null = null
    const consider = (c: number): void => {
      if (Math.abs(c - t) <= near && (best === null || Math.abs(c - t) < Math.abs(best - t)))
        best = c
    }
    consider(0)
    consider(project.duration)
    consider(project.time)
    const beat = 60 / project.bpm
    consider(project.firstBeat + Math.round((t - project.firstBeat) / beat) * beat)
    for (const l of project.layers) {
      for (const c of clipsOf(l)) {
        if (l === clipDrag?.layer && c.start === skip.start && c.end === skip.end) continue
        consider(c.start)
        consider(c.end)
      }
    }
    return best
  }

  function dragClip(e: PointerEvent): void {
    if (!clipDrag) return
    const { layer, index, mode, start0, end0, trim0, lo, hi } = clipDrag
    const d = (e.clientX - clipDrag.x0) / pxPerSec
    const len = end0 - start0
    const rate = Number(layer.props.speed) || 1
    const self = clipsOf(layer)[index]
    const snap = (t: number): number | null => (e.altKey ? null : snapTarget(t, self))
    let start = start0
    let end = end0
    snapLine = null
    if (mode === 'move') {
      start = Math.min(Math.max(lo, start0 + d), hi - len)
      // Snap whichever end is closer to something.
      const a = snap(start)
      const b = snap(start + len)
      const da = a === null ? Infinity : Math.abs(a - start)
      const db = b === null ? Infinity : Math.abs(b - (start + len))
      if (da <= db && a !== null) start = a
      else if (b !== null) start = b - len
      start = Math.min(Math.max(lo, start), hi - len)
      if (da !== Infinity || db !== Infinity) snapLine = da <= db ? start : start + len
      end = start + len
    } else if (mode === 'start') {
      // A video's left edge can't go before its first frame.
      const earliest = layer.kind === 'media' ? Math.max(lo, start0 - trim0 / rate) : lo
      start = start0 + d
      const s = snap(start)
      if (s !== null) start = s
      start = Math.min(Math.max(earliest, start), end0 - 0.2)
      if (s !== null && start === s) snapLine = s
    } else {
      end = end0 + d
      const s = snap(end)
      if (s !== null) end = s
      end = Math.max(Math.min(hi, end), start0 + 0.2)
      if (s !== null && end === s) snapLine = s
    }
    const trimIn =
      mode === 'start' && layer.kind === 'media'
        ? Math.max(0, trim0 + (start - start0) * rate)
        : trim0
    if (layer.clips?.length) {
      layer.clips[index] = { start, end, trimIn }
      fitToClips(layer)
    } else {
      layer.start = start
      layer.end = end
      if (layer.kind === 'media') layer.props.trimIn = trimIn
    }
  }

  /** Which transition a clip edge has: open edges and joins each have their own setting. */
  function edgeFx(layer: Layer, e: 'open' | 'join' | 'song'): string {
    if (e === 'open') return String(layer.props.edgeFx ?? 'fade')
    if (e === 'join') return String(layer.props.joinFx ?? 'none')
    return 'none'
  }

  /** How long a layer's fades are, for drawing them on its clips. */
  const fadeLen = (layer: Layer): number =>
    layer.props.fade === undefined ? FADE_DEFAULT : Number(layer.props.fade) || 0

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
    dragClip(e)
  }

  function onUp(): void {
    scrubbing = false
    windowDrag = null
    windowDragging = false
    clipDrag = null
    markDrag = null
    snapLine = null
  }
</script>

<svelte:window onpointermove={onMove} onpointerup={onUp} />

<footer>
  <div class="names">
    <div class="ruler-pad zoomctl">
      <button
        title="Zoom out (or pinch / ⌘-scroll on the timeline)"
        disabled={zoom <= 1}
        onclick={() => zoomBy(1 / 2)}
      >
        −
      </button>
      <button
        title="Zoom in around the playhead (or pinch / ⌘-scroll on the timeline)"
        disabled={zoom >= MAX_ZOOM}
        onclick={() => zoomBy(2)}
      >
        +
      </button>
      <button
        class="fit"
        title="Show the whole song"
        disabled={zoom <= 1}
        onclick={() => {
          zoom = 1
          view = 0
        }}
      >
        Fit
      </button>
    </div>
    {#each project.layers as layer (layer.id)}
      <div class="name" class:sel={project.selectedId === layer.id}>{layer.name}</div>
    {/each}
    <div class="name song-name">
      <Icon path={ICONS.song} size={14} />
      {project.audio ? 'Song' : 'No song yet'}
    </div>
  </div>

  <div class="tracks" bind:this={tracksEl} bind:clientWidth={width} onwheel={onWheel}>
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
        <span style="left:{X(t)}px">{tickLabel(t)}</span>
      {/each}
      {#if zoom > 1}
        <!-- Where the view is in the whole song; drag the timeline sideways to move it. -->
        <i
          class="viewbar"
          style="left:{(view / project.duration) * 100}%;width:{(100 / zoom).toFixed(3)}%"
        ></i>
      {/if}
    </div>

    {#each project.layers as layer (layer.id)}
      {@const clips = clipsOf(layer)}
      {@const fade = fadeLen(layer)}
      <div class="row" role="presentation" onpointerdown={startScrub}>
        {#each clips as c, i (i)}
          {@const edge = clipEdges(layer, i)}
          {@const fxIn = edgeFx(layer, edge.start)}
          {@const fxOut = edgeFx(layer, edge.end)}
          {@const fin = fxIn !== 'none' ? Math.min(fade, (c.end - c.start) / 2) : 0}
          {@const fout = fxOut !== 'none' ? Math.min(fade, (c.end - c.start) / 2) : 0}
          <div
            class="clip"
            class:sel={project.selectedId === layer.id}
            class:picked={clips.length > 1 && clipPick.layerId === layer.id && clipPick.index === i}
            class:off={!layer.visible}
            style="left:{X(c.start)}px;width:{(c.end - c.start) * pxPerSec}px;background:{COLORS[
              layer.kind
            ]}"
            title={clips.length > 1
              ? `${layer.name}, part ${i + 1} of ${clips.length}. Delete removes this part; Shift-Delete also closes the gap`
              : `${layer.name}. Press S to split it at the playhead`}
            role="presentation"
            onpointerdown={(e) => startClipDrag(e, layer, i, 'move')}
          >
            {#if fin > 0}<b
                class="ramp in {fxIn}"
                title="Comes in with: {fxIn}"
                style="width:{fin * pxPerSec}px"
              ></b>{/if}
            {#if fout > 0}<b
                class="ramp out {fxOut}"
                title="Goes out with: {fxOut}"
                style="width:{fout * pxPerSec}px"
              ></b>{/if}
            <i
              class="edge l"
              role="presentation"
              onpointerdown={(e) => startClipDrag(e, layer, i, 'start')}
            ></i>
            <span>{layer.name}</span>
            <i
              class="edge r"
              role="presentation"
              onpointerdown={(e) => startClipDrag(e, layer, i, 'end')}
            ></i>
          </div>
        {/each}
        {#if layer.kind === 'lyrics'}
          {#each lyricMarks(layer) as m (m.index)}
            <i
              class="mark"
              class:pause={!m.text}
              style="left:{X(m.time)}px"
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
      <div class="outside" style="left:0;width:{Math.max(0, X(clip.start))}px"></div>
      <div
        class="outside"
        style="left:{X(clip.end)}px;width:{Math.max(0, project.duration - clip.end) * pxPerSec}px"
      ></div>
      <!-- Lines down the whole timeline at both ends of the clip. -->
      <div
        class="window-edges"
        class:lit={windowHover || windowDragging}
        style="left:{X(clip.start)}px;width:{(clip.end - clip.start) * pxPerSec}px"
      ></div>
      <div
        class="window"
        class:lit={windowHover || windowDragging}
        style="left:{X(clip.start)}px;width:{(clip.end - clip.start) * pxPerSec}px"
        title="The clip ({Math.round(
          clip.end - clip.start
        )} s): drag it along the song to choose which part it uses"
        role="presentation"
        onpointerdown={startWindowDrag}
        onpointerenter={() => (windowHover = true)}
        onpointerleave={() => (windowHover = false)}
      ></div>
    {/if}

    {#if snapLine !== null}
      <div class="snapline" style="left:{X(snapLine)}px"></div>
    {/if}
    <div
      class="playhead"
      style="left:{X(project.time)}px"
      class:gone={project.time < view || project.time > view + viewLen}
    ></div>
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
    /* Zoomed in, clips run off the sides; clip (not scroll) keeps the ruler sticky. */
    overflow-x: clip;
  }

  .zoomctl {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 8px;
  }

  .zoomctl button {
    min-width: 22px;
    height: 18px;
    padding: 0 6px;
    border-radius: 5px;
    border: 1px solid var(--line);
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    line-height: 1;
    cursor: pointer;
  }

  .zoomctl button:hover:not(:disabled) {
    color: var(--text);
    border-color: var(--purple);
  }

  .zoomctl button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .zoomctl .fit {
    font-size: 10.5px;
  }

  .viewbar {
    position: absolute;
    bottom: 0;
    height: 3px;
    border-radius: 2px;
    background: var(--cyan, #3ff0ff);
    opacity: 0.7;
    pointer-events: none;
  }

  .clip.picked {
    border-color: #fff;
    box-shadow: 0 0 0 1px #fff;
  }

  /* Fades: the clip's color melts away toward the edge it fades at. */
  .ramp {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: none;
  }

  .ramp.in {
    left: 0;
    background: linear-gradient(to right, var(--panel), transparent);
  }

  .ramp.out {
    right: 0;
    background: linear-gradient(to left, var(--panel), transparent);
  }

  .ramp.glitch {
    background: repeating-linear-gradient(
      90deg,
      rgba(63, 240, 255, 0.55) 0 2px,
      transparent 2px 4px,
      rgba(255, 47, 166, 0.55) 4px 5px,
      transparent 5px 8px
    );
  }

  .ramp.tv.in {
    background: linear-gradient(to right, #fff 0 2px, var(--panel) 2px, transparent);
  }

  .ramp.tv.out {
    background: linear-gradient(to left, #fff 0 2px, var(--panel) 2px, transparent);
  }

  .snapline {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: #ffd23f;
    box-shadow: 0 0 6px #ffd23f;
    pointer-events: none;
    z-index: 4;
  }

  .playhead.gone {
    display: none;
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
