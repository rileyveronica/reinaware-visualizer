// Which controls the Properties panel shows for each kind of layer.
import { hasSound, isMuted } from './sound'
import {
  clipEdges,
  clipsOf,
  CORNERED_SHAPES,
  FADE_DEFAULT,
  project,
  type Layer,
  type LayerKind
} from './project.svelte'
import { FLOWER_TYPES, SIDE_VIEW } from './flowers'
import { FRACTAL_TYPES, FULL_FRAME } from './fractals'
import { ANTLER_TYPES } from './antlers'
import { CROWN_TYPES, WING_TYPES } from './regalia'
import { WIRE_MODELS } from './wire3d'
import { LANDSCAPE_TYPES } from './landscape'
import { FLY_SCENES, TUNNEL_SHAPES, sceneGroup } from './flythrough'
import { CROP_TYPES } from './crop'
import { SEA_TYPES } from './sea'
import { RETRO_TYPES } from './retro'
import { PIXEL_TWO_COLOR, PIXEL_TYPES } from './pixel'
import { FX_TYPES } from './fx'
import { CODE_STYLES } from './codescroll'
import {
  DECO_DESIGNS,
  NOUVEAU_DESIGNS,
  ORNAMENT_PIECES,
  isNouveau,
  ornamentTurns
} from './ornaments'
import { BAR_STYLES, CIRCUIT_PIECES, CIRCUIT_TYPES, CORNER_STYLES, canRotate } from './circuits'

/** A fly-through with Fill at 0 in the neon look: lines only, no background or haze. */
const flyWireframe = (l: Layer): boolean => l.props.look !== 'solid' && Number(l.props.fill) <= 0

type Base = {
  key: string
  label: string
  showIf?: (layer: Layer) => boolean
  /** Shown in the Colors block, with the colors it belongs to. Color pickers always are. */
  inColors?: true
}

export type Control = Base &
  (
    | {
        type: 'slider'
        min: number
        max: number
        step: number
        percent?: boolean
        unit?: string
        /** Shown (and used) when the layer doesn't have this setting yet. */
        fallback?: number
      }
    | { type: 'color' }
    | {
        type: 'segment'
        options: { label: string; value: string | number }[]
        /** Shown as picked when the layer doesn't have this setting yet. */
        fallback?: string | number
      }
    | { type: 'select'; options: { label: string; value: string }[] }
    | { type: 'text' }
    | { type: 'font' }
    | { type: 'filter' }
  )

const blend: Control = {
  type: 'select',
  key: 'blend',
  label: 'Blend mode',
  options: [
    { label: 'Normal', value: 'source-over' },
    { label: 'Screen', value: 'screen' },
    { label: 'Add (lighter)', value: 'lighter' },
    { label: 'Overlay', value: 'overlay' },
    { label: 'Multiply', value: 'multiply' }
  ]
}

const opacity: Control = {
  type: 'slider',
  key: 'opacity',
  label: 'Opacity',
  min: 0,
  max: 1,
  step: 0.01,
  percent: true
}

/** Every visible layer can pulse on the beat. */
const pulse: Control[] = [
  {
    type: 'slider',
    key: 'pulse',
    label: 'Pulse on beat',
    min: 0,
    max: 1,
    step: 0.01,
    percent: true
  },
  {
    type: 'segment',
    key: 'every',
    label: 'Pulse timing',
    showIf: (l) => Number(l.props.pulse) > 0,
    options: [
      { label: 'Double time', value: 0.5 },
      { label: 'Every beat', value: 1 },
      { label: 'Half time', value: 2 },
      { label: 'Every bar', value: 4 }
    ]
  }
]

const isFree = (l: Layer): boolean => l.props.fit === 'free'
const isFlipbook = (l: Layer): boolean => Boolean(l.props.frames)
const isVideo = (l: Layer): boolean => String(l.props.assetId).length > 0 && l.props.isVideo === 1

const hasFilter = (l: Layer): boolean => !!l.props.filter && l.props.filter !== 'none'

const isJelly = (l: Layer): boolean => l.props.creature === 'jellyfish'
const pumps = (l: Layer): boolean => isJelly(l) || l.props.creature === 'squid'
const isPalm = (l: Layer): boolean => l.props.flower === 'palm'
const many = (l: Layer): boolean => Number(l.props.count) > 1
const design =
  (...names: string[]) =>
  (l: Layer): boolean =>
    names.includes(String(l.props.design))

const fxIs =
  (...names: string[]) =>
  (l: Layer): boolean =>
    names.includes(String(l.props.fx))

export const CONTROLS: Record<LayerKind, Control[]> = {
  code: [
    { type: 'select', key: 'style', label: 'Code', options: CODE_STYLES },
    {
      type: 'segment',
      key: 'direction',
      label: 'Scrolls',
      options: [
        { label: 'Up', value: 'up' },
        { label: 'Down', value: 'down' }
      ]
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0.1, max: 5, step: 0.05, unit: '×' },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'One color', value: 'one' },
        { label: 'Pink hearts', value: 'mix' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Code color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'slider',
      key: 'size',
      label: 'Text size',
      min: 0.012,
      max: 0.1,
      step: 0.001,
      percent: true
    },
    {
      type: 'slider',
      key: 'density',
      label: 'How full',
      min: 0.2,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'seed',
      label: 'Variation (try other numbers)',
      min: 1,
      max: 100,
      step: 1
    },
    ...pulse,
    blend,
    opacity
  ],
  snow: [
    {
      type: 'segment',
      key: 'grain',
      label: 'Grain',
      options: [
        { label: 'Fine', value: 'fine' },
        { label: 'Medium', value: 'medium' },
        { label: 'Coarse', value: 'coarse' }
      ]
    },
    {
      type: 'slider',
      key: 'soft',
      label: 'Softness',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      fallback: 0.6
    },
    { type: 'color', key: 'color', label: 'Snow color' },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0.1, max: 2, step: 0.05, unit: '×' },
    { type: 'slider', key: 'flicker', label: 'Flicker', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'roll',
      label: 'Rolling bar',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'scanlines',
      label: 'Scan lines',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    ...pulse,
    blend,
    opacity
  ],
  lasers: [
    {
      type: 'select',
      key: 'mode',
      label: 'Show',
      options: [
        { label: 'Together', value: 'sweep' },
        { label: 'Cross', value: 'cross' },
        { label: 'Wave', value: 'wave' }
      ]
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Rainbow', value: 'rainbow' },
        { label: 'RGB', value: 'rgb' },
        { label: 'One color', value: 'one' }
      ]
    },
    { type: 'color', key: 'color', label: 'Laser color' },
    { type: 'slider', key: 'lasers', label: 'Lasers', min: 1, max: 12, step: 1 },
    { type: 'slider', key: 'beams', label: 'Beams each', min: 1, max: 7, step: 1 },
    {
      type: 'slider',
      key: 'spread',
      label: 'Fan width',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'tiltFrom',
      label: 'Swing from',
      min: 0,
      max: 70,
      step: 1,
      unit: '°'
    },
    {
      type: 'slider',
      key: 'tiltTo',
      label: 'Swing to',
      min: 0,
      max: 70,
      step: 1,
      unit: '°'
    },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Beam thickness',
      min: 1,
      max: 4,
      step: 0.1,
      unit: '×'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'side',
      label: 'Side to side',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0.25, max: 2, step: 0.05, unit: '×' },
    {
      type: 'slider',
      key: 'stageY',
      label: 'Lasers from top',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'dark',
      label: 'Black background',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    blend,
    opacity
  ],
  bars: [
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Classic', value: 'classic' },
        { label: 'Bars only', value: 'simple' }
      ]
    },
    {
      type: 'segment',
      key: 'level',
      inColors: true,
      label: 'Colors',
      options: [
        { label: 'Soft', value: 'classic' },
        { label: 'Bright', value: 'full' }
      ]
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0.1, max: 2, step: 0.05, unit: '×' },
    { type: 'slider', key: 'flicker', label: 'Flicker', min: 0, max: 1, step: 0.01, percent: true },
    { type: 'slider', key: 'wobble', label: 'Wobble', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'roll',
      label: 'Rolling bar',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'scanlines',
      label: 'Scan lines',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    ...pulse,
    blend,
    opacity
  ],
  city: [
    {
      type: 'select',
      key: 'view',
      label: 'View',
      options: [
        { label: 'Waterfront', value: 'waterfront' },
        { label: 'Down the street', value: 'street' },
        { label: 'Between the towers', value: 'air' },
        { label: 'Skyline', value: 'skyline' }
      ]
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0, max: 4, step: 0.05, unit: '×' },
    {
      type: 'slider',
      key: 'height',
      label: 'Building height',
      min: 0.4,
      max: 2,
      step: 0.05,
      unit: '×'
    },
    {
      type: 'slider',
      key: 'windows',
      label: 'Lit windows',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'signs',
      label: 'Neon signs',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'cars', label: 'Air cars', min: 0, max: 1, step: 0.01, percent: true },
    { type: 'slider', key: 'rain', label: 'Rain', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'segment',
      key: 'colors',
      label: 'Neon colors',
      options: [
        { label: 'Two neons', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    { type: 'color', key: 'color', label: 'Neon color' },
    { type: 'color', key: 'color2', label: 'Second neon color' },
    { type: 'color', key: 'color3', label: 'Window light' },
    { type: 'color', key: 'hazeColor', label: 'Night haze' },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    blend,
    opacity
  ],
  cyber: [
    {
      type: 'segment',
      key: 'camera',
      label: 'Camera',
      options: [
        { label: 'Down the street', value: 'street' },
        { label: 'Flying over', value: 'fly' }
      ]
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0, max: 4, step: 0.05, unit: '×' },
    {
      type: 'slider',
      key: 'density',
      label: 'How many towers',
      min: 0.1,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'height',
      label: 'Tower height',
      min: 0.3,
      max: 3,
      step: 0.05,
      unit: '×'
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Two neons', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Towers',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    { type: 'color', key: 'color2', label: 'Grid and horizon' },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'segment',
      key: 'background',
      label: 'Night sky',
      options: [
        { label: 'On', value: 1 },
        { label: 'Off (see-through)', value: 0 }
      ]
    },
    blend,
    opacity
  ],
  pixel: [
    { type: 'select', key: 'sprite', label: 'Picture', options: PIXEL_TYPES },
    { type: 'slider', key: 'count', label: 'How many', min: 1, max: 40, step: 1 },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Float', value: 'float' },
        { label: 'Drift', value: 'drift' },
        { label: 'Twinkle', value: 'twinkle' },
        { label: 'Still', value: 'static' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'color',
      key: 'color',
      label: 'Color',
      showIf: (l) => l.props.sprite !== 'rainbow'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Second color',
      showIf: (l) => PIXEL_TWO_COLOR.includes(String(l.props.sprite))
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.03, max: 1, step: 0.01, percent: true },
    {
      type: 'segment',
      key: 'outline',
      label: 'Outline',
      options: [
        { label: 'On', value: 1 },
        { label: 'Off', value: 0 }
      ]
    },
    {
      type: 'color',
      key: 'ink',
      label: 'Outline color',
      showIf: (l) => Number(l.props.outline) !== 0
    },
    {
      type: 'slider',
      key: 'seed',
      label: 'Arrangement (try other numbers)',
      min: 1,
      max: 100,
      step: 1,
      showIf: many
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  fx: [
    { type: 'select', key: 'fx', label: 'Effect', options: FX_TYPES },
    {
      type: 'text',
      key: 'text',
      label: 'Credits (put / between lines)',
      showIf: fxIs('credits')
    },
    { type: 'font', key: 'font', label: 'Font', showIf: fxIs('credits') },
    {
      type: 'slider',
      key: 'count',
      label: 'Flares',
      min: 1,
      max: 30,
      step: 1,
      showIf: fxIs('flares')
    },
    {
      type: 'slider',
      key: 'count',
      label: 'Light spots',
      min: 5,
      max: 120,
      step: 1,
      showIf: fxIs('disco')
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      showIf: fxIs('flares', 'disco'),
      options: [
        { label: 'One color', value: 'one' },
        { label: 'Mixed neon', value: 'mix' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Color',
      showIf: (l) =>
        l.props.fx === 'credits' || (fxIs('flares', 'disco')(l) && l.props.colors !== 'mix')
    },
    {
      type: 'slider',
      key: 'size',
      label: 'Size',
      min: 0.03,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: fxIs('flares', 'disco')
    },
    {
      type: 'slider',
      key: 'size',
      label: 'Text size',
      min: 0.03,
      max: 0.3,
      step: 0.005,
      percent: true,
      showIf: fxIs('credits')
    },
    {
      type: 'slider',
      key: 'amount',
      inColors: true,
      label: 'Extra color',
      min: 0,
      max: 2,
      step: 0.01,
      percent: true,
      showIf: fxIs('rainbow')
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: fxIs('disco', 'rainbow', 'credits')
    },
    {
      type: 'slider',
      key: 'outline',
      label: 'Outline',
      min: 0,
      max: 2,
      step: 0.01,
      percent: true,
      showIf: fxIs('credits')
    },
    {
      type: 'color',
      key: 'outlineColor',
      label: 'Outline color',
      showIf: (l) => l.props.fx === 'credits' && Number(l.props.outline) > 0
    },
    {
      type: 'slider',
      key: 'glow',
      label: 'Glow',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: fxIs('credits')
    },
    {
      type: 'color',
      key: 'glowColor',
      label: 'Glow color',
      showIf: (l) => l.props.fx === 'credits' && Number(l.props.glow) > 0
    },
    {
      type: 'slider',
      key: 'seed',
      label: 'Arrangement (try other numbers)',
      min: 1,
      max: 100,
      step: 1,
      showIf: fxIs('flares', 'disco')
    },
    {
      type: 'slider',
      key: 'pulse',
      label: 'Beat kick',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: fxIs('rainbow')
    },
    {
      type: 'segment',
      key: 'every',
      label: 'Timing',
      showIf: fxIs('flares', 'disco', 'rainbow'),
      options: [
        { label: 'Double time', value: 0.5 },
        { label: 'Every beat', value: 1 },
        { label: 'Half time', value: 2 },
        { label: 'Every bar', value: 4 }
      ]
    },
    opacity
  ],
  sea: [
    { type: 'select', key: 'creature', label: 'Creature', options: SEA_TYPES },
    { type: 'slider', key: 'count', label: 'How many', min: 1, max: 12, step: 1 },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Swim across', value: 'swim' },
        { label: 'Float in place', value: 'float' },
        { label: 'Still', value: 'static' }
      ]
    },
    {
      type: 'segment',
      key: 'direction',
      label: 'Facing',
      // A starfish looks the same both ways, so this only matters when it's going somewhere.
      showIf: (l) => !isJelly(l) && (l.props.creature !== 'starfish' || l.props.motion === 'swim'),
      options: [
        { label: 'Right', value: 'right' },
        { label: 'Left', value: 'left' }
      ]
    },
    {
      type: 'segment',
      key: 'pump',
      label: 'Pumps',
      showIf: (l) => pumps(l) && l.props.motion !== 'static',
      options: [
        { label: 'Steadily', value: 'steady' },
        { label: 'On the beat', value: 'beat' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      showIf: many,
      options: [
        { label: 'One color', value: 'one' },
        { label: 'Mixed neon', value: 'mix' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Neon color',
      showIf: (l) => !many(l) || l.props.colors !== 'mix'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Accent color',
      showIf: (l) => !many(l) || l.props.colors !== 'mix'
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.05, max: 0.8, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'fill', label: 'Fill', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'seed',
      label: 'Arrangement (try other numbers)',
      min: 1,
      max: 100,
      step: 1,
      showIf: many
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'glowBeat',
      label: 'Glow on beat',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    ...pulse,
    blend,
    opacity
  ],
  retro: [
    { type: 'select', key: 'design', label: 'Design', options: RETRO_TYPES },
    {
      type: 'segment',
      key: 'layout',
      label: 'Frames',
      showIf: design('frames'),
      options: [
        { label: 'Five', value: 'five' },
        { label: 'Four corners', value: 'four' },
        { label: 'One', value: 'one' }
      ]
    },
    { type: 'color', key: 'color', label: 'Frame color', showIf: design('frames') },
    { type: 'color', key: 'color2', label: 'Inside wall color', showIf: design('frames') },
    { type: 'color', key: 'color', label: 'Flower color 1', showIf: design('flowers') },
    { type: 'color', key: 'color2', label: 'Flower color 2', showIf: design('flowers') },
    { type: 'color', key: 'color3', label: 'Flower color 3', showIf: design('flowers') },
    {
      type: 'slider',
      key: 'count',
      label: 'Flowers',
      min: 1,
      max: 40,
      step: 1,
      showIf: design('flowers')
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.4, max: 2, step: 0.01, percent: true },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Moving', value: 'move' },
        { label: 'Still', value: 'static' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'slider',
      key: 'seed',
      label: 'Arrangement (try other numbers)',
      min: 1,
      max: 100,
      step: 1,
      showIf: design('flowers')
    },
    ...pulse,
    blend,
    opacity
  ],
  blank: [opacity, ...pulse],
  media: [
    {
      type: 'segment',
      key: 'fps',
      label: 'Flipbook speed (drawings a second)',
      showIf: isFlipbook,
      options: [
        { label: '4', value: 4 },
        { label: '6', value: 6 },
        { label: '8', value: 8 },
        { label: '12', value: 12 }
      ]
    },
    {
      type: 'segment',
      key: 'flipOn',
      label: 'Next drawing',
      showIf: isFlipbook,
      options: [
        { label: 'At that speed', value: 'time' },
        { label: 'Every beat', value: 'beat' },
        { label: 'Half beat', value: 'half' }
      ]
    },
    {
      type: 'segment',
      key: 'flipMode',
      label: 'Play',
      showIf: isFlipbook,
      options: [
        { label: 'Loop', value: 'loop' },
        { label: 'Back and forth', value: 'bounce' },
        { label: 'Once', value: 'once' }
      ]
    },
    {
      type: 'segment',
      key: 'fit',
      label: 'Placement',
      options: [
        { label: 'Free', value: 'free' },
        { label: 'Fill frame', value: 'cover' },
        { label: 'Fit frame', value: 'contain' }
      ]
    },
    {
      type: 'slider',
      key: 'scale',
      label: 'Size',
      min: 0.05,
      max: 2,
      step: 0.01,
      percent: true,
      showIf: isFree
    },
    {
      type: 'slider',
      key: 'rotation',
      label: 'Tilt',
      min: -180,
      max: 180,
      step: 1,
      unit: '°',
      showIf: isFree
    },
    {
      type: 'slider',
      key: 'cropX',
      label: 'Show: left ↔ right',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.fit === 'cover'
    },
    {
      type: 'slider',
      key: 'cropY',
      label: 'Show: top ↔ bottom',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.fit === 'cover'
    },
    { type: 'filter', key: 'filter', inColors: true, label: 'Filter' },
    {
      type: 'slider',
      key: 'filterAmount',
      inColors: true,
      label: 'Filter strength',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: hasFilter
    },
    {
      type: 'color',
      key: 'filterColor1',
      label: 'Shadow color',
      showIf: (l) => l.props.filter === 'duotone'
    },
    {
      type: 'color',
      key: 'filterColor2',
      label: 'Highlight color',
      showIf: (l) => l.props.filter === 'duotone'
    },
    {
      type: 'color',
      key: 'filterColor2',
      label: 'Neon color for gray edges',
      showIf: (l) => l.props.filter === 'neon'
    },
    {
      type: 'segment',
      key: 'recolor',
      inColors: true,
      label: 'Line color',
      options: [
        { label: 'Original', value: 0 },
        { label: 'Recolor', value: 1 }
      ]
    },
    {
      type: 'color',
      key: 'inkColor',
      label: 'New color',
      showIf: (l) => Number(l.props.recolor) === 1
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'glowBeat',
      label: 'Glow on beat',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'color',
      key: 'glowColor',
      label: 'Glow color',
      showIf: (l) =>
        Number(l.props.recolor) !== 1 && (Number(l.props.glow) > 0 || Number(l.props.glowBeat) > 0)
    },
    {
      type: 'slider',
      key: 'float',
      label: 'Float up and down',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'floatSide',
      label: 'Float side to side',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'floatSpeed',
      label: 'Float speed',
      min: 0.25,
      max: 3,
      step: 0.05,
      unit: '×',
      showIf: (l) => Number(l.props.float) > 0 || Number(l.props.floatSide) > 0
    },
    ...pulse,
    opacity,
    blend,
    {
      type: 'segment',
      key: 'muted',
      label: "The video's sound",
      options: [
        { label: 'On', value: 0 },
        { label: 'Muted', value: 1 }
      ],
      fallback: 1,
      showIf: hasSound
    },
    {
      type: 'slider',
      key: 'volume',
      label: 'Volume',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      fallback: 1,
      showIf: (l) => hasSound(l) && !isMuted(l)
    },
    {
      type: 'segment',
      key: 'loop',
      label: 'When the video runs out',
      options: [
        { label: 'Play once', value: 0 },
        { label: 'Loop', value: 1 }
      ],
      fallback: 1,
      showIf: (l) => isVideo(l) && !project.flipbook
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Video speed',
      min: 0.25,
      max: 2,
      step: 0.05,
      unit: '×',
      // A flipbook's background video plays at its own speed, in step with the drawings.
      showIf: (l) => isVideo(l) && !project.flipbook
    }
  ],
  pulse: [
    {
      type: 'segment',
      key: 'shape',
      label: 'Shape',
      options: [
        { label: 'Ring', value: 'ring' },
        { label: 'Glow orb', value: 'orb' }
      ]
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.05, max: 1.2, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Thickness',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.shape === 'ring'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    { type: 'color', key: 'color', label: 'Color' },
    blend,
    opacity
  ],
  text: [
    { type: 'text', key: 'text', label: 'Text' },
    { type: 'font', key: 'font', label: 'Font' },
    {
      type: 'segment',
      key: 'italic',
      label: 'Style',
      options: [
        { label: 'Normal', value: 0 },
        { label: 'Italic', value: 1 }
      ]
    },
    {
      type: 'segment',
      key: 'bold',
      label: 'Weight',
      options: [
        { label: 'Normal', value: 0 },
        { label: 'Bold', value: 1 }
      ]
    },
    {
      type: 'segment',
      key: 'direction',
      label: 'Direction',
      options: [
        { label: 'Across', value: 'across' },
        { label: 'Down', value: 'down' },
        { label: 'Up', value: 'up' },
        { label: 'Stacked', value: 'stacked' }
      ]
    },
    {
      type: 'slider',
      key: 'size',
      label: 'Size',
      min: 0.02,
      max: 0.25,
      step: 0.001,
      percent: true
    },
    {
      type: 'slider',
      key: 'spacing',
      label: 'Letter spacing',
      min: -0.05,
      max: 0.5,
      step: 0.01,
      percent: true
    },
    { type: 'color', key: 'color', label: 'Font color' },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'color',
      key: 'glowColor',
      label: 'Glow color',
      showIf: (l) => Number(l.props.glow) > 0
    },
    { type: 'slider', key: 'outline', label: 'Outline', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'color',
      key: 'outlineColor',
      label: 'Outline color',
      showIf: (l) => Number(l.props.outline) > 0
    },
    {
      type: 'slider',
      key: 'float',
      label: 'Float up and down',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'floatSide',
      label: 'Float side to side',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'floatSpeed',
      label: 'Float speed',
      min: 0.25,
      max: 3,
      step: 0.05,
      unit: '×',
      showIf: (l) => Number(l.props.float) > 0 || Number(l.props.floatSide) > 0
    },
    ...pulse,
    opacity
  ],
  narration: [
    {
      type: 'segment',
      key: 'muted',
      label: 'Sound',
      options: [
        { label: 'On', value: 0 },
        { label: 'Muted', value: 1 }
      ]
    },
    {
      type: 'slider',
      key: 'volume',
      label: 'Volume',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => !isMuted(l)
    },
    {
      type: 'slider',
      key: 'fade',
      label: 'Fade in and out',
      min: 0,
      max: 3,
      step: 0.05,
      unit: ' s'
    }
  ],
  captions: [
    { type: 'font', key: 'font', label: 'Font' },
    { type: 'slider', key: 'size', label: 'Size', min: 0.02, max: 0.2, step: 0.001, percent: true },
    {
      type: 'segment',
      key: 'italic',
      label: 'Style',
      options: [
        { label: 'Normal', value: 0 },
        { label: 'Italic', value: 1 }
      ]
    },
    {
      type: 'segment',
      key: 'bold',
      label: 'Weight',
      options: [
        { label: 'Normal', value: 0 },
        { label: 'Bold', value: 1 }
      ]
    },
    { type: 'color', key: 'color', label: 'Font color' },
    { type: 'slider', key: 'outline', label: 'Outline', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'color',
      key: 'outlineColor',
      label: 'Outline color',
      showIf: (l) => Number(l.props.outline) > 0
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'color',
      key: 'glowColor',
      label: 'Glow color',
      showIf: (l) => Number(l.props.glow) > 0
    },
    ...pulse,
    opacity
  ],
  lyrics: [
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Across', value: 'across' },
        { label: 'Roll up', value: 'scroll' },
        { label: 'Karaoke', value: 'karaoke' },
        { label: 'One line', value: 'line' }
      ]
    },
    { type: 'font', key: 'font', label: 'Font' },
    { type: 'slider', key: 'size', label: 'Size', min: 0.02, max: 0.2, step: 0.001, percent: true },
    { type: 'color', key: 'color', label: 'Words color' },
    {
      type: 'color',
      key: 'highlight',
      label: 'Sung words color',
      showIf: (l) => l.props.style !== 'line'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'color',
      key: 'glowColor',
      label: 'Glow color',
      showIf: (l) => Number(l.props.glow) > 0
    },
    ...pulse,
    opacity
  ],
  shape: [
    {
      type: 'select',
      key: 'shape',
      label: 'Shape',
      options: [
        { label: 'Circle', value: 'circle' },
        { label: 'Square / rectangle', value: 'square' },
        { label: 'Triangle', value: 'triangle' },
        { label: '5-point star', value: 'star' },
        { label: 'Diamond', value: 'diamond' },
        { label: 'Hexagon', value: 'hexagon' },
        { label: 'Octagon', value: 'octagon' },
        { label: 'Heart', value: 'heart' },
        { label: 'Ladder', value: 'ladder' },
        { label: 'Line', value: 'line' }
      ]
    },
    {
      type: 'segment',
      key: 'fill',
      label: 'Fill',
      showIf: (l) => l.props.shape !== 'line' && l.props.shape !== 'ladder',
      options: [
        { label: 'Filled', value: 1 },
        { label: 'Outline only', value: 0 }
      ]
    },
    {
      type: 'slider',
      key: 'round',
      label: 'Corner roundness',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => CORNERED_SHAPES.includes(String(l.props.shape))
    },
    {
      type: 'color',
      key: 'fillColor',
      label: 'Fill color',
      showIf: (l) => Number(l.props.fill) === 1 && l.props.shape !== 'line'
    },
    {
      type: 'slider',
      key: 'shade',
      label: '3D shading',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => Number(l.props.fill) === 1 && l.props.shape !== 'line'
    },
    {
      type: 'slider',
      key: 'stroke',
      label: 'Outline / line thickness',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'color',
      key: 'strokeColor',
      label: 'Outline / line color',
      showIf: (l) => Number(l.props.stroke) > 0
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'w',
      label: 'Width / length',
      min: 0.02,
      max: 1.5,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'h',
      label: 'Height',
      min: 0.02,
      max: 1.5,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.shape !== 'line'
    },
    {
      type: 'slider',
      key: 'perspective',
      label: 'Perspective (− wide at top, + wide at bottom)',
      min: -1,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.shape !== 'line'
    },
    {
      type: 'slider',
      key: 'rungs',
      label: 'Rungs',
      min: 1,
      max: 30,
      step: 1,
      showIf: (l) => l.props.shape === 'ladder'
    },
    { type: 'slider', key: 'rotation', label: 'Rotation', min: -180, max: 180, step: 1, unit: '°' },
    ...pulse,
    opacity,
    blend
  ],
  math: [
    {
      type: 'segment',
      key: 'layout',
      label: 'Layout',
      options: [
        { label: 'Ring', value: 'ring' },
        { label: 'Nested', value: 'nested' },
        { label: 'Tunnel', value: 'tunnel' },
        { label: 'Spiral', value: 'spiral' }
      ]
    },
    {
      type: 'select',
      key: 'curve',
      label: 'Curve',
      options: [
        { label: 'Ellipse flower', value: 'flower' },
        { label: 'Rose (r = cos kθ)', value: 'rose' },
        { label: 'Spirograph', value: 'spiro' },
        { label: 'Lissajous', value: 'lissajous' },
        { label: 'Star polygon', value: 'star' },
        { label: 'Heart curve', value: 'heart' },
        { label: 'Polygon (square, hexagon…)', value: 'polygon' },
        { label: 'Star outline', value: 'starburst' },
        { label: 'Sacred: Seed of Life', value: 'seed' },
        { label: 'Sacred: Flower of Life', value: 'flowerlife' },
        { label: 'Sacred: Fruit of Life', value: 'fruit' },
        { label: "Sacred: Metatron's Cube", value: 'metatron' },
        { label: 'Sacred: Vesica Piscis', value: 'vesica' },
        { label: 'Sacred: Merkaba', value: 'merkaba' },
        { label: 'Sacred: Torus', value: 'torus' },
        { label: 'Sacred: Sri Yantra', value: 'sriyantra' },
        { label: 'Sacred: Tree of Life', value: 'treeoflife' },
        { label: 'Sacred: Golden spiral', value: 'golden' }
      ]
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Spin', value: 'spin' },
        { label: 'Bloom', value: 'bloom' },
        { label: 'Morph', value: 'morph' },
        { label: 'Draw', value: 'draw' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    { type: 'slider', key: 'copies', label: 'Copies', min: 1, max: 24, step: 1 },
    {
      type: 'slider',
      key: 'twist',
      label: 'Twist',
      min: -1,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.layout === 'tunnel'
    },
    {
      type: 'slider',
      key: 'petals',
      label: 'Petals / lobes',
      min: 1,
      max: 12,
      step: 1,
      showIf: (l) => ['rose', 'spiro', 'lissajous', 'star'].includes(String(l.props.curve))
    },
    {
      type: 'slider',
      key: 'petals',
      label: 'Sides',
      min: 3,
      max: 12,
      step: 1,
      showIf: (l) => l.props.curve === 'polygon'
    },
    {
      type: 'slider',
      key: 'petals',
      label: 'Points',
      min: 3,
      max: 12,
      step: 1,
      showIf: (l) => l.props.curve === 'starburst'
    },
    {
      type: 'slider',
      key: 'petals',
      label: 'Circles',
      min: 2,
      max: 12,
      step: 1,
      showIf: (l) => l.props.curve === 'torus'
    },
    {
      type: 'slider',
      key: 'shape',
      label: 'Shape',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) =>
        ['flower', 'rose', 'spiro', 'lissajous', 'star'].includes(String(l.props.curve))
    },
    {
      type: 'slider',
      key: 'shape',
      label: 'Stretch (wide ↔ tall)',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.curve === 'polygon'
    },
    {
      type: 'slider',
      key: 'shape',
      label: 'Point depth',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.curve === 'starburst'
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.05, max: 1.4, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line',
      min: 0.05,
      max: 1.5,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'glow', label: 'Neon glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Rainbow', value: 'rainbow' },
        { label: 'One color', value: 'single' },
        { label: 'Two colors', value: 'two' }
      ]
    },
    { type: 'color', key: 'color', label: 'Color', showIf: (l) => l.props.colors !== 'rainbow' },
    {
      type: 'color',
      key: 'color2',
      label: 'Second color',
      showIf: (l) => l.props.colors === 'two'
    },
    ...pulse,
    opacity,
    blend
  ],
  circuit: [
    {
      type: 'select',
      key: 'circuit',
      label: 'Piece',
      options: [...CIRCUIT_TYPES, ...CIRCUIT_PIECES].map((c) => ({
        label: c.label,
        value: c.value
      }))
    },
    {
      type: 'segment',
      key: 'bend',
      label: 'Bend',
      options: [
        { label: 'Up', value: 'up' },
        { label: 'Straight', value: 'none' },
        { label: 'Down', value: 'down' }
      ],
      showIf: (l) => l.props.circuit === 'trace' || l.props.circuit === 'bus'
    },
    {
      type: 'select',
      key: 'cornerStyle',
      label: 'Corner design',
      options: CORNER_STYLES.map((c) => ({ label: c.label, value: c.value })),
      showIf: (l) =>
        l.props.circuit === 'corner' || l.props.circuit === 'corners' || l.props.circuit === 'frame'
    },
    {
      type: 'select',
      key: 'barStyle',
      label: 'Bar design',
      options: BAR_STYLES.map((c) => ({ label: c.label, value: c.value })),
      showIf: (l) => l.props.circuit === 'bar'
    },
    {
      type: 'select',
      key: 'corner',
      label: 'Which corner',
      options: [
        { label: 'Top left', value: 'tl' },
        { label: 'Top right', value: 'tr' },
        { label: 'Bottom left', value: 'bl' },
        { label: 'Bottom right', value: 'br' }
      ],
      showIf: (l) => l.props.circuit === 'corner'
    },
    {
      type: 'select',
      key: 'ends',
      label: 'Ends with',
      options: [
        { label: 'Node (circle)', value: 'node' },
        { label: 'Nodes at both ends', value: 'both' },
        { label: 'Arrow', value: 'arrow' },
        { label: 'Circle chain', value: 'chain' },
        { label: 'Nothing', value: 'none' }
      ],
      showIf: (l) => l.props.circuit === 'trace' || l.props.circuit === 'bus'
    },
    {
      type: 'slider',
      key: 'lines',
      label: 'Lines',
      min: 2,
      max: 6,
      step: 1,
      showIf: (l) => l.props.circuit === 'bus'
    },
    {
      type: 'slider',
      key: 'rotation',
      label: 'Rotation',
      min: -180,
      max: 180,
      step: 1,
      unit: '°',
      showIf: (l) => canRotate(l)
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Neon', value: 'neon' },
        { label: 'Ink', value: 'ink' }
      ]
    },
    { type: 'slider', key: 'seed', label: 'Design (try other numbers)', min: 1, max: 100, step: 1 },
    { type: 'slider', key: 'detail', label: 'Detail', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'margin',
      label: 'Distance from the edge',
      min: 0,
      max: 0.2,
      step: 0.005,
      percent: true,
      showIf: (l) => l.props.circuit === 'frame' || l.props.circuit === 'corners'
    },
    {
      type: 'slider',
      key: 'size',
      label: 'Size',
      min: 0.1,
      max: 2,
      step: 0.01,
      percent: true,
      showIf: (l) => canRotate(l) || l.props.circuit === 'corner'
    },
    { type: 'color', key: 'color', label: 'Line color' },
    { type: 'color', key: 'color2', label: 'Accent color' },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'glow',
      label: 'Glow',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.style !== 'ink'
    },
    blend,
    opacity
  ],
  ornament: [
    {
      type: 'select',
      key: 'design',
      label: 'Design',
      options: [
        ...DECO_DESIGNS.map((d) => ({ label: `Art Deco: ${d.label}`, value: d.value })),
        ...NOUVEAU_DESIGNS.map((d) => ({ label: `Art Nouveau: ${d.label}`, value: d.value }))
      ]
    },
    {
      type: 'select',
      key: 'piece',
      label: 'Piece',
      options: ORNAMENT_PIECES.map((c) => ({ label: c.label, value: c.value }))
    },
    {
      type: 'select',
      key: 'corner',
      label: 'Which corner',
      options: [
        { label: 'Top left', value: 'tl' },
        { label: 'Top right', value: 'tr' },
        { label: 'Bottom left', value: 'bl' },
        { label: 'Bottom right', value: 'br' }
      ],
      showIf: (l) => l.props.piece === 'corner'
    },
    {
      type: 'select',
      key: 'middles',
      label: 'Middle pieces',
      options: [
        { label: 'Top', value: 'top' },
        { label: 'Top and bottom', value: 'both' },
        { label: 'All four sides', value: 'all' },
        { label: 'None', value: 'none' }
      ],
      showIf: (l) => l.props.piece === 'frame'
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Shiny', value: 'shiny' },
        { label: 'Flat', value: 'flat' },
        { label: 'Neon', value: 'neon' }
      ]
    },
    { type: 'color', key: 'color', label: 'Line color' },
    { type: 'color', key: 'color2', label: 'Accent color' },
    { type: 'color', key: 'color3', label: 'Leaf color', showIf: isNouveau },
    {
      type: 'slider',
      key: 'size',
      label: 'Size',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'margin',
      label: 'Distance from the edge',
      min: 0,
      max: 0.2,
      step: 0.005,
      percent: true,
      showIf: (l) => l.props.piece === 'frame' || l.props.piece === 'corners'
    },
    {
      type: 'slider',
      key: 'rotation',
      label: 'Rotation',
      min: -180,
      max: 180,
      step: 1,
      unit: '°',
      showIf: ornamentTurns
    },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.5,
      max: 2.5,
      step: 0.05,
      unit: '×'
    },
    {
      type: 'slider',
      key: 'glow',
      label: 'Glow',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.style === 'neon'
    },
    blend,
    opacity
  ],
  crop: [
    {
      type: 'select',
      key: 'crop',
      label: 'Pattern',
      options: CROP_TYPES.map((c) => ({ label: c.label, value: c.value }))
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Neon', value: 'neon' },
        { label: 'Wheat field', value: 'field' }
      ]
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Spin', value: 'spin' },
        { label: 'Draw in', value: 'draw' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'slider',
      key: 'count',
      label: 'How many circles',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'filled',
      label: 'Circles',
      options: [
        { label: 'Filled', value: 1 },
        { label: 'Outlines', value: 0 }
      ],
      showIf: (l) => l.props.style !== 'field'
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Two colors', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Circle color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Outer color / field color',
      showIf: (l) => l.props.colors !== 'rainbow' || l.props.style === 'field'
    },
    {
      type: 'slider',
      key: 'tilt',
      label: 'Lay it on the ground',
      min: 0,
      max: 0.8,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.1, max: 2, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  flythrough: [
    {
      type: 'select',
      key: 'scene',
      label: 'Scene',
      options: FLY_SCENES.map((f) => ({ label: f.label, value: f.value }))
    },
    {
      type: 'select',
      key: 'shape',
      label: 'Tunnel shape',
      options: TUNNEL_SHAPES.map((f) => ({ label: f.label, value: f.value })),
      showIf: (l) => sceneGroup(String(l.props.scene)) === 'spiral'
    },
    {
      type: 'segment',
      key: 'loop',
      label: 'Loop (repeats exactly every…)',
      options: [
        { label: 'Off', value: 0 },
        { label: '4 s', value: 4 },
        { label: '5 s', value: 5 },
        { label: '8 s', value: 8 },
        { label: '10 s', value: 10 }
      ]
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0, max: 4, step: 0.05, unit: '×' },
    {
      type: 'slider',
      key: 'twist',
      label: 'Twist (spiral)',
      min: -2,
      max: 2,
      step: 0.05,
      showIf: (l) => sceneGroup(String(l.props.scene)) === 'spiral'
    },
    { type: 'slider', key: 'spin', label: 'Spin', min: -3, max: 3, step: 0.1 },
    {
      type: 'slider',
      key: 'count',
      label: 'Amount (checkers, shapes)',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'mirror',
      label: 'Mirror (kaleidoscope)',
      options: [
        { label: 'Off', value: 0 },
        { label: '4-way', value: 4 },
        { label: '6', value: 6 },
        { label: '8', value: 8 },
        { label: '12', value: 12 }
      ]
    },
    {
      type: 'segment',
      key: 'look',
      label: 'Look',
      options: [
        { label: 'Neon', value: 'neon' },
        { label: 'Solid (duotone)', value: 'solid' }
      ]
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Two colors', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' },
        { label: 'One color', value: 'one' }
      ]
    },
    { type: 'color', key: 'color', label: 'Color', showIf: (l) => l.props.colors !== 'rainbow' },
    {
      type: 'color',
      key: 'color2',
      label: 'Second color',
      showIf: (l) => l.props.colors === 'two'
    },
    { type: 'color', key: 'bg', label: 'Background', showIf: (l) => !flyWireframe(l) },
    {
      type: 'slider',
      key: 'bgOpacity',
      inColors: true,
      label: 'Background opacity (lower to see through)',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => !flyWireframe(l)
    },
    {
      type: 'slider',
      key: 'fill',
      label: 'Fill (0 = see-through, lines only)',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.look !== 'solid'
    },
    {
      type: 'color',
      key: 'fogColor',
      label: 'Haze color',
      showIf: (l) => !flyWireframe(l) && Number(l.props.fog) > 0
    },
    {
      type: 'slider',
      key: 'fog',
      inColors: true,
      label: 'Distance haze',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => !flyWireframe(l)
    },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'glow',
      label: 'Glow',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.look !== 'solid'
    },
    blend,
    opacity
  ],
  landscape: [
    {
      type: 'select',
      key: 'landscape',
      label: 'Landscape',
      options: LANDSCAPE_TYPES.map((l) => ({ label: l.label, value: l.value }))
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Fly over', value: 'fly' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'slider',
      key: 'height',
      label: 'Mountain height',
      min: 0,
      max: 2,
      step: 0.01,
      percent: true,
      showIf: (l) => !['flat', 'ocean'].includes(String(l.props.landscape))
    },
    {
      type: 'slider',
      key: 'height',
      label: 'Wave height',
      min: 0,
      max: 2,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.landscape === 'ocean'
    },
    {
      type: 'slider',
      key: 'horizon',
      label: 'Horizon',
      min: 0.1,
      max: 0.9,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'detail',
      label: 'Grid detail',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Two colors', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Main color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Contrast color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'segment',
      key: 'sun',
      inColors: true,
      // Only in older projects: the sun is its own layer now.
      label: 'Built-in sun',
      showIf: (l) => Number(l.props.sun) === 1,
      options: [
        { label: 'Sun', value: 1 },
        { label: 'No sun', value: 0 }
      ]
    },
    { type: 'color', key: 'sunColor', label: 'Sun top', showIf: (l) => Number(l.props.sun) === 1 },
    {
      type: 'color',
      key: 'sunColor2',
      label: 'Sun bottom',
      showIf: (l) => Number(l.props.sun) === 1
    },
    { type: 'color', key: 'fillColor', label: 'Ground or water color' },
    {
      type: 'slider',
      key: 'fillOpacity',
      inColors: true,
      label: 'Ground or water opacity (lower to see through)',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  sun: [
    { type: 'color', key: 'color', label: 'Top color' },
    { type: 'color', key: 'color2', label: 'Bottom color' },
    {
      type: 'segment',
      key: 'stripes',
      label: 'Stripes',
      options: [
        { label: 'Glowing', value: 1 },
        { label: 'See-through', value: 2 },
        { label: 'None', value: 0 }
      ]
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.05, max: 2, step: 0.01, percent: true },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  clouds: [
    { type: 'color', key: 'color2', label: 'High clouds' },
    { type: 'color', key: 'color', label: 'Low clouds' },
    { type: 'slider', key: 'count', label: 'How many', min: 1, max: 15, step: 1 },
    { type: 'slider', key: 'size', label: 'Size', min: 0.3, max: 2.5, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'reach',
      label: 'How far down',
      min: 0.1,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Drift', value: 'drift' }
      ]
    },
    {
      type: 'segment',
      key: 'direction',
      label: 'Drifting',
      showIf: (l) => l.props.motion !== 'static',
      options: [
        { label: 'Left', value: 'left' },
        { label: 'Right', value: 'right' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'slider',
      key: 'seed',
      label: 'Arrangement (try other numbers)',
      min: 1,
      max: 100,
      step: 1
    },
    blend,
    opacity
  ],
  wire: [
    {
      type: 'select',
      key: 'model',
      label: 'Model',
      options: WIRE_MODELS.map((m) => ({ label: m.label, value: m.value }))
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Hover', value: 'hover' },
        { label: 'Spin', value: 'spin' },
        { label: 'Tumble', value: 'tumble' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'slider',
      key: 'turn',
      label: 'Turn left / right (Y axis)',
      min: -180,
      max: 180,
      step: 1,
      unit: '°'
    },
    {
      type: 'slider',
      key: 'tilt',
      label: 'Tilt nose up / down (X axis)',
      min: -180,
      max: 180,
      step: 1,
      unit: '°'
    },
    {
      type: 'slider',
      key: 'roll',
      label: 'Roll / bank (Z axis)',
      min: -180,
      max: 180,
      step: 1,
      unit: '°'
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Two colors', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Main color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Contrast color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'slider',
      key: 'fade',
      inColors: true,
      label: 'Contrast blend',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.1, max: 2, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  ringheart: [
    { type: 'color', key: 'heartColor', label: 'Heart color' },
    { type: 'color', key: 'ringColor', label: 'Ring color' },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Ring thickness',
      min: 0.3,
      max: 2,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'ink',
      label: 'Outline',
      min: 0,
      max: 2,
      step: 0.01,
      percent: true
    },
    {
      type: 'color',
      key: 'inkColor',
      label: 'Outline color',
      showIf: (l) => Number(l.props.ink) > 0
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Rings',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Sway', value: 'sway' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'glowBeat',
      label: 'Glow on beat',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'stretchX',
      label: 'Width',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'stretchY',
      label: 'Height',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    ...pulse,
    blend,
    opacity
  ],
  crown: [
    {
      type: 'select',
      key: 'crown',
      label: 'Crown',
      options: CROWN_TYPES.map((c) => ({ label: c.label, value: c.value }))
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Shiny', value: 'shiny' },
        { label: 'Neon', value: 'neon' },
        { label: 'Solid', value: 'solid' }
      ]
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'One color', value: 'one' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Metal color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    { type: 'color', key: 'gemColor', label: 'Jewel color' },
    {
      type: 'slider',
      key: 'sparkle',
      label: 'Jewels sparkle on the beat',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Float', value: 'float' },
        { label: 'Rock', value: 'rock' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'stretchX',
      label: 'Width',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'stretchY',
      label: 'Height',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    ...pulse,
    blend,
    opacity
  ],
  wings: [
    {
      type: 'select',
      key: 'wings',
      label: 'Wings',
      options: WING_TYPES.map((c) => ({ label: c.label, value: c.value }))
    },
    {
      type: 'slider',
      key: 'gap',
      label: 'Space between the wings',
      min: 0,
      max: 2.5,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Soft', value: 'soft' },
        { label: 'Neon', value: 'neon' },
        { label: 'Solid', value: 'solid' }
      ]
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Inside to tips', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Inside color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Tip color',
      showIf: (l) => l.props.colors !== 'rainbow' && l.props.style !== 'solid'
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Flap', value: 'flap' },
        { label: 'Flap on beat', value: 'beat' },
        { label: 'Float', value: 'float' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'slider',
      key: 'flap',
      label: 'How far they flap',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.motion === 'flap' || l.props.motion === 'beat'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'stretchX',
      label: 'Width',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'stretchY',
      label: 'Height',
      min: 0.3,
      max: 3,
      step: 0.01,
      percent: true
    },
    ...pulse,
    blend,
    opacity
  ],
  antler: [
    {
      type: 'select',
      key: 'antler',
      label: 'Antlers',
      options: ANTLER_TYPES.map((a) => ({ label: a.label, value: a.value }))
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Soft', value: 'soft' },
        { label: 'Neon', value: 'neon' },
        { label: 'Wireframe 3D', value: 'wire' }
      ]
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Sway', value: 'sway' },
        { label: 'Grow', value: 'grow' },
        { label: 'Spin', value: 'spin' }
      ]
    },
    {
      type: 'slider',
      key: 'fade',
      inColors: true,
      label: 'Contrast blend',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.style === 'wire'
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Base to tips', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Base color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Tip color',
      showIf: (l) => l.props.colors !== 'rainbow'
    },
    {
      type: 'slider',
      key: 'seed',
      label: 'Shape (try different numbers)',
      min: 1,
      max: 100,
      step: 1
    },
    { type: 'slider', key: 'wild', label: 'Wildness', min: 0, max: 1, step: 0.01, percent: true },
    { type: 'slider', key: 'size', label: 'Size', min: 0.1, max: 1.5, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Thickness',
      min: 0.1,
      max: 1.5,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  fractal: [
    {
      type: 'select',
      key: 'fractal',
      label: 'Fractal',
      options: FRACTAL_TYPES.map((f) => ({ label: f.label, value: f.value }))
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Animate', value: 'animate' },
        { label: 'Sway', value: 'sway' },
        { label: 'Grow / build', value: 'build' },
        { label: 'Spin', value: 'spin' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Two colors', value: 'two' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    { type: 'color', key: 'color', label: 'Color 1', showIf: (l) => l.props.colors !== 'rainbow' },
    { type: 'color', key: 'color2', label: 'Color 2', showIf: (l) => l.props.colors !== 'rainbow' },
    { type: 'slider', key: 'detail', label: 'Detail', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'size',
      label: 'Size',
      min: 0.1,
      max: 2,
      step: 0.01,
      percent: true
    },
    {
      type: 'slider',
      key: 'thickness',
      label: 'Line thickness',
      min: 0.05,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => !FULL_FRAME.includes(String(l.props.fractal))
    },
    {
      type: 'slider',
      key: 'glow',
      label: 'Glow',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => !FULL_FRAME.includes(String(l.props.fractal))
    },
    ...pulse,
    blend,
    opacity
  ],
  flower: [
    {
      type: 'select',
      key: 'flower',
      label: 'Flower or tree',
      options: FLOWER_TYPES.map((f) => ({ label: f.label, value: f.value }))
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Soft', value: 'soft' },
        { label: 'Neon', value: 'neon' }
      ]
    },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'My colors', value: 'one' },
        { label: 'Rainbow', value: 'rainbow' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Petal color',
      showIf: (l) => l.props.colors !== 'rainbow' && !isPalm(l)
    },
    {
      type: 'color',
      key: 'color',
      label: 'Leaf color',
      showIf: (l) => l.props.colors !== 'rainbow' && isPalm(l)
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Inner petal color',
      showIf: (l) => l.props.style !== 'neon' && !isPalm(l)
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Inner leaf color',
      showIf: (l) => l.props.style !== 'neon' && isPalm(l)
    },
    {
      type: 'color',
      key: 'centerColor',
      label: 'Center color',
      showIf: (l) => !SIDE_VIEW.includes(String(l.props.flower)) && !isPalm(l)
    },
    { type: 'color', key: 'centerColor', label: 'Coconut color', showIf: isPalm },
    { type: 'color', key: 'leafColor', label: 'Trunk color', showIf: isPalm },
    {
      type: 'color',
      key: 'leafColor',
      label: 'Leaf color',
      showIf: (l) => SIDE_VIEW.includes(String(l.props.flower))
    },
    {
      type: 'slider',
      key: 'petals',
      label: 'Petals',
      min: 8,
      max: 32,
      step: 1,
      showIf: (l) => ['daisy', 'sunflower', 'rose'].includes(String(l.props.flower))
    },
    { type: 'slider', key: 'petals', label: 'Leaves', min: 5, max: 20, step: 1, showIf: isPalm },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      showIf: isPalm,
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Sway', value: 'sway' }
      ]
    },
    {
      type: 'segment',
      key: 'motion',
      label: 'Motion',
      showIf: (l) => !isPalm(l),
      options: [
        { label: 'Still', value: 'static' },
        { label: 'Sway', value: 'sway' },
        { label: 'Bloom', value: 'bloom' },
        { label: 'Spin', value: 'spin' }
      ]
    },
    {
      type: 'slider',
      key: 'speed',
      label: 'Speed',
      min: 0.1,
      max: 4,
      step: 0.05,
      unit: '×',
      showIf: (l) => l.props.motion !== 'static'
    },
    { type: 'slider', key: 'size', label: 'Size', min: 0.05, max: 1.5, step: 0.01, percent: true },
    { type: 'slider', key: 'count', label: 'How many', min: 1, max: 60, step: 1 },
    {
      type: 'slider',
      key: 'spread',
      label: 'Spread',
      min: 0,
      max: 1.2,
      step: 0.01,
      percent: true,
      showIf: (l) => Number(l.props.count) > 1
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    ...pulse,
    blend,
    opacity
  ],
  hearts: [
    {
      type: 'segment',
      key: 'mode',
      label: 'Movement',
      options: [
        { label: 'Float up', value: 'float' },
        { label: 'Rain', value: 'rain' },
        { label: 'Burst', value: 'burst' },
        { label: 'Orbit', value: 'orbit' }
      ]
    },
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Solid', value: 'solid' },
        { label: 'Glossy', value: 'glossy' },
        { label: 'Neon', value: 'neon' }
      ]
    },
    { type: 'slider', key: 'count', label: 'How many', min: 1, max: 120, step: 1 },
    { type: 'slider', key: 'size', label: 'Size', min: 0.1, max: 2, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'vary',
      label: 'Size variety',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'slider', key: 'speed', label: 'Speed', min: 0.1, max: 4, step: 0.05, unit: '×' },
    {
      type: 'slider',
      key: 'spread',
      label: 'Orbit size',
      min: 0.3,
      max: 2.5,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.mode === 'orbit'
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'segment',
      key: 'colors',
      label: 'Colors',
      options: [
        { label: 'Pinks', value: 'pinks' },
        { label: 'Rainbow', value: 'rainbow' },
        { label: 'One', value: 'single' },
        { label: 'Two', value: 'two' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'Color',
      showIf: (l) => l.props.colors === 'single' || l.props.colors === 'two'
    },
    {
      type: 'color',
      key: 'color2',
      label: 'Second color',
      showIf: (l) => l.props.colors === 'two'
    },
    ...pulse,
    opacity,
    blend
  ],
  dark: [
    { type: 'slider', key: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.01, percent: true },
    { type: 'color', key: 'color', label: 'Color' }
  ],
  overlay: [
    {
      type: 'segment',
      key: 'style',
      label: 'Style',
      options: [
        { label: 'Camera viewfinder', value: 'viewfinder' },
        { label: 'Film', value: 'film' },
        { label: 'Mirror visor', value: 'visor' }
      ]
    },
    {
      type: 'color',
      key: 'color',
      label: 'HUD color',
      showIf: (l) => l.props.style === 'visor'
    },
    {
      type: 'color',
      key: 'tint',
      label: 'Lens tint',
      showIf: (l) => l.props.style === 'visor'
    },
    {
      type: 'slider',
      key: 'shade',
      label: 'Darkness around the lenses',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      fallback: 0.88,
      showIf: (l) => l.props.style === 'visor'
    },
    {
      type: 'slider',
      key: 'vhs',
      label: 'VHS look',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      fallback: 0.6,
      showIf: (l) => l.props.style === 'visor'
    },
    {
      type: 'color',
      key: 'color',
      label: 'Viewfinder color',
      showIf: (l) => l.props.style === 'viewfinder'
    },
    {
      type: 'slider',
      key: 'grain',
      label: 'Grain',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.style === 'film'
    },
    {
      type: 'slider',
      key: 'flicker',
      label: 'Flicker & scratches',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true,
      showIf: (l) => l.props.style === 'film'
    },
    opacity
  ]
}

export const SWATCHES = [
  '#ff2fa6',
  '#3ff0ff',
  '#9b5cff',
  '#ffd23f',
  '#3dff8b',
  '#ff5a36',
  '#ffffff',
  '#000000'
]

// Every layer comes and goes with a transition where it starts or stops partway through
// the song (a fade unless another is picked), and can have one where its parts meet.
const edges = (l: Layer): { open: boolean; join: boolean } => {
  const all = clipsOf(l).flatMap((_, i) => {
    const e = clipEdges(l, i)
    return [e.start, e.end]
  })
  return { open: all.includes('open'), join: all.includes('join') }
}
const TRANSITIONS = [
  { label: 'Fade', value: 'fade' },
  { label: 'Glitch', value: 'glitch' },
  { label: 'TV', value: 'tv' },
  { label: 'None', value: 'none' }
]
const transitionControls: Control[] = [
  {
    type: 'segment',
    key: 'edgeFx',
    label: 'Comes in and goes out with',
    options: TRANSITIONS,
    fallback: 'fade',
    showIf: (l) => edges(l).open
  },
  {
    type: 'segment',
    key: 'joinFx',
    label: 'Where its parts meet',
    options: [TRANSITIONS[3], ...TRANSITIONS.slice(0, 3)],
    fallback: 'none',
    showIf: (l) => edges(l).join
  },
  {
    type: 'slider',
    key: 'fade',
    label: 'Transition length',
    min: 0.05,
    max: 2,
    step: 0.05,
    unit: ' s',
    fallback: FADE_DEFAULT,
    showIf: (l) => {
      const e = edges(l)
      return (
        (e.open && (l.props.edgeFx ?? 'fade') !== 'none') ||
        (e.join && (l.props.joinFx ?? 'none') !== 'none')
      )
    }
  }
]
for (const [kind, list] of Object.entries(CONTROLS))
  if (kind !== 'narration') list.push(...transitionControls)

const inColors = (c: Control): boolean =>
  c.type === 'color' || c.key === 'colors' || c.inColors === true

/**
 * A layer's settings in the order every layer shows them: everything else first, Opacity last
 * of those, then the Colors block (how it's colored, the colors, and what belongs to them).
 */
export function inOrder(list: Control[]): { settings: Control[]; colors: Control[] } {
  const rank = (c: Control, last: string): number => (c.key === last ? 1 : 0)
  const settings = list.filter((c) => !inColors(c))
  const colors = list.filter(inColors)
  return {
    settings: settings.sort((a, b) => rank(a, 'opacity') - rank(b, 'opacity')),
    colors: colors.sort((a, b) => rank(b, 'colors') - rank(a, 'colors'))
  }
}
