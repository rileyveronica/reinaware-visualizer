<script lang="ts">
  import { untrack } from 'svelte'
  // Export window: pick a quality, then watch the progress (or cancel).
  import { clipRange, formatTime, PROJECT_TYPES, project } from '../lib/project.svelte'
  import { songEnd, soundPieces } from '../lib/sound'
  import { mediaUrl } from '../lib/media'
  import { isWindows } from '../lib/keys'
  import {
    cancelExport,
    exporter,
    exportPicture,
    exportVideo,
    QUALITY_LABEL,
    sizeFor,
    type Quality
  } from '../lib/exporter.svelte'

  let {
    open = $bindable(false),
    /** Which the window starts on: a still picture (cover / flyer) or the video. */
    start = 'video'
  }: { open?: boolean; start?: 'picture' | 'video' } = $props()

  const qualities: Quality[] = ['480p', '720p', '1080p']
  let quality = $state<Quality>(project.resolution)
  let hasFfmpeg = $state(true)
  /** Canvas projects only: export with the song, for an Instagram or TikTok Story. */
  let withSong = $state(false)
  /** A still picture of the frame at the playhead, or the video. Squares start on picture. */
  let picture = $state(false)
  /** Playing the video that was just saved, here in the window. */
  let watching = $state(false)
  let cantPlay = $state(false)
  let player = $state<HTMLVideoElement>()
  const savedVideo = $derived(/\.mp4$/i.test(exporter.savedTo))

  // `?` and the time: a video saved over an older one must not show the older one.
  const watchUrl = $derived(watching ? `${mediaUrl(exporter.savedTo)}?${Date.now()}` : '')

  /** Let go of the file when the player closes, so Windows lets you move or replace it. */
  function letGo(el: HTMLVideoElement): { destroy: () => void } {
    return {
      destroy: () => {
        el.pause()
        el.removeAttribute('src')
        el.load()
      }
    }
  }

  /** While watching, keys are for the video: Space must not play the project behind it. */
  function onWatchKey(e: KeyboardEvent): void {
    if (!open || !watching || e.metaKey || e.ctrlKey) return
    e.stopPropagation()
    const on = e.target as HTMLElement
    if (e.key === 'Escape') watching = false
    else if (e.code === 'Space' && !['BUTTON', 'A', 'VIDEO'].includes(on.tagName)) {
      e.preventDefault()
      if (player?.paused) void player.play()
      else player?.pause()
    }
  }

  const length = $derived(clipRange().end - clipRange().start)
  const info = $derived(PROJECT_TYPES[project.type])
  /** Whether any video on the timeline is heard. */
  const videoSound = $derived(open && project.layers.some((l) => soundPieces(l).length > 0))
  const sounds = $derived(
    project.audio && videoSound
      ? "With the song and the videos' sound"
      : project.audio
        ? 'With the song'
        : videoSound
          ? "With the videos' sound"
          : ''
  )
  const sound = $derived.by(() => {
    if (project.type === 'canvas' && !withSong) return 'No sound (Spotify Canvas plays without it)'
    if (!sounds) return 'No song added, so no sound'
    const fades = project.type === 'canvas' || project.type === 'reel' || songEnd().fadeOut > 0
    return `${sounds}${fades ? ', fading out at the end' : ''}`
  })

  $effect(() => {
    if (!open) return
    // Starts on the project's resolution; you can still pick another for this export.
    quality = untrack(() => project.resolution)
    void window.api.hasFfmpeg().then((v) => (hasFfmpeg = v))
    exporter.savedTo = ''
    exporter.error = ''
    watching = false
    cantPlay = false
  })

  // Each time the window opens, start on what was asked for. (Only `open` is tracked,
  // so picking the other one afterwards sticks.)
  $effect(() => {
    if (open) picture = untrack(() => start === 'picture')
  })
  const pictureName = $derived(
    project.type === 'poster'
      ? 'poster / flyer'
      : project.type === 'square'
        ? 'cover / flyer'
        : 'picture'
  )

  function close(): void {
    if (!exporter.running) open = false
  }

  function eta(s: number): string {
    if (s < 60) return `${Math.ceil(s)} s left`
    return `${Math.floor(s / 60)} min ${Math.ceil(s % 60)} s left`
  }
</script>

<svelte:window
  onkeydowncapture={onWatchKey}
  onkeydown={(e) => {
    if (e.key === 'Escape' && open) close()
  }}
/>

{#if open}
  <div
    class="backdrop"
    role="presentation"
    onpointerdown={(e) => {
      if (e.target === e.currentTarget) close()
    }}
  >
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Export">
      <h2>Export {picture ? pictureName : 'video'}</h2>
      <p class="lead">
        {#if picture}
          {info.label} · {project.format} · the frame at {formatTime(project.time, false)}
        {:else}
          {info.label} · {project.format} · {formatTime(length, false)}
          {#if project.type !== 'video'}
            (clip {formatTime(clipRange().start, false)}–{formatTime(clipRange().end, false)})
          {/if}
        {/if}
      </p>

      {#if exporter.running}
        <div class="progress">
          <div class="bar"><i style="width:{(exporter.frame / exporter.total) * 100}%"></i></div>
          <div class="row">
            <span>Frame {exporter.frame} of {exporter.total}</span>
            <span>{exporter.frame > 5 ? eta(exporter.eta) : 'Starting…'}</span>
          </div>
          <p class="note">You can keep this window open; the preview is paused while exporting.</p>
        </div>
        <div class="foot">
          <button class="btn" onclick={cancelExport}>Cancel export</button>
        </div>
      {:else if exporter.savedTo}
        <p class="done">Saved <b>{exporter.savedTo.split(/[\\/]/).pop()}</b></p>
        {#if exporter.silent}
          <p class="error">
            This video has no sound: the app couldn't find any sound in the song's file. Try adding
            the song again as an MP3 or WAV.
          </p>
        {/if}
        {#if watching}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video
            class="watch"
            src={watchUrl}
            controls
            autoplay
            bind:this={player}
            use:letGo
            onerror={() => {
              watching = false
              cantPlay = true
            }}
          ></video>
        {/if}
        {#if cantPlay}
          <p class="error">The video couldn't be played here. Use Show in folder to open it.</p>
        {/if}
        {#if savedVideo && isWindows}
          <p class="note">
            Looks dark or blocky in your video player? The video itself is usually fine. Try
            <a href="https://www.videolan.org/vlc/" target="_blank" rel="noreferrer">VLC</a> (free).
          </p>
        {/if}
        <div class="foot">
          <button class="btn" onclick={() => void window.api.showInFolder(exporter.savedTo)}>
            Show in folder
          </button>
          {#if savedVideo}
            <button
              class="btn"
              class:primary={!watching}
              onclick={() => {
                cantPlay = false
                watching = !watching
              }}
            >
              {watching ? 'Close video' : 'Watch it'}
            </button>
          {/if}
          <button
            class="btn"
            class:primary={!savedVideo || watching}
            onclick={() => (open = false)}
          >
            Done
          </button>
        </div>
      {:else}
        <div class="purpose" role="radiogroup" aria-label="What to export">
          <button
            class="q"
            class:on={picture}
            role="radio"
            aria-checked={picture}
            onclick={() => (picture = true)}
          >
            <strong>
              {project.type === 'poster'
                ? 'Poster / flyer'
                : project.type === 'square'
                  ? 'Cover / flyer'
                  : 'Picture'}
            </strong>
            <em>PNG of the frame at the playhead: a song cover, show flyer or thumbnail</em>
          </button>
          <button
            class="q"
            class:on={!picture}
            role="radio"
            aria-checked={!picture}
            onclick={() => (picture = false)}
          >
            <strong>Video</strong>
            <em>MP4{project.audio ? ' with the song' : ''}</em>
          </button>
        </div>
        <div class="qualities" role="radiogroup" aria-label="Quality">
          {#each qualities as q (q)}
            {@const size = sizeFor(project.format, q)}
            <button
              class="q"
              class:on={quality === q}
              role="radio"
              aria-checked={quality === q}
              onclick={() => (quality = q)}
            >
              <strong>{QUALITY_LABEL[q]}</strong>
              <span>{size.width}×{size.height}</span>
              <em>
                {q === '480p'
                  ? 'Lo-fi, smallest file'
                  : q === '720p'
                    ? 'Recommended'
                    : 'Sharpest, biggest file'}
              </em>
            </button>
          {/each}
        </div>
        {#if project.type === 'canvas' && !picture}
          <div class="purpose" role="radiogroup" aria-label="Sound">
            <button
              class="q"
              class:on={!withSong}
              role="radio"
              aria-checked={!withSong}
              onclick={() => (withSong = false)}
            >
              <strong>Spotify Canvas</strong>
              <em>Silent loop</em>
            </button>
            <button
              class="q"
              class:on={withSong}
              role="radio"
              aria-checked={withSong}
              onclick={() => (withSong = true)}
            >
              <strong>Story</strong>
              <em>With the song, for Instagram or TikTok</em>
            </button>
          </div>
        {/if}
        {#if picture}
          <p class="note">
            Move the playhead to the moment you want, then export. Saved as PNG, full quality.
          </p>
        {:else}
          <p class="note">{sound}. {project.fps} frames per second, MP4.</p>
          {#if quality === '1080p'}
            <p class="note wait">
              Note: export times will be longer on older machines. Keep the app open until it's
              done.
            </p>
          {/if}
        {/if}
        {#if exporter.error}<p class="error">{exporter.error}</p>{/if}
        {#if !hasFfmpeg && !picture}
          <p class="error">
            Part of the app (ffmpeg) is missing, so it can't export videos. Installing the app again
            should fix it.
          </p>
        {/if}
        <div class="foot">
          <button class="btn ghost" onclick={() => (open = false)}>Cancel</button>
          <button
            class="btn primary"
            disabled={!hasFfmpeg && !picture}
            onclick={() =>
              void (picture ? exportPicture(quality) : exportVideo(quality, undefined, withSong))}
          >
            Export…
          </button>
        </div>
      {/if}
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
    width: min(560px, calc(100vw - 48px));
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

  .qualities {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .purpose {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
    margin-top: 10px;
  }

  .q {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 14px 8px;
    border-radius: 10px;
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--text);
    cursor: pointer;
  }

  .q.on {
    border-color: var(--pink);
    box-shadow: 0 0 14px rgba(255, 47, 166, 0.35);
  }

  .q:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .q strong {
    font-size: 17px;
  }

  .q span {
    font-size: 12px;
    color: var(--cyan);
  }

  .q em {
    font-style: normal;
    font-size: 11px;
    color: var(--muted);
  }

  .note {
    color: var(--muted);
    font-size: 12px;
    margin: 14px 0 0;
  }

  /* The heads-up about export time: a little brighter, so it's read before clicking Export. */
  .note.wait {
    margin-top: 8px;
    color: var(--cyan);
  }

  .error {
    color: #ff7b7b;
    font-size: 12px;
    margin: 10px 0 0;
  }

  .note a {
    color: var(--cyan);
  }

  /* Tall reels and wide videos both fit, with room for the buttons on a laptop. */
  .watch {
    display: block;
    width: 100%;
    max-height: calc(100vh - 300px);
    margin-top: 14px;
    border-radius: 8px;
    background: #000;
  }

  .done {
    margin: 6px 0 0;
  }

  .done b {
    color: var(--cyan);
    word-break: break-all;
  }

  .progress .bar {
    height: 10px;
    border-radius: 5px;
    background: var(--panel-3);
    overflow: hidden;
  }

  .progress .bar i {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, var(--pink), var(--cyan));
    box-shadow: 0 0 10px var(--pink);
    transition: width 0.2s;
  }

  .progress .row {
    display: flex;
    justify-content: space-between;
    margin-top: 8px;
    font-size: 12px;
    color: var(--muted);
  }

  .foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
  }
</style>
