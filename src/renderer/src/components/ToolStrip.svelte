<script lang="ts">
  import { project, toast, type Tool } from '../lib/project.svelte'
  import { TOOL_INFO } from '../lib/icons'

  /** Opens in the web browser (the main process sends new-window links there). */
  const DONATE_URL = 'https://github.com/sponsors/rileyveronica'

  const groups: Tool[][] = [
    ['move', 'select'],
    ['brush', 'eraser', 'line', 'shape', 'text'],
    ['neon', 'eyedropper', 'zoom']
  ]

  function pick(tool: Tool): void {
    // Tools that aren't ready yet only explain themselves; the current tool stays.
    if (TOOL_INFO[tool].ready) project.tool = tool
    else toast(`${TOOL_INFO[tool].label} is coming in a later version`)
  }
</script>

<nav aria-label="Tools">
  {#each groups as group, gi (gi)}
    {#if gi > 0}<div class="sep"></div>{/if}
    {#each group as tool (tool)}
      <button
        class="tool"
        class:on={project.tool === tool}
        class:soon={!TOOL_INFO[tool].ready}
        title={TOOL_INFO[tool].tip
          ? undefined
          : `${TOOL_INFO[tool].label} (${TOOL_INFO[tool].key})${TOOL_INFO[tool].ready ? '' : ' · coming soon'}`}
        aria-label={TOOL_INFO[tool].label}
        onclick={() => pick(tool)}
      >
        <svg viewBox="0 0 24 24"><path d={TOOL_INFO[tool].path} /></svg>
        {#if TOOL_INFO[tool].tip}
          <span class="tip" aria-hidden="true">
            <b>{TOOL_INFO[tool].label.split(':')[0]} ({TOOL_INFO[tool].key})</b>
            {TOOL_INFO[tool].tip}
          </span>
        {/if}
      </button>
    {/each}
  {/each}
  <!-- Equal space above and below Donate: it sits halfway between the last tool and the
       bottom of the strip, whatever the window's height. -->
  <div class="gap"></div>
  <a
    class="donate"
    href={DONATE_URL}
    target="_blank"
    rel="noreferrer"
    title="Donate: support ReinaWare Visualizer on GitHub"
    aria-label="Donate"
  >
    {#each 'DONATE' as letter, i (i)}<span>{letter}</span>{/each}
  </a>
  <div class="gap"></div>
</nav>

<style>
  nav {
    grid-area: tools;
    background: var(--panel);
    border-right: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 10px 0;
    gap: 4px;
  }

  .tool {
    position: relative;
    width: 40px;
    height: 40px;
    border-radius: 8px;
    border: 0;
    background: transparent;
    color: var(--muted);
    display: grid;
    place-items: center;
    transition:
      background 0.15s,
      color 0.15s;
  }

  /* Shows after the mouse rests on the tool for 2 seconds, and goes at once. */
  .tip {
    position: absolute;
    left: calc(100% + 8px);
    top: 0;
    width: 220px;
    padding: 8px 10px;
    background: var(--panel-3);
    border: 1px solid var(--cyan);
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    color: var(--text);
    font-size: 12px;
    line-height: 1.4;
    text-align: left;
    pointer-events: none;
    visibility: hidden;
    z-index: 40;
  }

  .tip b {
    display: block;
  }

  .tool:hover .tip,
  .tool:focus-visible .tip {
    visibility: visible;
    transition: visibility 0s 2s;
  }

  .tool:hover {
    background: var(--panel-2);
    color: var(--text);
  }

  .tool.soon {
    opacity: 0.55;
  }

  .tool.on {
    opacity: 1;
    background: rgba(255, 47, 166, 0.15);
    color: var(--pink);
    box-shadow: inset 0 0 0 1px rgba(255, 47, 166, 0.6);
  }

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .gap {
    flex: 1 1 0;
    min-height: 8px;
  }

  /* Donate: the letters stacked one above the other, in the brand pink. */
  .donate {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 32px;
    padding: 8px 0;
    border: 1px solid rgba(255, 47, 166, 0.45);
    border-radius: 8px;
    color: var(--pink);
    font-size: 11px;
    font-weight: 700;
    line-height: 1.25;
    text-decoration: none;
    transition:
      background 0.15s,
      box-shadow 0.15s;
  }

  .donate:hover {
    background: rgba(255, 47, 166, 0.15);
    box-shadow: 0 0 10px rgba(255, 47, 166, 0.45);
  }

  .sep {
    width: 28px;
    height: 1px;
    background: var(--line);
    margin: 6px 0;
  }
</style>
