<script lang="ts">
  import { addLayer, project } from '../lib/project.svelte'
  import { TEMPLATES, type Template } from '../lib/templates'

  const groups = ['Layers', 'Hearts', 'Math shapes', 'Effects', 'Overlays'] as const

  function add(t: Template): void {
    if (!t.make) return
    addLayer(t.make())
    project.panel = 'Properties'
  }
</script>

{#each groups as group (group)}
  <h4 class="section-title">{group}</h4>
  <div class="grid">
    {#each TEMPLATES.filter((t) => t.group === group) as t (t.id)}
      <button
        class="fx"
        class:soon={!t.make}
        disabled={!t.make}
        onclick={() => add(t)}
        title={t.description}
      >
        <div class="art" style="background:{t.art}">
          {#if !t.make}<span class="badge">Soon</span>{/if}
        </div>
        <span class="label">{t.name}</span>
      </button>
    {/each}
  </div>
{/each}

<style>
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

  .fx.soon {
    opacity: 0.55;
    cursor: default;
  }

  .art {
    height: 58px;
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
