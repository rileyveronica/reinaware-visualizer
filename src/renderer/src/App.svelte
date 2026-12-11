<script lang="ts">
  import TopBar from './components/TopBar.svelte'
  import ToolStrip from './components/ToolStrip.svelte'
  import Stage from './components/Stage.svelte'
  import SidePanel from './components/SidePanel.svelte'
  import Timeline from './components/Timeline.svelte'
  import { project, removeLayer, selectedLayer, toast, TOOLS } from './lib/project.svelte'
  import { forgetLayerMedia, importFiles, seek, togglePlay } from './lib/media'
  import { TOOL_INFO } from './lib/icons'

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
      if (layer) {
        forgetLayerMedia(layer)
        removeLayer(layer.id)
      }
    } else {
      const tool = TOOLS.find((t) => TOOL_INFO[t].key === e.key.toUpperCase())
      if (tool) {
        project.tool = tool
        if (!TOOL_INFO[tool].ready) toast(`${TOOL_INFO[tool].label} is coming in a later version`)
      }
    }
  }

  function onDrop(e: DragEvent): void {
    e.preventDefault()
    dragging = false
    if (e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files)
  }
</script>

<svelte:window onkeydown={onKey} />

<div
  class="app"
  role="application"
  ondragover={(e) => {
    e.preventDefault()
    dragging = true
  }}
  ondragleave={(e) => {
    if (e.relatedTarget === null) dragging = false
  }}
  ondrop={onDrop}
>
  <TopBar />
  <ToolStrip />
  <Stage />
  <SidePanel />
  <Timeline />

  {#if dragging}
    <div class="dropzone">Drop videos, images or a song to add them</div>
  {/if}
  {#if project.toast}
    <div class="toast">{project.toast}</div>
  {/if}
</div>

<style>
  .app {
    height: 100vh;
    display: grid;
    grid-template-columns: 58px minmax(0, 1fr) 330px;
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
    background: rgba(10, 8, 20, 0.75);
    display: grid;
    place-items: center;
    font-size: 20px;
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
