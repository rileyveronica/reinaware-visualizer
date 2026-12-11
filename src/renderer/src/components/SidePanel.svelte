<script lang="ts">
  import Properties from './Properties.svelte'
  import Effects from './Effects.svelte'
  import Assets from './Assets.svelte'
  import Layers from './Layers.svelte'

  const tabs = ['Properties', 'Effects', 'Assets'] as const
  let tab = $state<(typeof tabs)[number]>('Properties')
</script>

<aside>
  <div class="tabs" role="tablist">
    {#each tabs as t (t)}
      <button role="tab" aria-selected={tab === t} class:on={tab === t} onclick={() => (tab = t)}>
        {t}
      </button>
    {/each}
  </div>
  <div class="top">
    {#if tab === 'Properties'}
      <Properties />
    {:else if tab === 'Effects'}
      <Effects onadded={() => (tab = 'Properties')} />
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
    grid-template-rows: auto minmax(0, 1.25fr) minmax(0, 1fr);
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
  }

  .tabs button.on {
    color: var(--text);
    border-color: var(--pink);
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
