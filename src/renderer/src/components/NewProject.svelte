<script lang="ts">
  // "New project": pick what the project is for. Shown at launch and from File > New.
  import { makesPictures, PROJECT_TYPES, type ProjectType } from '../lib/project.svelte'
  import {
    createProject,
    createReelFromVideo,
    openProject,
    picker
  } from '../lib/projectfile.svelte'

  const types = Object.keys(PROJECT_TYPES) as ProjectType[]
  let videoInput: HTMLInputElement

  // This screen names no other companies (exporting for their sites is fine elsewhere).
  // Reels come two ways: built here from scratch, or from a finished video.
  const PICKER_TITLE: Partial<Record<ProjectType, string>> = {
    canvas: 'Music Canvas',
    reel: 'Reel / Video from scratch'
  }
  const PICKER_DESCRIPTION: Partial<Record<ProjectType, string>> = {
    video: 'Horizontal 16:9 for video sites. The whole song.'
  }
  const title = (type: ProjectType): string => PICKER_TITLE[type] ?? PROJECT_TYPES[type].label
  const description = (type: ProjectType): string =>
    PICKER_DESCRIPTION[type] ?? PROJECT_TYPES[type].description

  function lengths(type: ProjectType): string {
    const l = PROJECT_TYPES[type].lengths
    if (makesPictures(type)) return `Picture, or ${l[0]}–${l[l.length - 1]} s video`
    return l.length ? `${l[0]}–${l[l.length - 1]} s` : 'Whole song'
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && picker.open) picker.open = false
  }}
/>

{#if picker.open}
  <div
    class="backdrop"
    role="presentation"
    onpointerdown={(e) => {
      if (e.target === e.currentTarget) picker.open = false
    }}
  >
    <div class="dialog" role="dialog" aria-modal="true" aria-label="New project">
      <h2>New project</h2>
      <p class="lead">What are you making?</p>

      <div class="types">
        {#each types as type (type)}
          {@const info = PROJECT_TYPES[type]}
          <button class="type" onclick={() => void createProject(type)}>
            <span class="slot">
              <span
                class="frame"
                class:tall={info.format === '9:16'}
                class:square={info.format === '1:1'}
                class:poster={info.format === '4:5' || info.format === '3:4'}
              >
                <span class="ratio">{info.format}</span>
              </span>
            </span>
            <strong>{title(type)}</strong>
            <span class="desc">{description(type)}</span>
            <span class="len">{lengths(type)}</span>
          </button>
          {#if type === 'reel'}
            <button class="type" onclick={() => videoInput.click()}>
              <span class="slot">
                <span class="frame tall from-video">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                </span>
              </span>
              <strong>Reel from a video</strong>
              <span class="desc">
                Pick a finished music video: choose 30 to 60 seconds of it, turned tall, with its
                sound. Add text and effects on top.
              </span>
              <span class="tip">
                Use a version without words or credits on it; add text in the app instead.
              </span>
              <span class="len">{lengths('reel')}</span>
            </button>
          {/if}
        {/each}
        <input
          bind:this={videoInput}
          type="file"
          accept="video/*"
          hidden
          onchange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void createReelFromVideo(file)
          }}
        />
      </div>

      <div class="foot">
        <button
          class="btn"
          onclick={() => {
            picker.open = false
            void openProject()
          }}
        >
          Open a project…
        </button>
        <button class="btn ghost" onclick={() => (picker.open = false)}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: rgba(5, 4, 10, 0.7);
    backdrop-filter: blur(4px);
  }

  .dialog {
    width: min(1180px, calc(100vw - 48px));
    padding: 24px 26px 20px;
    border-radius: 14px;
    background: var(--panel);
    border: 1px solid var(--line);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7);
  }

  h2 {
    margin: 0;
    font-size: 20px;
    letter-spacing: 0.04em;
    color: #e9fdff;
    text-shadow: 0 0 8px var(--cyan);
  }

  .lead {
    margin: 4px 0 18px;
    color: var(--muted);
  }

  .types {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 14px;
  }

  .type {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 18px 14px 16px;
    border-radius: 12px;
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--text);
    text-align: center;
    cursor: pointer;
    transition:
      border-color 0.15s,
      box-shadow 0.15s;
  }

  .type:hover,
  .type:focus-visible {
    border-color: var(--pink);
    box-shadow: 0 0 16px rgba(255, 47, 166, 0.35);
    outline: none;
  }

  /* Same height for wide and tall frames, so the titles line up. */
  .slot {
    display: grid;
    place-items: center;
    height: 88px;
    margin-bottom: 4px;
  }

  .frame {
    display: grid;
    place-items: center;
    width: 112px;
    height: 63px;
    border: 2px solid var(--cyan);
    border-radius: 6px;
    box-shadow: 0 0 10px rgba(63, 240, 255, 0.4);
  }

  .frame.tall {
    width: 45px;
    height: 80px;
  }

  .frame.square {
    width: 66px;
    height: 66px;
  }
  .frame.poster {
    width: 58px;
    height: 72px;
  }

  .from-video svg {
    width: 22px;
    height: 22px;
    fill: var(--pink);
    filter: drop-shadow(0 0 4px rgba(255, 47, 166, 0.7));
  }

  .ratio {
    font-size: 11px;
    color: var(--cyan);
  }

  strong {
    font-size: 15px;
  }

  .desc {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.4;
  }

  /* A heads-up under a description, set apart in the accent color. */
  .tip {
    color: var(--cyan);
    font-size: 11px;
    line-height: 1.4;
    opacity: 0.85;
  }

  .len {
    margin-top: 4px;
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(255, 47, 166, 0.16);
    color: var(--pink);
  }

  .foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
  }
</style>
