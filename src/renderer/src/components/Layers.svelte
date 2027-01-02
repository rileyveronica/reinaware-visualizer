<script lang="ts">
  import { keys } from '../lib/keys'
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import {
    KIND_LABEL,
    layerAsset,
    moveLayer,
    project,
    removeLayer,
    type Layer
  } from '../lib/project.svelte'
  import { importFiles, removeAudio, syncVideos, useAsSong } from '../lib/media'
  import { clearMulti, deletePicked, multi } from '../lib/selection.svelte'
  import { mergeLayers } from '../lib/merge'
  import { hasSound, isMuted } from '../lib/sound'
  import { makeFlipbook } from '../lib/flipbook'

  let songInput: HTMLInputElement

  /** Make flipbook takes a few seconds: the button shows a spinner meanwhile. */
  let sequencing = $state(false)
  async function flipbook(ids: string[]): Promise<void> {
    if (sequencing) return
    sequencing = true
    try {
      // Let the spinner show before the heavy drawing starts.
      await new Promise((r) => setTimeout(r, 60))
      await makeFlipbook(ids)
    } finally {
      sequencing = false
    }
  }
  function thumbStyle(layer: Layer): string {
    const asset = layerAsset(layer)
    if (asset?.thumb) return `background:url(${asset.thumb}) center/cover`
    switch (layer.kind) {
      case 'blank':
        return 'background:repeating-conic-gradient(#2a2448 0 25%, #181430 0 50%) 0 0 / 8px 8px'
      case 'pulse':
        return `background:radial-gradient(circle,transparent 38%,${layer.props.color} 44%,transparent 62%)`
      case 'dark':
        return `background:${layer.props.color};opacity:${0.4 + Number(layer.props.opacity) * 0.6}`
      case 'shape':
        return `background:radial-gradient(circle,${layer.props.fillColor} 0 40%,transparent 42%)`
      case 'overlay':
        return 'background:#1b1b1b'
      case 'hearts':
        return 'background:radial-gradient(circle at 50% 55%,#ff2fa6 0 30%,#2a0f22 32%)'
      case 'math':
        return 'background:conic-gradient(#ff2fa6,#9b5cff,#3ff0ff,#ff2fa6)'
      case 'circuit':
        return `background:linear-gradient(135deg,transparent 30%,${layer.props.color} 31% 36%,transparent 37%),#120f22`
      case 'ornament':
        return `background:linear-gradient(${layer.props.color},${layer.props.color}) 3px 3px / 70% 2px no-repeat,linear-gradient(${layer.props.color},${layer.props.color}) 3px 3px / 2px 70% no-repeat,radial-gradient(circle at 5px 5px,${layer.props.color2} 0 9px,${layer.props.color} 10px 11px,transparent 12px),#120f22`
      case 'crop':
        return `background:radial-gradient(circle,${layer.props.color} 0 18%,transparent 19% 38%,${layer.props.color} 39% 44%,#120f22 45%)`
      case 'flythrough':
        return `background:repeating-conic-gradient(${layer.props.color} 0 25%,${layer.props.color2} 0 50%) 50% 50% / 10px 10px`
      case 'landscape':
        return `background:linear-gradient(${layer.props.color2} 0 45%,${layer.props.fillColor} 46%),${layer.props.fillColor}`
      case 'clouds':
        return `background:linear-gradient(transparent 20%,${layer.props.color2} 24% 32%,transparent 36% 52%,${layer.props.color} 56% 64%,transparent 68%),#120f22`
      case 'sun':
        return `background:radial-gradient(circle,${layer.props.color},${layer.props.color2} 45%,#120f22 48%)`
      case 'wire':
        return `background:repeating-linear-gradient(45deg,${layer.props.color} 0 1px,#120f22 1px 6px)`
      case 'sea':
        return `background:radial-gradient(ellipse 45% 30% at 50% 40%,${layer.props.color} 0 60%,transparent 64%),#120f22`
      case 'pixel':
        return `background:repeating-conic-gradient(${layer.props.color} 0 25%,#120f22 0 50%) 0 0 / 8px 8px`
      case 'fx':
        return 'background:radial-gradient(circle,#fff 0 12%,#3ff0ff 20%,#120f22 60%)'
      case 'code':
        return `background:repeating-linear-gradient(${layer.props.color} 0 2px,transparent 2px 6px),#05030c`
      case 'snow':
        return 'background:repeating-linear-gradient(0deg,#ddd 0 1px,#333 1px 2px,#999 2px 3px,#111 3px 4px)'
      case 'lasers':
        return 'background:linear-gradient(60deg,transparent 47%,#ff2fa6 50%,transparent 53%),linear-gradient(120deg,transparent 47%,#3ff0ff 50%,transparent 53%),#000'
      case 'bars':
        return 'background:linear-gradient(90deg,#c0c0c0 0 14.3%,#c0c000 0 28.6%,#00c0c0 0 42.9%,#00c000 0 57.1%,#c000c0 0 71.4%,#c00000 0 85.7%,#0000c0 0)'
      case 'city':
        return `background:repeating-linear-gradient(90deg,transparent 0 3px,#120f22 3px 6px),repeating-linear-gradient(${layer.props.color3} 0 2px,#120f22 2px 5px)`
      case 'cyber':
        return `background:linear-gradient(transparent 55%,${layer.props.color2} 56%,transparent 58%),linear-gradient(90deg,transparent 30%,${layer.props.color} 31% 33%,transparent 34% 62%,${layer.props.color} 63% 65%,transparent 66%),#05030c`
      case 'retro':
        return `background:radial-gradient(ellipse 30% 22% at 50% 50%,#888 0 92%,transparent 95%),${layer.props.color}`
      case 'ringheart':
        return `background:radial-gradient(circle,${layer.props.heartColor} 0 35%,${layer.props.ringColor} 38% 46%,#120f22 48%)`
      case 'crown':
        return `background:linear-gradient(${layer.props.color} 0 60%,${layer.props.gemColor} 61% 70%,${layer.props.color} 71%)`
      case 'wings':
        return `background:radial-gradient(ellipse at 50% 60%,${layer.props.color},${layer.props.color2} 60%,#120f22 62%)`
      case 'antler':
        return `background:linear-gradient(160deg,${layer.props.color},${layer.props.color2})`
      case 'fractal':
        return `background:conic-gradient(${layer.props.color},${layer.props.color2},${layer.props.color})`
      case 'flower':
        return `background:radial-gradient(circle,${layer.props.centerColor} 0 18%,${layer.props.color} 20% 55%,#120f22 58%)`
      default:
        return 'background:#222'
    }
  }

  // ---- Drag to reorder ----
  let dragId = $state<string | null>(null)
  let overId = $state<string | null>(null)

  function onDrop(target: Layer): void {
    if (!dragId || dragId === target.id) return
    const from = project.layers.findIndex((l) => l.id === dragId)
    const to = project.layers.findIndex((l) => l.id === target.id)
    const [moved] = project.layers.splice(from, 1)
    project.layers.splice(to, 0, moved)
    dragId = overId = null
  }

  // ---- Selecting several layers (to merge, delete or make a Flipbook) ----
  let anchorId: string | null = null
  // Ignore ids of layers that were deleted since.
  const picked = $derived(multi.ids.filter((id) => project.layers.some((l) => l.id === id)))

  function onRowClick(e: MouseEvent, layer: Layer): void {
    if (e.metaKey || e.ctrlKey) {
      // Cmd/Ctrl-click adds or removes one layer, starting from the current selection.
      let ids = picked.length ? [...picked] : project.selectedId ? [project.selectedId] : []
      ids = ids.includes(layer.id) ? ids.filter((id) => id !== layer.id) : [...ids, layer.id]
      multi.ids = ids
      anchorId = layer.id
    } else if (e.shiftKey && (anchorId ?? project.selectedId)) {
      // Shift-click selects every layer between the last clicked one and this one.
      const from = project.layers.findIndex((l) => l.id === (anchorId ?? project.selectedId))
      const to = project.layers.findIndex((l) => l.id === layer.id)
      multi.ids = project.layers.slice(Math.min(from, to), Math.max(from, to) + 1).map((l) => l.id)
    } else {
      clearMulti()
      anchorId = layer.id
    }
    project.selectedId = layer.id
  }
</script>

<h4 class="section-title">
  Layers
  <span
    class="about"
    role="note"
    aria-label="Click an effect in the Effects tab to add a layer. Blank, text and lyrics layers are under Layers there."
  >
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" />
      <path d="M8 7.2v4.3" />
      <circle cx="8" cy="4.8" r="0.4" />
    </svg>
    <span class="bubble">
      Click an effect in the Effects tab to add a layer. Blank, text and lyrics layers are under
      Layers there.
    </span>
  </span>
</h4>

{#if picked.length >= 2}
  <div class="multi-bar">
    <span><b>{picked.length}</b> layers selected</span>
    <button class="btn small primary" onclick={() => void mergeLayers(picked)}>Merge</button>
    <button
      class="btn small two-lines"
      title="Show these layers one after another, like a flipbook (bottom layer first)"
      disabled={sequencing}
      onclick={() => void flipbook(picked)}
    >
      {#if sequencing}<span class="spinner" aria-hidden="true"></span> Sequencing…{:else}Make<br
        />Flipbook{/if}
    </button>
    <button class="btn small" onclick={clearMulti}>Cancel</button>
    <button
      class="btn small trash"
      title="Delete these {picked.length} layers"
      aria-label="Delete these {picked.length} layers"
      disabled={sequencing}
      onclick={deletePicked}
    >
      <Icon path={ICONS.trash} size={15} />
    </button>
  </div>
{:else if project.layers.length > 1}
  <p class="multi-tip">
    Tip: {keys('⌘-click')} or Shift-click layers to select several, then merge them or make a Flipbook.
  </p>
{/if}

{#each project.layers as layer, i (layer.id)}
  <div
    class="layer"
    class:sel={project.selectedId === layer.id}
    class:picked={picked.length >= 2 && picked.includes(layer.id)}
    class:hidden={!layer.visible}
    class:over={overId === layer.id && dragId !== layer.id}
    class:dragging={dragId === layer.id}
    role="button"
    tabindex="0"
    draggable="true"
    ondragstart={(e) => {
      dragId = layer.id
      e.dataTransfer?.setData('application/x-layer', layer.id)
    }}
    ondragover={(e) => {
      if (!dragId) return
      e.preventDefault()
      e.stopPropagation()
      overId = layer.id
    }}
    ondrop={(e) => {
      e.preventDefault()
      e.stopPropagation()
      onDrop(layer)
    }}
    ondragend={() => (dragId = overId = null)}
    onclick={(e) => onRowClick(e, layer)}
    onkeydown={(e) => e.key === 'Enter' && (project.selectedId = layer.id)}
  >
    <span class="grip" title="Drag to reorder"><Icon path={ICONS.grip} size={14} /></span>
    <div class="thumb" style={thumbStyle(layer)}>
      {#if layer.kind === 'text'}Aa{:else if layer.kind === 'captions'}CC{:else if layer.kind === 'narration'}<Icon
          path={ICONS.mic}
          size={14}
        />{:else if layer.kind === 'lyrics'}♫{:else if layer.kind === 'overlay'}REC{/if}
    </div>
    <div class="info">
      <input
        class="name"
        bind:value={layer.name}
        spellcheck="false"
        onclick={(e) => e.stopPropagation()}
      />
      <span class="kind">{layer.props.frames ? 'Flipbook' : KIND_LABEL[layer.kind]}</span>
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
      <button title="Delete layer" onclick={(e) => (e.stopPropagation(), removeLayer(layer.id))}>
        <Icon path={ICONS.trash} size={14} />
      </button>
    </div>
    {#if hasSound(layer)}
      <button
        class="eye"
        title={isMuted(layer) ? 'Muted. Click to hear it' : 'Mute'}
        onclick={(e) => (e.stopPropagation(), (layer.props.muted = isMuted(layer) ? 0 : 1))}
      >
        <Icon path={isMuted(layer) ? ICONS.soundOff : ICONS.sound} size={15} />
      </button>
    {/if}
    <button
      class="eye"
      title={layer.visible ? 'Hide layer' : 'Show layer'}
      onclick={(e) => (e.stopPropagation(), (layer.visible = !layer.visible))}
    >
      <Icon path={layer.visible ? ICONS.eye : ICONS.eyeOff} size={15} />
    </button>
  </div>
{/each}

{#if project.layers.length === 0}
  <p class="empty">No layers yet. Click an effect in the Effects tab to add one.</p>
{/if}

{#if project.audio}
  <div class="layer audio">
    <div class="thumb" style="background:linear-gradient(90deg,var(--cyan),var(--purple))">
      <Icon path={ICONS.song} size={18} />
    </div>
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
  <label class="song-volume" title="How loud the song is. Turn it down under someone talking">
    <span>Song volume</span>
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      bind:value={project.songVolume}
      oninput={() => syncVideos()}
      style="--fill:{project.songVolume * 100}%"
    />
    <b>{Math.round(project.songVolume * 100)}%</b>
  </label>
{:else}
  <button class="add-song" onclick={() => songInput.click()}>
    <Icon path={ICONS.song} size={14} /> Add a song…
  </button>
{/if}
<input
  bind:this={songInput}
  type="file"
  accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aif,.aiff"
  hidden
  onchange={async (e) => {
    const input = e.currentTarget
    const files = input.files
    if (files) {
      const [asset] = await importFiles(files)
      // Replace: make the new file the song even if one is already loaded.
      if (asset?.kind === 'audio' && project.audio?.assetId !== asset.id) await useAsSong(asset)
    }
    input.value = ''
  }}
/>

<style>
  .spinner {
    display: inline-block;
    width: 11px;
    height: 11px;
    margin-right: 5px;
    vertical-align: -1px;
    border: 2px solid rgba(255, 255, 255, 0.25);
    border-top-color: var(--pink);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* The square (i) beside the title: hover for how layers are added. */
  .about {
    display: inline-flex;
    /* Right beside the word (the title row spreads its items apart). */
    margin: 0 auto 0 6px;
    position: relative;
    color: var(--cyan);
  }

  /* Shows at once on hover (the built-in tooltip is slow and sometimes never shows). */
  .about .bubble {
    display: none;
    position: absolute;
    top: calc(100% + 6px);
    left: -8px;
    width: 220px;
    padding: 8px 10px;
    background: var(--panel-3);
    border: 1px solid var(--cyan);
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    color: var(--text);
    font-size: 12px;
    font-weight: 400;
    line-height: 1.4;
    letter-spacing: 0;
    text-transform: none;
    z-index: 40;
  }

  .about:hover .bubble {
    display: block;
  }

  .about svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
  }

  .layer {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px 6px 2px;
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

  .layer.picked {
    background: rgba(63, 240, 255, 0.1);
    border-color: rgba(63, 240, 255, 0.55);
  }

  .multi-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    margin-bottom: 6px;
    border: 1px solid rgba(63, 240, 255, 0.55);
    border-radius: var(--radius);
    background: rgba(63, 240, 255, 0.08);
    font-size: 12px;
  }

  /* The count has its own line, so all four buttons fit below it. */
  .multi-bar > span {
    flex: 1 0 100%;
  }

  .multi-tip {
    margin: 0 0 6px;
    font-size: 11px;
    color: var(--muted);
  }

  .btn.small {
    padding: 3px 10px;
    font-size: 12px;
  }

  .two-lines {
    line-height: 1.15;
    text-align: center;
  }

  .btn.trash {
    display: grid;
    place-items: center;
    margin-left: auto;
    padding: 5px 7px;
  }

  .btn.trash:hover:not(:disabled) {
    color: #ff7b7b;
    border-color: #ff7b7b;
  }

  .btn.primary {
    background: var(--pink);
    border-color: var(--pink);
    color: #fff;
  }

  .layer.over {
    box-shadow: inset 0 2px 0 var(--cyan);
  }

  .layer.dragging {
    opacity: 0.4;
  }

  .layer.hidden .thumb,
  .layer.hidden .info {
    opacity: 0.4;
  }

  .grip {
    color: var(--muted);
    cursor: grab;
    display: grid;
    place-items: center;
    opacity: 0.5;
  }

  .layer:hover .grip {
    opacity: 1;
  }

  .layer.audio {
    cursor: default;
    border-top: 1px dashed var(--line);
    border-radius: 0;
    margin-top: 6px;
    padding: 10px 8px 6px;
  }

  .thumb {
    width: 34px;
    height: 22px;
    border-radius: 4px;
    flex: none;
    display: grid;
    place-items: center;
    font-size: 9px;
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

  .empty {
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

  .actions button:disabled {
    opacity: 0.3;
  }

  .song-volume {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 8px 8px;
    font-size: 12px;
    color: var(--muted);
  }

  .song-volume input {
    flex: 1;
    min-width: 0;
  }

  .song-volume b {
    width: 36px;
    text-align: right;
    color: var(--text);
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
</style>
