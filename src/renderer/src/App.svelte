<script lang="ts">
  import TopBar from './components/TopBar.svelte'
  import ToolStrip from './components/ToolStrip.svelte'
  import Stage from './components/Stage.svelte'
  import SidePanel from './components/SidePanel.svelte'
  import Timeline from './components/Timeline.svelte'
  import { project, removeLayer, selectedLayer, toast, TOOLS } from './lib/project.svelte'
  import { importFiles, seek, togglePlay } from './lib/media'
  import { TOOL_INFO } from './lib/icons'
  import { preloadFonts } from './lib/fonts'

  void preloadFonts()

  let dragging = $state(false)

  function isTyping(e: KeyboardEvent): boolean {
    const el = e.target as HTMLElement
    return el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.isContentEditable
  }

  function onKey(e: KeyboardEvent): void {
    if (isTyping(e) || e.metaKey || e.ctrlKey) return
    if (e.code === 'Space') {
      e.preventDefault()
      togglePlay()
    } else if (e.key === 'Home') {
      seek(0)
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

<svelte:window onkeydown={onKey} />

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

  {#if dragging}
    <div class="dropzone">
      Drop on the canvas to add as a layer, or anywhere else to add to Assets
    </div>
  {/if}
  {#if project.toast}
    <div class="toast">{project.toast}</div>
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
