<script lang="ts">
  import { keys } from '../lib/keys'
  import Icon from './Icon.svelte'
  import ExportDialog from './ExportDialog.svelte'
  import { ICONS } from '../lib/icons'
  import {
    FORMATS,
    FRAME_RATES,
    makesPictures,
    PROJECT_TYPES,
    project,
    projectKind,
    RESOLUTIONS,
    type Format,
    type Resolution
  } from '../lib/project.svelte'
  import { QUALITY_LABEL, sizeFor } from '../lib/exporter.svelte'
  import { doc, makeReel, newProject, openProject, save } from '../lib/projectfile.svelte'
  import { history, redo, undo } from '../lib/history.svelte'

  let exporting = $state(false)
  let exportStart = $state<'picture' | 'video'>('video')

  function openExport(start: 'picture' | 'video'): void {
    exportStart = start
    exporting = true
  }
  /** Where the Make reel hover tip shows (instant; the built-in tooltip is slow). */
  let reelTip = $state<{ x: number; y: number } | null>(null)
  let fullscreen = $state(false)
  window.api.onFullscreenChanged((value) => (fullscreen = value))

  // Widest to tallest.
  const formats: Format[] = ['16:9', '4:3', '5:4', '1:1', '4:5', '3:4', '9:16']
  const pixels = $derived(sizeFor(project.format, project.resolution))

  const RES_TIP: Record<Resolution, string> = {
    '480p': 'Lo-fi and chunky, smallest files',
    '720p': 'Lighter to run',
    '1080p': 'Sharpest. Export times are longer on older machines'
  }

  // The window never gets narrower than the top bar needs, so the pink Export button always
  // shows. Measured from the bar itself, so it stays right when its buttons change (they
  // differ by project type).
  let bar: HTMLElement
  $effect(() => {
    void [project.type, project.format, project.resolution, doc.dirty, fullscreen]
    void document.fonts.ready.then(() => {
      if (!bar) return
      const was = bar.style.width
      bar.style.width = 'max-content'
      const needed = bar.offsetWidth
      bar.style.width = was
      void window.api.setMinWidth(needed + 8)
    })
  })
</script>

<header bind:this={bar}>
  <div class="logo" title="ReinaWare Visualizer">
    <span class="word1">ReinaWare</span> <span class="word2">Visualizer</span>
  </div>
  {#if doc.dirty}<span class="dot" title="Unsaved changes">●</span>{/if}

  <!-- Equal space either side: the size and format buttons sit in the middle, between the
       logo and the buttons on the right. -->
  <div class="spacer lead"></div>

  <!-- The middle gives way first: if the window is ever too narrow, these get cut off,
       never the buttons on the right (Export always shows). -->
  <div class="middle">
    <span class="meta" title="Video size in pixels, at the project's resolution">
      {pixels.width}×{pixels.height}
    </span>
    <span class="kind" title={PROJECT_TYPES[project.type].description}>
      {projectKind()}
    </span>

    <!-- The picture's shape, in a small menu (seven buttons would crowd the bar). -->
    <select
      class="quality"
      aria-label="Video shape"
      title="Shape: {FORMATS[project.format].label}"
      bind:value={project.format}
    >
      {#each formats as f (f)}
        <option value={f}>{FORMATS[f].label}</option>
      {/each}
    </select>

    <!-- Resolution and frame rate in one small menu. * = takes longer to export. -->
    <select
      class="quality"
      aria-label="Resolution and frames per second"
      title="{QUALITY_LABEL[project.resolution]}: {RES_TIP[project.resolution]}. {project.fps === 24
        ? '24 frames per second: a film look'
        : '30 frames per second: smooth'}"
      value="{project.resolution}|{project.fps}"
      onchange={(e) => {
        const [r, n] = e.currentTarget.value.split('|')
        project.resolution = r as Resolution
        project.fps = Number(n)
      }}
    >
      {#each RESOLUTIONS as r (r)}
        {#each FRAME_RATES as n (n)}
          <option value="{r}|{n}">
            {QUALITY_LABEL[r]}{r === '1080p' ? '*' : ''} · {n} fps
          </option>
        {/each}
      {/each}
    </select>

    <!-- Not in a reel already, and not in a Flipbook (pick Portrait 9:16 in the shape menu). -->
    {#if project.type !== 'reel' && !project.flipbook}
      <button
        class="btn"
        aria-label="Make reel: convert this project into a reel"
        onmouseenter={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          reelTip = { x: r.left + r.width / 2, y: r.bottom + 8 }
        }}
        onmouseleave={() => (reelTip = null)}
        onclick={() => {
          reelTip = null
          void makeReel()
        }}
      >
        Make reel
      </button>
    {/if}
  </div>

  <div class="spacer"></div>

  <!-- New, Open and Save As live in the File menu (⌘N, ⌘O, ⇧⌘S), to keep the bar short. -->
  <button class="btn" title={keys('Start a new project (⌘N)')} onclick={newProject}>New</button>
  <button class="btn" title={keys('Open a project (⌘O)')} onclick={() => void openProject()}>
    Open
  </button>
  <button class="btn" title={keys('Save the project (⌘S)')} onclick={() => void save()}>
    Save
  </button>
  <button
    class="btn icon"
    disabled={!history.canUndo}
    title={keys('Undo (⌘Z)')}
    aria-label="Undo"
    onclick={undo}
  >
    <Icon path={ICONS.undo} />
  </button>
  <button
    class="btn icon"
    disabled={!history.canRedo}
    title={keys('Redo (⇧⌘Z)')}
    aria-label="Redo"
    onclick={redo}
  >
    <Icon path={ICONS.redo} />
  </button>
  <!-- One Export button: its window chooses a picture (PNG) or a video (MP4). Covers and
       posters start on the picture, everything else on the video. -->
  <button
    class="btn primary"
    title="Export a picture (PNG) of the frame at the playhead, or a video (MP4)"
    onclick={() => openExport(makesPictures(project.type) ? 'picture' : 'video')}
  >
    Export
  </button>
</header>

<ExportDialog bind:open={exporting} start={exportStart} />

<!-- Outside the bar, so its clipped middle can't cut the tip off. -->
{#if reelTip}
  <div class="hover-tip" style="left:{reelTip.x}px;top:{reelTip.y}px">
    Convert this project into a reel
  </div>
{/if}

<style>
  .hover-tip {
    position: fixed;
    transform: translateX(-50%);
    padding: 6px 10px;
    background: var(--panel-3);
    border: 1px solid var(--cyan);
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    color: var(--text);
    font-size: 12px;
    white-space: nowrap;
    pointer-events: none;
    z-index: 60;
  }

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

  /* The size and format controls. They shrink (and clip) before anything on the right. */
  .middle {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    overflow: hidden;
  }

  /* Everything right of the middle keeps its full size, so Export never gets cut off. */
  header > :global(.btn) {
    flex-shrink: 0;
  }

  .quality {
    flex-shrink: 0;
    background: var(--panel-2);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 5px 8px;
  }

  .spacer {
    flex: 1;
  }

  /* Keeps the size and format buttons clear of the logo even when the bar is full. */
  .spacer.lead {
    min-width: 48px;
  }
</style>
