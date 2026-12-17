<script lang="ts">
  import Icon from './Icon.svelte'
  import ExportDialog from './ExportDialog.svelte'
  import { ICONS } from '../lib/icons'
  import {
    FORMATS,
    makesPictures,
    PROJECT_TYPES,
    project,
    type Format
  } from '../lib/project.svelte'
  import { importFiles } from '../lib/media'
  import { doc, makeReel, newProject, openProject, save, saveAs } from '../lib/projectfile.svelte'
  import { history, redo, undo } from '../lib/history.svelte'

  let fileInput: HTMLInputElement
  let exporting = $state(false)
  let exportStart = $state<'picture' | 'video'>('video')

  function openExport(start: 'picture' | 'video'): void {
    exportStart = start
    exporting = true
  }
  let fullscreen = $state(false)
  window.api.onFullscreenChanged((value) => (fullscreen = value))

  const formats = Object.keys(FORMATS) as Format[]
</script>

<header>
  <div class="logo" title="ReinaWare Visualizer">
    <span class="word1">ReinaWare</span> <span class="word2">Visualizer</span>
  </div>
  <input class="name" bind:value={project.name} aria-label="Project name" spellcheck="false" />
  {#if doc.dirty}<span class="dot" title="Unsaved changes">●</span>{/if}
  <span class="meta">
    {FORMATS[project.format].width}×{FORMATS[project.format].height}
  </span>
  <span class="kind" title={PROJECT_TYPES[project.type].description}>
    {PROJECT_TYPES[project.type].short}
  </span>

  <div class="formats" role="group" aria-label="Video format">
    {#each formats as f (f)}
      <button
        class:on={project.format === f}
        title={FORMATS[f].label}
        onclick={() => (project.format = f)}
      >
        {f}
      </button>
    {/each}
  </div>

  <div class="spacer"></div>

  <button class="btn" title="Start a new project (⌘N)" onclick={newProject}>New</button>
  <button class="btn" title="Open a project (⌘O)" onclick={() => void openProject()}>Open</button>
  <button class="btn" title="Save the project (⌘S)" onclick={() => void save()}>Save</button>
  <button
    class="btn"
    title="Save a copy under a new name or folder (⇧⌘S)"
    onclick={() => void saveAs()}
  >
    Save As
  </button>
  <button class="btn" onclick={() => fileInput.click()}>
    <Icon path={ICONS.import} /> Import
  </button>
  <input
    bind:this={fileInput}
    type="file"
    multiple
    accept="video/*,audio/*,image/*,.heic,.heif"
    hidden
    onchange={(e) => {
      const files = e.currentTarget.files
      if (files) {
        void importFiles(files)
        project.panel = 'Assets'
      }
      e.currentTarget.value = ''
    }}
  />
  <button class="btn" disabled={!history.canUndo} title="Undo (⌘Z)" onclick={undo}>Undo</button>
  <button class="btn" disabled={!history.canRedo} title="Redo (⇧⌘Z)" onclick={redo}>Redo</button>
  <button
    class="btn icon"
    title={fullscreen ? 'Exit full screen' : 'Full screen'}
    onclick={() => window.api.toggleFullscreen()}
  >
    <Icon path={ICONS.fullscreen} />
  </button>
  {#if project.type !== 'reel'}
    <button
      class="btn"
      title="Make a TikTok / Reel (9:16) copy of this project, with the same layers and song, laid out for the tall frame. The original project is not changed."
      onclick={() => void makeReel()}
    >
      Make reel
    </button>
  {/if}
  {#if makesPictures(project.type)}
    <button class="btn" title="Export an MP4 video" onclick={() => openExport('video')}>
      Export video
    </button>
    <button
      class="btn primary"
      title={project.type === 'poster'
        ? 'Save the picture at the playhead as a PNG: a poster or show flyer'
        : 'Save the picture at the playhead as a PNG: a song cover or a show flyer'}
      onclick={() => openExport('picture')}
    >
      Export picture
    </button>
  {:else}
    <button class="btn primary" title="Export an MP4 video" onclick={() => openExport('video')}>
      Export video
    </button>
  {/if}
</header>

<ExportDialog bind:open={exporting} start={exportStart} />

<style>
  .dot {
    color: var(--pink);
    font-size: 10px;
    margin-left: -6px;
  }

  header {
    grid-area: top;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 14px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }

  /* The wordmark: Pacifico, the brand font (see docs/STYLE_GUIDE.md). */
  .logo {
    font-family: 'Pacifico', cursive;
    font-size: 21px;
    line-height: 1;
    /* Pacifico's tails hang low: nudge it up so it sits in the middle of the bar. */
    padding: 0 4px 5px;
    white-space: nowrap;
    color: var(--pink);
  }

  /* Pink ReinaWare, cyan Visualizer, each glowing in its own color. */
  .logo .word1 {
    color: var(--pink);
    text-shadow: 0 0 8px var(--pink);
  }

  .logo .word2 {
    color: var(--cyan);
    text-shadow: 0 0 8px var(--cyan);
  }

  .name {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 4px 8px;
    font-weight: 600;
    width: 220px;
    min-width: 90px;
    flex-shrink: 1;
    user-select: text;
  }

  .name:hover,
  .name:focus {
    border-color: var(--line);
    outline: none;
    background: var(--panel-2);
  }

  .meta {
    color: var(--muted);
  }

  .kind {
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(255, 47, 166, 0.16);
    color: var(--pink);
    white-space: nowrap;
  }

  .formats {
    display: flex;
    /* Never squeezed: when the bar is short of room, the project name gives way instead. */
    flex-shrink: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }

  .formats button {
    white-space: nowrap;
    background: var(--panel-2);
    border: 0;
    padding: 5px 10px;
    color: var(--muted);
  }

  .formats button.on {
    background: rgba(63, 240, 255, 0.15);
    color: var(--cyan);
  }

  .spacer {
    flex: 1;
  }
</style>
