<script lang="ts">
  // One photo of many drawings on paper: check what was found, then make a page of each.
  import { onMount } from 'svelte'
  import { toast } from '../../lib/project.svelte'
  import { pageImport } from '../../lib/flipbook/pages.svelte'
  import {
    findDrawings,
    pagesFromPhoto,
    photoCanvas,
    type Found,
    type Scan
  } from '../../lib/flipbook/photo'
  import { openPhoto } from '../../lib/media'

  let { file }: { file: File } = $props()

  let img = $state.raw<HTMLImageElement | null>(null)
  let turns = $state(0)
  let strength = $state(0.5)
  let scan = $state.raw<Scan | null>(null)
  let skipped = $state.raw<Found[]>([])
  let busy = $state(true)
  let view = $state<HTMLCanvasElement>()

  const kept = $derived(scan ? scan.drawings.filter((d) => !skipped.includes(d)) : [])
  const size = $derived(scan ? { w: scan.canvas.width, h: scan.canvas.height } : { w: 4, h: 3 })

  function close(): void {
    if (!busy) pageImport.file = null
  }

  onMount(() => {
    void openPhoto(file)
      .then((loaded) => {
        img = loaded
        look()
      })
      .catch(() => {
        toast(`Couldn't open ${file.name}`)
        pageImport.file = null
      })
  })

  /** Look at the photo again, once "Looking…" has had a chance to show. */
  function look(): void {
    busy = true
    setTimeout(() => {
      if (!img) return
      const photo = photoCanvas(img, turns)
      scan = findDrawings(photo, strength)
      skipped = []
      busy = false
      if (!view) return
      view.width = photo.width
      view.height = photo.height
      view.getContext('2d')!.drawImage(photo, 0, 0)
    }, 40)
  }

  function turn(by: number): void {
    turns = (turns + by + 4) % 4
    look()
  }

  const toggle = (d: Found): void => {
    skipped = skipped.includes(d) ? skipped.filter((s) => s !== d) : [...skipped, d]
  }

  async function make(): Promise<void> {
    if (!scan || !kept.length) return
    busy = true
    const ok = await pagesFromPhoto(scan, kept)
    busy = false
    if (ok) pageImport.file = null
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<div class="shade">
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Add a page of drawings">
    <h2>Add a page of drawings</h2>
    <p>
      {#if busy}
        Looking for drawings…
      {:else if scan?.drawings.length}
        Each box becomes a page, played in this order. Click a box to leave it out.
      {:else}
        No drawings found. Try the slider, or a photo with dark lines on plain paper in even light.
      {/if}
    </p>

    <div class="photo" class:busy style="aspect-ratio:{size.w}/{size.h}; --shape:{size.w / size.h}">
      <canvas bind:this={view}></canvas>
      {#if scan && !busy}
        {#each scan.drawings as d (d)}
          <button
            class="box"
            class:skip={skipped.includes(d)}
            style="left:{(d.x / size.w) * 100}%;top:{(d.y / size.h) * 100}%;width:{(d.w / size.w) *
              100}%;height:{(d.h / size.h) * 100}%"
            aria-label="Drawing {kept.indexOf(d) + 1 || 'left out'}"
            onclick={() => toggle(d)}
          >
            <span>{skipped.includes(d) ? '✕' : kept.indexOf(d) + 1}</span>
          </button>
        {/each}
      {/if}
    </div>

    <div class="tools">
      <button class="btn" disabled={busy} onclick={() => turn(-1)}>↺ Rotate left</button>
      <button class="btn" disabled={busy} onclick={() => turn(1)}>↻ Rotate right</button>
      <label
        title="Lines missing? Slide toward Gentle. Smudges or shadows boxed? Slide toward Strong"
      >
        Gentle
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          disabled={busy}
          bind:value={strength}
          style="--fill:{strength * 100}%"
          aria-label="How much paper to remove"
          onchange={look}
        />
        Strong
      </label>
    </div>

    <div class="foot">
      <button class="btn" disabled={busy} onclick={close}>Cancel</button>
      <button class="btn primary" disabled={busy || !kept.length} onclick={() => void make()}>
        Make {kept.length} page{kept.length === 1 ? '' : 's'}
      </button>
    </div>
  </div>
</div>

<style>
  .shade {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    background: rgba(10, 8, 20, 0.7);
    z-index: 50;
  }

  .dialog {
    width: min(760px, calc(100vw - 40px));
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--panel);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
  }

  h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }

  p {
    margin: 0 0 12px;
    color: var(--muted);
  }

  .photo {
    position: relative;
    margin: 0 auto;
    width: min(100%, calc((100vh - 270px) * var(--shape)));
    border-radius: 8px;
    overflow: hidden;
    background: var(--panel-2);
  }

  .photo.busy canvas {
    opacity: 0.5;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .box {
    position: absolute;
    padding: 0;
    border: 2px solid var(--pink);
    border-radius: 6px;
    background: rgba(255, 47, 166, 0.08);
  }

  .box span {
    position: absolute;
    top: -2px;
    left: -2px;
    min-width: 20px;
    padding: 0 5px;
    border-radius: 6px 0 6px 0;
    background: var(--pink);
    color: #fff;
    font-weight: 700;
    font-size: 12px;
  }

  .box.skip {
    border-color: #7a7396;
    border-style: dashed;
    background: rgba(10, 8, 20, 0.45);
  }

  .box.skip span {
    background: #7a7396;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 12px 0;
  }

  .tools label {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: 8px;
    font-size: 12px;
    color: var(--muted);
  }

  .foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
</style>
