<script lang="ts">
  // The flipbook's pages along the bottom, left to right in the order they play.
  import { untrack } from 'svelte'
  import Icon from '../Icon.svelte'
  import PageThumb from './PageThumb.svelte'
  import { ICONS } from '../../lib/icons'
  import { FORMATS, project, selectedLayer, type Layer } from '../../lib/project.svelte'
  import { fitTimeline } from '../../lib/media'
  import { multi } from '../../lib/selection.svelte'
  import { flipLength, holdOf, pageAt, pages } from '../../lib/flipbook/timing'
  import {
    addEmptyPage,
    copyPages,
    currentPage,
    deletePages,
    faint,
    goToPage,
    importPictures,
    movePages,
    pageImport,
    pickedPages,
    setFaint,
    stepPage
  } from '../../lib/flipbook/pages.svelte'

  const all = $derived(pages())
  const showing = $derived(pageAt(project.time)?.id)
  const picked = $derived(all.filter((p) => multi.ids.includes(p.id)))
  const shape = $derived(FORMATS[project.format])

  // ---- Keeping the page on screen and the selected page the same ----
  let wasPlaying = false

  // Paused: show the selected page, also after the pages, speed or song start change.
  $effect(() => {
    const playing = project.playing
    const selected = selectedLayer()
    void [all.map((p) => [p.id, p.hold]), project.flip.fps, project.flip.play, project.clipStart]
    untrack(() => {
      const stopped = wasPlaying && !playing
      wasPlaying = playing
      if (playing) return
      const now = pageAt(project.time)
      // Just stopped, or nothing selected: take the page that's showing.
      if (!selected || (stopped && selected.page)) {
        if (now) project.selectedId = now.id
      } else if (selected.page && now?.id !== selected.id) goToPage(selected)
    })
  })

  // Paused and moved in time (Back to start): select the page that came up.
  $effect(() => {
    const now = pageAt(project.time)
    if (project.playing || !now) return
    untrack(() => {
      if (selectedLayer()?.page && now.id !== project.selectedId) project.selectedId = now.id
    })
  })

  // Room on the timeline for every page.
  $effect(() => {
    void flipLength()
    untrack(fitTimeline)
  })

  // Keep the page being worked on, or playing, in view.
  let row: HTMLElement
  $effect(() => {
    void all.length
    const id = showing
    if (!id) return
    row
      .querySelector(`[data-page="${id}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })

  function onKey(e: KeyboardEvent): void {
    const el = e.target as HTMLElement
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable) return
    if (e.metaKey || e.ctrlKey || e.altKey || pageImport.file) return
    if (e.key === 'ArrowLeft') stepPage(-1)
    else if (e.key === 'ArrowRight') stepPage(1)
    else return
    e.preventDefault()
  }

  // ---- Picking several pages ----
  function onPick(e: MouseEvent, page: Layer): void {
    const from = currentPage()?.id
    if (e.metaKey || e.ctrlKey) {
      const ids = picked.length ? picked.map((p) => p.id) : from ? [from] : []
      multi.ids = ids.includes(page.id) ? ids.filter((id) => id !== page.id) : [...ids, page.id]
    } else if (e.shiftKey && from) {
      const a = all.findIndex((p) => p.id === from)
      const b = all.findIndex((p) => p.id === page.id)
      multi.ids = all.slice(Math.min(a, b), Math.max(a, b) + 1).map((p) => p.id)
      return
    } else multi.ids = []
    goToPage(page)
  }

  // ---- Drag to reorder, or drop pictures in ----
  let dragging = $state<string[]>([])
  /** Where a drop would land: before this page number (counting from 0). */
  let gap = $state<number | null>(null)

  function onDragOver(e: DragEvent): void {
    const files = e.dataTransfer?.types.includes('Files')
    if (!dragging.length && !files) return
    e.preventDefault()
    e.stopPropagation()
    if (!dragging.length) return
    const tiles = [...row.querySelectorAll<HTMLElement>('[data-page]')]
    const before = tiles.findIndex((t) => {
      const r = t.getBoundingClientRect()
      return e.clientX < r.left + r.width / 2
    })
    gap = before < 0 ? tiles.length : before
  }

  function onDrop(e: DragEvent): void {
    const files = Array.from(e.dataTransfer?.files ?? [])
    if (files.length) {
      e.preventDefault()
      e.stopPropagation()
      void importPictures(files)
    } else if (dragging.length && gap !== null) {
      e.preventDefault()
      movePages(dragging, gap)
    }
    dragging = []
    gap = null
  }

  let pictures: HTMLInputElement
  let photo: HTMLInputElement
  const chosen = $derived(picked.length > 1 ? `${picked.length} pages` : 'page')
</script>

<svelte:window onkeydown={onKey} />

<footer>
  <div class="bar">
    <h4>Pages</h4>
    <button
      class="btn small"
      onclick={() => pictures.click()}
      title="Each picture gets its own page"
    >
      <Icon path={ICONS.import} size={13} /> Add pictures
    </button>
    <button
      class="btn small"
      onclick={() => photo.click()}
      title="One photo of many small drawings on paper: each drawing becomes a page"
    >
      <Icon path={ICONS.import} size={13} /> Add a page of drawings
    </button>
    <label
      class="faint"
      title="A faint copy of the page before, to line up your drawing. It's never in the video"
    >
      <input
        type="checkbox"
        checked={faint.on}
        onchange={(e) => setFaint(e.currentTarget.checked)}
      />
      Show the last page faintly
    </label>
    <span class="space"></span>
    <button class="btn small" onclick={copyPages}>Copy {chosen}</button>
    <button
      class="btn small trash"
      aria-label="Delete {chosen}"
      title="Delete {chosen} (Delete key)"
      onclick={() => deletePages(pickedPages())}
    >
      <Icon path={ICONS.trash} size={15} />
    </button>
  </div>

  <div class="row" role="list" bind:this={row} ondragover={onDragOver} ondrop={onDrop}>
    {#each all as page, i (page.id)}
      <div
        class="page"
        class:on={project.selectedId === page.id && !project.playing}
        class:showing={showing === page.id}
        class:picked={picked.length > 1 && picked.includes(page)}
        class:lifted={dragging.includes(page.id)}
        class:gap={gap === i}
        class:gap-after={gap === all.length && i === all.length - 1}
        role="listitem"
        data-page={page.id}
        draggable="true"
        ondragstart={(e) => {
          dragging =
            picked.length > 1 && picked.includes(page) ? picked.map((p) => p.id) : [page.id]
          e.dataTransfer?.setData('application/x-page', page.id)
        }}
        ondragend={() => {
          dragging = []
          gap = null
        }}
      >
        <button class="tile" aria-label="Page {i + 1}" onclick={(e) => onPick(e, page)}>
          <PageThumb {page} />
          {#if holdOf(page) > 1}<span class="hold">stays ×{holdOf(page)}</span>{/if}
        </button>
        <span class="num">{i + 1}</span>
      </div>
    {/each}
    <div class="page">
      <button
        class="add"
        style="aspect-ratio:{shape.width}/{shape.height}"
        title="Add an empty page after this one"
        aria-label="Add an empty page"
        onclick={addEmptyPage}
      >
        <Icon path={ICONS.plus} size={22} />
      </button>
      <span class="num">New page</span>
    </div>
  </div>

  <input
    bind:this={pictures}
    type="file"
    accept="image/*,.heic,.heif"
    multiple
    hidden
    onchange={(e) => {
      const files = Array.from(e.currentTarget.files ?? [])
      e.currentTarget.value = ''
      void importPictures(files)
    }}
  />
  <input
    bind:this={photo}
    class="photo"
    type="file"
    accept="image/*,.heic,.heif"
    hidden
    onchange={(e) => {
      pageImport.file = e.currentTarget.files?.[0] ?? null
      e.currentTarget.value = ''
    }}
  />
</footer>

<style>
  footer {
    grid-area: timeline;
    background: var(--panel);
    border-top: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }

  h4 {
    margin: 0 6px 0 0;
    color: var(--pink);
    font-size: 13px;
  }

  .btn.small {
    padding: 3px 10px;
    font-size: 12px;
  }

  .btn.trash {
    padding: 4px 7px;
  }

  .btn.trash:hover {
    color: #ff7b7b;
    border-color: #ff7b7b;
  }

  .faint {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 6px;
    font-size: 12px;
    color: var(--muted);
    cursor: pointer;
  }

  .faint input {
    accent-color: var(--pink);
  }

  .space {
    flex: 1;
  }

  .row {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 14px 4px;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .page {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    position: relative;
  }

  .page.lifted {
    opacity: 0.4;
  }

  /* Where a dragged page would land. */
  .page.gap::before,
  .page.gap-after::after {
    content: '';
    position: absolute;
    top: 0;
    left: -7px;
    width: 3px;
    height: 78px;
    border-radius: 2px;
    background: var(--cyan);
  }

  .page.gap-after::after {
    left: auto;
    right: -7px;
  }

  .tile,
  .add {
    height: 78px;
    padding: 0;
    border: 2px solid var(--line);
    border-radius: 7px;
    background: var(--panel-2);
    position: relative;
  }

  .tile:hover {
    border-color: var(--purple);
  }

  .picked .tile {
    border-color: var(--cyan);
  }

  .showing .tile {
    border-color: var(--text);
  }

  .on .tile {
    border-color: var(--pink);
    box-shadow: 0 0 10px rgba(255, 47, 166, 0.45);
  }

  .add {
    display: grid;
    place-items: center;
    border-style: dashed;
    color: var(--cyan);
    background: none;
  }

  .add:hover {
    border-color: var(--cyan);
  }

  .hold {
    position: absolute;
    right: 3px;
    bottom: 3px;
    padding: 0 5px;
    border-radius: 999px;
    font-size: 10px;
    background: rgba(10, 8, 20, 0.8);
    color: var(--cyan);
  }

  .num {
    font-size: 11px;
    color: var(--muted);
  }

  .on .num {
    color: var(--text);
    font-weight: 600;
  }
</style>
