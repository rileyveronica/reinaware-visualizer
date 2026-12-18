<script lang="ts">
  import Icon from './Icon.svelte'
  import ExportDialog from './ExportDialog.svelte'
  import { ICONS } from '../lib/icons'
  import {
    FORMATS,
    FRAME_RATES,
    makesPictures,
    PROJECT_TYPES,
    project,
    RESOLUTIONS,
    type Format,
    type Resolution
  } from '../lib/project.svelte'
  import { QUALITY_LABEL, sizeFor } from '../lib/exporter.svelte'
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
  const pixels = $derived(sizeFor(project.format, project.resolution))

  const RES_TIP: Record<Resolution, string> = {
    '480p': 'Lo-fi and chunky, smallest files',
    '720p': 'Lighter to run',
    '1080p': 'Sharper. Needs a strong computer',
    '4k': 'Sharpest, very large files. Needs a strong computer'
  }
</script>

<header>
  <div class="logo" title="ReinaWare Visualizer">
    <span class="word1">ReinaWare</span> <span class="word2">Visualizer</span>
  </div>
  {#if doc.dirty}<span class="dot" title="Unsaved changes">●</span>{/if}

  <!-- Equal space either side: the size and format buttons sit in the middle, between the
       logo and the buttons on the right. -->
  <div class="spacer lead"></div>

  <span class="meta" title="Video size in pixels, at the project's resolution">
    {pixels.width}×{pixels.height}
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

  <!-- These use their own tooltips (data-tip): the built-in ones don't show again after a
       click, and are unreliable in the app window. -->
  <div class="formats tips" role="group" aria-label="Resolution">
    {#each RESOLUTIONS as r (r)}
      <button
        class:on={project.resolution === r}
        data-tip={RES_TIP[r]}
        aria-label="{QUALITY_LABEL[r]}: {RES_TIP[r]}"
        onclick={() => (project.resolution = r)}
      >
        {QUALITY_LABEL[r]}{#if r === '1080p' || r === '4k'}<span class="star">*</span>{/if}
      </button>
    {/each}
  </div>

  <div class="formats tips" role="group" aria-label="Frames per second">
    {#each FRAME_RATES as n (n)}
      {@const tip = n === 24 ? '24 frames per second: a film look' : '30 frames per second: smooth'}
      <button
        class:on={project.fps === n}
        data-tip={tip}
        aria-label={tip}
        onclick={() => (project.fps = n)}
      >
        {n} fps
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
  <button
    class="btn icon"
    disabled={!history.canUndo}
    title="Undo (⌘Z)"
    aria-label="Undo"
    onclick={undo}
  >
    <Icon path={ICONS.undo} />
  </button>
  <button
    class="btn icon"
    disabled={!history.canRedo}
    title="Redo (⇧⌘Z)"
    aria-label="Redo"
    onclick={redo}
  >
    <Icon path={ICONS.redo} />
  </button>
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

  /* 1080p and 4K: a small mark that they need a strong computer. */
  .star {
    margin-left: 1px;
    color: var(--pink);
  }

  /* Groups with tooltips can't clip their contents, so the end buttons round themselves. */
  .formats.tips {
    overflow: visible;
  }
  .formats.tips button {
    position: relative;
  }
  .formats.tips button:first-child {
    border-radius: var(--radius) 0 0 var(--radius);
  }
  .formats.tips button:last-child {
    border-radius: 0 var(--radius) var(--radius) 0;
  }

  /* The tooltip: below the button, shown after a short hover, even right after a click. */
  .formats.tips button::after {
    content: attr(data-tip);
    position: absolute;
    top: calc(100% + 8px);
    left: 50%;
    transform: translateX(-50%);
    z-index: 50;
    width: max-content;
    max-width: 240px;
    padding: 6px 9px;
    border-radius: 6px;
    background: #111018;
    border: 1px solid var(--line);
    color: #f2f2f2;
    font-size: 12px;
    line-height: 1.35;
    white-space: normal;
    text-align: left;
    pointer-events: none;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.12s,
      visibility 0.12s;
  }
  .formats.tips button:hover::after,
  .formats.tips button:focus-visible::after {
    opacity: 1;
    visibility: visible;
    transition-delay: 0.35s;
  }

  .spacer {
    flex: 1;
  }

  /* Keeps the size and format buttons clear of the logo even when the bar is full. */
  .spacer.lead {
    min-width: 48px;
  }
</style>
