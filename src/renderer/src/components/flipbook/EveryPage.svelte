<script lang="ts">
  // What shows on every page of a flipbook: a background, text, effects and the song.
  import Icon from '../Icon.svelte'
  import { ICONS } from '../../lib/icons'
  import { KIND_LABEL, project, removeLayer, type Layer } from '../../lib/project.svelte'
  import { importFiles, removeAudio, useAsSong } from '../../lib/media'
  import { everyPage, moveShared } from '../../lib/flipbook/pages.svelte'

  const parts = $derived(everyPage())
  let song: HTMLInputElement

  async function pickSong(files: File[]): Promise<void> {
    const [asset] = await importFiles(files, { quiet: true, keepSong: true })
    if (asset?.kind === 'audio') await useAsSong(asset)
  }
</script>

{#snippet item(layer: Layer, first: boolean, last: boolean)}
  <div class="item" class:sel={project.selectedId === layer.id} class:off={!layer.visible}>
    <button
      class="pick"
      onclick={() => {
        project.selectedId = layer.id
        project.panel = 'Properties'
      }}
    >
      <b>{layer.name}</b>
      <span>{KIND_LABEL[layer.kind]}</span>
    </button>
    <div class="order">
      <button
        class="icon"
        title="Move up"
        aria-label="Move {layer.name} up"
        disabled={first}
        onclick={() => moveShared(layer, -1)}
      >
        <Icon path={ICONS.up} size={14} />
      </button>
      <button
        class="icon"
        title="Move down"
        aria-label="Move {layer.name} down"
        disabled={last}
        onclick={() => moveShared(layer, 1)}
      >
        <Icon path={ICONS.down} size={14} />
      </button>
    </div>
    <button
      class="icon"
      title={layer.visible ? 'Hide' : 'Show'}
      aria-label={layer.visible ? 'Hide' : 'Show'}
      onclick={() => (layer.visible = !layer.visible)}
    >
      <Icon path={layer.visible ? ICONS.eye : ICONS.eyeOff} size={15} />
    </button>
    <button class="icon" title="Delete" aria-label="Delete" onclick={() => removeLayer(layer.id)}>
      <Icon path={ICONS.trash} size={14} />
    </button>
  </div>
{/snippet}

<h4 class="section-title">On every page</h4>

{#if parts.front.length}
  <p class="where">In front of the drawings</p>
  {#each parts.front as layer, i (layer.id)}{@render item(layer, i === 0, false)}{/each}
{/if}
{#if parts.behind.length}
  <p class="where">Behind the drawings</p>
  {#each parts.behind as layer, i (layer.id)}{@render item(
      layer,
      false,
      i === parts.behind.length - 1
    )}{/each}
{/if}
{#if !parts.front.length && !parts.behind.length}
  <p class="hint">
    A background, text or effect shows on every page. Add a picture or video in Assets, or an effect
    in Effects.
  </p>
{/if}

{#if project.audio}
  <p class="where">Song</p>
  <div class="item">
    <button class="pick" onclick={() => song.click()} title="Choose a different song">
      <b>{project.audio.name}</b>
      <span>Click to change it</span>
    </button>
    <button class="icon" title="Remove song" aria-label="Remove song" onclick={removeAudio}>
      <Icon path={ICONS.trash} size={14} />
    </button>
  </div>
{:else}
  <button class="add" onclick={() => song.click()}>+ Add a song</button>
{/if}
<input
  bind:this={song}
  type="file"
  accept="audio/*,.aif,.aiff"
  hidden
  onchange={(e) => {
    const files = Array.from(e.currentTarget.files ?? [])
    e.currentTarget.value = ''
    void pickSong(files)
  }}
/>

<style>
  .where {
    margin: 8px 0 4px;
    font-size: 11px;
    color: var(--muted);
  }

  .hint {
    margin: 0 0 8px;
    font-size: 12px;
    line-height: 1.4;
    color: var(--muted);
  }

  .item {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: var(--radius);
  }

  .item:hover {
    background: var(--panel-2);
  }

  .item.sel {
    background: rgba(255, 47, 166, 0.12);
    border-color: rgba(255, 47, 166, 0.6);
  }

  .item.off .pick {
    opacity: 0.4;
  }

  .pick {
    flex: 1;
    min-width: 0;
    padding: 2px 0;
    border: 0;
    background: none;
    text-align: left;
    display: flex;
    flex-direction: column;
  }

  .pick b {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .pick span {
    font-size: 11px;
    color: var(--muted);
  }

  .icon {
    border: 0;
    background: none;
    padding: 4px;
    border-radius: 4px;
    color: var(--muted);
    display: grid;
    place-items: center;
  }

  .icon:hover {
    color: var(--text);
    background: var(--panel-3);
  }

  .icon:disabled {
    opacity: 0.25;
    background: none;
    color: var(--muted);
  }

  .order {
    display: flex;
  }

  .add {
    width: 100%;
    margin-top: 8px;
    padding: 8px;
    border: 1px dashed var(--line);
    border-radius: var(--radius);
    background: none;
    color: var(--cyan);
  }

  .add:hover {
    border-color: var(--cyan);
  }
</style>
