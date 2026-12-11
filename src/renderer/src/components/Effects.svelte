<script lang="ts">
  import { onDestroy } from 'svelte'
  import { addLayer, project } from '../lib/project.svelte'
  import { TEMPLATES, type Template } from '../lib/templates'
  import { drawLayer } from '../lib/render'
  import { clearPreview, preview, showPreview } from '../lib/preview.svelte'

  const groups = [
    'Layers',
    'Hearts',
    'Tunnels',
    'Sacred geometry',
    'Math shapes',
    'Effects',
    'Overlays'
  ] as const

  // Blank and opacity layers look empty when rendered, so they keep their drawn art.
  const usesArt = (t: Template): boolean =>
    !t.make || t.id === 'blank' || t.id === 'opacity' || t.id === 'lyrics'

  function add(t: Template): void {
    if (!t.make) return
    // Reuse the previewed layer so its settings carry over exactly.
    const layer = preview.template?.id === t.id && preview.layer ? preview.layer : t.make()
    clearPreview()
    if (!addLayer(layer)) return
    // Ready to drag and resize it right away (empty layers keep the current tool).
    if (t.id !== 'blank' && t.id !== 'opacity') project.tool = 'move'
    project.panel = 'Properties'
  }

  function pick(t: Template): void {
    if (!t.make) return
    if (preview.template?.id === t.id) clearPreview()
    else showPreview(t)
  }

  /** Renders a still frame of the effect into a small canvas. */
  function thumb(canvas: HTMLCanvasElement, t: Template): void {
    const draw = (): void => {
      const layer = t.make?.()
      const ctx = canvas.getContext('2d')
      if (!layer || !ctx) return
      ctx.fillStyle = '#05040a'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.save()
      // Rendered a couple of seconds in, so moving effects have something on screen.
      drawLayer(ctx, layer, canvas.width, canvas.height, 2.2)
      ctx.restore()
    }
    draw()
    // Text needs its font; redraw once fonts are ready.
    void document.fonts.ready.then(draw)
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

{#each groups as group (group)}
  <h4 class="section-title">{group}</h4>
  <div class="grid">
    {#each TEMPLATES.filter((t) => t.group === group) as t (t.id)}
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
