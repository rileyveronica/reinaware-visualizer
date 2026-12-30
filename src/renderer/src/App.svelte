<script lang="ts">
  import TopBar from './components/TopBar.svelte'
  import ToolStrip from './components/ToolStrip.svelte'
  import Stage from './components/Stage.svelte'
  import SidePanel from './components/SidePanel.svelte'
  import Timeline from './components/Timeline.svelte'
  import PageStrip from './components/flipbook/PageStrip.svelte'
  import ImportPage from './components/flipbook/ImportPage.svelte'
  import { deletePages, pageImport, pickedPages } from './lib/flipbook/pages.svelte'
  import NewProject from './components/NewProject.svelte'
  import {
    clipRange,
    clipsOf,
    deleteClip,
    joined,
    layerEnd,
    project,
    removeLayer,
    removeTransition,
    selectedLayer,
    splitLayer,
    toast,
    TOOLS
  } from './lib/project.svelte'
  import { clipPick, deletePicked, multi, transitionPick } from './lib/selection.svelte'
  import { captionRows, slideCaptions } from './lib/captions'
  import { importFiles, seek, togglePlay } from './lib/media'
  import { TOOL_INFO } from './lib/icons'
  import { preloadFonts } from './lib/fonts'
  import { onMount, untrack } from 'svelte'
  import {
    discardRecovery,
    doc,
    findRecovery,
    fingerprint,
    handleMenu,
    noteChange,
    picker,
    restoreRecovery,
    startTracking
  } from './lib/projectfile.svelte'
  import { historyKey, noteHistory } from './lib/history.svelte'
  import { copyLayers, cutLayers, isOurCopy, pasteLayers } from './lib/clipboard.svelte'

  void preloadFonts()

  // ---- Project file: unsaved changes, menu, recovery ----
  let recovery = $state<{ name: string; savedAt: string } | null>(null)

  onMount(() => {
    startTracking()
    window.api.onMenu((action) => void handleMenu(action))
    // Start by asking what to make, unless there's unsaved work to bring back first.
    void findRecovery().then((r) => {
      recovery = r
      if (!r) picker.open = true
    })
  })

  // Any change to the project re-runs this and updates the unsaved-changes state.
  $effect(() => {
    fingerprint()
    untrack(noteChange)
  })

  // Each settled change becomes one undo step.
  $effect(() => {
    historyKey()
    untrack(noteHistory)
  })

  $effect(() => {
    document.title = `${project.name}${doc.dirty ? ' •' : ''} · ReinaWare Visualizer`
  })

  function when(iso: string): string {
    return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
  }

  let dragging = $state(false)

  function isTyping(e: Event): boolean {
    const el = e.target as HTMLElement
    return (
      el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable
    )
  }

  /** A split layer whose whole deletion is waiting for a second Delete press. */
  let deleteArmed = ''

  function onKey(e: KeyboardEvent): void {
    if (isTyping(e) || e.metaKey || e.ctrlKey || pageImport.file) return
    if (e.code === 'Space') {
      e.preventDefault()
      togglePlay()
    } else if (e.key === 'Home') {
      seek(clipRange().start)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      // Shift-Delete is also the old "cut" shortcut: don't let it cut the layer too.
      e.preventDefault()
      // A flipbook: the picked pages, unless something that shows on every page is selected.
      if (project.flipbook && (!selectedLayer() || selectedLayer()?.page)) {
        deletePages(pickedPages())
        return
      }
      // Several layers picked in the Layers panel: all of them.
      if (multi.ids.filter((id) => project.layers.some((l) => l.id === id)).length >= 2) {
        deletePicked()
        return
      }
      const layer = selectedLayer()
      if (!layer) {
        // A block on the Transitions row: back to a plain cut.
        if (transitionPick.id) removeTransition(transitionPick.id)
        transitionPick.id = ''
        return
      }
      // A picked part of a split layer: delete just that part (Shift also closes the gap).
      const part = clipPick.layerId === layer.id ? clipPick.index : -1
      const split = clipsOf(layer).length > 1
      if (split && part >= 0) {
        const gone = clipsOf(layer)[part]
        const tail = Math.max(layerEnd(layer), ...joined(layer, 'after').map(layerEnd))
        const rows = e.shiftKey && layer.kind === 'media' ? captionRows() : []
        deleteClip(layer, part, e.shiftKey)
        slideCaptions(rows, gone.end, tail, gone.start - gone.end)
        clipPick.index = -1
      } else if (split && deleteArmed !== layer.id) {
        // A split layer with no part picked: make sure the whole layer is meant.
        deleteArmed = layer.id
        setTimeout(() => (deleteArmed = ''), 4000)
        toast(
          'Click a part on the timeline to delete just that part, or press Delete again to delete the whole layer'
        )
      } else {
        deleteArmed = ''
        removeLayer(layer.id)
      }
    } else if ((e.key === 's' || e.key === 'S') && !project.flipbook) {
      // Split the selected layer at the playhead.
      const layer = selectedLayer()
      if (!layer) toast('Select a layer, then press S to split it at the playhead')
      else if (!splitLayer(layer, project.time))
        toast('Move the playhead over the selected layer on the timeline, then press S to split it')
      else {
        clipPick.layerId = layer.id
        clipPick.index = clipsOf(layer).findIndex((c) => c.start >= project.time - 1e-6)
      }
    } else {
      const tool = TOOLS.find((t) => TOOL_INFO[t].key === e.key.toUpperCase())
      if (tool) {
        if (TOOL_INFO[tool].ready) project.tool = tool
        else toast(`${TOOL_INFO[tool].label} is coming in a later version`)
      }
    }
  }

  // Copy, cut and paste layers. The Edit menu (or Cmd/Ctrl+C, X, V) sends these; in a
  // text box they copy and paste text as usual.
  function onClipboard(e: ClipboardEvent): void {
    if (isTyping(e)) return
    if (e.type === 'paste') {
      const text = e.clipboardData?.getData('text/plain') ?? ''
      if (!isOurCopy(text)) return
      e.preventDefault()
      pasteLayers()
      return
    }
    const text = e.type === 'cut' ? cutLayers() : copyLayers()
    if (!text) return
    e.preventDefault()
    e.clipboardData?.setData('text/plain', text)
  }

  const hasFiles = (e: DragEvent): boolean => e.dataTransfer?.types.includes('Files') ?? false

  // Files dropped anywhere except the canvas go into the Assets library.
  function onDrop(e: DragEvent): void {
    dragging = false
    if (!hasFiles(e)) return
    e.preventDefault()
    if (e.dataTransfer?.files.length) {
      void importFiles(e.dataTransfer.files)
      project.panel = 'Assets'
    }
  }
</script>

<svelte:window onkeydown={onKey} oncopy={onClipboard} oncut={onClipboard} onpaste={onClipboard} />

<div
  class="app"
  class:flipbook={project.flipbook}
  style="--side:{project.sideWidth}px"
  role="application"
  ondragover={(e) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragging = true
  }}
  ondragleave={(e) => {
    if (e.relatedTarget === null) dragging = false
  }}
  ondrop={onDrop}
  ondropcapture={() => (dragging = false)}
>
  <TopBar />
  <ToolStrip />
  <Stage />
  <SidePanel />
  <!-- A flipbook has pages where the other tools have a timeline. -->
  {#if project.flipbook}<PageStrip />{:else}<Timeline />{/if}
  <NewProject />
  {#if pageImport.file}<ImportPage file={pageImport.file} />{/if}

  {#if dragging}
    <div class="dropzone">
      Drop on the canvas to add as a layer, or anywhere else to add to Assets
    </div>
  {/if}
  {#if project.toast}
    <div class="toast">{project.toast}</div>
  {/if}
  {#if recovery}
    <div class="recovery" role="alertdialog" aria-label="Restore unsaved work">
      <div>
        <strong>Restore unsaved work?</strong>
        <span>
          “{recovery.name}” from {when(recovery.savedAt)} wasn't saved before the app closed.
        </span>
      </div>
      <button
        class="btn primary"
        onclick={() => {
          recovery = null
          void restoreRecovery()
        }}
      >
        Restore
      </button>
      <button
        class="btn"
        onclick={() => {
          recovery = null
          discardRecovery()
          picker.open = true
        }}
      >
        Discard
      </button>
    </div>
  {/if}
</div>

<style>
  .app {
    height: 100vh;
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) var(--side);
    grid-template-rows: 48px minmax(0, 1fr) 240px;
    grid-template-areas:
      'top top top'
      'tools stage side'
      'timeline timeline timeline';
  }

  .app.flipbook {
    grid-template-rows: 48px minmax(0, 1fr) 176px;
  }

  .dropzone {
    position: fixed;
    inset: 12px;
    border: 2px dashed var(--cyan);
    border-radius: 16px;
    background: rgba(10, 8, 20, 0.35);
    display: grid;
    place-items: end center;
    padding-bottom: 280px;
    font-size: 18px;
    color: var(--cyan);
    pointer-events: none;
    z-index: 20;
  }

  .recovery {
    position: fixed;
    top: 60px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 16px;
    border-radius: var(--radius);
    background: var(--panel-3);
    border: 1px solid var(--cyan);
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6);
    z-index: 40;
    font-size: 13px;
  }

  .recovery div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-right: 8px;
  }

  .recovery span {
    color: var(--muted);
    font-size: 12px;
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 260px;
    transform: translateX(-50%);
    padding: 10px 16px;
    border-radius: 999px;
    background: var(--panel-3);
    border: 1px solid var(--purple);
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
    z-index: 30;
  }
</style>
