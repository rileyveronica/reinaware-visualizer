<script lang="ts">
  // Properties for a flipbook: this page, then the whole flipbook. Everything a page or a
  // background can also do (filters, glow, rotate…) is the normal Properties panel.
  import Properties from '../Properties.svelte'
  import {
    clipRange,
    formatSeconds,
    formatTime,
    project,
    selectedLayer
  } from '../../lib/project.svelte'
  import { SWATCHES } from '../../lib/controls'
  import { clearPaint, paints } from '../../lib/masks'
  import { holdOf, pages, passLength } from '../../lib/flipbook/timing'
  import {
    currentPage,
    everyPage,
    lineUp,
    makePage,
    setBehind
  } from '../../lib/flipbook/pages.svelte'

  const layer = $derived(selectedLayer())
  /** Something that shows on every page is selected. */
  const shared = $derived(layer && !layer.page ? layer : undefined)
  const page = $derived(currentPage())
  const number = $derived(pages().findIndex((p) => p.id === page?.id) + 1)
  const behind = $derived(!!shared && everyPage().behind.some((l) => l.id === shared.id))
  const painted = $derived(project.maskVersion >= 0 && !!page && paints.has(page.id))
  const length = $derived(clipRange().end - clipRange().start)
  const PAPERS = ['#000000', '#ffffff', '#f6ecd6', ...SWATCHES]
  const papers = PAPERS.filter((c, i) => PAPERS.indexOf(c) === i).slice(0, 9)

  const fill = (v: number, min: number, max: number): string =>
    `--fill:${((v - min) / (max - min)) * 100}%`
</script>

{#if shared}
  <button class="btn back" onclick={() => (project.selectedId = null)}>← Back to the page</button>
  <div class="prop">
    <span class="row">Shows on every page</span>
    <div class="seg">
      <button class:on={!behind} onclick={() => setBehind(shared, false)}>In front</button>
      <button class:on={behind} onclick={() => setBehind(shared, true)}>Behind</button>
    </div>
  </div>
  {#if shared.kind === 'media' && !shared.props.isVideo && !shared.props.frames}
    <button class="btn wide" onclick={() => makePage(shared)}>Make it a page of its own</button>
  {/if}
  <Properties />
{:else}
  {#if page}
    <h4 class="section-title">Page {number}</h4>
    <div class="prop">
      <label>
        <span class="row">
          Stays on screen
          <b>{formatSeconds(holdOf(page) / project.flip.fps)}</b>
        </span>
        <input
          type="range"
          min="1"
          max="16"
          step="1"
          value={holdOf(page)}
          style={fill(holdOf(page), 1, 16)}
          oninput={(e) => (page.hold = Number(e.currentTarget.value))}
        />
      </label>
    </div>
    {#if page.kind === 'media' && page.props.fit === 'free'}
      <div class="prop">
        <label>
          <span class="row">Size <b>{Math.round(Number(page.props.scale) * 100)}%</b></span>
          <input
            type="range"
            min="0.05"
            max="2"
            step="0.01"
            value={Number(page.props.scale)}
            style={fill(Number(page.props.scale), 0.05, 2)}
            oninput={(e) => (page.props.scale = Number(e.currentTarget.value))}
          />
        </label>
      </div>
      <div class="prop">
        <label>
          <span class="row">Tilt <b>{Math.round(Number(page.props.rotation) || 0)}°</b></span>
          <input
            type="range"
            min="-180"
            max="180"
            step="1"
            value={Number(page.props.rotation) || 0}
            style={fill(Number(page.props.rotation) || 0, -180, 180)}
            oninput={(e) => (page.props.rotation = Number(e.currentTarget.value))}
          />
        </label>
      </div>
    {/if}
    <div class="buttons">
      <button
        class="btn"
        disabled={number < 2}
        title="Move this drawing so its middle sits where the last page's does"
        onclick={() => lineUp(page)}
      >
        Line up with last page
      </button>
      {#if page.kind === 'blank' && painted}
        <button class="btn" onclick={() => clearPaint(page.id)}>Clear page</button>
      {/if}
    </div>
    {#if page.id === project.selectedId}
      <details>
        <summary>More for this page</summary>
        <Properties />
      </details>
    {/if}
  {/if}

  <h4 class="section-title whole">Whole flipbook</h4>
  <div class="prop">
    <span class="row">Speed <b>{project.flip.fps} pages a second</b></span>
    <div class="seg">
      {#each [4, 6, 8, 12] as n (n)}
        <button class:on={project.flip.fps === n} onclick={() => (project.flip.fps = n)}>
          {n}
        </button>
      {/each}
    </div>
  </div>
  <div class="prop">
    <span class="row">Plays</span>
    <div class="seg">
      <button class:on={project.flip.play === 'loop'} onclick={() => (project.flip.play = 'loop')}>
        First to last
      </button>
      <button
        class:on={project.flip.play === 'bounce'}
        onclick={() => (project.flip.play = 'bounce')}
      >
        Back and forth
      </button>
    </div>
  </div>
  <div class="prop">
    <label>
      <span class="row">Times it plays in the video <b>{project.flip.times}</b></span>
      <input
        type="range"
        min="1"
        max="20"
        step="1"
        bind:value={project.flip.times}
        style={fill(project.flip.times, 1, 20)}
      />
    </label>
    <p class="note">
      {formatSeconds(passLength())} each time · the video is {formatSeconds(length)} long
    </p>
  </div>
  {#if project.audio}
    <div class="prop">
      <label>
        <span class="row">Song starts at <b>{formatTime(project.clipStart, false)}</b></span>
        <input
          type="range"
          min="0"
          max={Math.max(1, project.duration - length)}
          step="0.1"
          bind:value={project.clipStart}
          style={fill(project.clipStart, 0, Math.max(1, project.duration - length))}
        />
      </label>
    </div>
  {/if}
  <div class="prop">
    <span class="row">Paper color</span>
    <div class="swatches">
      {#each papers as c (c)}
        <button
          class="sw"
          class:on={project.flip.paper === c}
          style="background:{c}"
          aria-label="Paper color {c}"
          onclick={() => (project.flip.paper = c)}
        ></button>
      {/each}
      <label class="sw custom" title="Pick any color">
        <input type="color" bind:value={project.flip.paper} />
      </label>
    </div>
  </div>
{/if}

<style>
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

  .note {
    margin: 8px 0 0;
    font-size: 12px;
    color: var(--muted);
  }

  .back,
  .wide {
    margin-bottom: 14px;
  }

  .wide {
    width: 100%;
    justify-content: center;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 14px;
  }

  .whole {
    margin-top: 6px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }

  details {
    margin-bottom: 14px;
  }

  summary {
    color: var(--cyan);
    cursor: pointer;
    margin-bottom: 10px;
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

  .swatches {
    display: flex;
    gap: 7px;
    flex-wrap: wrap;
  }

  .sw {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.25);
    padding: 0;
  }

  .sw.on {
    border-color: var(--pink);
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
</style>
