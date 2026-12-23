<script lang="ts">
  import { addDrawingLayer } from '../lib/flipbook'
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import {
    firstBeatAt,
    songLength,
    songOffset,
    addTransition,
    assetById,
    clipEdges,
    clipRange,
    clipsOf,
    FADE_DEFAULT,
    fitToClips,
    footageEnd,
    formatTime,
    joined,
    mediaCuts,
    plays,
    project,
    transitionSpan,
    type Clip,
    type Edge,
    type Layer,
    type Transition
  } from '../lib/project.svelte'
  import {
    addAssetLayer,
    addNarration,
    importNarration,
    growTimeline,
    lastSongStart,
    pause,
    play,
    seek,
    VIDEO_SLOTS,
    videoSlotsUsed,
    warnIfTooManyVideos
  } from '../lib/media'
  import { addCaption, captionRows, slideCaptions, type CaptionRow } from '../lib/captions'
  import { tick } from 'svelte'
  import { linesOf, setLines } from '../lib/lyrics'
  import { clipPick, transitionPick } from '../lib/selection.svelte'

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
  // V1 always shows the whole song: the zoom buttons and pinch zoom are on the roadmap
  // for later. The view code stays, so bringing zoom back is small.
  const zoom = 1
  let view = $state(0)
  const viewLen = $derived(project.duration / zoom)
  const pxPerSec = $derived((width * zoom) / Math.max(project.duration, 0.001))
  /** Where a time is, in pixels from the left of the tracks. */
  const X = (t: number): number => (t - view) * pxPerSec

  function clampView(v: number): number {
    return Math.max(0, Math.min(v, project.duration - project.duration / zoom))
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
    captions: 'rgba(255,210,63,.3)',
    narration: 'rgba(61,255,139,.24)',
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
    ornament: 'rgba(217,180,90,.28)',
    crown: 'rgba(255,210,63,.28)',
    wings: 'rgba(255,194,226,.25)',
    ringheart: 'rgba(224,24,45,.3)',
    flythrough: 'rgba(155,92,255,.26)',
    sea: 'rgba(63,240,255,.24)',
    retro: 'rgba(255,17,88,.26)',
    pixel: 'rgba(255,210,63,.26)',
    fx: 'rgba(255,255,255,.18)',
    snow: 'rgba(255,255,255,.2)',
    bars: 'rgba(255,210,63,.26)',
    lasers: 'rgba(61,220,151,.26)',
    cyber: 'rgba(63,240,255,.26)',
    city: 'rgba(155,92,255,.3)',
    code: 'rgba(63,240,255,.2)',
    lyrics: 'rgba(255,255,255,.16)'
  }

  // Beat grid (only the beats on screen)
  $effect(() => {
    const bpm = project.bpm
    const first = firstBeatAt()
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
    void showTransitions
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
    const whole = songLength() || project.duration
    for (let x = 0; x < width; x += 2) {
      const t = view + x / pxPerSec
      const p = peaks[Math.floor(((t + songOffset()) / whole) * peaks.length)] ?? 0
      const bar = Math.max(1, p * h)
      ctx.fillRect(x, (h - bar) / 2, 1.5, bar)
    }
  })

  // ---- Captions rows, just above Transitions ----
  const mainLayers = $derived(
    project.layers.filter((l) => l.kind !== 'captions' && l.kind !== 'narration')
  )
  const voiceLayers = $derived(project.layers.filter((l) => l.kind === 'narration'))
  const captionLayers = $derived(project.layers.filter((l) => l.kind === 'captions'))

  /** Click an empty spot: a caption starts there, with its words ready to type. */
  async function newCaption(e: PointerEvent, layer: Layer | null): Promise<void> {
    e.stopPropagation()
    // Keep the click from taking the cursor back out of the words.
    e.preventDefault()
    const added = addCaption(layer, timeAt(e.clientX))
    if (!added) return
    project.selectedId = added.layer.id
    clipPick.layerId = added.layer.id
    clipPick.index = added.index
    project.panel = 'Properties'
    showCaption(clipsOf(added.layer)[added.index])
    await tick()
    document.querySelector<HTMLTextAreaElement>('.caption-words')?.select()
  }

  /** Bring the playhead to a caption, past its fade, unless it's already showing. */
  function showCaption(c: Clip): void {
    if (project.playing || (project.time >= c.start && project.time <= c.end)) return
    seek(Math.min(c.start + FADE_DEFAULT, (c.start + c.end) / 2))
  }

  // ---- Narration rows, just above the song ----
  let voiceInput: HTMLInputElement = $state()!
  /** Where a recording picked from the file window will start. */
  let voiceAt = 0

  function pickVoice(at: number): void {
    voiceAt = at
    voiceInput.click()
  }

  function dropVoice(e: DragEvent): void {
    const at = timeAt(e.clientX)
    const files = e.dataTransfer?.files
    const asset = isAsset(e) ? assetById(e.dataTransfer?.getData('application/x-asset')) : undefined
    if (asset ? asset.kind !== 'audio' : !files?.length) return
    e.preventDefault()
    e.stopPropagation()
    if (asset) addNarration(asset, at)
    else void importNarration(files!, at)
  }

  // ---- The Transitions row ----
  /** Only there once something can follow something else. */
  const showTransitions = $derived(
    !project.flipbook && project.layers.filter((l) => l.kind === 'media').length > 1
  )
  const cuts = $derived(showTransitions ? mediaCuts() : [])
  const STYLE_NAME: Record<Transition['style'], string> = {
    crossfade: 'Crossfade',
    black: 'Fade through black',
    glitch: 'Glitch',
    tv: 'TV'
  }
  /** Blocks never get too narrow to click, however long the timeline is. */
  const MIN_BLOCK = 22

  function blockWidth(tr: Transition): number {
    const s = transitionSpan(tr)
    return Math.max(MIN_BLOCK, s ? (s.to - s.from) * pxPerSec : 0)
  }

  function blockStyle(tr: Transition, at: number): string {
    const w = blockWidth(tr)
    return `left:${X(at) - w / 2}px;width:${w}px`
  }

  function pickTransition(tr: Transition): void {
    project.selectedId = null
    transitionPick.id = tr.id
    project.panel = 'Properties'
  }

  // Selecting a layer lets go of the transition.
  $effect(() => {
    if (project.selectedId) transitionPick.id = ''
  })

  let lengthDrag: { tr: Transition; side: -1 | 1; x0: number; length0: number } | null = null

  function startLengthDrag(e: PointerEvent, tr: Transition, side: -1 | 1): void {
    e.stopPropagation()
    pickTransition(tr)
    lengthDrag = { tr, side, x0: e.clientX, length0: tr.length }
  }

  function dragLength(e: PointerEvent): void {
    if (!lengthDrag) return
    const { tr, side, x0, length0 } = lengthDrag
    // Both edges move, so it stays centered on the cut.
    const length = length0 + (2 * side * (e.clientX - x0)) / pxPerSec
    tr.length = Math.round(Math.min(4, Math.max(0.2, length)) * 10) / 10
  }

  // ---- Dropping a video or picture from Assets onto the timeline ----
  const isAsset = (e: DragEvent): boolean =>
    e.dataTransfer?.types.includes('application/x-asset') ?? false

  function onDrop(e: DragEvent): void {
    if (!isAsset(e)) return
    e.preventDefault()
    const asset = assetById(e.dataTransfer?.getData('application/x-asset'))
    if (asset) addAssetLayer(asset, undefined, timeAt(e.clientX))
  }

  // ---- Sliding the song, to pick which part plays (Video Editor Mode) ----
  let songDrag = $state<{ x0: number; start0: number; moved: boolean; resume: boolean } | null>(
    null
  )

  function startSongDrag(e: PointerEvent): void {
    if (!project.audio || !project.videoEdit) {
      startScrub(e)
      return
    }
    songDrag = { x0: e.clientX, start0: project.songStart, moved: false, resume: project.playing }
  }

  function dragSong(e: PointerEvent): void {
    if (!songDrag) return
    const d = e.clientX - songDrag.x0
    // A few pixels are still a click, which moves the playhead like anywhere else.
    if (!songDrag.moved && Math.abs(d) < 4) return
    if (!songDrag.moved) {
      songDrag.moved = true
      pause()
    }
    // To the left: later in the song. Always with song left under the whole edit.
    const start = Math.min(lastSongStart(), Math.max(0, songDrag.start0 - d / pxPerSec))
    project.songStart = Math.round(start * 100) / 100
  }

  function dropSong(e: PointerEvent): void {
    if (!songDrag) return
    const { moved, resume } = songDrag
    songDrag = null
    if (!moved) {
      seek(timeAt(e.clientX))
      return
    }
    growTimeline()
    seek(project.time)
    if (resume) play()
  }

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

  /** Everything on a row, as it was when the drag began. */
  interface Stuck {
    layer: Layer
    start: number
    end: number | null
    clips?: Clip[]
  }

  const stuck = (l: Layer): Stuck => ({
    layer: l,
    start: l.start,
    end: l.end,
    clips: l.clips?.map((c) => ({ ...c }))
  })

  function slide(rows: Stuck[], by: number): void {
    for (const { layer: l, start, end, clips } of rows) {
      l.start = start + by
      l.end = end === null ? null : end + by
      if (clips) l.clips = clips.map((c) => ({ ...c, start: c.start + by, end: c.end + by }))
    }
  }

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
    /** Layers stuck to it by transitions, and where they were: they slide along with it. */
    before: Stuck[]
    after: Stuck[]
    /** The later parts of the same split layer. */
    rest: Clip[]
    /** Captions over them, which slide along too, and the ends of the whole group. */
    captions: CaptionRow[]
    head: number
    tail: number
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
    slotsBefore = layer.props.isVideo ? videoSlotsUsed() : 0
    // Only its outer ends touch other layers; the parts inside a split layer don't.
    // (Trimming a joined left edge closes up the whole layer, so there it's always all of them.)
    const before = index === 0 ? joined(layer, 'before').map(stuck) : []
    const closesUp = mode === 'start' && before.length > 0
    const after = closesUp || index === clips.length - 1 ? joined(layer, 'after').map(stuck) : []
    const tail = Math.max(c.end, ...after.map((s) => s.end ?? s.start + 0.2))
    const head = Math.min(c.start, ...before.map((s) => s.start))
    clipDrag = {
      layer,
      index,
      mode,
      x0: e.clientX,
      start0: c.start,
      end0: c.end,
      trim0: c.trimIn,
      lo: clips[index - 1]?.end ?? c.start - head,
      hi: clips[index + 1]?.start ?? project.duration - (tail - c.end),
      before,
      after,
      rest: clips.slice(index + 1).map((r) => ({ ...r })),
      captions:
        layer.kind === 'media' && (before.length || after.length || project.videoEdit)
          ? captionRows()
          : [],
      head,
      tail
    }
    if (layer.kind === 'captions') {
      project.panel = 'Properties'
      showCaption(c)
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
    consider(firstBeatAt() + Math.round((t - firstBeatAt()) / beat) * beat)
    for (const l of project.layers) {
      for (const c of clipsOf(l)) {
        if (l.kind === 'captions' && clipDrag?.captions.length) continue
        if ([...(clipDrag?.before ?? []), ...(clipDrag?.after ?? [])].some((s) => s.layer === l))
          continue
        if (l === clipDrag?.layer && c.start === skip.start && c.end === skip.end) continue
        consider(c.start)
        consider(c.end)
      }
    }
    return best
  }

  function dragClip(e: PointerEvent): void {
    if (!clipDrag) return
    const { layer, index, mode, start0, end0, trim0, lo, hi, before, after } = clipDrag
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
    } else if (mode === 'start' && before.length) {
      // Joined to the one before: cut its beginning but stay put, and what follows closes up.
      trimJoined(d)
      return
    } else if (mode === 'start') {
      // A video's left edge can't go before its first frame.
      const earliest = plays(layer) ? Math.max(lo, start0 - trim0 / rate) : lo
      start = start0 + d
      const s = snap(start)
      if (s !== null) start = s
      start = Math.min(Math.max(earliest, start), end0 - 0.2)
      if (s !== null && start === s) snapLine = s
    } else {
      end = end0 + d
      const s = snap(end)
      if (s !== null) end = s
      // A video that plays once can't be longer than its footage.
      end = Math.max(Math.min(hi, footageEnd(layer, self), end), start0 + 0.2)
      if (s !== null && end === s) snapLine = s
    }
    const trimIn =
      mode === 'start' && plays(layer) ? Math.max(0, trim0 + (start - start0) * rate) : trim0
    if (layer.clips?.length) {
      layer.clips[index] = { ...layer.clips[index], start, end, trimIn }
      fitToClips(layer)
    } else {
      layer.start = start
      layer.end = end
      if (plays(layer)) layer.props.trimIn = trimIn
    }
    if (mode === 'move') slide(before, start - start0)
    slide(after, end - end0)
    // Captions stay over the picture they were on.
    const { captions, head, tail } = clipDrag
    if (mode === 'move') slideCaptions(captions, head, tail, start - start0)
    else if (mode === 'end' && after.length) slideCaptions(captions, end0, tail, end - end0)
  }

  /** Trim the left edge of a layer that a transition joins to the one before it. */
  function trimJoined(d: number): void {
    if (!clipDrag) return
    const { layer, start0, end0, trim0, rest, after } = clipDrag
    const rate = Number(layer.props.speed) || 1
    const video = layer.props.isVideo === 1
    const tail = Math.max(...[end0, ...rest.map((c) => c.end), ...after.map((s) => s.end ?? 0)])
    const most = Math.min(video ? trim0 / rate : Infinity, project.duration - tail)
    const cut = Math.max(-Math.max(0, most), Math.min(d, end0 - start0 - 0.2))
    const first = { start: start0, end: end0 - cut, trimIn: Math.max(0, trim0 + cut * rate) }
    if (rest.length) {
      layer.clips = [first, ...rest.map((c) => ({ ...c, start: c.start - cut, end: c.end - cut }))]
      fitToClips(layer)
    } else {
      layer.end = first.end
      layer.props.trimIn = first.trimIn
    }
    slide(after, -cut)
    slideCaptions(clipDrag.captions, start0 + Math.max(0, cut), clipDrag.tail, -cut)
  }

  /** Which transition a clip edge has: open edges and joins each have their own setting. */
  function edgeFx(layer: Layer, e: Edge): string {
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
    dragLength(e)
    dragSong(e)
  }

  /** Videos playing at once before a video clip was dragged (to warn only if it got worse). */
  let slotsBefore = 0

  function onUp(e: PointerEvent): void {
    dropSong(e)
    // Dropped a video clip where more videos now play at the same time than preview can.
    if (clipDrag?.layer.props.isVideo) {
      const now = videoSlotsUsed()
      if (now > VIDEO_SLOTS && now > slotsBefore) warnIfTooManyVideos()
    }
    if (clipDrag) growTimeline()
    scrubbing = false
    windowDrag = null
    windowDragging = false
    clipDrag = null
    lengthDrag = null
    markDrag = null
    snapLine = null
  }
</script>

<svelte:window onpointermove={onMove} onpointerup={onUp} />

<footer>
  <div class="names">
    <div class="ruler-pad zoomctl">
      {#if project.flipbook}
        <button
          class="add-drawing"
          title="Add an empty drawing on top (it plays last), with the brush ready"
          onclick={addDrawingLayer}
        >
          + Layer
        </button>
      {/if}
    </div>
    {#each mainLayers as layer (layer.id)}
      <div class="name" class:sel={project.selectedId === layer.id}>{layer.name}</div>
    {/each}
    {#each captionLayers as layer (layer.id)}
      <div class="name" class:sel={project.selectedId === layer.id}>{layer.name}</div>
    {:else}
      {#if project.videoEdit}<div class="name">Captions</div>{/if}
    {/each}
    {#if showTransitions}
      <div class="name" class:sel={!!transitionPick.id}>Transitions</div>
    {/if}
    {#each voiceLayers as layer, i (layer.id)}
      <div class="name voice-name" class:sel={project.selectedId === layer.id}>
        <Icon path={ICONS.mic} size={14} /> Narration
        {#if i === 0}
          <button title="Add another recording" onclick={() => pickVoice(project.time)}>+</button>
        {/if}
      </div>
    {:else}
      {#if project.videoEdit}
        <div class="name voice-name"><Icon path={ICONS.mic} size={14} /> Narration</div>
      {/if}
    {/each}
    <div class="name song-name">
      <Icon path={ICONS.song} size={14} />
      {#if !project.audio}No song yet{:else if songOffset() > 0}Song from {formatTime(
          songOffset(),
          false
        )}{:else}Song{/if}
    </div>
  </div>

  <div
    class="tracks"
    role="presentation"
    bind:this={tracksEl}
    bind:clientWidth={width}
    ondragover={(e) => isAsset(e) && e.preventDefault()}
    ondrop={onDrop}
  >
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

    {#snippet layerRow(layer: Layer)}
      {@const clips = clipsOf(layer)}
      {@const fade = fadeLen(layer)}
      <div
        class="row"
        class:captions={layer.kind === 'captions'}
        role="presentation"
        title={layer.kind === 'captions' ? 'Click an empty spot to add a caption' : undefined}
        onpointerdown={(e) => (layer.kind === 'captions' ? newCaption(e, layer) : startScrub(e))}
        ondrop={layer.kind === 'narration' ? dropVoice : undefined}
      >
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
            title={layer.kind === 'captions'
              ? `${c.text}. Click to change the words, drag to move it, Delete to remove it`
              : clips.length > 1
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
            <span>{c.text ?? layer.name}</span>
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
    {/snippet}

    {#each mainLayers as layer (layer.id)}{@render layerRow(layer)}{/each}
    {#each captionLayers as layer (layer.id)}
      {@render layerRow(layer)}
    {:else}
      {#if project.videoEdit}
        <div
          class="row transitions captions"
          role="presentation"
          onpointerdown={(e) => newCaption(e, null)}
        >
          <span class="hint">Click here to add a caption</span>
        </div>
      {/if}
    {/each}

    {#if showTransitions}
      <div class="row transitions" role="presentation" onpointerdown={startScrub}>
        {#each cuts as c (c.a.id + c.b.id)}
          {#if c.tr}
            {@const tr = c.tr}
            <div
              class="trans {tr.style}"
              class:sel={transitionPick.id === tr.id}
              style={blockStyle(tr, c.at)}
              title="{STYLE_NAME[
                tr.style
              ]}, {tr.length} s. Click to change it, drag an edge to make it longer, Delete to remove it"
              role="presentation"
              onpointerdown={(e) => (e.stopPropagation(), pickTransition(tr))}
            >
              <i
                class="edge l"
                role="presentation"
                onpointerdown={(e) => startLengthDrag(e, tr, -1)}
              ></i>
              {#if blockWidth(tr) > STYLE_NAME[tr.style].length * 6.5 + 20}
                <span>{STYLE_NAME[tr.style]}</span>
              {/if}
              <i class="edge r" role="presentation" onpointerdown={(e) => startLengthDrag(e, tr, 1)}
              ></i>
            </div>
          {:else}
            <button
              class="add-trans"
              style="left:{X(c.at)}px"
              title="Add a transition from {c.a.name} to {c.b.name}"
              onpointerdown={(e) => e.stopPropagation()}
              onclick={() => pickTransition(addTransition(c.a, c.b))}
            >
              +
            </button>
          {/if}
        {:else}
          <span class="hint">
            Put one video right after another to add a transition between them
          </span>
        {/each}
      </div>
    {/if}

    {#each voiceLayers as layer (layer.id)}
      {@render layerRow(layer)}
    {:else}
      {#if project.videoEdit}
        <div
          class="row transitions voices"
          role="presentation"
          onclick={(e) => pickVoice(timeAt(e.clientX))}
          ondrop={dropVoice}
        >
          <span class="hint">Click or drop a voice recording here</span>
        </div>
      {/if}
    {/each}
    <input
      bind:this={voiceInput}
      type="file"
      multiple
      accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aif,.aiff"
      hidden
      onchange={(e) => {
        const files = e.currentTarget.files
        if (files?.length) void importNarration(Array.from(files), voiceAt)
        e.currentTarget.value = ''
      }}
    />

    <div
      class="row audio"
      class:slides={project.videoEdit && !!project.audio}
      class:sliding={songDrag?.moved}
      role="presentation"
      title={project.videoEdit && project.audio
        ? 'Drag left or right to choose which part of the song plays'
        : undefined}
      onpointerdown={startSongDrag}
    >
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
    /* "+ Layer" sits at the right, 15px from where the timeline starts. */
    justify-content: flex-end;
    gap: 4px;
    padding: 0 15px 0 8px;
  }

  /* Flipbooks: "+ Layer" where the time ruler starts. */
  .zoomctl button {
    height: 20px;
    padding: 0 8px;
    border-radius: 5px;
    border: 1px solid var(--pink);
    background: rgba(255, 47, 166, 0.12);
    color: var(--pink);
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1;
    cursor: pointer;
  }

  .zoomctl button:hover {
    background: rgba(255, 47, 166, 0.25);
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

  .captions {
    cursor: text;
  }

  .voices {
    cursor: pointer;
  }

  .voice-name {
    gap: 6px;
  }

  .voice-name button {
    margin-left: auto;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid var(--pink);
    border-radius: 5px;
    background: rgba(255, 47, 166, 0.12);
    color: var(--pink);
    line-height: 1;
    cursor: pointer;
  }

  .transitions {
    display: flex;
    align-items: center;
  }

  /* Transitions row: a block over each cut, or a + where there's none yet. */
  .trans {
    position: absolute;
    top: 6px;
    bottom: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    border: 1px solid rgba(255, 47, 166, 0.7);
    border-radius: 6px;
    background: linear-gradient(to right, rgba(63, 240, 255, 0.45), rgba(255, 47, 166, 0.45));
    font-size: 11px;
    white-space: nowrap;
    overflow: hidden;
    cursor: pointer;
  }

  .trans.black {
    background: linear-gradient(
      to right,
      rgba(63, 240, 255, 0.45),
      #000 45% 55%,
      rgba(255, 47, 166, 0.45)
    );
  }

  .trans.glitch {
    background: repeating-linear-gradient(
      90deg,
      rgba(63, 240, 255, 0.55) 0 3px,
      transparent 3px 6px,
      rgba(255, 47, 166, 0.55) 6px 8px,
      transparent 8px 11px
    );
  }

  .trans.tv {
    background: linear-gradient(to right, var(--panel), #fff 48% 52%, var(--panel));
  }

  .trans.sel {
    border-color: #fff;
    box-shadow: 0 0 0 1px #fff;
  }

  .trans span {
    min-width: 0;
    padding: 0 9px;
    overflow: hidden;
    pointer-events: none;
    text-shadow: 0 1px 3px #000;
  }

  .add-trans {
    position: absolute;
    top: 8px;
    width: 20px;
    height: 20px;
    margin-left: -10px;
    padding: 0;
    border: 1px solid var(--pink);
    border-radius: 50%;
    background: var(--panel);
    color: var(--pink);
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }

  .add-trans:hover {
    background: var(--pink);
    color: #fff;
  }

  .audio {
    display: flex;
    align-items: center;
  }

  .slides {
    cursor: grab;
  }

  .slides.sliding {
    cursor: grabbing;
    background: rgba(63, 240, 255, 0.08);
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
