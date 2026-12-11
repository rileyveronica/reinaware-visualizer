<script lang="ts">
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import {
    addLayer,
    makeLayer,
    moveLayer,
    project,
    removeLayer,
    type Layer
  } from '../lib/project.svelte'
  import { forgetLayerMedia, importFiles, mediaElements, removeAudio } from '../lib/media'

  let songInput: HTMLInputElement

  const KIND_LABEL: Record<Layer['kind'], string> = {
    video: 'Video',
    image: 'Image',
    pulse: 'Beat pulse',
    dark: 'Dark screen',
    text: 'Text'
  }

  function thumbStyle(layer: Layer): string {
    const el = mediaElements.get(layer.id)
    if (layer.kind === 'image' && el) return `background:url(${el.src}) center/cover`
    if (layer.kind === 'video') return 'background:linear-gradient(135deg,#3ff0ff55,#9b5cff88)'
    if (layer.kind === 'pulse')
      return `background:radial-gradient(circle,transparent 38%,${layer.props.color} 44%,transparent 62%)`
    if (layer.kind === 'dark') return `background:${layer.props.color};opacity:.8`
    return 'background:#222'
  }

  function remove(layer: Layer): void {
    forgetLayerMedia(layer)
    removeLayer(layer.id)
  }
</script>

<h4 class="section-title">
  Layers
  <button class="add" onclick={() => addLayer(makeLayer('pulse', 'Pulse ring'))}>
    <Icon path={ICONS.plus} size={12} /> Add layer
  </button>
</h4>

{#each project.layers as layer, i (layer.id)}
  <div
    class="layer"
    class:sel={project.selectedId === layer.id}
    class:hidden={!layer.visible}
    role="button"
    tabindex="0"
    onclick={() => (project.selectedId = layer.id)}
    onkeydown={(e) => e.key === 'Enter' && (project.selectedId = layer.id)}
  >
    <div class="thumb" style={thumbStyle(layer)}>
      {#if layer.kind === 'text'}Aa{:else if layer.kind === 'video'}▶{/if}
    </div>
    <div class="info">
      <input
        class="name"
        bind:value={layer.name}
        spellcheck="false"
        onclick={(e) => e.stopPropagation()}
      />
      <span class="kind">{KIND_LABEL[layer.kind]}</span>
    </div>
    <div class="actions">
      <button
        title="Move up"
        disabled={i === 0}
        onclick={(e) => (e.stopPropagation(), moveLayer(layer.id, -1))}
      >
        <Icon path={ICONS.up} size={14} />
      </button>
      <button
        title="Move down"
        disabled={i === project.layers.length - 1}
        onclick={(e) => (e.stopPropagation(), moveLayer(layer.id, 1))}
      >
        <Icon path={ICONS.down} size={14} />
      </button>
      <button title="Delete layer" onclick={(e) => (e.stopPropagation(), remove(layer))}>
        <Icon path={ICONS.trash} size={14} />
      </button>
    </div>
    <button
      class="eye"
      title={layer.visible ? 'Hide layer' : 'Show layer'}
      onclick={(e) => (e.stopPropagation(), (layer.visible = !layer.visible))}
    >
      <Icon path={layer.visible ? ICONS.eye : ICONS.eyeOff} size={15} />
    </button>
  </div>
{/each}

{#if project.audio}
  <div class="layer audio">
    <div class="thumb" style="background:linear-gradient(90deg,var(--cyan),var(--purple))">♪</div>
    <div class="info">
      <span class="name static">{project.audio.name}</span>
      <span class="kind">Song</span>
    </div>
    <button class="song-btn" title="Choose a different song" onclick={() => songInput.click()}>
      Replace
    </button>
    <button class="song-btn icon" title="Remove song" onclick={removeAudio}>
      <Icon path={ICONS.trash} size={14} />
    </button>
  </div>
{:else}
  <button class="add-song" onclick={() => songInput.click()}>♪ Add a song…</button>
{/if}
<input
  bind:this={songInput}
  type="file"
  accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
  hidden
  onchange={(e) => {
    const files = e.currentTarget.files
    if (files) void importFiles(files)
    e.currentTarget.value = ''
  }}
/>

<style>
  .add {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: none;
    border: 0;
    color: var(--cyan);
    letter-spacing: 0;
    text-transform: none;
    font-size: 12px;
  }

  .layer {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border-radius: var(--radius);
    border: 1px solid transparent;
    margin-bottom: 3px;
    cursor: pointer;
  }

  .layer:hover {
    background: var(--panel-2);
  }

  .layer.sel {
    background: rgba(255, 47, 166, 0.12);
    border-color: rgba(255, 47, 166, 0.6);
  }

  .layer.hidden .thumb,
  .layer.hidden .info {
    opacity: 0.4;
  }

  .layer.audio {
    cursor: default;
    border-top: 1px dashed var(--line);
    border-radius: 0;
    margin-top: 6px;
    padding-top: 10px;
  }

  .thumb {
    width: 34px;
    height: 22px;
    border-radius: 4px;
    flex: none;
    display: grid;
    place-items: center;
    font-size: 10px;
    color: #fff;
    border: 1px solid rgba(255, 255, 255, 0.12);
  }

  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .name {
    background: none;
    border: 0;
    padding: 0;
    font-weight: 600;
    outline: none;
    width: 100%;
    text-overflow: ellipsis;
    user-select: text;
  }

  .name.static {
    overflow: hidden;
    white-space: nowrap;
  }

  .kind {
    font-size: 11px;
    color: var(--muted);
  }

  .actions {
    display: none;
    gap: 2px;
  }

  .layer:hover .actions {
    display: flex;
  }

  .actions button,
  .eye {
    background: none;
    border: 0;
    padding: 4px;
    border-radius: 4px;
    color: var(--muted);
    display: grid;
    place-items: center;
  }

  .actions button:hover:not(:disabled),
  .eye:hover {
    color: var(--text);
    background: var(--panel-3);
  }

  .song-btn {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 12px;
    color: var(--text);
  }

  .song-btn.icon {
    padding: 3px 5px;
    color: var(--muted);
    display: grid;
    place-items: center;
  }

  .song-btn:hover {
    border-color: var(--purple);
    color: var(--text);
  }

  .add-song {
    width: 100%;
    margin-top: 8px;
    padding: 8px;
    border: 1px dashed var(--line);
    border-radius: var(--radius);
    background: none;
    color: var(--cyan);
  }

  .add-song:hover {
    border-color: var(--cyan);
  }

  .actions button:disabled {
    opacity: 0.3;
  }
</style>
