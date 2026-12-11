<script lang="ts">
  import Icon from './Icon.svelte'
  import { ICONS } from '../lib/icons'
  import { formatTime, project } from '../lib/project.svelte'
  import { importFiles } from '../lib/media'

  let input: HTMLInputElement
  const media = $derived(project.layers.filter((l) => l.kind === 'video' || l.kind === 'image'))
</script>

<h4 class="section-title">Project media</h4>

{#if project.audio}
  <div class="item">
    <span class="tag song">Song</span>{project.audio.name} · {formatTime(project.duration, false)}
  </div>
{/if}
{#each media as layer (layer.id)}
  <div class="item">
    <span class="tag">{layer.kind === 'video' ? 'Video' : 'Image'}</span>{layer.name}
  </div>
{/each}
{#if !project.audio && media.length === 0}
  <p class="empty">Nothing imported yet. Drag files onto the window, or:</p>
{/if}

<button class="btn" onclick={() => input.click()}><Icon path={ICONS.import} /> Import files</button>
<input
  bind:this={input}
  type="file"
  multiple
  accept="video/*,audio/*,image/*"
  hidden
  onchange={(e) => {
    const files = e.currentTarget.files
    if (files) void importFiles(files)
    e.currentTarget.value = ''
  }}
/>

<style>
  .item {
    padding: 7px 0;
    border-bottom: 1px solid var(--line);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    display: inline-block;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    margin-right: 8px;
    background: rgba(155, 92, 255, 0.25);
    color: #cdb8ff;
  }

  .tag.song {
    background: rgba(63, 240, 255, 0.18);
    color: var(--cyan);
  }

  .empty {
    color: var(--muted);
  }

  .btn {
    margin-top: 12px;
  }
</style>
