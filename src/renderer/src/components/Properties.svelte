<script lang="ts">
  import { keys } from '../lib/keys'
  import Icon from './Icon.svelte'
  import LyricsEditor from './LyricsEditor.svelte'
  import { ICONS } from '../lib/icons'
  import { CONTROLS, inOrder, SWATCHES } from '../lib/controls'
  import {
    cssFamily,
    FONT_GROUPS,
    FONTS,
    fontInfo,
    knownSystemFonts,
    loadSystemFonts,
    type FontGroup,
    type FontInfo
  } from '../lib/fonts'
  import {
    BEAT_MOTION_KEYS,
    formatTime,
    KIND_LABEL,
    layerAsset,
    noBeatMotion,
    project,
    removeTransition,
    selectedLayer,
    transitionSpan,
    type TransitionStyle
  } from '../lib/project.svelte'
  import { fitVideo, importFiles, useAssetInLayer } from '../lib/media'
  import { captionAt } from '../lib/captions'
  import { clipPick, transitionPick } from '../lib/selection.svelte'
  import { clearMask, clearPaint, hasMask, paints } from '../lib/masks'
  import { applyFilter, FILTER_DEFAULTS, FILTERS, filterOf } from '../lib/filters'
  import type { Layer } from '../lib/project.svelte'
  import { backgroundRemoved, removeBackground, turnPicture } from '../lib/drawing'
  import { canSplit, splitFrame } from '../lib/circuitsplit'
  import { canCutOut, cutOutOfLayerBelow, layerBelow } from '../lib/cutout'

  const layer = $derived(selectedLayer())

  // ---- A block picked on the timeline's Transitions row ----
  const STYLES: { value: TransitionStyle; label: string }[] = [
    { value: 'crossfade', label: 'Crossfade' },
    { value: 'black', label: 'Fade through black' },
    { value: 'glitch', label: 'Glitch' },
    { value: 'tv', label: 'TV' }
  ]
  const transition = $derived(
    layer ? undefined : project.transitions.find((t) => t.id === transitionPick.id)
  )
  const span = $derived(transition ? transitionSpan(transition) : null)

  /** The caption being edited: the one picked on the timeline, or the one at the playhead. */
  const caption = $derived.by(() => {
    if (layer?.kind !== 'captions') return undefined
    const picked = clipPick.layerId === layer.id ? layer.clips?.[clipPick.index] : undefined
    return picked ?? captionAt(layer, project.time)
  })

  function change(l: Layer, key: string, value: string | number): void {
    const before = l.props[key]
    l.props[key] = value
    if (l.kind === 'media' && (key === 'loop' || key === 'speed')) fitVideo(l, key, before)
  }
  const controls = $derived(
    layer
      ? CONTROLS[layer.kind].filter(
          (c) =>
            (!c.showIf || c.showIf(layer)) &&
            !(noBeatMotion(layer) && 'key' in c && BEAT_MOTION_KEYS.includes(String(c.key)))
        )
      : []
  )
  const visualAssets = $derived(project.assets.filter((a) => a.kind !== 'audio'))
  let picking = $state(false)
  /** Lyrics layers split their settings into two tabs. */
  let lyricsTab = $state<'words' | 'style'>('words')
  /** The font picker's tab; until one is picked, the tab of the layer's current font. */
  let fontTab = $state<FontGroup | null>(null)
  $effect(() => {
    void layer?.id
    fontTab = null
  })
  /** The fonts installed on this computer; null until they have been listed. */
  let systemFonts = $state.raw<FontInfo[] | null>(knownSystemFonts())
  let fontError = $state(false)
  let fontsLoading = $state(false)
  let fontSearch = $state('')

  async function listSystemFonts(): Promise<void> {
    if (systemFonts || fontsLoading) return
    fontError = false
    fontsLoading = true
    try {
      systemFonts = await loadSystemFonts()
    } catch (err) {
      console.error('Could not list the fonts on this computer', err)
      fontError = true
    } finally {
      fontsLoading = false
    }
  }

  function pickFontTab(group: FontGroup): void {
    fontTab = group
    if (group === 'system') void listSystemFonts()
  }

  function fontsIn(group: FontGroup): FontInfo[] {
    if (group !== 'system') return FONTS.filter((f) => f.group === group)
    const q = fontSearch.trim().toLowerCase()
    return (systemFonts ?? []).filter((f) => f.family.toLowerCase().includes(q))
  }

  /** A project from another computer can use a font this one doesn't have. */
  function fontMissing(family: string): boolean {
    return (
      fontInfo(family).group === 'system' &&
      !!systemFonts &&
      !systemFonts.some((f) => f.family === family)
    )
  }
  // Every layer shows its settings in the same order, with the colors together at the end.
  const ordered = $derived(
    inOrder(layer?.kind === 'lyrics' && lyricsTab === 'words' ? [] : controls)
  )
  const shownControls = $derived([...ordered.settings, ...ordered.colors])
  let input = $state<HTMLInputElement>()
  /** Remove white background: how much counts as paper (0 gentle .. 1 strong). */
  let cleanStrength = $state(0.5)
  let cleaning = $state(false)

  const CLEAN_TIP = keys(
    'Makes the paper behind a drawing see-through, keeping the lines, so the drawing can sit on top of a video.\n\n' +
      'It helps if the background has the same even color: white paper, in even light, with no shadow of your phone on it. Dark marker or pen works better than pencil.\n\n' +
      'Lines too thin or broken? Undo (⌘Z) and slide toward Gentle. Gray patches or smudges left? Undo and slide toward Strong.\n\n' +
      'Cutting a person or thing out of a photo is harder: use the Eraser, zoomed in, a bit at a time.'
  )

  async function clean(l: Layer): Promise<void> {
    cleaning = true
    try {
      await removeBackground(l, cleanStrength)
    } finally {
      cleaning = false
    }
  }

  // Re-read mask state whenever a stroke happens.
  const erased = $derived.by(() => {
    void project.maskVersion
    return layer ? hasMask(layer.id) : false
  })
  const painted = $derived.by(() => {
    void project.maskVersion
    return layer ? paints.has(layer.id) : false
  })

  $effect(() => {
    void project.selectedId
    picking = false
  })

  function fillPercent(value: number, min: number, max: number): string {
    return `${((value - min) / (max - min)) * 100}%`
  }

  function show(value: number, percent?: boolean, unit?: string): string {
    if (percent) return `${Math.round(value * 100)}%`
    return `${Math.round(value * 100) / 100}${unit ?? ''}`
  }

  function pickFilter(l: Layer, id: string): void {
    // First use: give the layer the filter settings it needs.
    for (const [k, v] of Object.entries(FILTER_DEFAULTS))
      if (l.props[k] === undefined) l.props[k] = v
    l.props.filter = id
  }

  type ThumbArgs = { src: string; filter: string; color1: string; color2: string }

  /** Shows the layer's own image under one filter, at a still moment mid-beat. */
  function filterThumb(
    canvas: HTMLCanvasElement,
    args: ThumbArgs
  ): { update: (a: ThumbArgs) => void } {
    const img = new Image()
    let current = args
    const draw = (): void => {
      if (!img.naturalWidth) return
      const src = document.createElement('canvas')
      src.width = canvas.width
      src.height = canvas.height
      const sc = src.getContext('2d')!
      // Cover the tile, like the asset thumbnails.
      const k = Math.max(src.width / img.naturalWidth, src.height / img.naturalHeight)
      const w = img.naturalWidth * k
      const h = img.naturalHeight * k
      sc.drawImage(img, (src.width - w) / 2, (src.height - h) / 2, w, h)
      const out = applyFilter(
        src,
        { filter: current.filter, amount: 1, color1: current.color1, color2: current.color2 },
        1.3,
        0.7
      )
      const ctx = canvas.getContext('2d')!
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(out, 0, 0)
    }
    img.onload = draw
    img.src = args.src
    return {
      update(next) {
        const reload = next.src !== current.src
        current = next
        if (reload) img.src = next.src
        else draw()
      }
    }
  }

  async function importInto(files: FileList): Promise<void> {
    const added = await importFiles(files)
    const visual = added.find((a) => a.kind !== 'audio')
    if (visual && layer) useAssetInLayer(layer, visual)
  }
</script>

{#if transition}
  <h4 class="section-title">Transition</h4>
  {#if span}
    <p class="between">From <b>{span.a.name}</b> to <b>{span.b.name}</b></p>
  {/if}
  <div class="prop">
    <span class="row">Type</span>
    <div class="styles">
      {#each STYLES as s (s.value)}
        <button
          class="btn"
          class:on={transition.style === s.value}
          onclick={() => (transition.style = s.value)}
        >
          {s.label}
        </button>
      {/each}
    </div>
  </div>
  <div class="prop">
    <label>
      <span class="row">Length <b>{show(transition.length, false, ' s')}</b></span>
      <input
        type="range"
        min="0.2"
        max="4"
        step="0.1"
        bind:value={transition.length}
        style="--fill:{fillPercent(transition.length, 0.2, 4)}"
      />
    </label>
  </div>
  {#if span && transition.style === 'crossfade' && span.a.props.assetId === span.b.props.assetId}
    <p class="between">
      Both sides are the same video, and it can only show one moment at a time. Fade through black
      works better here.
    </p>
  {/if}
  <button class="btn" onclick={() => removeTransition(transition.id)}>
    <Icon path={ICONS.trash} size={14} /> Remove transition
  </button>
{:else if !layer}
  <p class="empty">
    Select a layer to change its settings, or click an effect in the Effects tab to add one.
  </p>
{:else}
  <h4 class="section-title">
    {layer.name}
    <span class="kind">{layer.props.frames ? 'Flipbook' : KIND_LABEL[layer.kind]}</span>
  </h4>

  <!-- (A flipbook's empty layers are pages to draw on, not places for a picture.) -->
  {#if (layer.kind === 'blank' && !layer.page) || picking}
    <div class="picker">
      <p>
        {#if layer.kind === 'blank'}
          <b>Put an image or video on this layer.</b>
        {:else}
          <b>Choose a different image or video</b>
        {/if}
      </p>
      {#if visualAssets.length}
        <div class="assets">
          {#each visualAssets as asset (asset.id)}
            <button
              class="asset"
              title={asset.name}
              onclick={() => {
                useAssetInLayer(layer, asset)
                picking = false
              }}
            >
              <img src={asset.thumb} alt={asset.name} />
            </button>
          {/each}
        </div>
      {/if}
      <button class="btn" onclick={() => input?.click()}>
        <Icon path={ICONS.import} /> Import…
      </button>
      {#if picking}<button class="btn" onclick={() => (picking = false)}>Cancel</button>{/if}
      <input
        bind:this={input}
        type="file"
        multiple
        accept="video/*,image/*,.heic,.heif"
        hidden
        onchange={(e) => {
          const files = e.currentTarget.files
          if (files) void importInto(files)
          e.currentTarget.value = ''
        }}
      />
    </div>
  {/if}

  {#if caption}
    <div class="prop">
      <label>
        <span class="row">
          Words <b>{formatTime(caption.start, false)} to {formatTime(caption.end, false)}</b>
        </span>
        <!-- Return starts a new line. -->
        <textarea
          class="text caption-words"
          rows="3"
          value={caption.text ?? ''}
          oninput={(e) => (caption.text = e.currentTarget.value)}></textarea>
      </label>
      <p class="between">Everything below changes all the captions on this row.</p>
    </div>
  {/if}

  {#if layer.kind === 'lyrics'}
    <div class="seg subtabs" role="tablist" aria-label="Lyrics settings">
      <button
        role="tab"
        aria-selected={lyricsTab === 'words'}
        class:on={lyricsTab === 'words'}
        onclick={() => (lyricsTab = 'words')}
      >
        Words & timing
      </button>
      <button
        role="tab"
        aria-selected={lyricsTab === 'style'}
        class:on={lyricsTab === 'style'}
        onclick={() => (lyricsTab = 'style')}
      >
        Style & font
      </button>
    </div>
    <!-- Kept alive while hidden, so a tap-sync in progress isn't interrupted. -->
    <div hidden={lyricsTab !== 'words'}>
      {#key layer.id}<LyricsEditor {layer} />{/key}
    </div>
  {/if}

  {#if layer.kind === 'media' && !picking}
    {@const asset = layerAsset(layer)}
    {#if layer.props.frames}
      <div class="current">
        {#if asset}<img src={asset.thumb} alt="" />{/if}
        <span>{String(layer.props.frames).split(',').length} drawings</span>
      </div>
    {:else}
      <div class="current">
        {#if asset}<img src={asset.thumb} alt="" />{/if}
        <span>{asset?.name ?? 'Missing file'}</span>
        <button class="btn" onclick={() => (picking = true)}>Change…</button>
      </div>
    {/if}
    {#if asset && !layer.props.frames}
      <div class="turn">
        <button
          class="btn"
          title="Turn it a quarter turn to the left"
          onclick={() => turnPicture(layer, -1)}
        >
          ↺ Rotate left
        </button>
        <button
          class="btn"
          title="Turn it a quarter turn to the right"
          onclick={() => turnPicture(layer, 1)}
        >
          ↻ Rotate right
        </button>
      </div>
    {/if}
    {#if asset?.kind === 'image' && !layer.props.frames && backgroundRemoved(asset)}
      <p class="clean-hint removed">
        Background removed. Use the <b>Select tool (M)</b> and click a part of the drawing to give it
        its own layer.
      </p>
    {:else if asset?.kind === 'image' && !layer.props.frames}
      <div class="clean">
        <p class="clean-title">Photo of a drawing on paper? Make the paper see-through:</p>
        <div class="clean-row">
          <button class="btn primary" disabled={cleaning} onclick={() => void clean(layer)}>
            {cleaning ? 'Removing…' : 'Remove white background'}
          </button>
          <span class="info" title={CLEAN_TIP} aria-label={CLEAN_TIP} role="img">i</span>
        </div>
        <label class="clean-strength">
          <span>Gentle</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            bind:value={cleanStrength}
            style="--fill:{cleanStrength * 100}%"
            aria-label="How much to remove"
          />
          <span>Strong</span>
        </label>
        <p class="clean-hint">
          Then use the <b>Select tool (M)</b>: click a part of the drawing to give it its own layer,
          to pulse, float or glow.
        </p>
      </div>
    {/if}
  {/if}

  {#if canSplit(layer)}
    <div class="split">
      <button class="btn" onclick={() => splitFrame(layer)}>Split into separate parts</button>
      <p>
        Gives each corner{layer.props.circuit === 'frame' ? ' and data bar' : ''} its own layer, to move,
        resize or restyle one at a time.
      </p>
    </div>
  {/if}

  {#if canCutOut(layer)}
    {@const below = layerBelow(layer)}
    <div class="split">
      <button class="btn" disabled={!below} onclick={() => cutOutOfLayerBelow(layer)}>
        Cut out of the layer below
      </button>
      <p>
        {#if below}
          Cuts this shape out of “{below.name}”, so the layers under it show through. The shape is
          used up. {keys('Undo (⌘Z)')} puts it back.
        {:else}
          Put this shape just above the layer to cut, in Layers.
        {/if}
      </p>
    </div>
  {/if}

  {#each shownControls as c (c.key)}
    {#if c === ordered.colors[0]}
      <h4 class="section-title colors-title">Colors</h4>
    {/if}
    <div class="prop">
      {#if c.type === 'slider'}
        {@const v = Number(layer.props[c.key] ?? c.fallback)}
        <label>
          <span class="row">{c.label} <b>{show(v, c.percent, c.unit)}</b></span>
          <input
            type="range"
            min={c.min}
            max={c.max}
            step={c.step}
            value={v}
            style="--fill:{fillPercent(v, c.min, c.max)}"
            oninput={(e) => change(layer, c.key, Number(e.currentTarget.value))}
          />
        </label>
      {:else if c.type === 'color'}
        <span class="row">{c.label}</span>
        <div class="swatches">
          {#each SWATCHES as s (s)}
            <button
              class="sw"
              class:on={layer.props[c.key] === s}
              style="background:{s}"
              aria-label="Color {s}"
              onclick={() => (layer.props[c.key] = s)}
            ></button>
          {/each}
          <label class="sw custom" title="Pick any color">
            <input
              type="color"
              value={String(layer.props[c.key])}
              oninput={(e) => (layer.props[c.key] = e.currentTarget.value)}
            />
          </label>
        </div>
      {:else if c.type === 'segment'}
        <!-- The heading already says Colors. -->
        {#if c.label !== 'Colors'}<span class="row">{c.label}</span>{/if}
        <div class="seg" role="group" aria-label={c.label}>
          {#each c.options as o (o.value)}
            <button
              class:on={(layer.props[c.key] ?? c.fallback) === o.value}
              onclick={() => change(layer, c.key, o.value)}
            >
              {o.label}
            </button>
          {/each}
        </div>
      {:else if c.type === 'select'}
        <label>
          <span class="row">{c.label}</span>
          <select
            value={String(layer.props[c.key])}
            onchange={(e) => (layer.props[c.key] = e.currentTarget.value)}
          >
            {#each c.options as o (o.value)}
              <option value={o.value}>{o.label}</option>
            {/each}
          </select>
        </label>
      {:else if c.type === 'text' && layer.kind === 'text' && c.key === 'text'}
        <!-- Return starts a new line. -->
        <label>
          <span class="row">{c.label}</span>
          <textarea
            class="text"
            rows="2"
            value={String(layer.props[c.key])}
            oninput={(e) => (layer.props[c.key] = e.currentTarget.value)}></textarea>
        </label>
      {:else if c.type === 'text'}
        <label>
          <span class="row">{c.label}</span>
          <input
            class="text"
            type="text"
            value={String(layer.props[c.key])}
            oninput={(e) => (layer.props[c.key] = e.currentTarget.value)}
          />
        </label>
      {:else if c.type === 'filter'}
        {@const asset = layerAsset(layer)}
        {@const f = filterOf(layer)}
        <span class="row">{c.label} <b>{FILTERS.find((x) => x.id === f.filter)?.label}</b></span>
        <div class="filters">
          {#each FILTERS as fl (fl.id)}
            <button
              class="filter"
              class:on={f.filter === fl.id}
              onclick={() => pickFilter(layer, fl.id)}
              title={fl.label}
            >
              {#if asset?.thumb}
                <canvas
                  width="160"
                  height="90"
                  use:filterThumb={{
                    src: asset.thumb,
                    filter: fl.id,
                    color1: f.color1,
                    color2: f.color2
                  }}
                ></canvas>
              {/if}
              <span>{fl.label}</span>
            </button>
          {/each}
        </div>
      {:else if c.type === 'font'}
        {@const tab = fontTab ?? fontInfo(String(layer.props[c.key])).group}
        <span class="row">{c.label} <b>{layer.props[c.key]}</b></span>
        <div class="seg font-tabs" role="tablist" aria-label="Font groups">
          {#each FONT_GROUPS as g (g.value)}
            <button
              role="tab"
              aria-selected={tab === g.value}
              class:on={tab === g.value}
              onclick={() => pickFontTab(g.value)}
            >
              {g.label}
            </button>
          {/each}
        </div>
        {#if tab === 'system'}
          {#if systemFonts}
            <input
              class="text font-search"
              type="search"
              placeholder="Search {systemFonts.length} fonts"
              aria-label="Search the fonts on this computer"
              bind:value={fontSearch}
            />
            {#if fontMissing(String(layer.props[c.key]))}
              <p class="font-note">
                {layer.props[c.key]} isn’t on this computer, so {FONTS[0].family} is used instead.
              </p>
            {/if}
            {#if !fontsIn(tab).length}
              <p class="font-note">No fonts match.</p>
            {/if}
          {:else if fontsLoading}
            <p class="font-note">Getting your fonts…</p>
          {:else}
            <button class="btn" onclick={listSystemFonts}>Show the fonts on this computer</button>
            {#if fontError}
              <p class="font-note">The app couldn’t get the list of fonts. Try again.</p>
            {/if}
          {/if}
        {/if}
        <div class="fonts">
          {#each fontsIn(tab) as f (f.family)}
            <button
              class="font"
              class:on={layer.props[c.key] === f.family}
              style:font-family={cssFamily(f.family)}
              style:font-weight={f.weight}
              title="{f.family} · {f.style}"
              onclick={() => (layer.props[c.key] = f.family)}
            >
              {f.family}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/each}

  {#if erased || painted}
    <div class="prop resets">
      {#if erased}
        <button class="btn" onclick={() => clearMask(layer.id)}>Undo all erasing</button>
      {/if}
      {#if painted}
        <button class="btn" onclick={() => clearPaint(layer.id)}>Clear painting</button>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .colors-title {
    margin: 18px 0 12px;
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }

  .between {
    margin: 0 0 12px;
    color: var(--muted);
    line-height: 1.4;
  }

  .styles {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .styles .btn {
    justify-content: center;
  }

  .styles .on {
    border-color: var(--pink);
    background: rgba(255, 47, 166, 0.15);
    color: #fff;
  }

  .filters {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .filter {
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel-2);
    overflow: hidden;
    text-align: left;
  }

  .filter:hover {
    border-color: var(--pink);
  }

  .filter.on {
    border-color: var(--pink);
    box-shadow: 0 0 0 1px var(--pink);
  }

  .filter canvas {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #000;
  }

  .filter span {
    display: block;
    padding: 3px 7px;
    font-size: 11px;
  }

  .empty {
    color: var(--muted);
  }

  .kind {
    color: var(--cyan);
    letter-spacing: 0;
    text-transform: none;
    font-weight: 400;
  }

  .picker {
    padding: 12px;
    margin-bottom: 16px;
    border: 1px dashed rgba(63, 240, 255, 0.45);
    border-radius: var(--radius);
    color: var(--muted);
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .picker p {
    margin: 0;
    width: 100%;
  }

  .picker b {
    color: var(--text);
  }

  .assets {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    width: 100%;
  }

  .asset {
    aspect-ratio: 1;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 6px;
    overflow: hidden;
    background: repeating-conic-gradient(#2a2448 0 25%, #181430 0 50%) 0 0 / 10px 10px;
  }

  .asset:hover {
    border-color: var(--pink);
  }

  .asset img,
  .current img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .current {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
  }

  .current img {
    width: 44px;
    height: 32px;
    border-radius: 4px;
    object-fit: cover;
  }

  .current span {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .removed {
    margin-bottom: 12px;
  }

  .turn {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 10px;
  }

  .clean {
    margin: -4px 0 14px;
    padding: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  .clean {
    border-color: var(--pink);
    background: rgba(255, 47, 166, 0.06);
  }

  .clean-title {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text);
  }

  .clean-row .btn {
    flex: 1;
  }

  .clean-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /* The ⓘ info tip: hover to read. */
  .info {
    display: inline-grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 1px solid var(--cyan);
    color: var(--cyan);
    font:
      italic 700 11px Georgia,
      serif;
    cursor: help;
  }

  .clean-strength {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    font-size: 11px;
    color: var(--muted);
  }

  .clean-strength input {
    flex: 1;
  }

  .clean-hint {
    margin: 8px 0 0;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }

  .clean-hint b {
    color: var(--text);
  }

  .split {
    margin: -4px 0 14px;
  }

  .split .btn {
    width: 100%;
  }

  .split p {
    margin: 6px 0 0;
    font-size: 11px;
    line-height: 1.4;
    color: var(--muted);
  }

  .prop {
    margin-bottom: 14px;
  }

  .row {
    display: flex;
    justify-content: space-between;
    color: var(--muted);
    margin-bottom: 7px;
  }

  .row b {
    color: var(--text);
    font-weight: 600;
  }

  label {
    display: block;
  }

  .swatches {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
  }

  .sw {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.15);
    padding: 0;
  }

  .sw.on {
    border-color: #fff;
    box-shadow: 0 0 10px var(--pink);
  }

  .sw.custom {
    position: relative;
    overflow: hidden;
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
    cursor: pointer;
  }

  .sw.custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .subtabs {
    margin-bottom: 14px;
  }

  .seg.subtabs button {
    padding: 8px 2px;
    font-size: 13px;
  }

  .seg {
    display: flex;
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .seg button {
    flex: 1;
    border: 0;
    background: none;
    padding: 6px 2px;
    color: var(--muted);
    font-size: 12px;
  }

  .seg button.on {
    background: rgba(63, 240, 255, 0.15);
    color: var(--cyan);
  }

  select,
  .text {
    width: 100%;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel-2);
    outline: none;
  }

  .text {
    user-select: text;
  }

  textarea.text {
    display: block;
    resize: vertical;
    font: inherit;
    color: inherit;
    line-height: 1.35;
  }

  select:focus,
  .text:focus {
    border-color: var(--purple);
  }

  .font-tabs {
    margin-bottom: 6px;
  }

  .fonts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
    max-height: 230px;
    overflow-y: auto;
    padding-right: 2px;
  }

  .font {
    padding: 7px 6px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--panel-2);
    font-size: 14px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    /* Hundreds of installed fonts: only the ones scrolled into view are drawn. */
    content-visibility: auto;
    contain-intrinsic-size: auto 34px;
  }

  .font-search {
    margin-bottom: 6px;
  }

  .font-note {
    margin: 0 0 6px;
    color: var(--muted);
    font-size: 11px;
  }

  .font.on {
    border-color: var(--pink);
    background: rgba(255, 47, 166, 0.12);
  }

  .resets {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
</style>
