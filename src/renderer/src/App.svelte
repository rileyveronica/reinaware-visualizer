<script lang="ts">
  import TopBar from './components/TopBar.svelte'
  import ToolStrip from './components/ToolStrip.svelte'
  import Stage from './components/Stage.svelte'
  import SidePanel from './components/SidePanel.svelte'
  import Timeline from './components/Timeline.svelte'
  import NewProject from './components/NewProject.svelte'
  import {
    clipRange,
    project,
    removeLayer,
    selectedLayer,
    toast,
    TOOLS
  } from './lib/project.svelte'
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

  function onKey(e: KeyboardEvent): void {
    if (isTyping(e) || e.metaKey || e.ctrlKey) return
    if (e.code === 'Space') {
      e.preventDefault()
      togglePlay()
    } else if (e.key === 'Home') {
      seek(clipRange().start)
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const layer = selectedLayer()
      if (layer) removeLayer(layer.id)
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
  <Timeline />
  <NewProject />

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
