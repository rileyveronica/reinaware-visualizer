<script lang="ts">
  // A small picture of one page, redrawn when the page changes.
  import { onDestroy, untrack } from 'svelte'
  import { FORMATS, project, type Layer } from '../../lib/project.svelte'
  import { masks, paints } from '../../lib/masks'
  import { renderLayers } from '../../lib/render'

  let { page }: { page: Layer } = $props()

  const HEIGHT = 144
  let canvas: HTMLCanvasElement
  const size = $derived(FORMATS[project.format])
  const width = $derived(Math.round((HEIGHT * size.width) / size.height))
  const look = $derived(JSON.stringify([page.props, page.kind, project.flip.paper, width]))

  let timer: ReturnType<typeof setTimeout> | undefined
  let sheets: unknown[] = []

  function draw(): void {
    timer = undefined
    const ctx = canvas?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = project.flip.paper
    ctx.fillRect(0, 0, width, HEIGHT)
    ctx.drawImage(renderLayers([page], width, HEIGHT, 0), 0, 0)
  }

  /** At most a few times a second, however fast the changes come. */
  function redraw(): void {
    timer ??= setTimeout(draw, 120)
  }

  $effect(() => {
    void look
    untrack(redraw)
  })

  // Any paint or erasing bumps maskVersion: only the page it happened on redraws.
  $effect(() => {
    void project.maskVersion
    untrack(() => {
      const now = [paints.get(page.id), masks.get(page.id)]
      const swapped = now.some((s, i) => s !== sheets[i])
      sheets = now
      if (swapped || page.id === project.selectedId) redraw()
    })
  })

  onDestroy(() => clearTimeout(timer))
</script>

<canvas bind:this={canvas} {width} height={HEIGHT}></canvas>

<style>
  canvas {
    display: block;
    height: 100%;
    width: auto;
    border-radius: 5px;
  }
</style>
