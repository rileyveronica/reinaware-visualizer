// Layer types you can add from "+ Add layer" and the Effects tab.
import { makeLayer, type Layer } from './project.svelte'

export interface Template {
  id: string
  name: string
  description: string
  /** CSS background for the preview tile. */
  art: string
  group: 'Layers' | 'Math shapes' | 'Effects' | 'Overlays'
  make?: () => Layer
}

export const TEMPLATES: Template[] = [
  {
    id: 'blank',
    group: 'Layers',
    name: 'Blank layer',
    description: 'Put an image or video on it, or paint with the brush',
    art: 'repeating-conic-gradient(#2a2448 0 25%, #181430 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('blank', 'Empty layer')
  },
  {
    id: 'opacity',
    group: 'Layers',
    name: 'Opacity layer',
    description: 'A see-through color to darken (or tint) what is below. Erase holes in it',
    art: 'linear-gradient(135deg, rgba(0,0,0,.9), rgba(42,36,72,.9))',
    make: () => makeLayer('dark', 'Opacity layer')
  },
  {
    id: 'text',
    group: 'Layers',
    name: 'Text',
    description: 'Words with any font, color, glow and outline',
    art: 'radial-gradient(ellipse at 50% 60%, #3ff0ff44, transparent 60%), #120f22',
    make: () => makeLayer('text', 'Text', { text: 'Your text here', y: 0.5, size: 0.08 })
  },
  {
    id: 'shape',
    group: 'Layers',
    name: 'Shape',
    description: 'Star, heart, circle, square, triangle, hexagon, octagon…',
    art: 'radial-gradient(circle, #ff2fa6 0 30%, transparent 31%), #120f22',
    make: () => makeLayer('shape', 'Star')
  },
  {
    id: 'math-flower',
    group: 'Math shapes',
    name: 'Ellipse flower',
    description: 'Rotated ellipses that make a flower (from the Desmos drawing)',
    art: 'radial-gradient(ellipse 18% 45% at 50% 30%, transparent 70%, #ff2fa6 72%, transparent 80%), radial-gradient(ellipse 45% 18% at 70% 50%, transparent 70%, #3ff0ff 72%, transparent 80%), radial-gradient(ellipse 45% 18% at 30% 55%, transparent 70%, #9b5cff 72%, transparent 80%), #0a0814',
    make: () => makeLayer('math', 'Ellipse flower')
  },
  {
    id: 'math-rose',
    group: 'Math shapes',
    name: 'Rose curve',
    description: 'r = cos(kθ): petals that bloom with the beat',
    art: 'conic-gradient(from 0deg, #ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('math', 'Rose curve', {
        curve: 'rose',
        copies: 3,
        petals: 5,
        shape: 0.2,
        motion: 'bloom'
      })
  },
  {
    id: 'math-spiro',
    group: 'Math shapes',
    name: 'Spirograph',
    description: 'Looping gear patterns that slowly change shape',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 8px), #0a0814',
    make: () =>
      makeLayer('math', 'Spirograph', {
        curve: 'spiro',
        copies: 1,
        petals: 5,
        shape: 0.4,
        motion: 'morph',
        colors: 'single',
        color: '#3ff0ff',
        thickness: 0.15
      })
  },
  {
    id: 'math-lissajous',
    group: 'Math shapes',
    name: 'Lissajous',
    description: 'Oscilloscope-style weaving lines',
    art: 'repeating-linear-gradient(45deg, #3dff8b 0 1px, transparent 1px 9px), repeating-linear-gradient(-45deg, #3dff8b 0 1px, transparent 1px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Lissajous', {
        curve: 'lissajous',
        copies: 1,
        petals: 3,
        motion: 'morph',
        colors: 'single',
        color: '#3dff8b',
        thickness: 0.15
      })
  },
  {
    id: 'math-star',
    group: 'Math shapes',
    name: 'Star polygon',
    description: 'Geometric stars that spin',
    art: 'conic-gradient(from 18deg, #ffd23f 0 10%, transparent 10% 20%, #ffd23f 20% 30%, transparent 30% 40%, #ffd23f 40% 50%, transparent 50% 60%, #ffd23f 60% 70%, transparent 70% 80%, #ffd23f 80% 90%, transparent 90%)',
    make: () =>
      makeLayer('math', 'Star polygon', {
        curve: 'star',
        copies: 2,
        petals: 3,
        colors: 'two',
        color: '#ffd23f',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'math-hearts',
    group: 'Math shapes',
    name: 'Heart ring',
    description: 'A ring of neon heart curves',
    art: 'radial-gradient(circle at 35% 40%, #ff2fa6 0 18%, transparent 19%), radial-gradient(circle at 65% 40%, #ff2fa6 0 18%, transparent 19%), #0a0814',
    make: () =>
      makeLayer('math', 'Heart ring', {
        curve: 'heart',
        copies: 8,
        colors: 'two',
        color: '#ff2fa6',
        color2: '#9b5cff',
        motion: 'spin'
      })
  },
  {
    id: 'ring',
    group: 'Effects',
    name: 'Beat pulse ring',
    description: 'A neon ring that pulses on the beat',
    art: 'radial-gradient(circle, transparent 36%, #ff2fa6 41%, transparent 52%), #1a0f2a',
    make: () => makeLayer('pulse', 'Pulse ring')
  },
  {
    id: 'orb',
    group: 'Effects',
    name: 'Soft glow',
    description: 'A glowing orb that breathes with the music',
    art: 'radial-gradient(circle, #3ff0ff 0%, #3ff0ff55 30%, transparent 60%), #0d1626',
    make: () => makeLayer('pulse', 'Soft glow', { shape: 'orb', color: '#3ff0ff', size: 0.7 })
  },
  {
    id: 'viewfinder',
    group: 'Overlays',
    name: 'Camera viewfinder',
    description: 'REC, timecode, battery and frame corners',
    art: 'radial-gradient(circle at 18% 22%, #ff3b3b 0 4px, transparent 5px), linear-gradient(#fff,#fff) 10px 10px / 14px 2px no-repeat, linear-gradient(#fff,#fff) 10px 10px / 2px 14px no-repeat, #1b1b1b',
    make: () => makeLayer('overlay', 'Camera viewfinder', { style: 'viewfinder' })
  },
  {
    id: 'film',
    group: 'Overlays',
    name: 'Film',
    description: 'Film sprockets, grain, flicker and scratches',
    art: 'repeating-linear-gradient(#e8dcc0 0 6px, #0b0906 6px 12px) 4px 0 / 8px 100% no-repeat, repeating-linear-gradient(#e8dcc0 0 6px, #0b0906 6px 12px) right 4px top 0 / 8px 100% no-repeat, radial-gradient(#6b5a3a, #1a140c)',
    make: () => makeLayer('overlay', 'Film', { style: 'film', opacity: 1 })
  },
  // From the Effects Library, coming in later versions:
  {
    id: 'neon-lines',
    group: 'Effects',
    name: 'Neon lines',
    description: 'Draw glowing lines',
    art: 'repeating-linear-gradient(60deg, #ff2fa6 0 2px, transparent 2px 14px), #120f22'
  },
  {
    id: 'star-flares',
    group: 'Effects',
    name: 'Star flares',
    description: 'Sparkles that flash on hits',
    art: 'radial-gradient(circle at 30% 40%, #fff 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, #fff 0 2px, transparent 3px), #0a0814'
  },
  {
    id: 'reflections',
    group: 'Effects',
    name: 'Color reflections',
    description: 'Disco-ball light spots',
    art: 'radial-gradient(circle at 30% 30%, #ffd23f 0 6px, transparent 7px), radial-gradient(circle at 65% 55%, #3dff8b 0 6px, transparent 7px), radial-gradient(circle at 45% 75%, #9b5cff 0 6px, transparent 7px), #120f22'
  },
  {
    id: 'neonify',
    group: 'Effects',
    name: 'Neon-ify graphic',
    description: 'Turn a drawing into neon',
    art: 'linear-gradient(135deg, #ff2fa6, #9b5cff, #3ff0ff)'
  },
  {
    id: 'rainbow',
    group: 'Effects',
    name: 'Rainbow color cycle',
    description: 'Shift colors over time',
    art: 'linear-gradient(90deg, red, orange, yellow, lime, cyan, blue, magenta)'
  },
  {
    id: 'credits',
    group: 'Effects',
    name: 'Scrolling credits',
    description: 'Outlined credits that roll',
    art: 'repeating-linear-gradient(#ffffff33 0 3px, transparent 3px 12px), #120f22'
  }
]
