<script lang="ts">
  import { CONTROLS, SWATCHES } from '../lib/controls'
  import { selectedLayer } from '../lib/project.svelte'

  const layer = $derived(selectedLayer())
  const controls = $derived(layer ? CONTROLS[layer.kind] : [])

  function fillPercent(value: number, min: number, max: number): string {
    return `${((value - min) / (max - min)) * 100}%`
  }

  function show(value: number, percent?: boolean, unit?: string): string {
    if (percent) return `${Math.round(value * 100)}%`
    return `${Math.round(value * 100) / 100}${unit ?? ''}`
  }
</script>

{#if !layer}
  <p class="empty">Select a layer to change its settings.</p>
{:else}
  <h4 class="section-title">{layer.name}</h4>
  {#each controls as c (c.key)}
    <div class="prop">
      {#if c.type === 'slider'}
        {@const v = Number(layer.props[c.key])}
        <label>
          <span class="row">{c.label} <b>{show(v, c.percent, c.unit)}</b></span>
          <input
            type="range"
            min={c.min}
            max={c.max}
            step={c.step}
            value={v}
            style="--fill:{fillPercent(v, c.min, c.max)}"
            oninput={(e) => (layer.props[c.key] = Number(e.currentTarget.value))}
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
        <span class="row">{c.label}</span>
        <div class="seg">
          {#each c.options as o (o.value)}
            <button
              class:on={layer.props[c.key] === o.value}
              onclick={() => (layer.props[c.key] = o.value)}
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
      {/if}
    </div>
  {/each}
{/if}

<style>
  .empty {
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
    padding: 6px 0;
    color: var(--muted);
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

  select:focus,
  .text:focus {
    border-color: var(--purple);
  }
</style>
