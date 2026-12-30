<script lang="ts">
  import Properties from './Properties.svelte'
  import Effects from './Effects.svelte'
  import Assets from './Assets.svelte'
  import Layers from './Layers.svelte'
  import FlipbookPanel from './flipbook/FlipbookPanel.svelte'
  import EveryPage from './flipbook/EveryPage.svelte'
  import { project } from '../lib/project.svelte'

  const tabs = ['Properties', 'Effects', 'Assets'] as const

  const MIN = 300
  const MAX = 620
  const DEFAULT = 330
  let resizing = $state(false)

  function setWidth(w: number): void {
    project.sideWidth = Math.round(Math.min(MAX, Math.max(MIN, w)))
    localStorage.setItem('sideWidth', String(project.sideWidth))
  }

  function onMove(e: PointerEvent): void {
    if (resizing) setWidth(window.innerWidth - e.clientX)
  }
</script>

<svelte:window onpointermove={onMove} onpointerup={() => (resizing = false)} />

<aside class:resizing class:flipbook={project.flipbook}>
  <div
    class="handle"
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize panel"
    title="Drag to resize · double-click to reset"
    onpointerdown={(e) => {
      e.preventDefault()
      resizing = true
    }}
    ondblclick={() => setWidth(DEFAULT)}
  ></div>
  <div class="tabs" role="tablist">
    {#each tabs as t (t)}
      <button
        role="tab"
        aria-selected={project.panel === t}
        class:on={project.panel === t}
        onclick={() => (project.panel = t)}
      >
        {t}
        {#if t === 'Assets' && project.assets.length}<span class="count">
            {project.assets.length}
          </span>{/if}
      </button>
    {/each}
  </div>
  <div class="top">
    {#if project.panel === 'Properties' && project.flipbook}
      <FlipbookPanel />
    {:else if project.panel === 'Properties'}
      <Properties />
    {:else if project.panel === 'Effects'}
      <Effects />
    {:else}
      <Assets />
    {/if}
  </div>
  <div class="bottom">
    {#if project.flipbook}<EveryPage />{:else}<Layers />{/if}
  </div>
</aside>

<style>
  aside {
    position: relative;
    grid-area: side;
    background: var(--panel);
    border-left: 1px solid var(--line);
    display: grid;
    grid-template-rows: auto minmax(0, 1.3fr) minmax(0, 1fr);
    min-height: 0;
  }

  /* A flipbook has few layers (its pages are in the strip): more room for Properties. */
  aside.flipbook {
    grid-template-rows: auto minmax(0, 2.4fr) minmax(0, 1fr);
  }

  .handle {
    position: absolute;
    left: -4px;
    top: 0;
    bottom: 0;
    width: 8px;
    cursor: col-resize;
    z-index: 5;
  }

  .handle::after {
    content: '';
    position: absolute;
    left: 3px;
    top: 0;
    bottom: 0;
    width: 2px;
    background: transparent;
    transition: background 0.15s;
  }

  .handle:hover::after,
  .resizing .handle::after {
    background: var(--pink);
    box-shadow: 0 0 8px var(--pink);
  }

  /* Stop text selection and keep the resize cursor while dragging. */
  :global(body:has(aside.resizing)) {
    cursor: col-resize;
  }

  .tabs {
    display: flex;
    gap: 4px;
    padding: 8px 14px 0;
    border-bottom: 1px solid var(--line);
  }

  .tabs button {
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
    padding: 6px 10px;
    color: var(--muted);
    margin-bottom: -1px;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .tabs button.on {
    color: var(--text);
    border-color: var(--pink);
  }

  .count {
    font-size: 10px;
    padding: 0 6px;
    border-radius: 999px;
    background: rgba(63, 240, 255, 0.18);
    color: var(--cyan);
  }

  .top,
  .bottom {
    overflow-y: auto;
    padding: 14px;
  }

  .bottom {
    border-top: 1px solid var(--line);
  }
</style>
