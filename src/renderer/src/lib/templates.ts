// Layer types you can add from the Effects tab (the basic ones are in its Layers group).
import { makeCaptions } from './captions'
import { makeLayer, project, type Layer, type Props } from './project.svelte'

export interface Template {
  id: string
  name: string
  description: string
  /** CSS background for the preview tile. */
  art: string
  group:
    | 'Layers'
    | 'Hearts'
    | 'Sea creatures'
    | '8-bit'
    | 'Flowers & trees'
    | 'Fractals'
    | 'Antlers'
    | 'Crowns & wings'
    | 'Skulls'
    | 'Spaceships & airships'
    | 'Alien shapes'
    | 'Landscapes'
    | 'Crop circles'
    | 'Art Deco frames'
    | 'Art Nouveau frames'
    | 'Cityscapes'
    | 'Cyberpunk frames'
    | 'Tunnels'
    | 'Spiral tunnels'
    | 'Fly-throughs'
    | 'Backgrounds'
    | 'Kaleidoscopes'
    | 'Sacred geometry'
    | 'Math shapes'
    | 'Effects'
    | 'Overlays'
  make?: () => Layer
}

/** Each frame design as a whole frame, a corner and a middle piece. */
function ornaments(
  group: Template['group'],
  designs: { design: string; name: string; about: string; props?: Props }[]
): Template[] {
  const art = 'linear-gradient(135deg, #d9b45a 12%, transparent 13%), #120f22'
  const pieces: { piece: string; name: string; about: string; props: Props }[] = [
    {
      piece: 'frame',
      name: 'frame',
      about: 'A whole frame with four corners and pieces in the middle of the top and bottom',
      props: {}
    },
    {
      piece: 'corner',
      name: 'corner',
      about: 'One corner. Pick which corner in Properties, and drag its point into place',
      props: { x: 0.03, y: 0.05, size: 1.8 }
    },
    {
      piece: 'middle',
      name: 'top middle',
      about: 'A piece for the middle of the top edge. Turn it to use it on a side or the bottom',
      props: { x: 0.5, y: 0.05, size: 1.8 }
    }
  ]
  return pieces.flatMap((p) =>
    designs.map((d): Template => {
      const name = `${d.name} ${p.name}`
      return {
        id: `ornament-${d.design}-${p.piece}`,
        group,
        name,
        description: `${d.about}. ${p.about}`,
        art,
        make: () =>
          makeLayer('ornament', name, {
            design: d.design,
            piece: p.piece,
            ...p.props,
            ...d.props
          })
      }
    })
  )
}

export const TEMPLATES: Template[] = [
  ...ornaments('Art Deco frames', [
    { design: 'sunburst', name: 'Sunburst', about: 'Gold and teal rays fanning out' },
    {
      design: 'skyscraper',
      name: 'Skyscraper',
      about: 'Stepped lines and towers, like a 1930s skyscraper',
      props: { color2: '#8c2f3f' }
    },
    { design: 'scales', name: 'Scallop', about: 'Overlapping scallops, like fish scales' },
    {
      design: 'diamond',
      name: 'Diamond',
      about: 'Nested diamonds, chevrons and triangles',
      props: { color2: '#2f3f8c' }
    }
  ]),
  ...ornaments('Art Nouveau frames', [
    {
      design: 'vine',
      name: 'Vine',
      about: 'Long curling vines with leaves, berries and buds',
      props: { color2: '#c8577a' }
    },
    {
      design: 'lily',
      name: 'Lily',
      about: 'Open lilies with curving stems and buds',
      props: { color2: '#f2e3c9' }
    },
    {
      design: 'rose',
      name: 'Rose',
      about: 'Roses with leaves and curling stems',
      props: { color2: '#c23b5a' }
    },
    {
      design: 'peacock',
      name: 'Peacock',
      about: 'Peacock feathers fanning out',
      props: { color2: '#2b5fae', color3: '#3f8f6f' }
    }
  ]),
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
    id: 'captions',
    group: 'Layers',
    name: 'Captions',
    description: 'Many short pieces of text on one timeline row, all with the same look',
    art: 'linear-gradient(#ffffff, #ffffff) center 72% / 62% 6px no-repeat, linear-gradient(#ffffffaa, #ffffffaa) center 84% / 40% 6px no-repeat, #120f22',
    make: () => makeCaptions(project.time)
  },
  {
    id: 'lyrics',
    group: 'Layers',
    name: 'Lyrics',
    description: 'Paste your lyrics, then tap along to time each line to the singing',
    art: 'linear-gradient(90deg, #ff2fa6 0 45%, #ffffff55 45%) center 60% / 70% 6px no-repeat, linear-gradient(90deg, #ffffff33, #ffffff33) center 40% / 50% 4px no-repeat, #120f22',
    make: () => makeLayer('lyrics', 'Lyrics')
  },
  {
    id: 'flower-rose',
    group: 'Flowers & trees',
    name: 'Rose',
    description: 'A red rose, petals spiralling by the golden angle',
    art: 'radial-gradient(circle, #ffd23f 0 12%, #ff2f4f 14% 40%, transparent 42%), #120f22',
    make: () => makeLayer('flower', 'Rose', { flower: 'rose', color: '#ff2f4f', color2: '#6a0a24' })
  },
  {
    id: 'flower-daisy',
    group: 'Flowers & trees',
    name: 'Daisy',
    description: 'White petals around a golden center',
    art: 'radial-gradient(circle, #ffcc33 0 12%, #ffffff 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Daisy', {
        flower: 'daisy',
        color: '#ffffff',
        color2: '#d9d2ff',
        centerColor: '#ffcc33',
        petals: 18
      })
  },
  {
    id: 'flower-sunflower',
    group: 'Flowers & trees',
    name: 'Sunflower',
    description: 'Golden petals and a spiral of seeds, like nature makes them',
    art: 'radial-gradient(circle, #6b3a12 0 12%, #ffc21a 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Sunflower', {
        flower: 'sunflower',
        color: '#ffc21a',
        color2: '#e0701a',
        centerColor: '#6b3a12',
        petals: 20
      })
  },
  {
    id: 'flower-lotus',
    group: 'Flowers & trees',
    name: 'Lotus',
    description: 'A pink lotus opening on its leaves',
    art: 'radial-gradient(circle, #ffd23f 0 12%, #ff7ac8 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Lotus', {
        flower: 'lotus',
        color: '#ff7ac8',
        color2: '#ffe1f2',
        leafColor: '#3ddc97',
        motion: 'bloom'
      })
  },
  {
    id: 'flower-tulip',
    group: 'Flowers & trees',
    name: 'Tulip',
    description: 'A red tulip on its stem, swaying',
    art: 'radial-gradient(circle, #ffd23f 0 12%, #ff3b5c 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Tulip', {
        flower: 'tulip',
        color: '#ff3b5c',
        color2: '#ff9a3d',
        leafColor: '#3ddc97'
      })
  },
  {
    id: 'flower-cherry',
    group: 'Flowers & trees',
    name: 'Cherry blossom',
    description: 'Five notched pink petals and little stamens',
    art: 'radial-gradient(circle, #ff2fa6 0 12%, #ffb7d9 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Cherry blossom', {
        flower: 'cherry',
        color: '#ffb7d9',
        color2: '#ffffff',
        centerColor: '#ff2fa6'
      })
  },
  {
    id: 'flower-lily',
    group: 'Flowers & trees',
    name: 'Lily',
    description: 'Six pointed petals with stripes and long stamens',
    art: 'radial-gradient(circle, #ff8a1f 0 12%, #fff0f8 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Lily', {
        flower: 'lily',
        color: '#fff0f8',
        color2: '#ff5fb2',
        centerColor: '#ff8a1f'
      })
  },
  {
    id: 'flower-poppy',
    group: 'Flowers & trees',
    name: 'Poppy',
    description: 'Wide orange-red petals and a dark center',
    art: 'radial-gradient(circle, #1a0a12 0 12%, #ff4a1f 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Poppy', {
        flower: 'poppy',
        color: '#ff4a1f',
        color2: '#b3120a',
        centerColor: '#1a0a12'
      })
  },
  {
    id: 'flower-neon-rose',
    group: 'Flowers & trees',
    name: 'Neon rose',
    description: 'The rose as glowing pink lines',
    art: 'radial-gradient(circle, #ffd23f 0 12%, #ff2fa6 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Neon rose', {
        flower: 'rose',
        style: 'neon',
        color: '#ff2fa6',
        glow: 0.8,
        blend: 'screen'
      })
  },
  {
    id: 'flower-neon-lotus',
    group: 'Flowers & trees',
    name: 'Neon lotus',
    description: 'A mint and cyan lotus in neon, blooming',
    art: 'radial-gradient(circle, #ffd23f 0 12%, #3ff0ff 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Neon lotus', {
        flower: 'lotus',
        style: 'neon',
        color: '#3ff0ff',
        leafColor: '#3ddc97',
        glow: 0.8,
        motion: 'bloom',
        blend: 'screen'
      })
  },
  {
    id: 'flower-rainbow-daisy',
    group: 'Flowers & trees',
    name: 'Rainbow daisy',
    description: 'Neon daisy with every petal a different color, spinning',
    art: 'radial-gradient(circle, #ffffff 0 12%, #ff2fa6 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Rainbow daisy', {
        flower: 'daisy',
        style: 'neon',
        colors: 'rainbow',
        centerColor: '#ffffff',
        glow: 0.8,
        motion: 'spin',
        blend: 'screen'
      })
  },
  {
    id: 'flower-field',
    group: 'Flowers & trees',
    name: 'Cherry blossom field',
    description: 'Lots of blossoms scattered and opening',
    art: 'radial-gradient(circle, #ff2fa6 0 12%, #ffb7d9 14% 40%, transparent 42%), #120f22',
    make: () =>
      makeLayer('flower', 'Cherry blossom field', {
        flower: 'cherry',
        color: '#ffb7d9',
        color2: '#ffffff',
        centerColor: '#ff2fa6',
        count: 24,
        size: 0.22,
        spread: 0.9,
        motion: 'bloom'
      })
  },
  {
    id: 'fractal-mandelbrot',
    group: 'Fractals',
    name: 'Mandelbrot zoom',
    description: 'Dive into the Mandelbrot set and back out, colors flowing',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Mandelbrot zoom', {
        fractal: 'mandelbrot',
        motion: 'animate',
        colors: 'two',
        color: '#ff2fa6',
        color2: '#3ff0ff',
        detail: 0.6,
        size: 1
      })
  },
  {
    id: 'fractal-mandelbrot-rainbow',
    group: 'Fractals',
    name: 'Rainbow Mandelbrot',
    description: 'The Mandelbrot zoom in rainbow bands',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Rainbow Mandelbrot', {
        fractal: 'mandelbrot',
        motion: 'animate',
        colors: 'rainbow',
        detail: 0.6,
        size: 1
      })
  },
  {
    id: 'fractal-julia',
    group: 'Fractals',
    name: 'Julia morph',
    description: 'A Julia set that keeps changing shape',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Julia morph', {
        fractal: 'julia',
        motion: 'animate',
        colors: 'two',
        color: '#9b5cff',
        color2: '#3ddc97',
        detail: 0.5,
        size: 1
      })
  },
  {
    id: 'fractal-tree',
    group: 'Fractals',
    name: 'Fractal tree',
    description: 'A neon tree of branches splitting in two, swaying',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Fractal tree', {
        fractal: 'tree',
        motion: 'sway',
        color: '#3ddc97',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'fractal-tree-grow',
    group: 'Fractals',
    name: 'Growing tree',
    description: 'The fractal tree grows branch by branch',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Growing tree', {
        fractal: 'tree',
        motion: 'build',
        color: '#3ff0ff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'fractal-koch',
    group: 'Fractals',
    name: 'Koch snowflake',
    description: 'A snowflake that builds itself, one level at a time',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Koch snowflake', {
        fractal: 'koch',
        motion: 'build',
        color: '#3ff0ff',
        color2: '#ffffff',
        detail: 0.8
      })
  },
  {
    id: 'fractal-sierpinski',
    group: 'Fractals',
    name: 'Sierpinski zoom',
    description: 'Triangles inside triangles, zooming in forever',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Sierpinski zoom', {
        fractal: 'sierpinski',
        motion: 'animate',
        color: '#ff2fa6',
        color2: '#9b5cff',
        size: 0.9
      })
  },
  {
    id: 'fractal-dragon',
    group: 'Fractals',
    name: 'Dragon curve',
    description: 'A folded-paper fractal that draws itself in',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('fractal', 'Dragon curve', {
        fractal: 'dragon',
        motion: 'build',
        colors: 'rainbow',
        detail: 0.7,
        size: 0.8
      })
  },
  {
    id: 'crown-queen',
    group: 'Crowns & wings',
    name: 'Neon queen crown',
    description: 'Glowing pink crown with cyan jewels that sparkle on the beat',
    art: 'linear-gradient(135deg, #ff2fa6, #3ff0ff)',
    make: () =>
      makeLayer('crown', 'Neon queen crown', {
        crown: 'queen',
        color: '#ff2fa6',
        gemColor: '#3ff0ff'
      })
  },
  {
    id: 'crown-queen-hearts',
    group: 'Crowns & wings',
    name: 'Neon queen crown with hearts',
    description: 'Purple crown topped with glowing pink hearts',
    art: 'linear-gradient(135deg, #9b5cff, #ff2fa6)',
    make: () =>
      makeLayer('crown', 'Neon queen crown with hearts', {
        crown: 'queen-hearts',
        color: '#9b5cff',
        gemColor: '#ff2fa6'
      })
  },
  {
    id: 'crown-queen-gold',
    group: 'Crowns & wings',
    name: 'Neon gold queen crown',
    description: 'Warm yellow neon crown with pink jewels',
    art: 'linear-gradient(135deg, #ffd23f, #ff2fa6)',
    make: () =>
      makeLayer('crown', 'Neon gold queen crown', {
        crown: 'queen',
        motion: 'rock',
        color: '#ffd23f',
        gemColor: '#ff2fa6'
      })
  },
  {
    id: 'crown-king',
    group: 'Crowns & wings',
    name: 'Neon king crown',
    description: 'Cyan arches with an orb and cross on top',
    art: 'linear-gradient(135deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('crown', 'Neon king crown', {
        crown: 'king',
        color: '#3ff0ff',
        gemColor: '#ff2fa6'
      })
  },
  {
    id: 'crown-king-cross',
    group: 'Crowns & wings',
    name: 'Neon king crown with crosses',
    description: 'Electric blue crown with crosses, floating',
    art: 'linear-gradient(135deg, #2f8bff, #ffd23f)',
    make: () =>
      makeLayer('crown', 'Neon king crown with crosses', {
        crown: 'king-cross',
        motion: 'float',
        color: '#2f8bff',
        gemColor: '#ffd23f'
      })
  },
  {
    id: 'crown-tiara',
    group: 'Crowns & wings',
    name: 'Neon tiara',
    description: 'A delicate ice-blue tiara with a big center jewel',
    art: 'linear-gradient(135deg, #9fe8ff, #ff6ec7)',
    make: () =>
      makeLayer('crown', 'Neon tiara', {
        crown: 'tiara',
        sparkle: 0.8,
        color: '#9fe8ff',
        gemColor: '#ff6ec7'
      })
  },
  {
    id: 'crown-tiara-drops',
    group: 'Crowns & wings',
    name: 'Neon tiara with drops',
    description: 'Pink tiara with hanging teardrop jewels',
    art: 'linear-gradient(135deg, #ff6ec7, #ffffff)',
    make: () =>
      makeLayer('crown', 'Neon tiara with drops', {
        crown: 'tiara-drops',
        sparkle: 0.8,
        color: '#ff6ec7',
        gemColor: '#ffffff'
      })
  },
  {
    id: 'crown-rainbow',
    group: 'Crowns & wings',
    name: 'Rainbow queen crown',
    description: 'A crown that cycles through the rainbow',
    art: 'conic-gradient(#ff2fa6, #ffd23f, #3ff0ff, #9b5cff, #ff2fa6)',
    make: () =>
      makeLayer('crown', 'Rainbow queen crown', {
        crown: 'queen',
        colors: 'rainbow',
        color: '#ff2fa6',
        gemColor: '#ffffff'
      })
  },
  {
    id: 'wings-angel',
    group: 'Crowns & wings',
    name: 'Neon angel wings',
    description: 'White-to-pink glowing feathers that gently flap',
    art: 'linear-gradient(135deg, #ffffff, #ff6ec7)',
    make: () =>
      makeLayer('wings', 'Neon angel wings', {
        wings: 'angel',
        color: '#ffffff',
        color2: '#ff6ec7'
      })
  },
  {
    id: 'wings-angel-beat',
    group: 'Crowns & wings',
    name: 'Neon angel wings, flap on beat',
    description: 'Cyan-to-pink feathers that beat with the music',
    art: 'linear-gradient(135deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('wings', 'Neon angel wings, flap on beat', {
        wings: 'angel',
        motion: 'beat',
        flap: 0.35,
        color: '#3ff0ff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'wings-butterfly',
    group: 'Crowns & wings',
    name: 'Neon butterfly wings',
    description: 'Pink and purple butterfly wings, fluttering',
    art: 'linear-gradient(135deg, #ff6ec7, #9b5cff)',
    make: () =>
      makeLayer('wings', 'Neon butterfly wings', {
        wings: 'butterfly',
        gap: 0.4,
        speed: 1.6,
        color: '#ff6ec7',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wings-butterfly-rainbow',
    group: 'Crowns & wings',
    name: 'Rainbow butterfly wings',
    description: 'Rainbow butterfly wings that flap on the beat',
    art: 'conic-gradient(#ff2fa6, #9b5cff, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('wings', 'Rainbow butterfly wings', {
        wings: 'butterfly',
        colors: 'rainbow',
        motion: 'beat',
        gap: 0.4,
        color: '#ff2fa6',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'wings-bat',
    group: 'Crowns & wings',
    name: 'Neon devil wings',
    description: 'Red neon bat wings, slowly flapping',
    art: 'linear-gradient(135deg, #ff2040, #ff8a3f)',
    make: () =>
      makeLayer('wings', 'Neon devil wings', {
        wings: 'bat',
        speed: 0.7,
        color: '#ff2040',
        color2: '#ff8a3f'
      })
  },
  {
    id: 'antler-deer',
    group: 'Antlers',
    name: 'Deer antlers',
    description: 'Bone-colored deer antlers, softly swaying',
    art: 'linear-gradient(160deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('antler', 'Deer antlers', {
        antler: 'deer',
        style: 'soft',
        color: '#bfa98a',
        color2: '#f4ecdf',
        glow: 0.2,
        blend: 'source-over'
      })
  },
  {
    id: 'antler-deer-neon',
    group: 'Antlers',
    name: 'Neon deer antlers',
    description: 'Cyan to pink neon antlers that grow in, point by point',
    art: 'linear-gradient(160deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('antler', 'Neon deer antlers', {
        antler: 'deer',
        motion: 'grow',
        color: '#3ff0ff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'antler-elk',
    group: 'Antlers',
    name: 'Elk antlers',
    description: 'Long sweeping elk antlers in mint neon',
    art: 'linear-gradient(160deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('antler', 'Elk antlers', {
        antler: 'elk',
        color: '#3ddc97',
        color2: '#3ff0ff',
        size: 0.55
      })
  },
  {
    id: 'antler-moose',
    group: 'Antlers',
    name: 'Moose antlers',
    description: 'Wide flat palms edged with points',
    art: 'linear-gradient(160deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('antler', 'Moose antlers', {
        antler: 'moose',
        style: 'soft',
        blend: 'source-over',
        color: '#9b5cff',
        color2: '#ff2fa6',
        size: 0.55
      })
  },
  {
    id: 'antler-wild',
    group: 'Antlers',
    name: 'Wild antlers',
    description: 'Fractal antlers that branch and branch, growing in rainbow',
    art: 'linear-gradient(160deg, #3ff0ff, #ff2fa6)',
    make: () =>
      makeLayer('antler', 'Wild antlers', {
        antler: 'fractal',
        motion: 'grow',
        colors: 'rainbow',
        wild: 0.6
      })
  },
  {
    id: 'antler-wire',
    group: 'Antlers',
    name: 'Wireframe antlers',
    description: '3D wireframe deer antlers turning in space',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('antler', 'Wireframe antlers', {
        antler: 'deer',
        style: 'wire',
        motion: 'sway',
        color: '#3ff0ff',
        color2: '#ff2fa6',
        thickness: 0.6
      })
  },
  {
    id: 'antler-wire-elk',
    group: 'Antlers',
    name: 'Wireframe elk antlers',
    description: 'Mint 3D elk antlers growing in, point by point',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('antler', 'Wireframe elk antlers', {
        antler: 'elk',
        style: 'wire',
        motion: 'grow',
        color: '#3ddc97',
        color2: '#9b5cff',
        thickness: 0.6,
        size: 0.5
      })
  },
  {
    id: 'wire-skull',
    group: 'Skulls',
    name: 'Wireframe skull',
    description: 'A glowing low-poly skull turning slowly in space',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Wireframe skull', {
        model: 'skull',
        motion: 'hover',
        color: '#3ff0ff',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-skull-spin',
    group: 'Skulls',
    name: 'Spinning skull',
    description: 'A pink and mint skull spinning all the way round',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Spinning skull', {
        model: 'skull',
        motion: 'spin',
        color: '#ff2fa6',
        color2: '#3ddc97',
        speed: 0.6
      })
  },
  {
    id: 'wire-skull-rainbow',
    group: 'Skulls',
    name: 'Rainbow skull',
    description: 'A dreamy rainbow skull, fading into the dark',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Rainbow skull', {
        model: 'skull',
        motion: 'hover',
        colors: 'rainbow',
        fade: 0.8
      })
  },
  {
    id: 'wire-alien',
    group: 'Skulls',
    name: 'Gray alien',
    description: 'The classic big-eyed alien head as a glowing wireframe',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Gray alien', {
        model: 'alien',
        motion: 'hover',
        color: '#3ddc97',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'wire-alien-spin',
    group: 'Skulls',
    name: 'Spinning alien',
    description: 'A pink and violet alien head turning all the way round',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Spinning alien', {
        model: 'alien',
        motion: 'spin',
        speed: 0.6,
        color: '#ff2fa6',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-face',
    group: 'Skulls',
    name: 'Wireframe face',
    description: 'A face with long flowing hair, turning gently',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Wireframe face', {
        model: 'face',
        motion: 'hover',
        tilt: 0,
        color: '#ff2fa6',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-face-rainbow',
    group: 'Skulls',
    name: 'Dreamy face',
    description: 'A soft rainbow face, fading into the dark',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Dreamy face', {
        model: 'face',
        motion: 'hover',
        tilt: 0,
        colors: 'rainbow',
        fade: 0.8,
        glow: 0.9
      })
  },
  {
    id: 'wire-saucer',
    group: 'Spaceships & airships',
    name: 'Flying saucer',
    description: 'A wireframe UFO hovering, with landing lights and a beam',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Flying saucer', {
        model: 'saucer',
        motion: 'hover',
        tilt: 18,
        color: '#3ddc97',
        color2: '#3ff0ff',
        size: 0.55
      })
  },
  {
    id: 'wire-delta',
    group: 'Spaceships & airships',
    name: 'Starfighter',
    description: 'A sleek delta-wing ship banking gently',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Starfighter', {
        model: 'delta',
        motion: 'hover',
        tilt: 20,
        turn: 35,
        color: '#3ff0ff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'wire-cruiser',
    group: 'Spaceships & airships',
    name: 'Cruiser',
    description: 'A long ship with glowing rings, turning in space',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Cruiser', {
        model: 'cruiser',
        motion: 'spin',
        turn: 90,
        tilt: 15,
        speed: 0.4,
        color: '#9b5cff',
        color2: '#3ff0ff',
        size: 0.7
      })
  },
  {
    id: 'land-tron',
    group: 'Landscapes',
    name: 'Tron mountains',
    description: 'Fly down a glowing road between neon mountains',
    art: 'linear-gradient(#120f22 0 50%, #ff2fa6 50% 51%, #0a0814 52%)',
    make: () =>
      makeLayer('landscape', 'Tron mountains', {
        landscape: 'mountains',
        color: '#3ff0ff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'land-synthwave',
    group: 'Landscapes',
    name: 'Synthwave peaks',
    description: 'Fly over pink and purple neon peaks',
    art: 'linear-gradient(#120f22 0 50%, #ff2fa6 50% 51%, #0a0814 52%)',
    make: () =>
      makeLayer('landscape', 'Synthwave peaks', {
        landscape: 'peaks',
        color: '#ff2fa6',
        color2: '#9b5cff',
        height: 0.6,
        horizon: 0.55
      })
  },
  {
    id: 'land-canyon',
    group: 'Landscapes',
    name: 'Canyon flight',
    description: 'Fly low through a mint neon canyon',
    art: 'linear-gradient(#120f22 0 50%, #ff2fa6 50% 51%, #0a0814 52%)',
    make: () =>
      makeLayer('landscape', 'Canyon flight', {
        landscape: 'canyon',
        color: '#3ddc97',
        color2: '#3ff0ff',
        height: 0.8,
        horizon: 0.45
      })
  },
  {
    id: 'land-rainbow',
    group: 'Landscapes',
    name: 'Rainbow peaks',
    description: 'Mountain peaks in flowing rainbow lines',
    art: 'linear-gradient(#120f22 0 50%, #ff2fa6 50% 51%, #0a0814 52%)',
    make: () =>
      makeLayer('landscape', 'Rainbow peaks', {
        landscape: 'peaks',
        colors: 'rainbow',
        height: 0.8
      })
  },
  {
    id: 'land-ocean',
    group: 'Landscapes',
    name: 'Open ocean',
    description: 'Glide over soft neon waves',
    art: 'linear-gradient(#120f22 0 50%, #3ff0ff 50% 51%, #06122b 52%)',
    make: () =>
      makeLayer('landscape', 'Open ocean', {
        landscape: 'ocean',
        color: '#3ff0ff',
        color2: '#2f9bff',
        fillColor: '#06122b',
        height: 1,
        horizon: 0.45
      })
  },
  {
    id: 'land-grid',
    group: 'Landscapes',
    name: 'Endless grid',
    description: 'A flat neon floor rushing toward you',
    art: 'linear-gradient(#120f22 0 50%, #ff2fa6 50% 51%, #0a0814 52%)',
    make: () =>
      makeLayer('landscape', 'Endless grid', {
        landscape: 'flat',
        color: '#ff2fa6',
        color2: '#3ff0ff',
        horizon: 0.55
      })
  },
  {
    id: 'land-sun',
    group: 'Landscapes',
    name: 'Neon sun',
    description:
      'A glowing striped sun. With a landscape, it goes behind it, setting on the horizon',
    art: 'radial-gradient(circle at 50% 50%, #ffd23f 0 20%, #ff2fa6 34%, transparent 35%), #120f22',
    make: () => makeLayer('sun', 'Neon sun')
  },
  {
    id: 'land-clouds',
    group: 'Landscapes',
    name: 'Thin clouds',
    description:
      'Long, puffy sunset clouds drifting across the top. They go in front of the sun and behind the landscape',
    art: 'linear-gradient(transparent 20%, #a873ff 24% 30%, transparent 34% 52%, #ffc4e1 56% 62%, transparent 66%), #120f22',
    make: () => makeLayer('clouds', 'Thin clouds')
  },
  {
    id: 'fly-checker-bw',
    group: 'Spiral tunnels',
    name: 'Checkered spiral',
    description: 'Classic black and white checkers twisting into a tunnel',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Checkered spiral', {
        look: 'solid',
        color: '#ffffff',
        color2: '#000000',
        twist: 0.6,
        fog: 0.5,
        fogColor: '#000000'
      })
  },
  {
    id: 'fly-checker-neon',
    group: 'Spiral tunnels',
    name: 'Neon checker spiral',
    description: 'Glowing pink and cyan checkers rushing toward you',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Neon checker spiral', {
        twist: 0.6,
        fill: 0.5
      })
  },
  {
    id: 'fly-checker-duo',
    group: 'Spiral tunnels',
    name: 'Duotone spiral',
    description: 'Two-color checkers, hot pink on deep purple',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Duotone spiral', {
        look: 'solid',
        color: '#ff2fa6',
        color2: '#1a0638',
        twist: 0.8,
        fog: 0.5,
        fogColor: '#05040a'
      })
  },
  {
    id: 'fly-arms',
    group: 'Spiral tunnels',
    name: 'Spiral arms',
    description: 'Curved neon stripes spinning into the distance',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Spiral arms', {
        scene: 'arms',
        twist: 1.2,
        count: 0.2,
        color: '#9b5cff',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'fly-rings',
    group: 'Spiral tunnels',
    name: 'Hypno rings',
    description: 'Black and white rings that pull you in',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Hypno rings', {
        scene: 'rings',
        look: 'solid',
        color: '#ffffff',
        color2: '#000000',
        twist: 0,
        fog: 0.4,
        fogColor: '#000000'
      })
  },
  {
    id: 'fly-rainbow-rings',
    group: 'Spiral tunnels',
    name: 'Rainbow rings',
    description: 'Rings in flowing rainbow colors',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Rainbow rings', {
        scene: 'rings',
        colors: 'rainbow',
        twist: 0,
        fill: 0.55,
        fog: 0.3
      })
  },
  {
    id: 'fly-hex',
    group: 'Spiral tunnels',
    name: 'Hex spiral tunnel',
    description: 'A six-sided checker tunnel with a gentle twist',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Hex spiral tunnel', {
        shape: 'hexagon',
        twist: 0.4,
        color: '#3ddc97',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'fly-square',
    group: 'Spiral tunnels',
    name: 'Square checker tunnel',
    description: 'Yellow and black checkers down a square tunnel',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Square checker tunnel', {
        shape: 'square',
        look: 'solid',
        color: '#ffd23f',
        color2: '#000000',
        twist: 0,
        fog: 0.4,
        fogColor: '#000000'
      })
  },
  {
    id: 'fly-star',
    group: 'Spiral tunnels',
    name: 'Star tunnel',
    description: 'Star-shaped rings twisting toward you',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Star tunnel', {
        scene: 'rings',
        shape: 'star',
        twist: 0.6,
        color: '#ff2fa6',
        color2: '#ffd23f'
      })
  },
  {
    id: 'fly-triangle',
    group: 'Spiral tunnels',
    name: 'Triangle twist',
    description: 'Rainbow triangles that turn as they come closer',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Triangle twist', {
        scene: 'rings',
        shape: 'triangle',
        twist: 1,
        colors: 'rainbow'
      })
  },
  {
    id: 'fly-web',
    group: 'Spiral tunnels',
    name: 'Web tunnel',
    description: 'A glowing web of lines, lightly tinted',
    art: 'repeating-conic-gradient(#ff2fa6 0 12.5%, #120f22 0 25%)',
    make: () =>
      makeLayer('flythrough', 'Web tunnel', {
        scene: 'web',
        colors: 'one',
        color: '#3ff0ff',
        fill: 0.1,
        twist: 0.3
      })
  },
  {
    id: 'city-waterfront',
    group: 'Cityscapes',
    name: 'Neon waterfront',
    description: 'A city across the bay, with a lit bridge and its lights in the water',
    art: 'linear-gradient(#0a0618, #5a2a9c)',
    make: () =>
      makeLayer('city', 'Neon waterfront', {
        view: 'waterfront',
        color: '#4fd8ff',
        color2: '#ff5fa2',
        hazeColor: '#1f4f96'
      })
  },
  {
    id: 'city-street',
    group: 'Cityscapes',
    name: 'Neon street',
    description: 'Drive down a wet street of neon signs, with air cars overhead',
    art: 'linear-gradient(#0a0618, #5a2a9c)',
    make: () => makeLayer('city', 'Neon street', { view: 'street' })
  },
  {
    id: 'city-air',
    group: 'Cityscapes',
    name: 'Air traffic',
    description: 'Fly between the towers with the air cars, high over the street',
    art: 'linear-gradient(#0a0618, #5a2a9c)',
    make: () => makeLayer('city', 'Air traffic', { view: 'air' })
  },
  {
    id: 'city-skyline',
    group: 'Cityscapes',
    name: 'Night skyline',
    description: 'Rows of lit buildings sliding past a big moon',
    art: 'linear-gradient(#0a0618, #5a2a9c)',
    make: () => makeLayer('city', 'Night skyline', { view: 'skyline' })
  },
  {
    id: 'cyberspace',
    group: 'Cityscapes',
    name: 'Cyberspace',
    description: 'A neon wireframe city of data, flying down its streets. Pulses on the beat',
    art: 'linear-gradient(transparent 55%, #ff2fa6 56%, transparent 58%), linear-gradient(90deg, transparent 20%, #3ff0ff 21% 23%, transparent 24% 70%, #3ff0ff 71% 73%, transparent 74%), #05030c',
    make: () => makeLayer('cyber', 'Cyberspace')
  },
  {
    id: 'cyberspace-fly',
    group: 'Cityscapes',
    name: 'Cyberspace flyover',
    description: 'The neon data city from above, in rainbow colors',
    art: 'linear-gradient(transparent 30%, #ff2fa6 31%, transparent 33%), repeating-linear-gradient(90deg, #3ff0ff33 0 2px, transparent 2px 18px), #05030c',
    make: () =>
      makeLayer('cyber', 'Cyberspace flyover', {
        camera: 'fly',
        colors: 'rainbow',
        height: 1.4
      })
  },
  {
    id: 'snow-crash',
    group: 'Backgrounds',
    name: 'Snow Crash',
    description: 'White TV snow, like a set tuned to nothing',
    art: 'repeating-linear-gradient(0deg, #ddd 0 1px, #333 1px 2px, #999 2px 3px, #111 3px 4px)',
    make: () => makeLayer('snow', 'Snow Crash')
  },
  {
    id: 'laser-show',
    group: 'Backgrounds',
    name: 'Laser show',
    description: 'Laser beams fanning down from above a dark stage, sweeping gently',
    art: 'linear-gradient(60deg, transparent 49%, #ff2fa6 50%, transparent 51%), linear-gradient(120deg, transparent 49%, #3ff0ff 50%, transparent 51%), linear-gradient(90deg, transparent 49%, #3ddc97 50%, transparent 51%), #000',
    make: () => makeLayer('lasers', 'Laser show')
  },
  {
    id: 'laser-green',
    group: 'Backgrounds',
    name: 'Green lasers',
    description: 'Classic green laser fans sweeping gently over the crowd',
    art: 'linear-gradient(70deg, transparent 49%, #00ff66 50%, transparent 51%), linear-gradient(110deg, transparent 49%, #00ff66 50%, transparent 51%), #000',
    make: () =>
      makeLayer('lasers', 'Green lasers', {
        colors: 'one',
        color: '#00ff66',
        mode: 'sweep',
        beams: 7
      })
  },
  {
    id: 'off-air',
    group: 'Backgrounds',
    name: 'Off Air',
    description: 'Rainbow color bars, like a TV station gone off the air',
    art: 'linear-gradient(transparent 67%, #00214c 67% 75%, #fff 75% 82%, #32006a 82% 89%, #000 89%), linear-gradient(90deg, #c0c0c0 0 14.3%, #c0c000 0 28.6%, #00c0c0 0 42.9%, #00c000 0 57.1%, #c000c0 0 71.4%, #c00000 0 85.7%, #0000c0 0)',
    make: () => makeLayer('bars', 'Off Air')
  },
  {
    id: 'rainbow-bars',
    group: 'Backgrounds',
    name: 'Rainbow bars',
    description: 'Seven bright color bars, top to bottom, with nothing else',
    art: 'linear-gradient(90deg, #ffffff 0 14.3%, #ffff00 0 28.6%, #00ffff 0 42.9%, #00ff00 0 57.1%, #ff00ff 0 71.4%, #ff0000 0 85.7%, #0000ff 0)',
    make: () =>
      makeLayer('bars', 'Rainbow bars', {
        style: 'simple',
        level: 'full',
        wobble: 0,
        roll: 0,
        scanlines: 0
      })
  },
  {
    id: 'fly-boxes',
    group: 'Fly-throughs',
    name: 'Neon boxes',
    description: 'Neon wire boxes streaming past, mirrored four ways',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Neon boxes', {
        scene: 'boxes',
        mirror: 4,
        color: '#ff2fa6',
        color2: '#9b5cff',
        bg: '#0a0418',
        fog: 0.7,
        fogColor: '#140a3a',
        fill: 0.25,
        count: 0.45
      })
  },
  {
    id: 'fly-diamonds',
    group: 'Fly-throughs',
    name: 'Diamond rush',
    description: 'Glowing diamonds flying at you',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Diamond rush', {
        scene: 'diamonds',
        count: 0.75,
        color: '#3ff0ff',
        color2: '#9b5cff',
        fill: 0.2,
        fogColor: '#0a0828'
      })
  },
  {
    id: 'fly-beams',
    group: 'Fly-throughs',
    name: 'Light beams',
    description: 'Streaks of rainbow light shooting past',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Light beams', {
        scene: 'beams',
        colors: 'rainbow',
        count: 0.45,
        fill: 0.4
      })
  },
  {
    id: 'fly-laserbeams',
    group: 'Fly-throughs',
    name: 'Laser beams',
    description: 'Thin lines of colored light shooting out of the middle',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Laser beams', {
        scene: 'laserbeams',
        colors: 'rainbow',
        count: 0.5,
        thickness: 0.45,
        glow: 0.8,
        fog: 0.3
      })
  },
  {
    id: 'fly-stars',
    group: 'Fly-throughs',
    name: 'Dots to stars',
    description: 'Tiny dots that open into five-pointed stars as they fly past',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Dots to stars', {
        scene: 'flystars',
        color: '#ffd84a',
        color2: '#3ff0ff',
        count: 0.4,
        spin: 0.5,
        fill: 0.6,
        fog: 0
      })
  },
  {
    id: 'fly-hearts',
    group: 'Fly-throughs',
    name: 'Dots to hearts',
    description: 'Tiny dots that grow into hearts as they fly past',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Dots to hearts', {
        scene: 'flyhearts',
        color: '#ff2fa6',
        color2: '#ff9bd2',
        count: 0.4,
        fill: 0.6,
        fog: 0
      })
  },
  {
    id: 'fly-ships',
    group: 'Fly-throughs',
    name: 'Spaceships',
    description: 'Far-off dots that turn out to be little cruisers, flying right past you',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Spaceships', {
        scene: 'flyships',
        color: '#3ff0ff',
        color2: '#9b5cff',
        count: 0.5,
        fill: 0.2,
        thickness: 0.15,
        fog: 0
      })
  },
  {
    id: 'fly-corridor',
    group: 'Fly-throughs',
    name: 'Grid corridor',
    description: 'Race down a neon corridor that fills the frame',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Grid corridor', {
        scene: 'corridor',
        color: '#ff2fa6',
        color2: '#3ff0ff',
        fill: 0.12,
        count: 0.4
      })
  },
  {
    id: 'fly-gallery',
    group: 'Fly-throughs',
    name: 'Neon gallery',
    description: 'Diamond hallways of lit windows, crossing in a mirror',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Neon gallery', {
        scene: 'gallery',
        glow: 0.8,
        mirror: 4,
        color: '#ff5fc4',
        color2: '#4a5cff',
        bg: '#0b0418',
        fogColor: '#2a0f4a',
        fog: 0.35,
        fill: 0.62,
        count: 0.4
      })
  },
  {
    id: 'fly-lattice',
    group: 'Fly-throughs',
    name: 'Lattice hall',
    description: 'Neon girders and triangles, mirrored four ways',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Lattice hall', {
        scene: 'lattice',
        glow: 0.8,
        mirror: 4,
        color: '#3ff0ff',
        color2: '#a05cff',
        bg: '#040a18',
        fogColor: '#0c1f4a',
        fog: 0.4,
        fill: 0.45,
        count: 0.35
      })
  },
  {
    id: 'fly-honeycomb',
    group: 'Fly-throughs',
    name: 'Honeycomb hall',
    description: 'A six-sided hallway of glowing tiles',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Honeycomb hall', {
        scene: 'honeycomb',
        glow: 0.8,
        color: '#ff9a3f',
        color2: '#ff2fa6',
        bg: '#12040f',
        fogColor: '#3a0f2a',
        fog: 0.5,
        fill: 0.5,
        count: 0.45
      })
  },
  {
    id: 'fly-nested',
    group: 'Fly-throughs',
    name: 'Nested frames',
    description: 'Squares and diamonds hanging inside an eight-sided hallway',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Nested frames', {
        scene: 'nested',
        glow: 0.8,
        color: '#9b5cff',
        color2: '#3ff0ff',
        bg: '#070418',
        fogColor: '#1a0f4a',
        fog: 0.4,
        fill: 0.45,
        count: 0.3
      })
  },
  {
    id: 'fly-canyon',
    group: 'Fly-throughs',
    name: 'Block canyon',
    description: 'Fly between walls of neon-edged blocks',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Block canyon', {
        scene: 'canyon',
        glow: 0.8,
        color: '#ff2fa6',
        color2: '#3f8cff',
        bg: '#080414',
        fogColor: '#2a0f4a',
        fog: 0.5,
        fill: 0.5,
        count: 0.6
      })
  },
  {
    id: 'fly-cross',
    group: 'Fly-throughs',
    name: 'Cross hall',
    description: 'A stepped, cross-shaped hallway of windows',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Cross hall', {
        scene: 'cross',
        glow: 0.8,
        color: '#4fffb0',
        color2: '#3f8cff',
        bg: '#03100f',
        fogColor: '#083a3a',
        fog: 0.4,
        fill: 0.45,
        count: 0.45
      })
  },
  {
    id: 'fly-prism',
    group: 'Fly-throughs',
    name: 'Twisting prism',
    description: 'A three-sided hallway that twists into the distance',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Twisting prism', {
        scene: 'prism',
        glow: 0.8,
        colors: 'rainbow',
        bg: '#070414',
        fogColor: '#1a0a3a',
        fog: 0.35,
        fill: 0.45,
        count: 0.3
      })
  },
  {
    id: 'fly-boxes-kaleido',
    group: 'Fly-throughs',
    name: 'Box kaleidoscope',
    description: 'Rainbow boxes in an eight-piece mirror',
    art: 'radial-gradient(circle, #140a3a 0 20%, transparent 21%), repeating-linear-gradient(45deg, #ff2fa6 0 2px, #120f22 2px 14px)',
    make: () =>
      makeLayer('flythrough', 'Box kaleidoscope', {
        scene: 'boxes',
        mirror: 8,
        colors: 'rainbow',
        fill: 0.2,
        count: 0.4
      })
  },
  {
    id: 'kal-shards',
    group: 'Kaleidoscopes',
    name: 'Crystal shards',
    description: 'Cyan and violet shards in an eight-piece kaleidoscope',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Crystal shards', {
        scene: 'shards',
        spin: 0.4,
        count: 0.55,
        mirror: 8,
        loop: 5,
        color: '#3ff0ff',
        color2: '#9b5cff',
        fill: 0.35,
        fog: 0.3
      })
  },
  {
    id: 'kal-petals',
    group: 'Kaleidoscopes',
    name: 'Neon petals',
    description: 'Petals opening in a twelve-piece mirror',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Neon petals', {
        scene: 'petals',
        spin: 0.4,
        count: 0.55,
        mirror: 12,
        loop: 5,
        color: '#ff2fa6',
        color2: '#ffd23f',
        fill: 0.3,
        fog: 0.3
      })
  },
  {
    id: 'kal-orbs',
    group: 'Kaleidoscopes',
    name: 'Orb mandala',
    description: 'Rainbow orbs forming a six-piece mandala',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Orb mandala', {
        scene: 'orbs',
        spin: 0.4,
        count: 0.55,
        mirror: 6,
        loop: 8,
        colors: 'rainbow',
        fill: 0.25,
        fog: 0.3
      })
  },
  {
    id: 'kal-lasers',
    group: 'Kaleidoscopes',
    name: 'Laser kaleidoscope',
    description: 'Green and pink laser lines, mirrored eight ways',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Laser kaleidoscope', {
        scene: 'lasers',
        spin: 0.4,
        mirror: 8,
        loop: 5,
        color: '#3ddc97',
        color2: '#ff2fa6',
        count: 0.6,
        fog: 0.2
      })
  },
  {
    id: 'kal-stars',
    group: 'Kaleidoscopes',
    name: 'Star kaleidoscope',
    description: 'Gold and pink stars in a six-piece mirror',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Star kaleidoscope', {
        scene: 'stars',
        spin: 0.4,
        count: 0.55,
        mirror: 6,
        loop: 8,
        color: '#ffd23f',
        color2: '#ff2fa6',
        fill: 0.3,
        fog: 0.3
      })
  },
  {
    id: 'kal-bw',
    group: 'Kaleidoscopes',
    name: 'Black and white kaleidoscope',
    description: 'Solid duotone shards, like a vintage toy',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Black and white kaleidoscope', {
        scene: 'shards',
        spin: 0.4,
        count: 0.55,
        mirror: 8,
        loop: 5,
        look: 'solid',
        color: '#ffffff',
        color2: '#000000',
        fog: 0
      })
  },
  {
    id: 'kal-duo-petals',
    group: 'Kaleidoscopes',
    name: 'Duotone petals',
    description: 'Pink petals on black, twelve-piece mirror',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Duotone petals', {
        scene: 'petals',
        spin: 0.4,
        count: 0.85,
        mirror: 12,
        loop: 8,
        look: 'solid',
        color: '#ff2fa6',
        color2: '#0a0418',
        fog: 0
      })
  },
  {
    id: 'kal-rainbow',
    group: 'Kaleidoscopes',
    name: 'Rainbow shards',
    description: 'Every color, twelve pieces, always turning',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Rainbow shards', {
        scene: 'shards',
        mirror: 12,
        loop: 8,
        colors: 'rainbow',
        spin: 0.5,
        fill: 0.35,
        fog: 0.2
      })
  },
  {
    id: 'kal-spiral',
    group: 'Kaleidoscopes',
    name: 'Kaleidoscope spiral',
    description: 'A rainbow checker spiral in an eight-piece mirror',
    art: 'conic-gradient(#3ff0ff, #9b5cff, #ff2fa6, #ffd23f, #3ff0ff)',
    make: () =>
      makeLayer('flythrough', 'Kaleidoscope spiral', {
        mirror: 8,
        twist: 1,
        colors: 'rainbow',
        look: 'solid'
      })
  },
  {
    id: 'crop-rings',
    group: 'Crop circles',
    name: 'Neon crop circle',
    description: 'Mint rings with satellite circles, slowly turning',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () => makeLayer('crop', 'Neon crop circle', { crop: 'rings' })
  },
  {
    id: 'crop-galaxy',
    group: 'Crop circles',
    name: 'Galaxy spiral',
    description: 'Six arms of circles winding out, drawing themselves in',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () =>
      makeLayer('crop', 'Galaxy spiral', {
        crop: 'spiral',
        motion: 'draw',
        color: '#ff2fa6',
        color2: '#9b5cff'
      })
  },
  {
    id: 'crop-julia',
    group: 'Crop circles',
    name: 'Julia set spiral',
    description: 'One long curl of shrinking circles, like the famous field design',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () =>
      makeLayer('crop', 'Julia set spiral', {
        crop: 'julia',
        color: '#3ff0ff',
        color2: '#ff2fa6',
        motion: 'draw'
      })
  },
  {
    id: 'crop-triskelion',
    group: 'Crop circles',
    name: 'Triskelion',
    description: 'Three curling arms inside a ring, in rainbow',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () => makeLayer('crop', 'Triskelion', { crop: 'triskelion', colors: 'rainbow' })
  },
  {
    id: 'crop-seed',
    group: 'Crop circles',
    name: 'Seed of life',
    description: 'Overlapping circles in glowing outlines',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () =>
      makeLayer('crop', 'Seed of life', {
        crop: 'seed',
        filled: 0,
        color: '#ff2fa6',
        color2: '#3ff0ff',
        motion: 'static',
        count: 0.6
      })
  },
  {
    id: 'crop-moons',
    group: 'Crop circles',
    name: 'Moon phases',
    description: 'A ring of moons going through their phases',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () =>
      makeLayer('crop', 'Moon phases', {
        crop: 'moons',
        color: '#f4f1ff',
        color2: '#3ff0ff',
        motion: 'static'
      })
  },
  {
    id: 'crop-field',
    group: 'Crop circles',
    name: 'Wheat field circle',
    description: 'A crop circle pressed into a golden field, seen from a low plane',
    art: 'radial-gradient(circle, #3ddc97 0 14%, transparent 15% 34%, #3ddc97 35% 38%, #120f22 39%)',
    make: () =>
      makeLayer('crop', 'Wheat field circle', {
        crop: 'spiral',
        style: 'field',
        color: '#f4e2a1',
        color2: '#b8862f',
        tilt: 0.45,
        motion: 'static',
        size: 0.75
      })
  },
  {
    id: 'wire-mothership',
    group: 'Spaceships & airships',
    name: 'Mothership',
    description: 'A vast disc with a ring of lights, drifting overhead',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Mothership', {
        model: 'mothership',
        motion: 'hover',
        tilt: 22,
        color: '#ff2fa6',
        color2: '#9b5cff',
        size: 0.8
      })
  },
  {
    id: 'wire-ringship',
    group: 'Spaceships & airships',
    name: 'Ring ship',
    description: 'A ring on spokes around a glowing core, slowly turning',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Ring ship', {
        model: 'ringship',
        motion: 'spin',
        tilt: 30,
        speed: 0.5,
        color: '#3ff0ff',
        color2: '#3ddc97'
      })
  },
  {
    id: 'wire-balloon',
    group: 'Spaceships & airships',
    name: 'Hot air balloon',
    description: 'A neon hot air balloon with a basket and a flame, floating gently',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Hot air balloon', {
        model: 'balloon',
        motion: 'hover',
        tilt: 8,
        color: '#ff2fa6',
        color2: '#ffd23f',
        size: 0.8
      })
  },
  {
    id: 'wire-balloons',
    group: 'Spaceships & airships',
    name: 'Rainbow balloons',
    description: 'Three hot air balloons in rainbow colors, near and far',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Rainbow balloons', {
        model: 'balloons',
        motion: 'hover',
        tilt: 6,
        colors: 'rainbow',
        fade: 0.4,
        size: 0.9
      })
  },
  {
    id: 'wire-airship',
    group: 'Spaceships & airships',
    name: 'Airship',
    description: 'A long airship with tail fins, a cabin and propellers',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Airship', {
        model: 'airship',
        motion: 'hover',
        turn: 65,
        tilt: 8,
        color: '#3ff0ff',
        color2: '#9b5cff',
        size: 0.9
      })
  },
  {
    id: 'wire-skyship',
    group: 'Spaceships & airships',
    name: 'Sky ship',
    description: 'A storybook sailing ship hanging from a balloon',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Sky ship', {
        model: 'skyship',
        motion: 'hover',
        turn: 60,
        tilt: 10,
        color: '#ffd23f',
        color2: '#ff7a1a',
        size: 0.9
      })
  },
  {
    id: 'wire-orb',
    group: 'Alien shapes',
    name: 'Geodesic orb',
    description: 'A glowing geodesic sphere, gently tumbling',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Geodesic orb', {
        model: 'geodesic',
        motion: 'tumble',
        speed: 0.4,
        color: '#3ff0ff',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-merkaba',
    group: 'Alien shapes',
    name: 'Star tetrahedron',
    description: 'Two pyramids through each other, a star in 3D',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Star tetrahedron', {
        model: 'merkaba',
        motion: 'spin',
        tilt: 15,
        color: '#ff2fa6',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'wire-knot',
    group: 'Alien shapes',
    name: 'Endless knot',
    description: 'A neon tube tied in a knot that never ends',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Endless knot', {
        model: 'knot',
        motion: 'tumble',
        speed: 0.4,
        colors: 'rainbow'
      })
  },
  {
    id: 'wire-hyperdiamond',
    group: 'Alien shapes',
    name: 'Hyperdiamond',
    description: 'A 4D crystal folding through itself',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Hyperdiamond', {
        model: 'hyperdiamond',
        motion: 'spin',
        speed: 0.6,
        tilt: 15,
        color: '#3ff0ff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'wire-hyperdonut',
    group: 'Alien shapes',
    name: 'Hyperdonut',
    description: 'A 4D donut whose inside keeps flowing to the outside',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Hyperdonut', {
        model: 'hyperdonut',
        motion: 'tumble',
        speed: 0.5,
        tilt: 20,
        colors: 'rainbow'
      })
  },
  {
    id: 'wire-mobius',
    group: 'Alien shapes',
    name: 'Mobius strip',
    description: 'A twisted band with only one side',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Mobius strip', {
        model: 'mobius',
        motion: 'tumble',
        speed: 0.4,
        tilt: 20,
        color: '#ffd23f',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'wire-klein',
    group: 'Alien shapes',
    name: 'Klein bottle',
    description: 'A twisted ring with no inside or outside',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Klein bottle', {
        model: 'klein',
        motion: 'tumble',
        speed: 0.4,
        tilt: 25,
        color: '#9b5cff',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'wire-gyroscope',
    group: 'Alien shapes',
    name: 'Alien gyroscope',
    description: 'Three rings turning around a glowing core',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Alien gyroscope', {
        model: 'gyroscope',
        motion: 'spin',
        speed: 0.6,
        tilt: 15,
        color: '#3ff0ff',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-crystals',
    group: 'Alien shapes',
    name: 'Crystal cluster',
    description: 'Six-sided crystals growing out in every direction',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Crystal cluster', {
        model: 'crystals',
        motion: 'spin',
        speed: 0.5,
        tilt: 10,
        color: '#3ddc97',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'wire-pyramid',
    group: 'Alien shapes',
    name: 'Floating pyramid',
    description: 'A pyramid hovering in pieces, with rings around it',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Floating pyramid', {
        model: 'pyramid',
        motion: 'spin',
        speed: 0.5,
        tilt: -12,
        color: '#ffd23f',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'wire-spikes',
    group: 'Alien shapes',
    name: 'Spiked star',
    description: 'A star with twenty long spikes',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Spiked star', {
        model: 'spikes',
        motion: 'tumble',
        speed: 0.5,
        tilt: 0,
        color: '#ff2fa6',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-wormhole',
    group: 'Alien shapes',
    name: 'Wormhole',
    description: 'Two twisting funnels joined by a narrow throat',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Wormhole', {
        model: 'wormhole',
        motion: 'spin',
        speed: 0.6,
        tilt: -22,
        color: '#9b5cff',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'wire-helix',
    group: 'Alien shapes',
    name: 'Alien DNA',
    description: 'DNA with three strands instead of two',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Alien DNA', {
        model: 'helix',
        motion: 'spin',
        speed: 0.7,
        tilt: 8,
        color: '#3ddc97',
        color2: '#9b5cff'
      })
  },
  {
    id: 'wire-tesseract',
    group: 'Alien shapes',
    name: 'Tesseract',
    description: 'A 4D cube folding through itself, endlessly',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Tesseract', {
        model: 'tesseract',
        motion: 'spin',
        speed: 0.6,
        tilt: 15,
        color: '#3ddc97',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'circuit-frame',
    group: 'Cyberpunk frames',
    name: 'Neon circuit frame',
    description: 'Cyberpunk corner brackets and data bars around the edges, with data flowing',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Neon circuit frame', { circuit: 'frame' })
  },
  {
    id: 'circuit-engage',
    group: 'Cyberpunk frames',
    name: 'Ink circuit frame',
    description: 'Gray ink circuits with a gold accent, like a tech blueprint',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Ink circuit frame', {
        circuit: 'frame',
        style: 'ink',
        color: '#a9a6b8',
        color2: '#ffd23f',
        blend: 'source-over',
        seed: 7
      })
  },
  {
    id: 'circuit-corners',
    group: 'Cyberpunk frames',
    name: 'Corner brackets',
    description: 'Just the four chamfered corners, in mint',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Corner brackets', {
        circuit: 'corners',
        color: '#3ddc97',
        color2: '#3ff0ff',
        seed: 3
      })
  },
  {
    id: 'circuit-dial',
    group: 'Cyberpunk frames',
    name: 'HUD dial',
    description: 'Segmented rings turning around a gold core',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'HUD dial', {
        circuit: 'dial',
        color: '#3ff0ff',
        color2: '#ffd23f',
        seed: 4
      })
  },
  {
    id: 'circuit-dial-pink',
    group: 'Cyberpunk frames',
    name: 'Pink core dial',
    description: 'Violet rings around a pink core',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Pink core dial', {
        circuit: 'dial',
        color: '#9b5cff',
        color2: '#ff2fa6',
        seed: 12,
        size: 0.75
      })
  },
  {
    id: 'circuit-traces',
    group: 'Cyberpunk frames',
    name: 'Circuit traces',
    description: 'Circuit lines branching from hubs, with light running along them',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Circuit traces', {
        circuit: 'traces',
        color: '#3ddc97',
        color2: '#ff2fa6',
        seed: 5
      })
  },
  {
    id: 'circuit-bar',
    group: 'Cyberpunk frames',
    name: 'Data bar',
    description: 'Stacked lines with jogs and blinking blocks',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Data bar', { circuit: 'bar', y: 0.2, size: 0.7, seed: 9 })
  },
  {
    id: 'circuit-corner-tl',
    group: 'Cyberpunk frames',
    name: 'Frame corner, top left',
    description: "One corner of a circuit frame. Drag its point onto a picture's corner",
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Frame corner, top left', {
        circuit: 'corner',
        corner: 'tl',
        x: 0.03,
        y: 0.05,
        size: 0.7
      })
  },
  {
    id: 'circuit-corner-tr',
    group: 'Cyberpunk frames',
    name: 'Frame corner, top right',
    description: "One corner of a circuit frame. Drag its point onto a picture's corner",
    art: 'linear-gradient(225deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Frame corner, top right', {
        circuit: 'corner',
        corner: 'tr',
        x: 0.97,
        y: 0.05,
        size: 0.7
      })
  },
  {
    id: 'circuit-corner-bl',
    group: 'Cyberpunk frames',
    name: 'Frame corner, bottom left',
    description: "One corner of a circuit frame. Drag its point onto a picture's corner",
    art: 'linear-gradient(45deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Frame corner, bottom left', {
        circuit: 'corner',
        corner: 'bl',
        x: 0.03,
        y: 0.95,
        size: 0.7
      })
  },
  {
    id: 'circuit-corner-br',
    group: 'Cyberpunk frames',
    name: 'Frame corner, bottom right',
    description: "One corner of a circuit frame. Drag its point onto a picture's corner",
    art: 'linear-gradient(315deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Frame corner, bottom right', {
        circuit: 'corner',
        corner: 'br',
        x: 0.97,
        y: 0.95,
        size: 0.7
      })
  },
  {
    id: 'circuit-corner-chip',
    group: 'Cyberpunk frames',
    name: 'Chip corner',
    description: 'A corner with a microchip, its pins running out as traces',
    art: 'linear-gradient(135deg, transparent 30%, #ff2fa6 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Chip corner', {
        circuit: 'corner',
        cornerStyle: 'chip',
        corner: 'tl',
        x: 0.03,
        y: 0.05,
        size: 0.8
      })
  },
  {
    id: 'circuit-corner-bracket',
    group: 'Cyberpunk frames',
    name: 'HUD bracket corner',
    description: 'A bold angled bracket with tick marks and arrows',
    art: 'linear-gradient(135deg, transparent 30%, #ff2fa6 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'HUD bracket corner', {
        circuit: 'corner',
        cornerStyle: 'bracket',
        corner: 'tl',
        x: 0.03,
        y: 0.05,
        size: 0.8
      })
  },
  {
    id: 'circuit-corner-stairs',
    group: 'Cyberpunk frames',
    name: 'Data stairs corner',
    description: 'Parallel lines stepping down from the top edge, data flowing',
    art: 'linear-gradient(135deg, transparent 30%, #ff2fa6 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Data stairs corner', {
        circuit: 'corner',
        cornerStyle: 'stairs',
        corner: 'tl',
        x: 0.03,
        y: 0.05,
        size: 0.8
      })
  },
  {
    id: 'circuit-bar-signal',
    group: 'Cyberpunk frames',
    name: 'Signal bar',
    description: 'Level bars bouncing to the music',
    art: 'repeating-linear-gradient(90deg, #3ff0ff 0 3px, transparent 3px 7px), #120f22',
    make: () =>
      makeLayer('circuit', 'Signal bar', {
        circuit: 'bar',
        barStyle: 'signal',
        y: 0.85,
        size: 0.5
      })
  },
  {
    id: 'circuit-bar-segments',
    group: 'Cyberpunk frames',
    name: 'Segment bar',
    description: 'A bracketed strip of blocks lighting up one after another',
    art: 'repeating-linear-gradient(90deg, #3ff0ff 0 3px, transparent 3px 7px), #120f22',
    make: () =>
      makeLayer('circuit', 'Segment bar', {
        circuit: 'bar',
        barStyle: 'segments',
        y: 0.85,
        size: 0.5
      })
  },
  {
    id: 'circuit-bar-pulse',
    group: 'Cyberpunk frames',
    name: 'Heartbeat bar',
    description: 'A heart-monitor line that spikes on the beat',
    art: 'repeating-linear-gradient(90deg, #3ff0ff 0 3px, transparent 3px 7px), #120f22',
    make: () =>
      makeLayer('circuit', 'Heartbeat bar', {
        circuit: 'bar',
        barStyle: 'pulse',
        y: 0.85,
        size: 0.5
      })
  },

  {
    id: 'part-trace',
    group: 'Cyberpunk frames',
    name: 'Trace',
    description: 'One angled line ending in a node: copy, paste and rotate to build a circuit',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Trace', { circuit: 'trace', size: 0.6 })
  },
  {
    id: 'part-trace-down',
    group: 'Cyberpunk frames',
    name: 'Trace (bends down)',
    description: 'An angled line bending the other way, with nodes at both ends',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Trace (bends down)', {
        circuit: 'trace',
        bend: 'down',
        ends: 'both',
        size: 0.6
      })
  },
  {
    id: 'part-trace-straight',
    group: 'Cyberpunk frames',
    name: 'Straight trace',
    description: 'A straight line with an arrow',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Straight trace', {
        circuit: 'trace',
        bend: 'none',
        ends: 'arrow',
        size: 0.6
      })
  },
  {
    id: 'part-bus',
    group: 'Cyberpunk frames',
    name: 'Bus',
    description: 'Parallel traces bending together, like a ribbon cable',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Bus', { circuit: 'bus', size: 0.7 })
  },
  {
    id: 'part-node',
    group: 'Cyberpunk frames',
    name: 'Node',
    description: 'A ring and dot, where traces meet',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Node', { circuit: 'node', size: 0.35 })
  },
  {
    id: 'part-chain',
    group: 'Cyberpunk frames',
    name: 'Circle chain',
    description: 'A short line into a row of circles',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Circle chain', { circuit: 'chain', size: 0.4 })
  },
  {
    id: 'part-reticle',
    group: 'Cyberpunk frames',
    name: 'Target reticle',
    description: 'A targeting sight with crosshairs and turning ticks',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Target reticle', { circuit: 'reticle', size: 0.8 })
  },
  {
    id: 'part-radar',
    group: 'Cyberpunk frames',
    name: 'Radar sweep',
    description: 'Rings with a sweeping beam lighting up blips',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Radar sweep', {
        circuit: 'radar',
        size: 0.9,
        color: '#3ddc97',
        color2: '#3ff0ff'
      })
  },
  {
    id: 'part-chip',
    group: 'Cyberpunk frames',
    name: 'Microchip',
    description: 'A chip with pins on every side, lighting up on the beat',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Microchip', { circuit: 'chip', size: 0.6, pulse: 0 })
  },
  {
    id: 'part-hex',
    group: 'Cyberpunk frames',
    name: 'Hexagon cluster',
    description: 'A honeycomb of hexagons, some blinking',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Hexagon cluster', { circuit: 'hexgrid', size: 0.8, color2: '#9b5cff' })
  },
  {
    id: 'part-barcode',
    group: 'Cyberpunk frames',
    name: 'Barcode strip',
    description: 'Data bars with a scanning line',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Barcode strip', { circuit: 'barcode', size: 0.6 })
  },
  {
    id: 'part-scope',
    group: 'Cyberpunk frames',
    name: 'Oscilloscope',
    description: 'A screen with a wave that grows on the beat',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Oscilloscope', { circuit: 'scope', size: 0.8, color2: '#3ddc97' })
  },
  {
    id: 'part-loading',
    group: 'Cyberpunk frames',
    name: 'Loading bar',
    description: 'Segments filling up, over and over',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Loading bar', { circuit: 'loading', size: 0.8 })
  },
  {
    id: 'part-binary',
    group: 'Cyberpunk frames',
    name: 'Binary code',
    description: 'Columns of 0s and 1s scrolling down',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () =>
      makeLayer('circuit', 'Binary code', {
        circuit: 'binary',
        size: 0.8,
        color: '#3ddc97',
        color2: '#f4f1ff'
      })
  },
  {
    id: 'part-ruler',
    group: 'Cyberpunk frames',
    name: 'Tick ruler',
    description: 'A ruler of tick marks with a sliding marker',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Tick ruler', { circuit: 'ruler', size: 0.8 })
  },
  {
    id: 'part-blocks',
    group: 'Cyberpunk frames',
    name: 'Data blocks',
    description: 'A row of blinking data blocks',
    art: 'linear-gradient(135deg, transparent 30%, #3ff0ff 31% 34%, transparent 35%), #120f22',
    make: () => makeLayer('circuit', 'Data blocks', { circuit: 'blocks', size: 0.6 })
  },
  {
    id: 'tunnel-square',
    group: 'Tunnels',
    name: 'Square tunnel',
    description: 'Fly through endless neon squares',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Square tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'polygon',
        petals: 4,
        shape: 0.5
      })
  },
  {
    id: 'tunnel-rect',
    group: 'Tunnels',
    name: 'Rectangle tunnel',
    description: 'Wide neon rectangles rushing past',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Rectangle tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'polygon',
        petals: 4,
        shape: 0.78
      })
  },
  {
    id: 'tunnel-triangle',
    group: 'Tunnels',
    name: 'Triangle tunnel',
    description: 'Neon triangles, one inside the next',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Triangle tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'polygon',
        petals: 3,
        shape: 0.5
      })
  },
  {
    id: 'tunnel-hexagon',
    group: 'Tunnels',
    name: 'Hexagon tunnel',
    description: 'A honeycomb-shaped tunnel',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Hexagon tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'polygon',
        petals: 6,
        shape: 0.5
      })
  },
  {
    id: 'tunnel-octagon',
    group: 'Tunnels',
    name: 'Octagon tunnel',
    description: 'Eight-sided neon frames',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Octagon tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'polygon',
        petals: 8,
        shape: 0.5
      })
  },
  {
    id: 'tunnel-star',
    group: 'Tunnels',
    name: 'Star tunnel',
    description: 'Five-point stars flying toward you',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Star tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'starburst',
        petals: 5,
        shape: 0.45
      })
  },
  {
    id: 'tunnel-twisted',
    group: 'Tunnels',
    name: 'Twisted square tunnel',
    description: 'Squares that turn as they come closer',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Twisted square tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8,
        curve: 'polygon',
        petals: 4,
        shape: 0.5,
        twist: 0.5
      })
  },
  {
    id: 'tunnel-polygon',
    group: 'Tunnels',
    name: 'Polygon tunnel',
    description: 'Pick any number of sides',
    art: 'repeating-radial-gradient(circle, #3ff0ff 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Polygon tunnel', {
        layout: 'tunnel',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'two',
        glow: 0.8,
        curve: 'polygon',
        petals: 5,
        shape: 0.5
      })
  },
  {
    id: 'sacred-seed',
    group: 'Sacred geometry',
    name: 'Seed of Life',
    description: 'Seven circles: the first days of creation',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Seed of Life', {
        curve: 'seed',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'draw',
        speed: 0.6
      })
  },
  {
    id: 'sacred-flowerlife',
    group: 'Sacred geometry',
    name: 'Flower of Life',
    description: 'Overlapping circles in a hexagon pattern',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Flower of Life', {
        curve: 'flowerlife',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'draw',
        speed: 0.5
      })
  },
  {
    id: 'sacred-fruit',
    group: 'Sacred geometry',
    name: 'Fruit of Life',
    description: 'Thirteen circles that just touch',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Fruit of Life', {
        curve: 'fruit',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'spin',
        speed: 0.3
      })
  },
  {
    id: 'sacred-metatron',
    group: 'Sacred geometry',
    name: "Metatron's Cube",
    description: 'Every circle of the Fruit of Life joined by lines',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', "Metatron's Cube", {
        curve: 'metatron',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'spin',
        speed: 0.25
      })
  },
  {
    id: 'sacred-vesica',
    group: 'Sacred geometry',
    name: 'Vesica Piscis',
    description: "Two circles through each other's centers",
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Vesica Piscis', {
        curve: 'vesica',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'bloom',
        speed: 0.5
      })
  },
  {
    id: 'sacred-merkaba',
    group: 'Sacred geometry',
    name: 'Merkaba',
    description: 'Two interlocking triangles: the star tetrahedron',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Merkaba', {
        curve: 'merkaba',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'two',
        motion: 'spin',
        speed: 0.4
      })
  },
  {
    id: 'sacred-torus',
    group: 'Sacred geometry',
    name: 'Torus',
    description: 'Circles turning around the center',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Torus', {
        curve: 'torus',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'spin',
        speed: 0.3,
        petals: 8
      })
  },
  {
    id: 'sacred-sriyantra',
    group: 'Sacred geometry',
    name: 'Sri Yantra',
    description: 'Interlocking triangles, lotus petals and a gate (simplified)',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Sri Yantra', {
        curve: 'sriyantra',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'draw',
        speed: 0.4
      })
  },
  {
    id: 'sacred-treeoflife',
    group: 'Sacred geometry',
    name: 'Tree of Life',
    description: 'Ten spheres joined by 22 paths',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Tree of Life', {
        curve: 'treeoflife',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'draw',
        speed: 0.5
      })
  },
  {
    id: 'sacred-golden',
    group: 'Sacred geometry',
    name: 'Golden spiral',
    description: 'The golden ratio: squares and the spiral through them',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Golden spiral', {
        curve: 'golden',
        layout: 'ring',
        copies: 1,
        size: 0.8,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'draw',
        speed: 0.5
      })
  },
  {
    id: 'sacred-flower-tunnel',
    group: 'Sacred geometry',
    name: 'Flower of Life tunnel',
    description: 'Fly through the Flower of Life',
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', 'Flower of Life tunnel', {
        curve: 'flowerlife',
        layout: 'tunnel',
        copies: 8,
        size: 1,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'static'
      })
  },
  {
    id: 'sacred-metatron-tunnel',
    group: 'Sacred geometry',
    name: "Metatron's Cube tunnel",
    description: "Fly through Metatron's Cube",
    art: 'radial-gradient(circle, transparent 30%, #ffd23f 31% 33%, transparent 34%), #0a0814',
    make: () =>
      makeLayer('math', "Metatron's Cube tunnel", {
        curve: 'metatron',
        layout: 'tunnel',
        copies: 8,
        size: 1,
        glow: 0.7,
        colors: 'rainbow',
        motion: 'static'
      })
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
    id: 'hearts-ring',
    group: 'Hearts',
    name: 'Heart ring',
    description: 'A spinning ring of neon heart curves',
    art: 'radial-gradient(circle at 38% 42%, #ff2fa6 0 16%, transparent 17%), radial-gradient(circle at 62% 42%, #ff2fa6 0 16%, transparent 17%), conic-gradient(from 135deg at 50% 70%, #ff2fa6 0 25%, transparent 25%), #0a0814',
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
    id: 'hearts-tunnel',
    group: 'Hearts',
    name: 'Heart tunnel',
    description: 'Fly through endless neon hearts',
    art: 'repeating-radial-gradient(circle at 50% 50%, #ff2fa6 0 2px, transparent 2px 9px), #0a0814',
    make: () =>
      makeLayer('math', 'Heart tunnel', {
        layout: 'tunnel',
        curve: 'heart',
        copies: 14,
        size: 1,
        motion: 'static',
        colors: 'rainbow',
        glow: 0.8
      })
  },
  {
    id: 'hearts-nested',
    group: 'Hearts',
    name: 'Nested hearts',
    description: 'Hearts inside hearts, breathing with the beat',
    art: 'repeating-radial-gradient(circle at 50% 50%, #ff6ec7 0 2px, transparent 2px 7px), #1a0716',
    make: () =>
      makeLayer('math', 'Nested hearts', {
        layout: 'nested',
        curve: 'heart',
        copies: 7,
        motion: 'bloom',
        colors: 'two',
        color: '#ff2fa6',
        color2: '#ff9a3c',
        pulse: 0.15,
        speed: 0.6
      })
  },
  {
    id: 'hearts-spiral',
    group: 'Hearts',
    name: 'Heart spiral',
    description: 'A galaxy of hearts spinning out from the middle',
    art: 'conic-gradient(from 0deg, #ff2fa6, transparent 30%, #9b5cff 50%, transparent 80%, #ff2fa6), #0a0814',
    make: () =>
      makeLayer('math', 'Heart spiral', {
        layout: 'spiral',
        curve: 'heart',
        copies: 24,
        size: 0.9,
        motion: 'spin',
        colors: 'rainbow',
        speed: 0.7
      })
  },
  {
    id: 'hearts-draw',
    group: 'Hearts',
    name: 'Heart drawing',
    description: 'One big heart that draws itself in neon',
    art: 'radial-gradient(circle at 38% 42%, #3ff0ff 0 16%, transparent 17%), radial-gradient(circle at 62% 42%, #3ff0ff 0 16%, transparent 17%), conic-gradient(from 135deg at 50% 70%, #3ff0ff 0 25%, transparent 25%), #0a0814',
    make: () =>
      makeLayer('math', 'Heart drawing', {
        curve: 'heart',
        copies: 1,
        size: 0.75,
        motion: 'draw',
        colors: 'single',
        color: '#ff2fa6',
        thickness: 0.5,
        glow: 1
      })
  },
  {
    id: 'hearts-rings',
    group: 'Hearts',
    name: 'Heart with rings',
    description:
      'A red heart with two gold rings crossing in front, like a tattoo, beating to the music',
    art: 'radial-gradient(ellipse 50% 18% at 50% 58%, transparent 70%, #ffd92e 72% 90%, transparent 92%), radial-gradient(circle at 50% 50%, #e0182d 0 30%, #16040f 32%)',
    make: () => makeLayer('ringheart', 'Heart with rings')
  },
  {
    id: 'hearts-rings-neon',
    group: 'Hearts',
    name: 'Neon heart with rings',
    description: 'Hot pink heart with glowing cyan rings',
    art: 'radial-gradient(ellipse 50% 18% at 50% 58%, transparent 70%, #3ff0ff 72% 90%, transparent 92%), radial-gradient(circle at 50% 50%, #ff2fa6 0 30%, #16040f 32%)',
    make: () =>
      makeLayer('ringheart', 'Neon heart with rings', {
        heartColor: '#ff2fa6',
        ringColor: '#3ff0ff',
        ink: 0,
        glow: 0.35,
        glowBeat: 0.5
      })
  },
  {
    id: 'hearts-beat',
    group: 'Hearts',
    name: 'Beating heart',
    description: 'A big glowing heart that thumps on every beat',
    art: 'radial-gradient(circle at 38% 42%, #e0218a 0 16%, transparent 17%), radial-gradient(circle at 62% 42%, #e0218a 0 16%, transparent 17%), conic-gradient(from 135deg at 50% 70%, #e0218a 0 25%, transparent 25%), #16040f',
    make: () =>
      makeLayer('shape', 'Beating heart', {
        shape: 'heart',
        w: 0.22,
        h: 0.4,
        fill: 1,
        fillColor: '#e0218a',
        stroke: 0,
        glow: 0.8,
        pulse: 0.15
      })
  },
  {
    id: 'hearts-beat-3d',
    group: 'Hearts',
    name: '3D beating heart',
    description: 'A rounded, shaded red heart that thumps on every beat',
    art: 'radial-gradient(circle at 35% 35%, #ff8a9a, #e0182d 45%, #5a0612 90%)',
    make: () =>
      makeLayer('shape', '3D beating heart', {
        shape: 'heart',
        w: 0.22,
        h: 0.4,
        fill: 1,
        fillColor: '#e0182d',
        shade: 0.8,
        stroke: 0,
        glow: 0.4,
        pulse: 0.15
      })
  },
  {
    id: 'hearts-wire',
    group: 'Hearts',
    name: 'Geometric heart',
    description: 'A faceted 3D wireframe heart, turning slowly in space',
    art: 'repeating-linear-gradient(45deg, #ff2fa6 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Geometric heart', {
        model: 'heart',
        motion: 'hover',
        color: '#ff2fa6',
        color2: '#ff6ec7'
      })
  },
  {
    id: 'hearts-wire-spin',
    group: 'Hearts',
    name: 'Spinning geometric heart',
    description: 'A cyan-to-pink faceted heart spinning all the way round, pulsing on the beat',
    art: 'repeating-linear-gradient(45deg, #3ff0ff 0 1px, #120f22 1px 6px)',
    make: () =>
      makeLayer('wire', 'Spinning geometric heart', {
        model: 'heart',
        motion: 'spin',
        color: '#3ff0ff',
        color2: '#ff2fa6',
        speed: 0.6,
        pulse: 0.15
      })
  },
  {
    id: 'hearts-float',
    group: 'Hearts',
    name: 'Floating hearts',
    description: 'Pink hearts drifting up like balloons',
    art: 'radial-gradient(circle at 25% 70%, #ff6ec7 0 6%, transparent 7%), radial-gradient(circle at 70% 40%, #ff2fa6 0 9%, transparent 10%), radial-gradient(circle at 45% 20%, #ffc2e2 0 5%, transparent 6%), #1a0716',
    make: () => makeLayer('hearts', 'Floating hearts', { mode: 'float', style: 'glossy' })
  },
  {
    id: 'hearts-rain',
    group: 'Hearts',
    name: 'Heart rain',
    description: 'Lots of little hearts falling and tumbling',
    art: 'radial-gradient(circle at 20% 20%, #ff2fa6 0 4%, transparent 5%), radial-gradient(circle at 60% 50%, #ff9bd2 0 4%, transparent 5%), radial-gradient(circle at 80% 15%, #c71585 0 4%, transparent 5%), radial-gradient(circle at 35% 80%, #ff6ec7 0 4%, transparent 5%), #0a0814',
    make: () =>
      makeLayer('hearts', 'Heart rain', { mode: 'rain', count: 70, size: 0.3, speed: 1.6 })
  },
  {
    id: 'hearts-burst',
    group: 'Hearts',
    name: 'Heart burst',
    description: 'A pop of hearts flying out on every beat',
    art: 'repeating-conic-gradient(from 0deg at 50% 50%, #ff2fa6 0 4deg, transparent 4deg 30deg), #0a0814',
    make: () =>
      makeLayer('hearts', 'Heart burst', {
        mode: 'burst',
        count: 12,
        size: 0.4,
        style: 'neon',
        colors: 'rainbow',
        blend: 'screen',
        glow: 0.8,
        pulse: 0
      })
  },
  {
    id: 'hearts-orbit',
    group: 'Hearts',
    name: 'Orbiting hearts',
    description: 'Rings of hearts circling the middle (put your art in the center)',
    art: 'radial-gradient(circle at 50% 50%, transparent 30%, #ff2fa6 31% 33%, transparent 34% 50%, #9b5cff 51% 53%, transparent 54%), #0a0814',
    make: () =>
      makeLayer('hearts', 'Orbiting hearts', {
        mode: 'orbit',
        count: 24,
        size: 0.35,
        vary: 0.2,
        style: 'neon',
        colors: 'two',
        color: '#ff2fa6',
        color2: '#3ff0ff',
        blend: 'screen',
        glow: 0.8
      })
  },
  {
    id: 'hearts-confetti',
    group: 'Hearts',
    name: 'Heart confetti',
    description: 'Rainbow heart confetti for the big drop',
    art: 'radial-gradient(circle at 20% 30%, #ffd23f 0 4%, transparent 5%), radial-gradient(circle at 70% 25%, #3ff0ff 0 4%, transparent 5%), radial-gradient(circle at 45% 65%, #3dff8b 0 4%, transparent 5%), radial-gradient(circle at 80% 75%, #ff2fa6 0 4%, transparent 5%), #0a0814',
    make: () =>
      makeLayer('hearts', 'Heart confetti', {
        mode: 'rain',
        count: 120,
        size: 0.22,
        vary: 0.4,
        speed: 2.4,
        colors: 'rainbow'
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
  {
    id: 'mirror-visor',
    group: 'Overlays',
    name: 'Mirror visor',
    description:
      'Cyberpunk goggles: mirrored lenses, a HUD of squiggly text and meters, seen through VHS',
    art: 'radial-gradient(ellipse 20% 22% at 30% 45%, #ff2fa655 0 90%, transparent 100%), radial-gradient(ellipse 20% 22% at 70% 45%, #ff2fa655 0 90%, transparent 100%), repeating-linear-gradient(#0000 0 2px, #0006 2px 3px), #05040c',
    make: () =>
      makeLayer('overlay', 'Mirror visor', { style: 'visor', color: '#3ff0ff', opacity: 1 })
  },
  // From the Effects Library, coming in later versions:
  {
    id: 'code-scroll',
    group: 'Effects',
    name: 'Scrolling code',
    description: 'Lines of hex, binary, hearts and squares rolling up a small box',
    art: 'repeating-linear-gradient(#3ff0ff 0 2px, transparent 2px 7px), #05030c',
    make: () => makeLayer('code', 'Scrolling code')
  },
  {
    id: 'code-terminal',
    group: 'Effects',
    name: 'Terminal window',
    description: 'Scrolling code in a little box: put it over a cut-out rectangle',
    art: 'linear-gradient(#05030c, #05030c) 30% 30% / 50% 45% no-repeat, #222',
    make: () =>
      makeLayer('code', 'Terminal window', {
        style: 'hex',
        color: '#3ddc97',
        x: 0.7,
        y: 0.7,
        w: 0.3,
        h: 0.36,
        size: 0.028,
        blend: 'source-over',
        opacity: 1
      })
  },
  {
    id: 'code-hearts',
    group: 'Effects',
    name: 'Binary hearts',
    description: 'Binary code with pink hearts, scrolling down',
    art: 'repeating-linear-gradient(#ff2fa6 0 2px, transparent 2px 7px), #05030c',
    make: () =>
      makeLayer('code', 'Binary hearts', {
        style: 'binary',
        direction: 'down',
        colors: 'mix',
        color: '#ffffff'
      })
  },
  {
    id: 'star-flares',
    group: 'Effects',
    name: 'Star flares',
    description: 'Sparkles that burst out and fade on every beat, somewhere new each time',
    art: 'radial-gradient(circle at 30% 40%, #fff 0 3%, transparent 8%), radial-gradient(circle at 70% 60%, #fff 0 3%, transparent 8%), #120f22',
    make: () => makeLayer('fx', 'Star flares', { fx: 'flares' })
  },
  {
    id: 'reflections',
    group: 'Effects',
    name: 'Color reflections',
    description: 'Disco-ball light spots sweeping across, flashing on the beat',
    art: 'radial-gradient(circle at 25% 35%, #ff2fa6 0 4%, transparent 7%), radial-gradient(circle at 60% 55%, #3ff0ff 0 4%, transparent 7%), radial-gradient(circle at 80% 30%, #ffd23f 0 4%, transparent 7%), #120f22',
    make: () =>
      makeLayer('fx', 'Color reflections', { fx: 'disco', count: 40, colors: 'mix', size: 0.5 })
  },
  {
    id: 'rainbow',
    group: 'Effects',
    name: 'Rainbow color cycle',
    description:
      'Shifts the colors of every layer below it around the rainbow. Put it on top of your pictures and effects',
    art: 'linear-gradient(90deg, #ff3b3b, #ffe03b, #3ddc5a, #3b8cff, #9b5cff, #ff3b3b)',
    make: () =>
      makeLayer('fx', 'Rainbow color cycle', {
        fx: 'rainbow',
        blend: 'source-over',
        pulse: 0.15
      })
  },
  {
    id: 'credits',
    group: 'Effects',
    name: 'Scrolling credits',
    description: 'Outlined credits that roll up the screen. Put / between lines',
    art: 'repeating-linear-gradient(#ffffff33 0 3px, transparent 3px 12px), #120f22',
    make: () =>
      makeLayer('fx', 'Scrolling credits', {
        fx: 'credits',
        size: 0.07,
        blend: 'source-over',
        pulse: 0
      })
  },
  // ---- Sea creatures ----
  {
    id: 'sea-jelly',
    group: 'Sea creatures',
    name: 'Neon jellyfish',
    description: 'A glowing jellyfish that pumps its bell and trails wavy tentacles',
    art: 'radial-gradient(ellipse 30% 22% at 50% 38%, #ff2fa6 0 70%, transparent 74%), #0a0614',
    make: () => makeLayer('sea', 'Neon jellyfish')
  },
  {
    id: 'sea-jelly-beat',
    group: 'Sea creatures',
    name: 'Jellyfish on the beat',
    description: 'A purple jellyfish whose bell pumps on every beat',
    art: 'radial-gradient(ellipse 30% 22% at 50% 38%, #9b5cff 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Jellyfish on the beat', {
        pump: 'beat',
        color: '#9b5cff',
        color2: '#ff2fa6'
      })
  },
  {
    id: 'sea-jelly-swarm',
    group: 'Sea creatures',
    name: 'Jellyfish swarm',
    description: 'Neon jellyfish in mixed colors, rising slowly up the frame',
    art: 'radial-gradient(circle at 30% 40%, #3ff0ff 0 10%, transparent 12%), radial-gradient(circle at 70% 60%, #ff2fa6 0 10%, transparent 12%), #0a0614',
    make: () =>
      makeLayer('sea', 'Jellyfish swarm', {
        count: 7,
        motion: 'swim',
        colors: 'mix',
        size: 0.18
      })
  },
  {
    id: 'sea-squid',
    group: 'Sea creatures',
    name: 'Neon squid',
    description: 'A glowing squid swimming sideways across the frame, pointed end first',
    art: 'radial-gradient(ellipse 32% 12% at 55% 50%, #ff7a1a 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Neon squid', {
        creature: 'squid',
        motion: 'swim',
        color: '#ff7a1a',
        color2: '#3ff0ff',
        size: 0.35,
        x: 0.3,
        y: 0.5
      })
  },
  {
    id: 'sea-squid-beat',
    group: 'Sea creatures',
    name: 'Squid on the beat',
    description: 'A pink squid that pushes itself across the frame on every beat',
    art: 'radial-gradient(ellipse 32% 12% at 55% 50%, #ff2fa6 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Squid on the beat', {
        creature: 'squid',
        motion: 'swim',
        pump: 'beat',
        color: '#ff2fa6',
        color2: '#9b5cff',
        size: 0.35,
        x: 0.3,
        y: 0.5
      })
  },
  {
    id: 'sea-squid-squad',
    group: 'Sea creatures',
    name: 'Squid squad',
    description: 'Neon squid in mixed colors swimming sideways across the frame',
    art: 'radial-gradient(ellipse 16% 6% at 32% 35%, #3ddc97 0 70%, transparent 74%), radial-gradient(ellipse 16% 6% at 66% 65%, #9b5cff 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Squid squad', {
        creature: 'squid',
        count: 6,
        motion: 'swim',
        colors: 'mix',
        size: 0.2
      })
  },
  {
    id: 'sea-starfish',
    group: 'Sea creatures',
    name: 'Neon starfish',
    description: 'A glowing starfish gently curling its arms',
    art: 'radial-gradient(circle at 50% 50%, #ff7a1a 0 24%, transparent 26%), #0a0614',
    make: () =>
      makeLayer('sea', 'Neon starfish', {
        creature: 'starfish',
        color: '#ff7a1a',
        color2: '#ffd23f',
        size: 0.4,
        y: 0.5
      })
  },
  {
    id: 'sea-starfish-many',
    group: 'Sea creatures',
    name: 'Starfish scatter',
    description: 'Neon starfish in mixed colors, scattered around the frame',
    art: 'radial-gradient(circle at 50% 50%, #ff2fa6 0 24%, transparent 26%), #0a0614',
    make: () =>
      makeLayer('sea', 'Starfish scatter', {
        creature: 'starfish',
        count: 8,
        colors: 'mix',
        size: 0.24,
        seed: 31
      })
  },
  {
    id: 'sea-fish',
    group: 'Sea creatures',
    name: 'Neon fish',
    description: 'A glowing fish that wags its tail and floats in place',
    art: 'radial-gradient(ellipse 30% 18% at 50% 50%, #3ff0ff 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Neon fish', {
        creature: 'fish',
        color: '#3ff0ff',
        color2: '#ff2fa6',
        size: 0.22,
        y: 0.5
      })
  },
  {
    id: 'sea-school',
    group: 'Sea creatures',
    name: 'School of fish',
    description: 'Neon fish in mixed colors swimming across the frame',
    art: 'radial-gradient(ellipse 12% 7% at 30% 35%, #ffd23f 0 70%, transparent 74%), radial-gradient(ellipse 12% 7% at 65% 65%, #3ddc97 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'School of fish', {
        creature: 'fish',
        count: 10,
        motion: 'swim',
        colors: 'mix',
        size: 0.12
      })
  },
  {
    id: 'sea-shark',
    group: 'Sea creatures',
    name: 'Neon shark',
    description: 'A blue neon shark gliding slowly across the frame',
    art: 'radial-gradient(ellipse 34% 12% at 50% 52%, #2f9bff 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Neon shark', {
        creature: 'shark',
        motion: 'swim',
        color: '#2f9bff',
        color2: '#3ff0ff',
        size: 0.35,
        x: 0.3,
        y: 0.5
      })
  },
  {
    id: 'sea-sharks',
    group: 'Sea creatures',
    name: 'Circling sharks',
    description: 'Three neon sharks cruising past, right to left',
    art: 'radial-gradient(ellipse 18% 7% at 35% 40%, #2f9bff 0 70%, transparent 74%), radial-gradient(ellipse 18% 7% at 65% 65%, #2f9bff 0 70%, transparent 74%), #0a0614',
    make: () =>
      makeLayer('sea', 'Circling sharks', {
        creature: 'shark',
        count: 3,
        motion: 'swim',
        direction: 'left',
        color: '#2f9bff',
        color2: '#ff2fa6',
        size: 0.25,
        seed: 4
      })
  },

  {
    id: 'retro-frames',
    group: 'Overlays',
    name: 'Retro TV frames',
    description:
      'Five white screens with hot pink inside walls, swaying like 3D. Your picture shows through the windows',
    art: 'radial-gradient(ellipse 14% 12% at 27% 32%, #05040a 0 78%, #ff1158 80% 88%, #fff 90% 100%, transparent 100%), radial-gradient(ellipse 14% 12% at 73% 68%, #05040a 0 78%, #ff1158 80% 88%, #fff 90% 100%, transparent 100%), #05040a',
    make: () => makeLayer('retro', 'Retro TV frames', { layout: 'five', color2: '#ff1158' })
  },
  {
    id: 'retro-frames-cyan',
    group: 'Overlays',
    name: 'Retro TV frames, cyan',
    description: 'Five white screens with cyan inside walls',
    art: 'radial-gradient(ellipse 14% 12% at 27% 32%, #05040a 0 78%, #3ff0ff 80% 88%, #fff 90% 100%, transparent 100%), radial-gradient(ellipse 14% 12% at 73% 68%, #05040a 0 78%, #3ff0ff 80% 88%, #fff 90% 100%, transparent 100%), #05040a',
    make: () => makeLayer('retro', 'Retro TV frames, cyan', { layout: 'five', color2: '#3ff0ff' })
  },
  {
    id: 'retro-frames-yellow',
    group: 'Overlays',
    name: 'Retro TV frames, yellow',
    description: 'Five white screens with yellow inside walls',
    art: 'radial-gradient(ellipse 14% 12% at 27% 32%, #05040a 0 78%, #ffd23f 80% 88%, #fff 90% 100%, transparent 100%), radial-gradient(ellipse 14% 12% at 73% 68%, #05040a 0 78%, #ffd23f 80% 88%, #fff 90% 100%, transparent 100%), #05040a',
    make: () => makeLayer('retro', 'Retro TV frames, yellow', { layout: 'five', color2: '#ffd23f' })
  },
  {
    id: 'retro-frames-orange',
    group: 'Overlays',
    name: 'Retro TV frames, orange',
    description: 'Four corner screens with orange inside walls',
    art: 'radial-gradient(ellipse 14% 12% at 27% 32%, #05040a 0 78%, #ff7a1a 80% 88%, #fff 90% 100%, transparent 100%), radial-gradient(ellipse 14% 12% at 73% 68%, #05040a 0 78%, #ff7a1a 80% 88%, #fff 90% 100%, transparent 100%), #05040a',
    make: () => makeLayer('retro', 'Retro TV frames, orange', { layout: 'four', color2: '#ff7a1a' })
  },
  {
    id: 'retro-frames-purple',
    group: 'Overlays',
    name: 'Retro TV frames, purple',
    description: 'Four corner screens with purple inside walls',
    art: 'radial-gradient(ellipse 14% 12% at 27% 32%, #05040a 0 78%, #9b5cff 80% 88%, #fff 90% 100%, transparent 100%), radial-gradient(ellipse 14% 12% at 73% 68%, #05040a 0 78%, #9b5cff 80% 88%, #fff 90% 100%, transparent 100%), #05040a',
    make: () => makeLayer('retro', 'Retro TV frames, purple', { layout: 'four', color2: '#9b5cff' })
  },
  {
    id: 'retro-frame-one',
    group: 'Overlays',
    name: 'Retro TV frame',
    description: 'One white screen with green inside walls, to move and size',
    art: 'radial-gradient(ellipse 14% 12% at 27% 32%, #05040a 0 78%, #3ddc97 80% 88%, #fff 90% 100%, transparent 100%), radial-gradient(ellipse 14% 12% at 73% 68%, #05040a 0 78%, #3ddc97 80% 88%, #fff 90% 100%, transparent 100%), #05040a',
    make: () =>
      makeLayer('retro', 'Retro TV frame', { layout: 'one', color2: '#3ddc97', x: 0.32, y: 0.36 })
  },
  {
    id: 'retro-flowers',
    group: 'Flowers & trees',
    name: 'Flower power',
    description: 'Flat 60s daisies in orange, yellow and pink, floating up and spinning',
    art: 'radial-gradient(circle at 30% 40%, #ffd23f 0 6%, #ff7a1a 7% 16%, transparent 17%), radial-gradient(circle at 70% 62%, #ff7a1a 0 6%, #ff4fa3 7% 16%, transparent 17%), #120f22',
    make: () =>
      makeLayer('retro', 'Flower power', {
        design: 'flowers',
        color: '#ff7a1a',
        color2: '#ffd23f',
        color3: '#ff4fa3',
        count: 14
      })
  },
  {
    id: 'tree-palm',
    group: 'Flowers & trees',
    name: 'Palm tree',
    description: 'A green palm with coconuts, swaying in the breeze',
    art: 'radial-gradient(ellipse 34% 20% at 50% 35%, #3ddc97 0 70%, transparent 74%), linear-gradient(90deg, transparent 48%, #a8693a 48% 52%, transparent 52%), #120f22',
    make: () =>
      makeLayer('flower', 'Palm tree', {
        flower: 'palm',
        color: '#3ddc97',
        color2: '#0f7a4d',
        leafColor: '#b9743f',
        centerColor: '#7a4420',
        petals: 11,
        pulse: 0,
        size: 0.9
      })
  },
  {
    id: 'tree-palm-neon',
    group: 'Flowers & trees',
    name: 'Neon palm',
    description: 'A palm tree in glowing cyan and pink lines',
    art: 'radial-gradient(ellipse 34% 20% at 50% 35%, #3ff0ff 0 70%, transparent 74%), linear-gradient(90deg, transparent 48%, #a8693a 48% 52%, transparent 52%), #120f22',
    make: () =>
      makeLayer('flower', 'Neon palm', {
        flower: 'palm',
        color: '#3ff0ff',
        color2: '#0f7a4d',
        leafColor: '#ff2fa6',
        centerColor: '#ffd23f',
        petals: 8,
        pulse: 0,
        style: 'neon',
        glow: 0.7,
        size: 0.9
      })
  },
  {
    id: 'tree-palm-row',
    group: 'Flowers & trees',
    name: 'Palm beach',
    description: 'A row of palm trees along the ground, all swaying',
    art: 'radial-gradient(ellipse 34% 20% at 50% 35%, #3ddc97 0 70%, transparent 74%), linear-gradient(90deg, transparent 48%, #a8693a 48% 52%, transparent 52%), #120f22',
    make: () =>
      makeLayer('flower', 'Palm beach', {
        flower: 'palm',
        color: '#3ddc97',
        color2: '#0f7a4d',
        leafColor: '#b9743f',
        centerColor: '#7a4420',
        petals: 11,
        pulse: 0,
        count: 6,
        spread: 1,
        size: 0.75,
        y: 0.62
      })
  },
  {
    id: 'pixel-star',
    group: '8-bit',
    name: 'Star',
    description: 'A yellow star, in chunky pixels',
    art: 'repeating-conic-gradient(#ffd23f 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit star', { sprite: 'star', color: '#ffd23f' })
  },
  {
    id: 'pixel-heart',
    group: '8-bit',
    name: 'Heart',
    description: 'A red heart, in chunky pixels',
    art: 'repeating-conic-gradient(#ff2f5a 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit heart', { sprite: 'heart', color: '#ff2f5a' })
  },
  {
    id: 'pixel-flower',
    group: '8-bit',
    name: 'Flower',
    description: 'A pink flower with a yellow middle, swaying, in chunky pixels',
    art: 'repeating-conic-gradient(#ff4fa3 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () =>
      makeLayer('pixel', '8-bit flower', { sprite: 'flower', color: '#ff4fa3', color2: '#ffd23f' })
  },
  {
    id: 'pixel-sun',
    group: '8-bit',
    name: 'Sun',
    description: 'A smiling sun whose rays blink, in chunky pixels',
    art: 'repeating-conic-gradient(#ffd23f 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () =>
      makeLayer('pixel', '8-bit sun', { sprite: 'sun', color: '#ffd23f', color2: '#ff7a1a' })
  },
  {
    id: 'pixel-cloud',
    group: '8-bit',
    name: 'Cloud',
    description: 'A fluffy white cloud, in chunky pixels',
    art: 'repeating-conic-gradient(#ffffff 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit cloud', { sprite: 'cloud', color: '#ffffff', size: 0.25 })
  },
  {
    id: 'pixel-moon',
    group: '8-bit',
    name: 'Moon',
    description: 'A crescent moon, in chunky pixels',
    art: 'repeating-conic-gradient(#fff3b0 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit moon', { sprite: 'moon', color: '#fff3b0' })
  },
  {
    id: 'pixel-bolt',
    group: '8-bit',
    name: 'Lightning bolt',
    description: 'A yellow lightning bolt, in chunky pixels',
    art: 'repeating-conic-gradient(#ffd23f 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit lightning bolt', { sprite: 'bolt', color: '#ffd23f' })
  },
  {
    id: 'pixel-gem',
    group: '8-bit',
    name: 'Gem',
    description: 'A shiny cyan gem, in chunky pixels',
    art: 'repeating-conic-gradient(#3ff0ff 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit gem', { sprite: 'gem', color: '#3ff0ff' })
  },
  {
    id: 'pixel-coin',
    group: '8-bit',
    name: 'Coin',
    description: 'A gold coin that spins, in chunky pixels',
    art: 'repeating-conic-gradient(#ffc83d 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit coin', { sprite: 'coin', color: '#ffc83d' })
  },
  {
    id: 'pixel-note',
    group: '8-bit',
    name: 'Music note',
    description: 'A pink music note, in chunky pixels',
    art: 'repeating-conic-gradient(#ff2fa6 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit music note', { sprite: 'note', color: '#ff2fa6' })
  },
  {
    id: 'pixel-sparkle',
    group: '8-bit',
    name: 'Sparkle',
    description: 'A white sparkle that twinkles, in chunky pixels',
    art: 'repeating-conic-gradient(#ffffff 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit sparkle', { sprite: 'sparkle', color: '#ffffff' })
  },
  {
    id: 'pixel-smiley',
    group: '8-bit',
    name: 'Smiley',
    description: 'A smiley face that blinks, in chunky pixels',
    art: 'repeating-conic-gradient(#ffd23f 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit smiley', { sprite: 'smiley', color: '#ffd23f' })
  },
  {
    id: 'pixel-rainbow',
    group: '8-bit',
    name: 'Rainbow',
    description: 'A rainbow arch, in chunky pixels',
    art: 'repeating-conic-gradient(#ffffff 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () =>
      makeLayer('pixel', '8-bit rainbow', { sprite: 'rainbow', color: '#ffffff', size: 0.25 })
  },
  {
    id: 'pixel-tree',
    group: '8-bit',
    name: 'Tree',
    description: 'A round green tree, in chunky pixels',
    art: 'repeating-conic-gradient(#3ddc5a 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit tree', { sprite: 'tree', color: '#3ddc5a' })
  },
  {
    id: 'pixel-circle',
    group: '8-bit',
    name: 'Circle',
    description: 'A pixel circle, in chunky pixels',
    art: 'repeating-conic-gradient(#3ff0ff 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit circle', { sprite: 'circle', color: '#3ff0ff' })
  },
  {
    id: 'pixel-square',
    group: '8-bit',
    name: 'Square',
    description: 'A pixel square, in chunky pixels',
    art: 'repeating-conic-gradient(#ff7a1a 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit square', { sprite: 'square', color: '#ff7a1a' })
  },
  {
    id: 'pixel-triangle',
    group: '8-bit',
    name: 'Triangle',
    description: 'A pixel triangle, in chunky pixels',
    art: 'repeating-conic-gradient(#9b5cff 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit triangle', { sprite: 'triangle', color: '#9b5cff' })
  },
  {
    id: 'pixel-diamond',
    group: '8-bit',
    name: 'Diamond',
    description: 'A pixel diamond, in chunky pixels',
    art: 'repeating-conic-gradient(#ff2fa6 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit diamond', { sprite: 'diamond', color: '#ff2fa6' })
  },
  {
    id: 'pixel-plus',
    group: '8-bit',
    name: 'Plus',
    description: 'A pixel plus sign, in chunky pixels',
    art: 'repeating-conic-gradient(#3ddc5a 0 25%, #120f22 0 50%) 0 0 / 12px 12px',
    make: () => makeLayer('pixel', '8-bit plus', { sprite: 'plus', color: '#3ddc5a' })
  },
  {
    id: 'pixel-star-sky',
    group: '8-bit',
    name: 'Twinkling star sky',
    description: 'Little pixel stars blinking all over',
    art: 'repeating-conic-gradient(#ffffff55 0 25%, #1b3fa0 0 50%) 0 0 / 10px 10px',
    make: () =>
      makeLayer('pixel', 'Twinkling star sky', {
        sprite: 'star',
        count: 24,
        motion: 'twinkle',
        size: 0.06
      })
  },
  {
    id: 'pixel-hearts',
    group: '8-bit',
    name: 'Floating hearts',
    description: 'Pixel hearts drifting up the frame',
    art: 'repeating-conic-gradient(#ffffff55 0 25%, #1b3fa0 0 50%) 0 0 / 10px 10px',
    make: () =>
      makeLayer('pixel', 'Floating hearts', {
        sprite: 'heart',
        count: 12,
        motion: 'drift',
        size: 0.08,
        color: '#ff2f5a'
      })
  },
  {
    id: 'pixel-clouds',
    group: '8-bit',
    name: 'Drifting clouds',
    description: 'Pixel clouds drifting across',
    art: 'repeating-conic-gradient(#ffffff55 0 25%, #1b3fa0 0 50%) 0 0 / 10px 10px',
    make: () =>
      makeLayer('pixel', 'Drifting clouds', {
        sprite: 'cloud',
        count: 6,
        motion: 'drift',
        size: 0.16,
        color: '#ffffff'
      })
  },
  {
    id: 'pixel-sparkles',
    group: '8-bit',
    name: 'Sparkles',
    description: 'White pixel sparkles twinkling',
    art: 'repeating-conic-gradient(#ffffff55 0 25%, #1b3fa0 0 50%) 0 0 / 10px 10px',
    make: () =>
      makeLayer('pixel', 'Sparkles', {
        sprite: 'sparkle',
        count: 18,
        motion: 'twinkle',
        size: 0.06,
        color: '#ffffff'
      })
  },
  {
    id: 'pixel-notes',
    group: '8-bit',
    name: 'Floating notes',
    description: 'Pink pixel music notes drifting up',
    art: 'repeating-conic-gradient(#ffffff55 0 25%, #1b3fa0 0 50%) 0 0 / 10px 10px',
    make: () =>
      makeLayer('pixel', 'Floating notes', {
        sprite: 'note',
        count: 10,
        motion: 'drift',
        size: 0.09,
        color: '#ff2fa6'
      })
  }
]
