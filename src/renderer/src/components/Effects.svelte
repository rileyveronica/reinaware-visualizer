<script lang="ts">
  import { addLayer, makeLayer, type Layer } from '../lib/project.svelte'

  let { onadded }: { onadded: () => void } = $props()

  interface Effect {
    name: string
    description: string
    art: string
    make?: () => Layer
  }

  // Effects from the Effects Library. The ones without `make` get built in later versions.
  const effects: Effect[] = [
    {
      name: 'Beat pulse ring',
      description: 'A neon ring that pulses on the beat',
      art: 'radial-gradient(circle, transparent 36%, #ff2fa6 41%, transparent 52%), #1a0f2a',
      make: () => makeLayer('pulse', 'Pulse ring')
    },
    {
      name: 'Soft glow',
      description: 'A glowing orb that breathes with the music',
      art: 'radial-gradient(circle, #3ff0ff 0%, #3ff0ff55 30%, transparent 60%), #0d1626',
      make: () => {
        const layer = makeLayer('pulse', 'Soft glow')
        layer.props.shape = 'orb'
        layer.props.color = '#3ff0ff'
        layer.props.size = 0.7
        return layer
      }
    },
    {
      name: 'Dark screen',
      description: 'Darken everything below to make effects pop',
      art: 'linear-gradient(135deg, #000 0%, #2a2448 100%)',
      make: () => makeLayer('dark', 'Dark screen')
    },
    {
      name: 'Title text',
      description: 'Glowing song title and artist',
      art: 'radial-gradient(ellipse at 50% 60%, #3ff0ff44, transparent 60%), #120f22',
      make: () => makeLayer('text', 'Title text')
    },
    {
      name: 'Neon lines',
      description: 'Draw glowing lines',
      art: 'repeating-linear-gradient(60deg, #ff2fa6 0 2px, transparent 2px 14px), #120f22'
    },
    {
      name: 'Star flares',
      description: 'Sparkles that flash on hits',
      art: 'radial-gradient(circle at 30% 40%, #fff 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, #fff 0 2px, transparent 3px), #0a0814'
    },
    {
      name: 'Color reflections',
      description: 'Disco-ball light spots',
      art: 'radial-gradient(circle at 30% 30%, #ffd23f 0 6px, transparent 7px), radial-gradient(circle at 65% 55%, #3dff8b 0 6px, transparent 7px), radial-gradient(circle at 45% 75%, #9b5cff 0 6px, transparent 7px), #120f22'
    },
    {
      name: 'Neon-ify graphic',
      description: 'Turn a drawing into neon',
      art: 'linear-gradient(135deg, #ff2fa6, #9b5cff, #3ff0ff)'
    },
    {
      name: 'Camera viewfinder',
      description: 'REC frame and timecode',
      art: 'linear-gradient(#ff3b3b, #ff3b3b) 12px 12px / 8px 8px no-repeat, #1b1b1b'
    },
    {
      name: 'Rainbow color cycle',
      description: 'Shift colors over time',
      art: 'linear-gradient(90deg, red, orange, yellow, lime, cyan, blue, magenta)'
    },
    {
      name: 'Circle cutout',
      description: 'Show a layer through a circle',
      art: 'radial-gradient(circle, #9b5cff 0 30%, #000 31%)'
    },
    {
      name: 'Scrolling credits',
      description: 'Outlined credits that roll',
      art: 'repeating-linear-gradient(#ffffff33 0 3px, transparent 3px 12px), #120f22'
    }
  ]

  function add(effect: Effect): void {
    if (!effect.make) return
    addLayer(effect.make())
    onadded()
  }
</script>

<h4 class="section-title">Effects library</h4>
<div class="grid">
  {#each effects as effect (effect.name)}
    <button
      class="fx"
      class:soon={!effect.make}
      disabled={!effect.make}
      onclick={() => add(effect)}
      title={effect.description}
    >
      <div class="art" style="background:{effect.art}">
        {#if !effect.make}<span class="badge">Soon</span>{/if}
      </div>
      <span class="label">{effect.name}</span>
    </button>
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  .fx {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    padding: 0;
    text-align: left;
    transition: border-color 0.15s;
  }

  .fx:hover:not(:disabled) {
    border-color: var(--pink);
  }

  .fx.soon {
    opacity: 0.55;
    cursor: default;
  }

  .art {
    height: 62px;
    position: relative;
  }

  .badge {
    position: absolute;
    top: 6px;
    right: 6px;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.6);
    color: var(--muted);
  }

  .label {
    display: block;
    padding: 5px 8px;
    font-size: 12px;
  }
</style>
