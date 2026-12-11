<script lang="ts">
  // Paste lyrics, tap along to time each line, then fine-tune the timing.
  import { onDestroy } from 'svelte'
  import { formatTime, project, toast, type Layer } from '../lib/project.svelte'
  import { pause, play, seek, songTime } from '../lib/media'
  import {
    formatLyrics,
    linesOf,
    parseLyrics,
    retext,
    setLines,
    type LyricLine
  } from '../lib/lyrics'

  let { layer }: { layer: Layer } = $props()

  const lines = $derived(linesOf(layer))
  const wordLines = $derived(lines.filter((l) => l.text))
  const timedCount = $derived(wordLines.filter((l) => l.time !== null).length)

  // ---- Paste box ----
  // Shows only the words; timing lives alongside and survives small edits.
  let draft = $state('')
  let editing = false
  $effect(() => {
    const text = wordLines.map((l) => l.text).join('\n')
    if (!editing) draft = text
  })

  function onDraft(): void {
    setLines(layer, retext(linesOf(layer), draft))
  }

  // ---- Tap to sync ----
  let syncing = $state(false)
  /** Index (in `lines`) of the line the next tap will time. */
  let cursor = $state(0)
  let history: { index: number; time: number | null; gap: boolean }[] = []

  function nextWordLine(from: number, all: LyricLine[]): number {
    let i = from
    while (i < all.length && !all[i].text) i++
    return i
  }

  function startSync(fromStart: boolean): void {
    if (!project.audio) {
      toast('Add your song first (drop a WAV or MP3), then tap along to it')
      return
    }
    const all = linesOf(layer)
    if (!all.some((l) => l.text)) {
      toast('Paste your lyrics first, one line per row')
      return
    }
    // Start at the first line without a time (or the top), a little before it's sung.
    let i = fromStart ? 0 : all.findIndex((l) => l.text && l.time === null)
    if (i === -1) i = 0
    i = nextWordLine(i, all)
    const before = all
      .slice(0, i)
      .reverse()
      .find((l) => l.time !== null)?.time
    seek(i === 0 || before === undefined ? 0 : Math.max(0, before - 2))
    cursor = i
    history = []
    syncing = true
    play()
  }

  function stopSync(): void {
    syncing = false
    pause()
  }

  /** Time the next line at this moment. Later lines that are now out of order lose their time. */
  function tap(): void {
    const all = linesOf(layer)
    const i = nextWordLine(cursor, all)
    if (i >= all.length) return stopSync()
    const now = songTime()
    history.push({ index: i, time: all[i].time, gap: false })
    all[i] = { ...all[i], time: now }
    for (let k = i + 1; k < all.length; k++) {
      if (all[k].time !== null && all[k].time! <= now) all[k] = { ...all[k], time: null }
    }
    const kept = all.filter((l) => l.text || l.time !== null)
    setLines(layer, kept)
    cursor = nextWordLine(kept.indexOf(all[i]) + 1, kept)
    if (cursor >= kept.length) {
      toast('All lines timed! Play it back, then nudge any line that feels early or late')
      // Leave a moment for the last line before stopping.
      setTimeout(stopSync, 1500)
    }
  }

  /** Mark a pause: the line being sung ends now (for instrumental breaks). */
  function gap(): void {
    const all = linesOf(layer)
    const now = songTime()
    const at = cursor
    if (at === 0 || all[at - 1]?.time === null || all[at - 1].time! >= now) return
    all.splice(at, 0, { time: now, text: '' })
    history.push({ index: at, time: null, gap: true })
    setLines(layer, all)
    cursor = at + 1
  }

  function undoTap(): void {
    const last = history.pop()
    if (!last) return
    const all = linesOf(layer)
    if (last.gap) all.splice(last.index, 1)
    else all[last.index] = { ...all[last.index], time: last.time }
    setLines(layer, all)
    cursor = last.index
  }

  function onKey(e: KeyboardEvent): void {
    if (!syncing) return
    // Only the TAP button times lines. Space still plays and pauses as usual.
    // Delete/Backspace are ignored here so they can't remove the layer mid-sync.
    if (e.code === 'Escape') stopSync()
    else if (e.code !== 'Backspace' && e.code !== 'Delete') return
    e.preventDefault()
    e.stopImmediatePropagation()
  }

  /** Buttons in the sync panel give focus back, so Space never "clicks" them. */
  function press(fn: () => void): (e: Event) => void {
    return (e) => {
      ;(e.currentTarget as HTMLElement).blur()
      fn()
    }
  }

  // Capture phase, so these keys are handled before the app's shortcuts.
  window.addEventListener('keydown', onKey, true)
  onDestroy(() => {
    window.removeEventListener('keydown', onKey, true)
    if (syncing) stopSync()
  })
  $effect(() => {
    void layer.id
    return () => {
      if (syncing) stopSync()
    }
  })

  // ---- Fine-tuning ----
  const current = $derived.by(() => {
    let found = -1
    lines.forEach((l, i) => {
      if (l.time !== null && l.time <= project.time) found = i
    })
    return found
  })

  function nudge(index: number, delta: number): void {
    const all = linesOf(layer)
    const l = all[index]
    if (l.time === null) return
    const prev = all.slice(0, index).findLast((x) => x.time !== null)?.time ?? 0
    const next = all.slice(index + 1).find((x) => x.time !== null)?.time ?? Infinity
    all[index] = { ...l, time: Math.min(Math.max(prev + 0.05, l.time + delta), next - 0.05) }
    setLines(layer, all)
    seek(Math.max(0, all[index].time! - 0.5))
  }

  function setNow(index: number): void {
    const all = linesOf(layer)
    all[index] = { ...all[index], time: project.time }
    setLines(layer, all)
  }

  function shiftAll(delta: number): void {
    setLines(
      layer,
      linesOf(layer).map((l) => (l.time === null ? l : { ...l, time: Math.max(0, l.time + delta) }))
    )
  }

  function removeGap(index: number): void {
    const all = linesOf(layer)
    all.splice(index, 1)
    setLines(layer, all)
  }

  // ---- LRC files ----
  let lrcInput = $state<HTMLInputElement>()

  async function importLrc(file: File): Promise<void> {
    const parsed = parseLyrics(await file.text())
    if (!parsed.length) {
      toast("Couldn't find any lyrics in that file")
      return
    }
    setLines(layer, parsed)
    toast(`Loaded ${parsed.filter((l) => l.text).length} lines from ${file.name}`)
  }

  function exportLrc(): void {
    const blob = new Blob([formatLyrics(linesOf(layer)) + '\n'], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${project.name || 'lyrics'}.lrc`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const nextText = $derived(lines[cursor]?.text ?? '')
  const prevText = $derived(
    lines
      .slice(0, cursor)
      .reverse()
      .find((l) => l.text)?.text ?? ''
  )
</script>

{#if syncing}
  <div class="sync" role="region" aria-label="Tap to sync">
    <p class="was">{prevText || ' '}</p>
    <p class="label">Tap when this line starts:</p>
    <p class="next">{nextText || 'Done!'}</p>
    <!-- Taps on press (not release) for tighter timing, and never takes keyboard focus. -->
    <button
      class="tap"
      tabindex="-1"
      onpointerdown={(e) => {
        e.preventDefault()
        if (e.button === 0) tap()
      }}
    >
      TAP
    </button>
    <p class="keys">Click <b>TAP</b> as each line starts. <b>Space</b> plays and pauses.</p>
    <div class="row">
      <button class="btn" onclick={press(gap)}>Pause here</button>
      <button class="btn" onclick={press(undoTap)}>Undo tap</button>
      <button class="btn" onclick={press(stopSync)}>Stop</button>
    </div>
  </div>
{:else}
  <div class="prop">
    <div class="head">
      <span>Lyrics</span>
      <span class="count">{timedCount} of {wordLines.length} lines timed</span>
    </div>
    <textarea
      class="paste"
      bind:value={draft}
      placeholder="Paste your lyrics here, one line per row"
      spellcheck="false"
      onfocus={() => (editing = true)}
      onblur={() => (editing = false)}
      oninput={onDraft}></textarea>
    <div class="row">
      {#if timedCount === 0}
        <button class="btn primary" onclick={() => startSync(true)}>Tap to sync</button>
      {:else}
        {#if timedCount < wordLines.length}
          <button class="btn primary" onclick={() => startSync(false)}>Keep tapping</button>
        {/if}
        <button class="btn" onclick={() => startSync(true)}>Re-sync from the top</button>
      {/if}
    </div>
    <p class="tip">
      Plays the song: click <b>TAP</b> as each line starts. You can also drag the marks on the timeline.
    </p>
  </div>

  {#if timedCount > 0}
    <div class="prop">
      <div class="head">
        <span>Timing</span>
        <span class="shift">
          All
          <button class="mini" title="Everything 0.1 s earlier" onclick={() => shiftAll(-0.1)}>
            −
          </button>
          <button class="mini" title="Everything 0.1 s later" onclick={() => shiftAll(0.1)}>
            +
          </button>
        </span>
      </div>
      <ol class="lines">
        {#each lines as l, i (i)}
          <li class:now={i === current} class:gap={!l.text}>
            {#if l.time !== null}
              <button class="time" title="Play from here" onclick={() => seek(l.time!)}>
                {formatTime(l.time)}
              </button>
            {:else}
              <span class="time none">--:--.--</span>
            {/if}
            <span class="words">{l.text || '(pause)'}</span>
            {#if !l.text}
              <button class="mini" title="Remove this pause" onclick={() => removeGap(i)}>×</button>
            {:else if l.time !== null}
              <button class="mini" title="0.1 s earlier" onclick={() => nudge(i, -0.1)}>−</button>
              <button class="mini" title="0.1 s later" onclick={() => nudge(i, 0.1)}>+</button>
            {:else}
              <button
                class="mini wide"
                title="Start this line at the playhead"
                onclick={() => setNow(i)}
              >
                Now
              </button>
            {/if}
          </li>
        {/each}
      </ol>
    </div>
  {/if}

  <div class="prop row">
    <button class="btn" onclick={() => lrcInput?.click()}>Import .lrc…</button>
    {#if timedCount > 0}<button class="btn" onclick={exportLrc}>Save .lrc</button>{/if}
    <input
      bind:this={lrcInput}
      type="file"
      accept=".lrc,.txt,text/plain"
      hidden
      onchange={(e) => {
        const f = e.currentTarget.files?.[0]
        if (f) void importLrc(f)
        e.currentTarget.value = ''
      }}
    />
  </div>
{/if}

<style>
  .prop {
    margin-bottom: 14px;
  }

  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
    font-size: 12px;
    color: var(--muted);
  }

  .count {
    font-size: 11px;
  }

  .paste {
    width: 100%;
    min-height: 130px;
    resize: vertical;
    padding: 8px 10px;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--text);
    font: inherit;
    font-size: 12px;
    line-height: 1.5;
  }

  .paste:focus {
    outline: none;
    border-color: var(--cyan);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  .tip {
    margin: 8px 0 0;
    font-size: 11px;
    color: var(--muted);
    line-height: 1.4;
  }

  .lines {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 260px;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }

  .lines li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    font-size: 12px;
    border-bottom: 1px solid var(--line);
  }

  .lines li:last-child {
    border-bottom: 0;
  }

  .lines li.now {
    background: rgba(255, 47, 166, 0.14);
  }

  .lines li.gap .words {
    color: var(--muted);
    font-style: italic;
  }

  .time {
    flex-shrink: 0;
    font-family: ui-monospace, monospace;
    font-size: 11px;
    color: var(--cyan);
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
  }

  .time.none {
    color: var(--muted);
    cursor: default;
  }

  .words {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mini {
    flex-shrink: 0;
    width: 22px;
    height: 20px;
    padding: 0;
    border-radius: 5px;
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--text);
    cursor: pointer;
    font-size: 12px;
    line-height: 1;
  }

  .mini.wide {
    width: auto;
    padding: 0 6px;
    font-size: 11px;
  }

  .mini:hover {
    border-color: var(--cyan);
  }

  .shift {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .sync {
    padding: 14px;
    margin-bottom: 14px;
    border-radius: var(--radius);
    border: 1px solid var(--pink);
    background: rgba(255, 47, 166, 0.08);
    text-align: center;
  }

  .sync p {
    margin: 0;
  }

  .was {
    font-size: 12px;
    color: var(--muted);
    min-height: 1.3em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .label {
    margin-top: 10px !important;
    font-size: 11px;
    color: var(--muted);
  }

  .next {
    margin: 4px 0 12px !important;
    font-size: 16px;
    font-weight: 600;
    color: var(--text);
  }

  .tap {
    width: 100%;
    padding: 18px 0;
    border-radius: var(--radius);
    border: 0;
    background: var(--pink);
    color: #fff;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.1em;
    cursor: pointer;
  }

  .tap:active {
    transform: scale(0.98);
  }

  .keys {
    margin-top: 10px !important;
    font-size: 11px;
    color: var(--muted);
  }

  .sync .row {
    justify-content: center;
  }
</style>
