<script lang="ts">
  import Properties from './Properties.svelte'
  import Effects from './Effects.svelte'
  import Assets from './Assets.svelte'
  import Layers from './Layers.svelte'
  import { project } from '../lib/project.svelte'

  const tabs = ['Properties', 'Effects', 'Assets'] as const
</script>

<aside>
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
    {#if project.panel === 'Properties'}
      <Properties />
    {:else if project.panel === 'Effects'}
      <Effects />
    {:else}
      <Assets />
    {/if}
  </div>
  <div class="bottom">
    <Layers />
  </div>
</aside>

<style>
  aside {
    grid-area: side;
    background: var(--panel);
    border-left: 1px solid var(--line);
    display: grid;
    grid-template-rows: auto minmax(0, 1.3fr) minmax(0, 1fr);
    min-height: 0;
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
