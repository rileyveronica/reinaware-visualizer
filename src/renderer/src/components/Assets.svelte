<script lang="ts">
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import { formatTime, project, selectedLayer, type Asset } from '../lib/project.svelte'
  import {
    addAssetLayer,
    addBackground,
    mediaUrl,
    type Background,
    importFiles,
    isLarge,
    removeAsset,
    useAsSong,
    useAssetInLayer,
    VIDEO_SLOTS,
    videoSlotsUsed
  } from '../lib/media'

  let input: HTMLInputElement
  let backgrounds = $state<Background[]>([])
  let adding = $state('')
  void window.api.listBackgrounds().then((list) => (backgrounds = list))

  async function useBackground(bg: Background): Promise<void> {
    if (adding) return
    adding = bg.path
    try {
      await addBackground(bg)
      project.panel = 'Properties'
    } finally {
      adding = ''
    }
  }
  const visual = $derived(project.assets.filter((a) => a.kind !== 'audio'))
  const slotsUsed = $derived(videoSlotsUsed())
  const hasVideo = $derived(project.assets.some((a) => a.kind === 'video'))
  const songs = $derived(project.assets.filter((a) => a.kind === 'audio'))
  const target = $derived.by(() => {
    const l = selectedLayer()
    return l && (l.kind === 'blank' || l.kind === 'media') ? l : undefined
  })

  function use(asset: Asset): void {
    if (target) useAssetInLayer(target, asset)
    else addAssetLayer(asset)
    project.panel = 'Properties'
  }
</script>

<h4 class="section-title">
  Assets
  <button class="link" onclick={() => input.click()}>
    <Icon path={ICONS.import} size={12} /> Import
  </button>
</h4>

{#if project.assets.length === 0}
  <div class="empty">
    <p><strong>Import images, videos and songs</strong> to use in your layers.</p>
    <p>Drag files onto the window, or:</p>
    <button class="btn primary" onclick={() => input.click()}>
      <Icon path={ICONS.import} /> Import files
    </button>
  </div>
{:else}
  <p class="tip">
    {#if target}
      Click to put it in <b>{target.name}</b>, or drag it onto the canvas.
    {:else}
      Click to add as a new layer, or drag it onto the canvas.
    {/if}
  </p>
  {#if hasVideo}
    <div class="slots" title="Each 1080p video uses 1 slot; 4K uses 2">
      <span>Video slots: <b>{slotsUsed} of {VIDEO_SLOTS}</b> used</span>
      <span class="bar">
        {#each Array.from({ length: VIDEO_SLOTS }, (_, i) => i) as i (i)}
          <i class:full={i < slotsUsed}></i>
        {/each}
      </span>
      <small>Tip: import videos in 1080p. You can use four 1080p videos, or two 4K.</small>
    </div>
  {/if}
  <div class="grid">
    {#each visual as asset (asset.id)}
      <div class="asset">
        <button
          class="thumb"
          draggable="true"
          title={asset.name}
          ondragstart={(e) => e.dataTransfer?.setData('application/x-asset', asset.id)}
          onclick={() => use(asset)}
        >
          <img src={asset.thumb} alt="" />
          <span class="tag">
            {asset.kind === 'video' ? `▶ ${formatTime(asset.duration, false)}` : 'Image'}
          </span>
          {#if asset.missing}
            <span class="tag big" title="This file was moved or deleted">Missing file</span>
          {:else if asset.kind === 'video' && isLarge(asset)}
            <span class="tag big" title="Larger than 1080p: uses 2 video slots">4K · 2 slots</span>
          {/if}
        </button>
        <div class="meta">
          <span class="name">{asset.name}</span>
          <button class="x" title="Remove from Assets" onclick={() => removeAsset(asset.id)}>
            <Icon path={ICONS.trash} size={12} />
          </button>
        </div>
      </div>
    {/each}
  </div>

  {#if songs.length}
    <h4 class="section-title songs-title">Songs</h4>
    {#each songs as song (song.id)}
      <div class="song" class:current={project.audio?.assetId === song.id}>
        <span class="note"><Icon path={ICONS.song} size={14} /></span>
        <span class="name">{song.name}</span>
        <span class="dur">{formatTime(song.duration, false)}</span>
        {#if project.audio?.assetId === song.id}
          <span class="badge">Song</span>
        {:else}
          <button class="use" onclick={() => useAsSong(song)}>Use</button>
        {/if}
        <button class="x" title="Remove from Assets" onclick={() => removeAsset(song.id)}>
          <Icon path={ICONS.trash} size={12} />
        </button>
      </div>
    {/each}
  {/if}
{/if}

{#if backgrounds.length}
  <h4 class="section-title songs-title">Backgrounds</h4>
  <p class="tip">Looping color mists. Click to add one as the bottom layer.</p>
  <div class="grid">
    {#each backgrounds as bg (bg.path)}
      <div class="asset">
        <button
          class="thumb"
          title="{bg.title}: click to add as the bottom layer"
          disabled={!!adding}
          onclick={() => void useBackground(bg)}
        >
          <img src={mediaUrl(bg.thumb)} alt="" />
          <span class="tag">{adding === bg.path ? 'Adding…' : '▶ Loop'}</span>
        </button>
        <div class="meta"><span class="name">{bg.title}</span></div>
      </div>
    {/each}
  </div>
{/if}

<input
  bind:this={input}
  type="file"
  multiple
  accept="video/*,audio/*,image/*,.heic,.heif"
  hidden
  onchange={(e) => {
    const files = e.currentTarget.files
    if (files) void importFiles(files)
    e.currentTarget.value = ''
  }}
/>

<style>
  .slots {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    margin: 0 0 10px;
    font-size: 12px;
  }

  .slots .bar {
    display: flex;
    gap: 3px;
  }

  .slots i {
    width: 18px;
    height: 6px;
    border-radius: 3px;
    background: var(--line);
  }

  .slots i.full {
    background: var(--cyan);
    box-shadow: 0 0 6px var(--cyan);
  }

  .slots small {
    width: 100%;
    color: var(--muted);
    font-size: 11px;
  }

  .tag.big {
    left: auto;
    right: 6px;
    color: #ffb84d;
  }

  .link {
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

  .empty {
    color: var(--muted);
  }

  .empty strong {
    color: var(--text);
  }

  .tip {
    color: var(--muted);
    margin: -4px 0 10px;
    font-size: 12px;
  }

  .tip b {
    color: var(--pink);
  }

  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .asset {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .asset:hover {
    border-color: var(--pink);
  }

  .thumb {
    position: relative;
    display: block;
    width: 100%;
    height: 78px;
    padding: 0;
    border: 0;
    background: repeating-conic-gradient(#2a2448 0 25%, #181430 0 50%) 0 0 / 12px 12px;
    cursor: pointer;
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    pointer-events: none;
  }

  .tag {
    position: absolute;
    left: 5px;
    bottom: 5px;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.65);
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 4px 4px 8px;
  }

  .name {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .x {
    background: none;
    border: 0;
    color: var(--muted);
    padding: 3px;
    border-radius: 4px;
    display: grid;
    place-items: center;
  }

  .x:hover {
    color: var(--text);
    background: var(--panel-3);
  }

  .songs-title {
    margin-top: 18px;
  }

  .song {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 4px;
    border-bottom: 1px solid var(--line);
  }

  .song.current .name {
    color: var(--cyan);
  }

  .note {
    color: var(--cyan);
  }

  .dur {
    color: var(--muted);
    font-size: 11px;
  }

  .badge {
    font-size: 10px;
    padding: 1px 7px;
    border-radius: 999px;
    background: rgba(63, 240, 255, 0.18);
    color: var(--cyan);
  }

  .use {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 2px 8px;
    font-size: 11px;
  }

  .use:hover {
    border-color: var(--cyan);
  }
</style>
