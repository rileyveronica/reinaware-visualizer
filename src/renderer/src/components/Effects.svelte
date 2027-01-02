<script lang="ts" module>
  /** Finished tile pictures, by template id. Kept while the app is open. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a plain cache, nothing on screen follows it
  const thumbs = new Map<string, HTMLCanvasElement>()
</script>

<script lang="ts">
  import { onDestroy } from 'svelte'
  import { addLayer, FORMATS, project, removeLayer, toast, type Layer } from '../lib/project.svelte'
  import { hasMask, paints } from '../lib/masks'
  import { addBackground, mediaUrl, type Background } from '../lib/media'
  import { TEMPLATES, type Template } from '../lib/templates'
  import { drawLayer } from '../lib/render'
  import { sunsetY } from '../lib/sun'
  import { clearPreview, preview, showPreview } from '../lib/preview.svelte'

  // Layers and Backgrounds first, then the rest in alphabetical order.
  const groups = [
    'Layers',
    'Backgrounds',
    '8-bit',
    'Alien shapes',
    'Antlers',
    'Art Deco frames',
    'Art Nouveau frames',
    'Cityscapes',
    'Crop circles',
    'Crowns & wings',
    'Cyberpunk frames',
    'Effects',
    'Flowers & trees',
    'Fly-throughs',
    'Fractals',
    'Hearts',
    'Kaleidoscopes',
    'Landscapes',
    'Math shapes',
    'Overlays',
    'Sacred geometry',
    'Sea creatures',
    'Skulls',
    'Spaceships & airships',
    'Spiral tunnels',
    'Tunnels'
  ] as const

  // ---- Collapsible sections (remembered between visits) ----
  type Group = (typeof groups)[number]
  const saved = JSON.parse(localStorage.getItem('effectsOpen') ?? 'null') as Group[] | null
  // The first time, only Layers is open so the list starts short. A group that was renamed
  // stays open under its new name.
  const RENAMED: Record<string, Group> = {
    Spaceships: 'Spaceships & airships',
    Flowers: 'Flowers & trees'
  }
  let open = $state<Group[]>(saved?.map((g) => RENAMED[g] ?? g) ?? ['Layers'])

  function toggle(group: Group): void {
    open = open.includes(group) ? open.filter((g) => g !== group) : [...open, group]
    localStorage.setItem('effectsOpen', JSON.stringify(open))
  }

  function setAll(on: boolean): void {
    open = on ? [...groups] : []
    localStorage.setItem('effectsOpen', JSON.stringify(open))
  }

  const allOpen = $derived(groups.every((g) => open.includes(g)))

  // ---- Backgrounds: the looping mist videos that ship with the app ----
  let backgrounds = $state<Background[]>([])
  let adding = $state('')
  void window.api.listBackgrounds().then((list) => (backgrounds = list))

  /**
   * The selected layer, if it's an empty starter layer: adding an effect replaces it
   * instead of leaving it behind under the effect. Not in a flipbook, where empty layers
   * are drawings.
   */
  function emptyStarter(): Layer | null {
    const sel = project.layers.find((l) => l.id === project.selectedId)
    if (!sel || sel.kind !== 'blank' || project.flipbook) return null
    return paints.has(sel.id) || hasMask(sel.id) ? null : sel
  }

  async function useBackground(bg: Background): Promise<void> {
    if (adding) return
    clearPreview()
    adding = bg.path
    try {
      const replace = emptyStarter()
      const before = project.layers.length
      await addBackground(bg)
      if (replace && project.layers.length > before) removeLayer(replace.id)
      project.panel = 'Properties'
    } finally {
      adding = ''
    }
  }

  // Blank and opacity layers look empty when rendered, so they keep their drawn art.
  // So does the rainbow cycle: it recolors the layers under it, and a tile has none.
  const usesArt = (t: Template): boolean =>
    !t.make || ['blank', 'opacity', 'lyrics', 'captions', 'rainbow'].includes(t.id)

  function add(t: Template): void {
    if (!t.make) return
    // Reuse the previewed layer so its settings carry over exactly.
    const layer = preview.template?.id === t.id && preview.layer ? preview.layer : t.make()
    clearPreview()
    const replace = t.id === 'blank' ? null : emptyStarter()
    const selected = project.layers.find((l) => l.id === project.selectedId)
    if (!addLayer(layer)) return
    if (replace) removeLayer(replace.id)
    if (layer.kind === 'sun' || layer.kind === 'clouds') placeInSky(layer.id, selected)
    // Backgrounds go under everything else.
    if (t.group === 'Backgrounds') {
      const i = project.layers.findIndex((l) => l.id === layer.id)
      if (i !== -1) project.layers.push(...project.layers.splice(i, 1))
    }
    if (t.id === 'rainbow' && project.layers[project.layers.length - 1]?.id === layer.id) {
      toast('Rainbow color cycle recolors the layers under it. Add pictures or effects below it')
    }
    // Ready to drag and resize it right away (empty layers keep the current tool).
    if (t.id !== 'blank' && t.id !== 'opacity') project.tool = 'move'
    project.panel = 'Properties'
  }

  /**
   * A new sun or clouds go where they belong in a scene: landscape in front, then clouds, then
   * the sun. Uses the selected landscape, or the top one. Nothing to fit in with: they stay put.
   */
  function placeInSky(id: string, selected?: Layer): void {
    const added = project.layers.find((l) => l.id === id)
    if (!added) return
    const rest = project.layers.filter((l) => l.id !== id)
    const land =
      selected?.kind === 'landscape' ? selected : rest.find((l) => l.kind === 'landscape')
    const sun = rest.find((l) => l.kind === 'sun')
    const clouds = rest.findLast((l) => l.kind === 'clouds')
    if (land && added.kind === 'sun') {
      const { width, height } = FORMATS[project.format]
      added.props.y = sunsetY(added, land, width, height)
    }
    if (land && added.kind === 'clouds') {
      added.props.reach = Math.max(0.1, Number(land.props.horizon) - 0.04)
    }
    // Lower in the list is further back.
    const at = (l?: Layer): number => (l ? rest.findIndex((o) => o.id === l.id) : -1)
    let to = at(land) + 1
    if (added.kind === 'sun') to = Math.max(to, at(clouds) + 1)
    else if (at(sun) >= to) to = at(sun)
    if (!land && !(added.kind === 'sun' ? clouds : sun)) return
    rest.splice(to, 0, added)
    project.layers = rest
    if (added.kind === 'sun')
      toast(`The sun is behind ${(land ?? clouds)!.name}. Drag it to move it`)
    else if (sun) toast('The clouds are in front of the sun')
    else toast(`The clouds are behind ${land!.name}`)
  }

  function pick(t: Template): void {
    if (!t.make) return
    if (preview.template?.id === t.id) clearPreview()
    else showPreview(t)
  }

  // ---- Tile pictures ----
  // Drawn one at a time, with a breath between them: some (fractals) are heavy, and drawing
  // a whole group at once froze the app for seconds. Finished ones are kept (see thumbs),
  // so opening a group again is instant.
  type Tile = { canvas: HTMLCanvasElement; t: Template }
  let queue: Tile[] = []
  let drawing = false
  /** How many tiles each group still has to draw; its heading shows a spinner until 0. */
  const waiting = $state<Record<string, number>>({})

  function drawTile({ canvas, t }: Tile): void {
    const layer = t.make?.()
    const ctx = canvas.getContext('2d')
    if (!layer || !ctx) return
    ctx.fillStyle = '#05040a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    // Rendered a couple of seconds in, so moving effects have something on screen.
    drawLayer(ctx, layer, canvas.width, canvas.height, 2.2)
    ctx.restore()
    const copy = document.createElement('canvas')
    copy.width = canvas.width
    copy.height = canvas.height
    copy.getContext('2d')!.drawImage(canvas, 0, 0)
    thumbs.set(t.id, copy)
  }

  /** Waits until the screen has been updated, so the spinner and new tiles show. */
  const nextFrame = (): Promise<void> =>
    new Promise((done) => requestAnimationFrame(() => setTimeout(done)))

  async function drawQueue(): Promise<void> {
    if (drawing) return
    drawing = true
    await nextFrame()
    for (let tile = queue.shift(); tile; tile = queue.shift()) {
      const now = tile
      try {
        drawTile(now)
        // Text needs its font; if drawing it started a font loading, draw again after.
        if (document.fonts.status === 'loading') void document.fonts.ready.then(() => drawTile(now))
      } catch (e) {
        console.error(`Could not draw the ${now.t.name} tile`, e)
      }
      waiting[now.t.group]--
      await nextFrame()
    }
    drawing = false
  }

  /** Shows a still picture of the effect in a small canvas, now or when its turn comes. */
  function thumb(canvas: HTMLCanvasElement, t: Template): { destroy: () => void } | void {
    const done = thumbs.get(t.id)
    if (done) {
      canvas.getContext('2d')?.drawImage(done, 0, 0)
      return
    }
    const tile = { canvas, t }
    queue.push(tile)
    waiting[t.group] = (waiting[t.group] ?? 0) + 1
    void drawQueue()
    return {
      // The group was closed before this tile's turn.
      destroy: () => {
        if (!queue.includes(tile)) return
        queue = queue.filter((q) => q !== tile)
        waiting[t.group]--
      }
    }
  }

  onDestroy(clearPreview)
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && preview.template) clearPreview()
  }}
/>

{#if preview.template}
  <div class="card">
    <div class="card-text">
      <strong>{preview.template.name}</strong>
      <span>{preview.template.description}</span>
      <em>Previewing on the canvas. Nothing is added yet.</em>
    </div>
    <div class="card-buttons">
      <button class="btn primary" onclick={() => preview.template && add(preview.template)}>
        + Add as layer
      </button>
      <button class="btn" onclick={clearPreview}>Cancel</button>
    </div>
  </div>
{/if}

<div class="all">
  <button class="link" onclick={() => setAll(!allOpen)}>
    {allOpen ? 'Collapse all' : 'Expand all'}
  </button>
</div>

{#each groups as group (group)}
  {@const items = TEMPLATES.filter((t) => t.group === group)}
  {@const isOpen = open.includes(group)}
  {@const count = group === 'Backgrounds' ? backgrounds.length + items.length : items.length}
  <h4 class="section-title">
    <button class="head" aria-expanded={isOpen} onclick={() => toggle(group)}>
      <svg class="chev" class:open={isOpen} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
      {group}
      {#if waiting[group] > 0}
        <span class="spin" role="status" aria-label="Loading"></span>
      {/if}
      <span class="count">{count}</span>
    </button>
  </h4>
  {#if isOpen && group === 'Backgrounds'}
    <p class="tip">Looping color mists. Click one to add it as the bottom layer.</p>
    <div class="grid">
      {#each backgrounds as bg (bg.path)}
        <button
          class="fx"
          disabled={!!adding}
          onclick={() => void useBackground(bg)}
          title="{bg.title}: click to add as the bottom layer"
        >
          <img class="art" src={mediaUrl(bg.thumb)} alt="" />
          <span class="label">{adding === bg.path ? 'Adding…' : bg.title}</span>
        </button>
      {/each}
      {#each items as t (t.id)}
        <button
          class="fx"
          class:on={preview.template?.id === t.id}
          onclick={() => pick(t)}
          ondblclick={() => add(t)}
          title="{t.description} · click to preview, double-click to add as the bottom layer"
        >
          <canvas class="art" width="320" height="180" use:thumb={t}></canvas>
          <span class="label">{t.name}</span>
        </button>
      {/each}
    </div>
  {:else if isOpen}
    <div class="grid">
      {#each items as t (t.id)}
        <button
          class="fx"
          class:soon={!t.make}
          class:on={preview.template?.id === t.id}
          disabled={!t.make}
          onclick={() => pick(t)}
          ondblclick={() => add(t)}
          title="{t.description} · click to preview, double-click to add"
        >
          {#if usesArt(t)}
            <div class="art" style="background:{t.art}">
              {#if !t.make}<span class="badge">Soon</span>{/if}
            </div>
          {:else}
            <canvas class="art" width="320" height="180" use:thumb={t}></canvas>
          {/if}
          <span class="label">{t.name}</span>
        </button>
      {/each}
    </div>
  {/if}
{/each}

<style>
  .card {
    position: sticky;
    top: -14px;
    z-index: 3;
    margin: -14px -14px 14px;
    padding: 12px 14px;
    background: var(--panel-2);
    border-bottom: 1px solid var(--pink);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.5);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .card-text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 12px;
    color: var(--muted);
  }

  .card-text strong {
    font-size: 14px;
    color: var(--text);
  }

  .card-text em {
    font-style: normal;
    color: var(--cyan);
    font-size: 11px;
  }

  .card-buttons {
    display: flex;
    gap: 8px;
  }

  .card-buttons .primary {
    flex: 1;
    background: var(--pink);
    border-color: var(--pink);
    color: #fff;
    font-weight: 600;
  }

  .all {
    display: flex;
    justify-content: flex-end;
    margin: -4px 0 6px;
  }

  .link {
    background: none;
    border: 0;
    padding: 0;
    color: var(--cyan);
    font-size: 12px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 6px 0;
    background: none;
    border: 0;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    text-align: left;
    cursor: pointer;
  }

  .head:hover {
    color: var(--text);
  }

  .chev {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform 0.15s;
  }

  .chev.open {
    transform: rotate(90deg);
  }

  .spin {
    width: 12px;
    height: 12px;
    margin-left: 4px;
    border: 2px solid var(--pink);
    border-right-color: transparent;
    border-radius: 50%;
    /* Fades in after a moment, so quick groups don't flash it. */
    animation:
      spin 0.8s linear infinite,
      spin-in 0.15s 0.12s both;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes spin-in {
    from {
      opacity: 0;
    }
  }

  .count {
    margin-left: auto;
    font-size: 10px;
    letter-spacing: 0;
    padding: 0 7px;
    border-radius: 999px;
    background: var(--panel-3);
    color: var(--muted);
  }

  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 18px;
  }

  .fx {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    padding: 0;
    text-align: left;
    transition: border-color 0.15s;
  }

  .fx:hover:not(:disabled) {
    border-color: var(--pink);
  }

  .fx.on {
    border-color: var(--pink);
    box-shadow:
      0 0 0 1px var(--pink),
      0 0 14px rgba(255, 47, 166, 0.45);
  }

  .tip {
    margin: -2px 0 8px;
    font-size: 11px;
    color: var(--muted);
  }

  img.art {
    object-fit: cover;
  }

  .fx.soon {
    opacity: 0.55;
    cursor: default;
  }

  .art {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    position: relative;
  }

  .badge {
    position: absolute;
    top: 6px;
    right: 6px;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.6);
    color: var(--muted);
  }

  .label {
    display: block;
    padding: 5px 8px;
    font-size: 12px;
  }
</style>
