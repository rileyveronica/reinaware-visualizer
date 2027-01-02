// Shared editor state. Svelte 5 runes make every field reactive for all components.

import { flipDefaults, flipLength, flipStart, onThisPage } from './flipbook/timing'

export type LayerKind =
  | 'blank'
  | 'media'
  | 'pulse'
  | 'dark'
  | 'text'
  | 'captions'
  | 'narration'
  | 'overlay'
  | 'shape'
  | 'math'
  | 'hearts'
  | 'lyrics'
  | 'flower'
  | 'fractal'
  | 'antler'
  | 'wire'
  | 'landscape'
  | 'sun'
  | 'clouds'
  | 'crop'
  | 'circuit'
  | 'ornament'
  | 'crown'
  | 'wings'
  | 'ringheart'
  | 'flythrough'
  | 'sea'
  | 'retro'
  | 'pixel'
  | 'fx'
  | 'snow'
  | 'bars'
  | 'lasers'
  | 'cyber'
  | 'city'
  | 'code'

export type Props = Record<string, number | string>

export interface Layer {
  id: string
  kind: LayerKind
  name: string
  visible: boolean
  /** Seconds on the timeline. `end` of null means "until the end of the song". */
  start: number
  end: number | null
  /**
   * Once a layer is split: its pieces on the timeline, in order and not overlapping,
   * with `start`/`end` kept around them all. Layers that were never split have none.
   */
  clips?: Clip[]
  /** One page of a flipbook: only on screen when its turn comes (see lib/flipbook). */
  page?: boolean
  /** How many counts this page stays; 1 if not set. */
  hold?: number
  props: Props
}

/** One piece of a layer on the timeline. `trimIn`: seconds into the video it starts at.
 *  `text`: the words, for a caption. */
export interface Clip {
  start: number
  end: number
  trimIn: number
  text?: string
}

export type AssetKind = 'video' | 'image' | 'audio'

export interface Asset {
  id: string
  kind: AssetKind
  name: string
  url: string
  /** Small preview image (data URL) for the Assets panel and layer thumbnails. */
  thumb: string
  width: number
  height: number
  duration: number
  /** A drawing whose paper was removed, or a part cut out of one. */
  cleared?: boolean
  /** Saved in a project, but the file couldn't be found when it was opened. */
  missing?: boolean
}

export interface AudioTrack {
  assetId: string
  name: string
  peaks: number[]
}

export type Format = '16:9' | '9:16' | '1:1' | '4:5' | '3:4' | '5:4' | '4:3'

/**
 * How many pixels the video has, by its short side. Layers are always placed on the
 * 1080-based canvas in FORMATS; this only sets how sharp the preview and export are.
 * 720p is the default: light to run, with a lo-fi feel.
 */
/** No 4K in V1: the app leans lo-fi (4K import and export are on the roadmap). */
export type Resolution = '480p' | '720p' | '1080p'
export const RESOLUTIONS: Resolution[] = ['480p', '720p', '1080p']
export const FRAME_RATES = [24, 30]

export const FORMATS: Record<Format, { width: number; height: number; label: string }> = {
  '16:9': { width: 1920, height: 1080, label: 'Landscape 16:9' },
  '9:16': { width: 1080, height: 1920, label: 'Portrait 9:16' },
  '1:1': { width: 1080, height: 1080, label: 'Square 1:1' },
  '4:5': { width: 1080, height: 1350, label: 'Portrait post 4:5' },
  '3:4': { width: 1080, height: 1440, label: 'Poster 3:4' },
  // The same two shapes lying down. 4:3 at 480p is 640×480, the old TV size.
  '5:4': { width: 1350, height: 1080, label: 'Landscape post 5:4' },
  '4:3': { width: 1440, height: 1080, label: 'Retro TV 4:3' }
}

/**
 * What the project is for. A full video uses the whole song; a Canvas, a TikTok/Reel or a
 * Square is a clip: a window of the song that plays (and will export) on its own. A Square
 * is also for still pictures (song covers, show flyers), exported as an image.
 */
export type ProjectType = 'video' | 'canvas' | 'reel' | 'square' | 'poster'

/** Covers, flyers and posters: made mostly to export as a picture (or a short video). */
export function makesPictures(type: ProjectType): boolean {
  return type === 'square' || type === 'poster'
}

export const PROJECT_TYPES: Record<
  ProjectType,
  {
    label: string
    short: string
    description: string
    format: Format
    /** Clip length choices in seconds; empty for the whole song. */
    lengths: number[]
    defaultLength: number
  }
> = {
  video: {
    label: 'Music video',
    short: 'Video',
    description: 'Landscape 16:9 for video sites. The whole song.',
    format: '16:9',
    lengths: [],
    defaultLength: 0
  },
  canvas: {
    label: 'Spotify Canvas',
    short: 'Canvas',
    description: 'Vertical 9:16 loop, 3 to 8 seconds, no sound.',
    format: '9:16',
    lengths: [3, 4, 5, 6, 7, 8],
    defaultLength: 8
  },
  reel: {
    label: 'Portrait video',
    short: 'Portrait',
    description: 'Portrait 9:16, 30 to 60 seconds of the song.',
    format: '9:16',
    lengths: [30, 45, 60],
    defaultLength: 30
  },
  square: {
    label: 'Square cover or flyer',
    short: 'Square',
    description: 'Square 1:1 for posts: a song cover or show flyer picture, or a short video.',
    format: '1:1',
    lengths: [10, 15, 30, 60],
    defaultLength: 15
  },
  poster: {
    label: 'Poster or flyer',
    short: 'Poster',
    description:
      'Tall 4:5 or 3:4 for posters, show flyers and portrait posts: a picture, or a short video.',
    format: '4:5',
    lengths: [10, 15, 30, 60],
    defaultLength: 15
  }
}

export const TOOLS = ['move', 'select', 'brush', 'eraser', 'line', 'shape', 'text', 'zoom'] as const
export type Tool = (typeof TOOLS)[number]

let nextId = 1
export function newId(prefix = 'layer'): string {
  return `${prefix}-${nextId++}`
}

/** After opening a project, make sure new ids never repeat ones already in it. */
export function reserveIds(ids: string[]): void {
  for (const id of ids) {
    const n = Number(/-(\d+)$/.exec(id)?.[1])
    if (n >= nextId) nextId = n + 1
  }
}

/** Pulse-on-beat settings shared by every visible layer kind. */
const PULSE = { pulse: 0, every: 1 }

export const DEFAULT_PROPS: Record<LayerKind, Props> = {
  code: {
    style: 'mixed',
    direction: 'up',
    speed: 1,
    colors: 'one',
    color: '#3ff0ff',
    size: 0.028,
    density: 0.85,
    /** Always a small box: placed at x, y, w wide and h tall (parts of the frame). */
    x: 0.5,
    y: 0.5,
    w: 0.3,
    h: 0.36,
    seed: 1,
    opacity: 0.9,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  snow: {
    grain: 'fine',
    soft: 0.6,
    color: '#ffffff',
    speed: 1,
    flicker: 0.4,
    roll: 0.5,
    scanlines: 0.3,
    opacity: 1,
    blend: 'source-over',
    pulse: 0,
    every: 1
  },
  lasers: {
    mode: 'sweep',
    colors: 'rainbow',
    color: '#00ff66',
    lasers: 12,
    beams: 7,
    spread: 0.6,
    tiltFrom: 0,
    tiltTo: 30,
    thickness: 1.5,
    glow: 0,
    side: 0.3,
    speed: 1,
    stageY: 0,
    dark: 1,
    opacity: 1,
    blend: 'source-over'
  },
  bars: {
    style: 'classic',
    level: 'classic',
    speed: 1,
    flicker: 0,
    wobble: 0.3,
    roll: 0.3,
    scanlines: 0.2,
    opacity: 1,
    blend: 'source-over',
    pulse: 0,
    every: 1
  },
  cyber: {
    /** Placed at x, y, w wide and h tall (parts of the frame); 1 × 1 fills it. */
    x: 0.5,
    y: 0.5,
    w: 1,
    h: 1,
    camera: 'street',
    speed: 1,
    density: 0.6,
    height: 1,
    colors: 'two',
    color: '#3ff0ff',
    color2: '#ff2fa6',
    glow: 0.6,
    background: 1,
    opacity: 1,
    blend: 'source-over'
  },
  city: {
    /** Placed at x, y, w wide and h tall (parts of the frame); 1 × 1 fills it. */
    x: 0.5,
    y: 0.5,
    w: 1,
    h: 1,
    /** street, air, skyline or waterfront. */
    view: 'waterfront',
    speed: 1,
    height: 1,
    windows: 0.45,
    signs: 0.7,
    cars: 0.7,
    rain: 0,
    colors: 'two',
    color: '#3ff0ff',
    color2: '#ff2fa6',
    color3: '#ffd08a',
    hazeColor: '#5a2a9c',
    glow: 0.7,
    opacity: 1,
    blend: 'source-over'
  },
  pixel: {
    sprite: 'star',
    /** 1 = one you place; more = scattered over the whole frame. */
    count: 1,
    motion: 'float',
    speed: 1,
    color: '#ffd23f',
    color2: '#ff7a1a',
    outline: 1,
    ink: '#1a1020',
    size: 0.3,
    x: 0.5,
    y: 0.5,
    seed: 1,
    glow: 0,
    opacity: 1,
    blend: 'source-over',
    ...PULSE
  },
  fx: {
    fx: 'flares',
    count: 8,
    colors: 'one',
    color: '#ffffff',
    size: 0.25,
    speed: 1,
    seed: 1,
    amount: 0.3,
    text: 'Directed by You / Music by You / Thanks for watching',
    font: 'Orbitron',
    outline: 1,
    outlineColor: '#000000',
    glow: 0.5,
    glowColor: '#3ff0ff',
    x: 0.5,
    y: 0.5,
    opacity: 1,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  sea: {
    creature: 'jellyfish',
    /** 1 = one you place; more = a school or swarm over the whole frame. */
    count: 1,
    motion: 'float',
    direction: 'right',
    pump: 'steady',
    speed: 1,
    colors: 'one',
    color: '#ff2fa6',
    color2: '#3ff0ff',
    fill: 0.5,
    thickness: 1,
    size: 0.25,
    x: 0.5,
    y: 0.4,
    seed: 1,
    glow: 0.8,
    glowBeat: 0.3,
    opacity: 1,
    blend: 'screen',
    ...PULSE
  },
  retro: {
    design: 'frames',
    layout: 'five',
    color: '#ffffff',
    color2: '#ff1158',
    color3: '#ff4fa3',
    count: 14,
    size: 1,
    x: 0.5,
    y: 0.5,
    motion: 'move',
    speed: 1,
    seed: 1,
    opacity: 1,
    blend: 'source-over',
    ...PULSE
  },
  blank: { opacity: 1, ...PULSE },
  media: {
    assetId: '',
    fit: 'free',
    x: 0.5,
    y: 0.5,
    scale: 0.5,
    /** Quarter turns clockwise (0 to 3), for a picture that came in sideways. */
    turn: 0,
    /** Tilt in degrees, around its middle (when its placement is Free). */
    rotation: 0,
    /** Fill frame: which part of a picture that doesn't match the frame shows (0.5 = middle). */
    cropX: 0.5,
    cropY: 0.5,
    opacity: 1,
    blend: 'source-over',
    speed: 1,
    /** Seconds cut off the start of the video (dragging the clip's left edge). */
    trimIn: 0,
    /**
     * 1 = the video starts over when it runs out. Videos added now get 0 (they play once);
     * the default is 1 so projects saved before this setting play as they did.
     */
    loop: 1,
    /** Its own sound: 1 = muted (videos added in Video Editor Mode get 0), and how loud. */
    muted: 1,
    volume: 1,
    /** 1 = a plain cut where it touches another video (older projects: it fades there). */
    cut: 0,
    /** Gentle drift, like text's Float. */
    float: 0,
    floatSide: 0,
    floatSpeed: 1,
    /** 1 = paint the picture's lines one color (for drawings with the background removed). */
    recolor: 0,
    inkColor: '#ff2fa6',
    /** A halo around the picture's shape, and how much it flares on the beat. */
    glow: 0,
    glowBeat: 0,
    glowColor: '#ff2fa6',
    ...PULSE
  },
  pulse: {
    shape: 'ring',
    x: 0.5,
    y: 0.5,
    size: 0.45,
    thickness: 0.35,
    glow: 0.7,
    color: '#ff2fa6',
    blend: 'screen',
    opacity: 1,
    pulse: 0.15,
    every: 1
  },
  dark: { opacity: 0.45, color: '#000000' },
  text: {
    text: 'Song Title by Artist',
    font: 'Orbitron',
    x: 0.5,
    y: 0.88,
    size: 0.055,
    spacing: 0,
    color: '#ffffff',
    glow: 0.6,
    glowColor: '#3ff0ff',
    outline: 0,
    outlineColor: '#ff2fa6',
    italic: 0,
    bold: 0,
    direction: 'across',
    float: 0,
    floatSide: 0,
    floatSpeed: 1,
    opacity: 1,
    ...PULSE
  },
  /** A voice recording (or any sound) on the timeline: heard, never drawn. */
  narration: {
    assetId: '',
    trimIn: 0,
    loop: 0,
    muted: 0,
    volume: 1,
    /** Just enough to avoid a click, without eating the first word. */
    fade: 0.05
  },
  captions: {
    font: 'Inter',
    x: 0.5,
    y: 0.88,
    size: 0.055,
    spacing: 0,
    color: '#ffffff',
    glow: 0,
    glowColor: '#3ff0ff',
    // A dark outline, so the words read over any video.
    outline: 0.7,
    outlineColor: '#000000',
    italic: 0,
    bold: 0,
    opacity: 1,
    ...PULSE
  },
  shape: {
    shape: 'star',
    x: 0.5,
    y: 0.5,
    w: 0.3,
    h: 0.3,
    rotation: 0,
    fill: 1,
    fillColor: '#ff2fa6',
    /** 0 = flat color; up to 1 = lit from the top left, darker toward the bottom right. */
    shade: 0,
    /** 0 = sharp corners; 1 = as round as the shortest side allows. */
    round: 0,
    stroke: 0.3,
    strokeColor: '#ffffff',
    glow: 0.5,
    opacity: 1,
    blend: 'source-over',
    perspective: 0,
    rungs: 8,
    ...PULSE
  },
  math: {
    layout: 'ring',
    twist: 0,
    curve: 'flower',
    copies: 7,
    petals: 3,
    shape: 0.45,
    size: 0.7,
    thickness: 0.3,
    glow: 0.7,
    colors: 'rainbow',
    color: '#ff2fa6',
    color2: '#3ff0ff',
    motion: 'spin',
    speed: 1,
    x: 0.5,
    y: 0.5,
    opacity: 1,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  hearts: {
    mode: 'float',
    count: 30,
    size: 0.5,
    vary: 0.6,
    speed: 1,
    spread: 1,
    style: 'solid',
    glow: 0.5,
    colors: 'pinks',
    color: '#ff2fa6',
    color2: '#9b5cff',
    x: 0.5,
    y: 0.5,
    opacity: 1,
    blend: 'source-over',
    pulse: 0.15,
    every: 1
  },
  flower: {
    flower: 'rose',
    style: 'soft',
    colors: 'one',
    color: '#ff2f6d',
    color2: '#7a0f3a',
    centerColor: '#ffd23f',
    leafColor: '#3ddc97',
    petals: 16,
    motion: 'sway',
    speed: 1,
    size: 0.5,
    count: 1,
    spread: 0.8,
    x: 0.5,
    y: 0.5,
    rotation: 0,
    glow: 0.4,
    opacity: 1,
    blend: 'source-over',
    pulse: 0.15,
    every: 1
  },
  fractal: {
    fractal: 'tree',
    colors: 'two',
    color: '#ff2fa6',
    color2: '#3ff0ff',
    motion: 'sway',
    speed: 1,
    detail: 0.6,
    size: 0.6,
    thickness: 0.3,
    x: 0.5,
    y: 0.5,
    rotation: 0,
    glow: 0.6,
    opacity: 1,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  crown: {
    stretchX: 1,
    stretchY: 1,
    crown: 'queen',
    style: 'neon',
    colors: 'one',
    color: '#ff2fa6',
    gemColor: '#3ff0ff',
    sparkle: 0.6,
    motion: 'static',
    speed: 1,
    size: 0.3,
    x: 0.5,
    y: 0.3,
    rotation: 0,
    glow: 0.8,
    opacity: 1,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  wings: {
    stretchX: 1,
    stretchY: 1,
    wings: 'angel',
    style: 'neon',
    colors: 'two',
    color: '#ffffff',
    color2: '#ff6ec7',
    gap: 0.9,
    motion: 'flap',
    flap: 0.4,
    speed: 1,
    size: 0.35,
    x: 0.5,
    y: 0.5,
    rotation: 0,
    glow: 0.8,
    opacity: 1,
    blend: 'screen',
    pulse: 0,
    every: 1
  },
  ringheart: {
    stretchX: 1,
    stretchY: 1,
    heartColor: '#e0182d',
    ringColor: '#ffd92e',
    inkColor: '#000000',
    ink: 0,
    thickness: 1,
    motion: 'sway',
    speed: 1,
    size: 0.6,
    x: 0.5,
    y: 0.5,
    rotation: 0,
    glow: 0,
    glowBeat: 0.4,
    opacity: 1,
    blend: 'source-over',
    pulse: 0.15,
    every: 1
  },
  antler: {
    antler: 'deer',
    style: 'neon',
    colors: 'two',
    color: '#3ff0ff',
    color2: '#ff2fa6',
    motion: 'sway',
    speed: 1,
    seed: 1,
    wild: 0.4,
    fade: 0.5,
    thickness: 0.5,
    size: 0.6,
    x: 0.5,
    y: 0.5,
    rotation: 0,
    glow: 0.6,
    opacity: 1,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  wire: {
    model: 'skull',
    colors: 'two',
    color: '#3ff0ff',
    color2: '#9b5cff',
    motion: 'hover',
    speed: 1,
    turn: 0,
    tilt: 10,
    roll: 0,
    fade: 0.6,
    thickness: 0.3,
    size: 0.6,
    x: 0.5,
    y: 0.5,
    glow: 0.7,
    opacity: 1,
    blend: 'screen',
    pulse: 0.15,
    every: 1
  },
  flythrough: {
    /** Placed at x, y, w wide and h tall (parts of the frame); 1 × 1 fills it. */
    x: 0.5,
    y: 0.5,
    w: 1,
    h: 1,
    scene: 'checker',
    shape: 'round',
    loop: 8,
    speed: 1,
    twist: 0.5,
    spin: 0,
    count: 0.35,
    mirror: 0,
    look: 'neon',
    colors: 'two',
    color: '#ff2fa6',
    color2: '#3ff0ff',
    bg: '#05040a',
    bgOpacity: 1,
    fill: 0.3,
    fog: 0.6,
    fogColor: '#05040a',
    thickness: 0.3,
    glow: 0.6,
    opacity: 1,
    blend: 'source-over'
  },
  landscape: {
    landscape: 'mountains',
    motion: 'fly',
    speed: 1,
    colors: 'two',
    color: '#3ff0ff',
    color2: '#ff2fa6',
    height: 0.7,
    horizon: 0.5,
    detail: 0.5,
    fillColor: '#0a0814',
    fillOpacity: 1,
    thickness: 0.3,
    glow: 0.6,
    opacity: 1,
    blend: 'source-over',
    pulse: 0,
    every: 1
  },
  sun: {
    color: '#ffd23f',
    color2: '#ff2fa6',
    stripes: 1,
    size: 0.57,
    x: 0.5,
    y: 0.4,
    glow: 0.7,
    opacity: 1,
    blend: 'source-over',
    pulse: 0,
    every: 1
  },
  clouds: {
    color: '#ffc4e1',
    color2: '#a873ff',
    count: 14,
    size: 1,
    /** How far down the frame they go (0..1). */
    reach: 0.42,
    softness: 0.7,
    motion: 'drift',
    direction: 'right',
    speed: 1,
    seed: 1,
    opacity: 0.85,
    blend: 'source-over'
  },
  crop: {
    crop: 'rings',
    style: 'neon',
    motion: 'spin',
    speed: 1,
    count: 0.5,
    filled: 1,
    colors: 'two',
    color: '#3ddc97',
    color2: '#3ff0ff',
    tilt: 0,
    size: 0.8,
    x: 0.5,
    y: 0.5,
    thickness: 0.3,
    glow: 0.6,
    opacity: 1,
    blend: 'source-over',
    pulse: 0.15,
    every: 1
  },
  circuit: {
    circuit: 'frame',
    /** For a single corner: tl, tr, bl or br. */
    corner: 'tl',
    cornerStyle: 'classic',
    barStyle: 'data',
    style: 'neon',
    rotation: 0,
    bend: 'up',
    ends: 'node',
    lines: 3,
    seed: 1,
    detail: 0.5,
    margin: 0.04,
    color: '#3ff0ff',
    color2: '#ff2fa6',
    size: 0.9,
    x: 0.5,
    y: 0.5,
    thickness: 0.3,
    glow: 0.7,
    opacity: 1,
    blend: 'screen'
  },
  ornament: {
    design: 'sunburst',
    /** frame, corners (all four), corner (one) or middle. */
    piece: 'frame',
    /** For a single corner: tl, tr, bl or br. */
    corner: 'tl',
    /** For a whole frame, which sides get a middle piece: top, both, all or none. */
    middles: 'both',
    style: 'shiny',
    /** A corner's outer point, or the middle of a middle piece's top edge. */
    x: 0.5,
    y: 0.04,
    rotation: 0,
    size: 1.3,
    margin: 0.03,
    color: '#d9b45a',
    color2: '#1f6f78',
    color3: '#5f8f5a',
    thickness: 1,
    glow: 0.7,
    opacity: 1,
    blend: 'source-over'
  },
  lyrics: {
    lyrics: '',
    style: 'across',
    font: 'Orbitron',
    x: 0.5,
    y: 0.82,
    size: 0.07,
    color: '#ffffff',
    highlight: '#ff2fa6',
    glow: 0.7,
    glowColor: '#ff2fa6',
    opacity: 1,
    ...PULSE
  },
  overlay: {
    style: 'viewfinder',
    color: '#ffffff',
    opacity: 0.9,
    grain: 0.35,
    flicker: 0.3,
    tint: '#ff2fa6',
    shade: 0.88,
    vhs: 0.6
  }
}

export const KIND_LABEL: Record<LayerKind, string> = {
  blank: 'Empty layer',
  media: 'Image or video',
  pulse: 'Beat pulse',
  dark: 'Opacity layer',
  text: 'Text',
  captions: 'Captions',
  narration: 'Narration',
  overlay: 'Overlay',
  shape: 'Shape',
  math: 'Math shape',
  hearts: 'Heart particles',
  lyrics: 'Lyrics',
  flower: 'Flower',
  fractal: 'Fractal',
  antler: 'Antlers',
  wire: '3D wireframe',
  landscape: 'Landscape',
  sun: 'Sun',
  clouds: 'Clouds',
  crop: 'Crop circle',
  circuit: 'Circuits',
  ornament: 'Ornament frame',
  crown: 'Crown',
  wings: 'Wings',
  ringheart: 'Heart with rings',
  flythrough: 'Fly-through',
  sea: 'Sea creature',
  retro: 'Retro',
  pixel: '8-bit',
  fx: 'Effect',
  snow: 'TV snow',
  bars: 'Color bars',
  lasers: 'Laser show',
  cyber: 'Cyberspace',
  city: 'Cityscape',
  code: 'Scrolling code'
}

export const SHAPES = [
  'circle',
  'square',
  'triangle',
  'star',
  'diamond',
  'hexagon',
  'octagon',
  'heart',
  'ladder'
] as const
export type ShapeType = (typeof SHAPES)[number]
/** Shapes with corners, which the Corner roundness slider can soften. */
export const CORNERED_SHAPES = ['square', 'triangle', 'star', 'diamond', 'hexagon', 'octagon']

export function makeLayer(
  kind: LayerKind,
  name: string,
  props: Props = {},
  extra: Partial<Layer> = {}
): Layer {
  return {
    id: newId(),
    kind,
    name,
    visible: true,
    start: 0,
    end: null,
    props: { ...DEFAULT_PROPS[kind], ...props },
    ...extra
  }
}

/** How one video or picture layer changes into the next. */
export type TransitionStyle = 'crossfade' | 'black' | 'glitch' | 'tv'
export interface Transition {
  id: string
  /** The layer that ends, and the one that starts: it follows them when they move. */
  a: string
  b: string
  style: TransitionStyle
  /** Seconds, half on each side of the cut. */
  length: number
}

export const project = $state({
  name: 'Untitled visualizer',
  format: '16:9' as Format,
  type: 'video' as ProjectType,
  /** Project settings: how sharp the preview and export are, and frames per second. */
  resolution: '720p' as Resolution,
  fps: 30,
  /** For a Canvas or TikTok/Reel: where the clip starts in the song, and how long it is. */
  clipStart: 0,
  clipLength: 0,
  /** Made from the Flipbook tile: it has its own screen, with pages instead of a timeline. */
  flipbook: false,
  /** How a flipbook's pages play. */
  flip: flipDefaults(),
  /** Video Editor Mode: new videos go after the last one, up to VIDEO_EDIT_MAX seconds. */
  videoEdit: false,
  /** How loud the song is, 0..1 (to keep it under someone talking). */
  songVolume: 1,
  /** Video Editor Mode: seconds into the song where the edit starts (slide the song's row). */
  songStart: 0,
  /** Index 0 is the top layer, like Photoshop's Layers panel. */
  layers: [] as Layer[],
  /** The blocks on the timeline's Transitions row. */
  transitions: [] as Transition[],
  assets: [] as Asset[],
  selectedId: null as string | null,
  tool: 'move' as Tool,
  /** Width of the right-hand panel in pixels (drag its left edge to resize). */
  sideWidth: Number(localStorage.getItem('sideWidth')) || 330,
  /** Which tab the right-hand panel shows. */
  panel: 'Properties' as 'Properties' | 'Effects' | 'Assets',
  /** Brush and eraser size, as a fraction of the canvas height. */
  brushSize: 0.05,
  brushColor: '#ff2fa6',
  /** 0 = hard edge, 1 = very soft (feathered) edge. Used by brush and eraser. */
  brushSoftness: 0,
  /** Shape tool settings for the next shape drawn. */
  shapeType: 'star' as string,
  shapeFilled: true,
  bpm: 120,
  /** Time of the first downbeat, so pulses line up with the song. */
  firstBeat: 0,
  time: 0,
  duration: 30,
  playing: false,
  audio: null as AudioTrack | null,
  toast: '' as string,
  /** Bumped whenever a mask changes, so thumbnails can refresh. */
  maskVersion: 0
})

export function selectedLayer(): Layer | undefined {
  return project.layers.find((l) => l.id === project.selectedId)
}

export function assetById(id: unknown): Asset | undefined {
  return project.assets.find((a) => a.id === id)
}

/** Whether a layer plays a file through time, so trimming it cuts into the file. */
export function plays(layer: Layer): boolean {
  return layer.kind === 'media' || layer.kind === 'narration'
}

export function layerAsset(layer: Layer): Asset | undefined {
  return plays(layer) ? assetById(layer.props.assetId) : undefined
}

export function layerEnd(layer: Layer): number {
  return layer.end ?? project.duration
}

/** The part of the song this project plays and exports, in song seconds. */
/** The project's kind, as shown in the top bar and file names ("Flipbook" for those). */
export function projectKind(): string {
  if (project.flipbook) return 'Flipbook'
  // A portrait project whose shape was changed isn't portrait any more.
  const { width, height } = FORMATS[project.format]
  if (project.type === 'reel' && width >= height) return PROJECT_TYPES.video.short
  return PROJECT_TYPES[project.type].short
}

/** Longest Video edit, in seconds (5 minutes). Only the videos on screen play. */
export const VIDEO_EDIT_MAX = 300

/** "5 s", "5.5 s", "5.13 s". */
export function formatSeconds(s: number): string {
  return `${Math.round(s * 100) / 100} s`
}

/** Where the last video or picture ends, not counting any that fill the whole timeline. */
export function lastMediaEnd(): number {
  return Math.max(0, ...project.layers.map((l) => (l.kind === 'media' ? (l.end ?? 0) : 0)))
}

/** The whole song's length in seconds, or 0 without one. */
export function songLength(): number {
  return assetById(project.audio?.assetId)?.duration ?? 0
}

/** Where in the song the timeline starts. A visualizer always plays it from the beginning. */
export function songOffset(): number {
  return project.videoEdit && project.audio ? project.songStart : 0
}

/** The song's first beat, in timeline seconds (before 0 when the song starts partway in). */
export function firstBeatAt(): number {
  return project.firstBeat - songOffset()
}

/** Where the last video, picture or narration ends: how far an edit plays. */
export function lastEnd(): number {
  return Math.max(
    lastMediaEnd(),
    ...project.layers.map((l) => (l.kind === 'narration' ? (l.end ?? 0) : 0))
  )
}

export function clipRange(): { start: number; end: number } {
  if (project.flipbook) {
    // Every page, as many times over as asked.
    const start = flipStart()
    return { start, end: Math.min(project.duration, start + flipLength()) }
  }
  if (project.videoEdit) {
    // Up to the last video, picture or narration, even if the song goes on. One that runs
    // to the end of the timeline (a looping background) follows the rest.
    const last = lastEnd() || (project.audio ? project.duration : 30)
    return { start: 0, end: Math.min(project.duration, last) }
  }
  if (project.type === 'video' || !project.clipLength) return { start: 0, end: project.duration }
  const start = Math.min(Math.max(0, project.clipStart), Math.max(0, project.duration - 1))
  return { start, end: Math.min(project.duration, start + project.clipLength) }
}

/** Which size properties a layer has, so a corner drag can scale them. */
export function sizeKeys(layer: Layer): string[] {
  switch (layer.kind) {
    case 'media':
      return ['scale']
    case 'shape':
      return ['w', 'h']
    case 'hearts':
      return layer.props.mode === 'orbit' ? ['spread'] : ['size']
    case 'code':
    case 'flythrough':
    case 'cyber':
    case 'city':
      return ['w', 'h']
    default:
      return ['size']
  }
}

/**
 * Which properties the side handles change: a shape's own width and height, or a
 * Width/Height stretch for layers that only have one size. Null: corners only.
 */
export function stretchKeys(layer: Layer): { x: string; y: string } | null {
  if (layer.kind === 'shape') return { x: 'w', y: 'h' }
  if (['code', 'flythrough', 'cyber', 'city'].includes(layer.kind)) return { x: 'w', y: 'h' }
  if (layer.props.stretchX !== undefined) return { x: 'stretchX', y: 'stretchY' }
  return null
}

/** Switch what the project is for, with that type's shape and length. */
export function setProjectType(type: ProjectType): void {
  const info = PROJECT_TYPES[type]
  project.type = type
  project.format = info.format
  project.clipLength = info.defaultLength
  if (type === 'video') project.clipStart = 0
}

/**
 * Where a video layer is in its own video at song time `t`: the part between the clip's
 * edges plays, so trimming the left edge cuts the start and moving the clip keeps that part.
 */
export function videoTime(layer: Layer, t: number, duration: number): number {
  const rate = Number(layer.props.speed) || 1
  // The clip playing now, or else the next one (so the video waits at its first frame).
  const clips = clipsOf(layer)
  const c = clips.find((c) => t <= c.end) ?? clips[clips.length - 1]
  // A crossfade starts showing it before its cut, using the footage trimmed off if any.
  const lead = c === clips[0] ? Math.min(0, shownClips(layer)[0].start - c.start) : 0
  const local = Math.max(0, c.trimIn + Math.max(lead, t - c.start) * rate)
  if (!(duration > 0)) return 0
  // A video that plays once holds its last frame.
  return loops(layer) ? local % duration : Math.min(local, Math.max(0, duration - LAST_FRAME))
}

/** How far before a video's end its last frame is safely showing, in seconds. */
export const LAST_FRAME = 0.05

export function loops(layer: Layer): boolean {
  return Number(layer.props.loop ?? 1) === 1
}

/** The latest a video clip can end without running out, or Infinity (looping, or no video). */
export function footageEnd(layer: Layer, clip: Clip): number {
  const asset = layerAsset(layer)
  if (!asset || asset.kind === 'image' || !asset.duration || loops(layer)) return Infinity
  return clip.start + (asset.duration - clip.trimIn) / (Number(layer.props.speed) || 1)
}

/**
 * A flipbook's picture at time `t`: the id of one of its drawings (props.frames, ids
 * separated by commas), or undefined for a plain picture or video layer.
 */
export function flipbookFrame(layer: Layer, t: number): string | undefined {
  const frames = String(layer.props.frames ?? '')
    .split(',')
    .filter((id) => id && assetById(id) && !assetById(id)?.missing)
  if (frames.length === 0) return undefined
  const n = frames.length
  const on = String(layer.props.flipOn ?? 'time')
  let step: number
  if (on === 'time')
    step = Math.floor(Math.max(0, t - layer.start) * (Number(layer.props.fps) || 8))
  else {
    // On the beat: a new drawing every beat (or half beat), counted from the song's grid.
    const per = (60 / project.bpm) * (on === 'half' ? 0.5 : 1)
    step = Math.floor(Math.max(0, t - firstBeatAt()) / per + 1e-6)
  }
  const mode = String(layer.props.flipMode ?? 'loop')
  if (mode === 'once') return frames[Math.min(step, n - 1)]
  if (mode === 'bounce' && n > 2) {
    const cycle = 2 * n - 2
    const k = step % cycle
    return frames[k < n ? k : cycle - k]
  }
  return frames[step % n]
}

export function isActive(layer: Layer, t: number): boolean {
  return layer.visible && clipAt(layer, t) !== undefined && onThisPage(layer, t)
}

// ---- Clips: cutting a layer into pieces on its own timeline row ----

/** A layer's pieces on the timeline: its clips once split, else one clip for the whole. */
export function clipsOf(layer: Layer): Clip[] {
  if (layer.clips?.length) return layer.clips
  return [{ start: layer.start, end: layerEnd(layer), trimIn: Number(layer.props.trimIn) || 0 }]
}

export function clipAt(layer: Layer, t: number): Clip | undefined {
  return shownClips(layer).find((c) => t >= c.start && t <= c.end)
}

// ---- Transitions between two layers ----

/** Layers this close (in seconds) count as touching. */
const TOUCH = 0.05
/** Overlapping by up to this much still looks like one video following another. */
const MAX_OVERLAP = 3

/** Where one layer hands over to the next, or null if they're apart. */
function cutBetween(a: Layer | undefined, b: Layer | undefined): number | null {
  if (!a || !b || a === b || a.kind !== 'media' || b.kind !== 'media') return null
  if (!a.visible || !b.visible) return null
  const end = layerEnd(a)
  if (b.start > end + TOUCH || b.start <= a.start || layerEnd(b) <= end) return null
  return (end + b.start) / 2
}

export interface Span {
  a: Layer
  b: Layer
  from: number
  cut: number
  to: number
}

/** When a transition plays. Null while its two layers are apart (it returns when they meet). */
export function transitionSpan(tr: Transition): Span | null {
  const a = project.layers.find((l) => l.id === tr.a)
  const b = project.layers.find((l) => l.id === tr.b)
  const cut = cutBetween(a, b)
  if (cut === null) return null
  // Never past the middle of either clip, so the ones around a short clip don't collide.
  const last = clipsOf(a!).at(-1)!
  const first = clipsOf(b!)[0]
  const half = Math.min(tr.length, last.end - last.start, first.end - first.start) / 2
  return { a: a!, b: b!, from: cut - half, cut, to: cut + half }
}

/** The transitions a layer ends and starts with. */
export function transitionsOf(layer: Layer): { in?: [Transition, Span]; out?: [Transition, Span] } {
  const found: { in?: [Transition, Span]; out?: [Transition, Span] } = {}
  for (const tr of project.transitions) {
    if (tr.a !== layer.id && tr.b !== layer.id) continue
    const span = transitionSpan(tr)
    if (!span) continue
    if (tr.b === layer.id) found.in ??= [tr, span]
    else found.out ??= [tr, span]
  }
  return found
}

/** A layer's clips as they show: a transition decides when the first starts and the last ends. */
export function shownClips(layer: Layer): Clip[] {
  const clips = clipsOf(layer)
  if (!project.transitions.length || layer.kind !== 'media') return clips
  const tr = transitionsOf(layer)
  if (!tr.in && !tr.out) return clips
  const out = clips.map((c) => ({ ...c }))
  if (tr.in) out[0].start = tr.in[0].style === 'crossfade' ? tr.in[1].from : tr.in[1].cut
  if (tr.out) out.at(-1)!.end = tr.out[0].style === 'crossfade' ? tr.out[1].to : tr.out[1].cut
  return out
}

/** Every place one video or picture follows another, with its transition if it has one. */
export function mediaCuts(): { a: Layer; b: Layer; at: number; tr?: Transition }[] {
  const out: { a: Layer; b: Layer; at: number; tr?: Transition }[] = []
  const free = (a: Layer, b: Layer): boolean => !out.some((c) => c.a === a || c.b === b)
  for (const tr of project.transitions) {
    const s = transitionSpan(tr)
    if (s && free(s.a, s.b)) out.push({ a: s.a, b: s.b, at: s.cut, tr })
  }
  for (const a of project.layers)
    for (const b of project.layers) {
      const at = cutBetween(a, b)
      if (at !== null && layerEnd(a) - b.start <= MAX_OVERLAP && free(a, b)) out.push({ a, b, at })
    }
  return out
}

export function addTransition(a: Layer, b: Layer): Transition {
  // One transition per end: an old one waiting for a layer that moved away is replaced.
  project.transitions = project.transitions.filter((t) => t.a !== a.id && t.b !== b.id)
  const tr: Transition = { id: newId('trans'), a: a.id, b: b.id, style: 'crossfade', length: 1 }
  project.transitions.push(tr)
  return tr
}

/** The layers joined by transitions after this one (or before it), nearest first. */
export function joined(layer: Layer, side: 'after' | 'before'): Layer[] {
  const out: Layer[] = []
  for (let l: Layer | undefined = layer; l;) {
    const tr = transitionsOf(l)
    const next: Layer | undefined = side === 'after' ? tr.out?.[1].b : tr.in?.[1].a
    if (!next || next.id === layer.id || out.some((o) => o.id === next.id)) break
    out.push(next)
    l = next
  }
  return out
}

/** Slide a whole layer along the timeline. */
export function shiftLayer(layer: Layer, by: number): void {
  layer.start += by
  if (layer.end !== null) layer.end += by
  for (const c of layer.clips ?? []) {
    c.start += by
    c.end += by
  }
}

export function removeTransition(id: string): void {
  project.transitions = project.transitions.filter((t) => t.id !== id)
}

/** Whether a layer hides everything under it. */
function coversFrame(l: Layer): boolean {
  const p = l.props
  return (
    p.fit === 'cover' &&
    Number(p.opacity ?? 1) === 1 &&
    (p.blend || 'source-over') === 'source-over'
  )
}

/** How a layer is changed at `t` by the transitions on the Transitions row. */
function rowTransitionAt(layer: Layer, t: number): Drawn | null {
  const { in: before, out: after } = transitionsOf(layer)
  const hit = [before, after].find((x) => x && t >= x[1].from && t <= x[1].to)
  if (!hit) return null
  const [tr, s] = hit
  const dir = hit === before ? 'in' : 'out'
  const half = Math.max(1e-6, s.cut - s.from)
  if (tr.style !== 'crossfade') {
    const amount = Math.max(0, 1 - Math.abs(t - s.cut) / half)
    return { kind: tr.style, amount, dir }
  }
  // Only the upper one fades when it hides the lower: fading both would dip to black.
  const upper = project.layers.indexOf(s.a) < project.layers.indexOf(s.b) ? s.a : s.b
  if (layer.id !== upper.id && coversFrame(upper)) return null
  const p = (t - s.from) / (2 * half)
  return { kind: 'fade', amount: Math.min(1, Math.max(0, dir === 'in' ? 1 - p : p)), dir }
}

/** After the clips change: keep them in order and `start`/`end` around them. */
export function fitToClips(layer: Layer): void {
  const clips = layer.clips
  if (!clips?.length) return
  clips.sort((a, b) => a.start - b.start)
  layer.start = clips[0].start
  layer.end = clips[clips.length - 1].end
  // (Captions keep theirs: the words are in them.)
  if (clips.length === 1 && layer.kind !== 'captions') {
    // Back to a plain layer.
    if (plays(layer)) layer.props.trimIn = clips[0].trimIn
    delete layer.clips
  }
}

/** Cut a layer in two at `t` (both pieces stay on its row). False if `t` isn't inside it. */
export function splitLayer(layer: Layer, t: number): boolean {
  const clips = clipsOf(layer).map((c) => ({ ...c }))
  const i = clips.findIndex((c) => t > c.start + 0.1 && t < c.end - 0.1)
  if (i === -1) return false
  const c = clips[i]
  const rate = Number(layer.props.speed) || 1
  clips.splice(
    i,
    1,
    { ...c, end: t },
    // The second piece carries on from the frame where the cut is.
    { ...c, start: t, trimIn: c.trimIn + (t - c.start) * rate }
  )
  layer.clips = clips
  fitToClips(layer)
  return true
}

/**
 * Delete one piece of a split layer. `closeGap` slides the pieces after it left to fill
 * the space. Deleting the only piece removes the layer.
 */
export function deleteClip(layer: Layer, index: number, closeGap: boolean): void {
  const clips = clipsOf(layer).map((c) => ({ ...c }))
  if (clips.length <= 1) {
    removeLayer(layer.id)
    return
  }
  const [gone] = clips.splice(index, 1)
  if (!gone) return
  // Closing the gap brings along the layers joined after it by transitions.
  const after = closeGap ? joined(layer, 'after') : []
  const endBefore = layerEnd(layer)
  if (closeGap) {
    const len = gone.end - gone.start
    for (const c of clips) {
      if (c.start >= gone.end - 1e-6) {
        c.start -= len
        c.end -= len
      }
    }
  }
  layer.clips = clips
  fitToClips(layer)
  for (const l of after) shiftLayer(l, layerEnd(layer) - endBefore)
}

/**
 * How a layer comes and goes at its clips' ends. `edgeFx` where it starts after a gap or
 * stops before one (default: fade); `joinFx` where two parts of a split layer meet
 * (default: none, it plays straight on). `fade` is how long it lasts, in seconds.
 */
export type TransitionKind = 'fade' | 'glitch' | 'tv' | 'black'
/** A layer partway through a transition: amount 1 = fully gone, 0 = fully there. */
type Drawn = { kind: TransitionKind; amount: number; dir: 'in' | 'out' }

export function transitionAt(layer: Layer, t: number): Drawn | null {
  if (project.transitions.length && layer.kind === 'media') {
    const row = rowTransitionAt(layer, t)
    if (row) return row
  }
  const len = layer.props.fade === undefined ? FADE_DEFAULT : Number(layer.props.fade) || 0
  if (len <= 0) return null
  const clips = shownClips(layer)
  const i = clips.findIndex((c) => t >= c.start && t <= c.end)
  if (i === -1) return null
  const c = clips[i]
  const edge = clipEdges(layer, i)
  const fxFor = (e: Edge): string =>
    e === 'open'
      ? String(layer.props.edgeFx ?? 'fade')
      : e === 'join'
        ? String(layer.props.joinFx ?? 'none')
        : 'none'
  const inFx = fxFor(edge.start)
  const outFx = fxFor(edge.end)
  // 1 = fully gone (right at the edge), 0 = fully there.
  const inAmt = inFx === 'none' ? 0 : 1 - (t - c.start) / len
  const outAmt = outFx === 'none' ? 0 : 1 - (c.end - t) / len
  if (inAmt <= 0 && outAmt <= 0) return null
  return inAmt >= outAmt
    ? { kind: inFx as TransitionKind, amount: Math.min(1, inAmt), dir: 'in' }
    : { kind: outFx as TransitionKind, amount: Math.min(1, outAmt), dir: 'out' }
}

/** Seconds a layer fades in and out where it starts or stops partway through the song. */
export const FADE_DEFAULT = 0.3

/**
 * What each end of a clip meets: 'open' where it starts after a gap or stops before one
 * (it fades there), 'join' where it touches another part of the same layer (it plays
 * straight on), 'cut' where another video follows (a transition or a plain cut), or
 * 'song' at the very start or end of the song.
 */
export type Edge = 'open' | 'join' | 'cut' | 'song'

export function clipEdges(layer: Layer, index: number): { start: Edge; end: Edge } {
  const clips = clipsOf(layer)
  const c = clips[index]
  const touch = (a: number, b: number): boolean => Math.abs(a - b) < 1e-3
  const media = layer.kind === 'media'
  const tr = media && project.transitions.length ? transitionsOf(layer) : {}
  const plain = media && Number(layer.props.cut) === 1
  const others = plain
    ? project.layers.filter(
        (l) => l !== layer && l.id !== layer.id && l.kind === 'media' && l.visible
      )
    : []
  const cutIn = index === 0 && (!!tr.in || others.some((l) => touch(layerEnd(l), c.start)))
  const cutOut =
    index === clips.length - 1 && (!!tr.out || others.some((l) => touch(l.start, c.end)))
  return {
    start:
      c.start <= 0.01
        ? 'song'
        : clips[index - 1] && touch(clips[index - 1].end, c.start)
          ? 'join'
          : cutIn
            ? 'cut'
            : 'open',
    end:
      c.end >= project.duration - 0.01
        ? 'song'
        : clips[index + 1] && touch(clips[index + 1].start, c.end)
          ? 'join'
          : cutOut
            ? 'cut'
            : 'open'
  }
}

/**
 * 0..1 envelope that jumps to 1 on each pulse and decays quickly.
 * `every` is how many beats between pulses (1 = every beat, 2 = half time, 4 = every bar).
 */
export function beatEnvelope(t: number, every: number): number {
  const beatLength = 60 / project.bpm
  const period = beatLength * (every || 1)
  const since = t - firstBeatAt()
  if (since < 0) return 0
  const phase = (since % period) / beatLength
  return Math.exp(-phase * 5)
}

/**
 * Where the beat stands on a slower clock, one tick every `every` beats: which tick it is
 * (counting from the first beat) and how many beats into it. Null before the first beat.
 */
export function beatClock(t: number, every: number): { tick: number; age: number } | null {
  const beatLength = 60 / project.bpm
  const period = beatLength * (every || 1)
  const since = t - firstBeatAt()
  if (since < 0) return null
  return { tick: Math.floor(since / period), age: (since % period) / beatLength }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(message: string): void {
  project.toast = message
  clearTimeout(toastTimer)
  // Longer messages stay up longer so there's time to read them.
  toastTimer = setTimeout(() => (project.toast = ''), Math.max(2800, message.length * 60))
}

/** Most layers a project can hold; keeps preview and export responsive. */
export const MAX_LAYERS = 50

/**
 * V1: no Pulse or Float on Flipbook drawings or Flipbook layers (pulsing seemed to slow
 * the flipbook down instead of beating). Their controls are hidden and render ignores them.
 */
export function noBeatMotion(layer: Layer): boolean {
  return Boolean(layer.props.frames) || (project.flipbook && !!layer.page)
}

/** Pulse and Float controls, hidden where noBeatMotion says so. */
export const BEAT_MOTION_KEYS = ['pulse', 'every', 'float', 'floatSide', 'floatSpeed']

/** Most drawings in one Flipbook: 8 seconds at 8 drawings a second. */
export const FLIPBOOK_MAX_DRAWINGS = 64

/** The layer cap for this project: a Flipbook has room for 64 drawings plus a few
 *  more layers (background, song, text). */
export function maxLayers(): number {
  return project.flipbook ? FLIPBOOK_MAX_DRAWINGS + 6 : MAX_LAYERS
}

/** Insert above the selected layer (or at the top), like Photoshop. Returns false at the cap. */
/** A short name for a new layer: Layer 1, Layer 2… (Drawing 1, Drawing 2… in a Flipbook). */
export function nextLayerName(): string {
  const word = project.flipbook ? 'Drawing' : 'Layer'
  const used = project.layers.map(
    (l) => Number(new RegExp(`^${word} (\\d+)$`).exec(l.name)?.[1]) || 0
  )
  return `${word} ${Math.max(0, ...used) + 1}`
}

export function addLayer(layer: Layer): boolean {
  if (project.layers.length >= maxLayers()) {
    toast(`A project can have up to ${maxLayers()} layers. Remove one to add another.`)
    return false
  }
  let i = project.layers.findIndex((l) => l.id === project.selectedId)
  if (project.flipbook) {
    // An empty layer is a page. Pages stay together: a new one comes after the selected
    // page (or last), and anything else shows on every page, in front of them all.
    if (layer.kind === 'blank') layer.page = true
    if (!layer.page) i = 0
    else if (!project.layers[i]?.page) i = project.layers.findIndex((l) => l.page)
  }
  project.layers.splice(i === -1 ? 0 : i, 0, layer)
  project.selectedId = layer.id
  return true
}

export function removeLayer(id: string): void {
  const i = project.layers.findIndex((l) => l.id === id)
  if (i === -1) return
  project.layers.splice(i, 1)
  // Don't auto-select another layer, so pressing Delete twice can't remove a second one.
  if (project.selectedId === id) project.selectedId = null
}

export function moveLayer(id: string, delta: -1 | 1): void {
  const i = project.layers.findIndex((l) => l.id === id)
  const j = i + delta
  if (i === -1 || j < 0 || j >= project.layers.length) return
  const [layer] = project.layers.splice(i, 1)
  project.layers.splice(j, 0, layer)
}

export function formatTime(t: number, withFraction = true): string {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  const whole = Math.floor(s).toString().padStart(2, '0')
  if (!withFraction) return `${m}:${whole}`
  const frac = Math.floor((s % 1) * 100)
    .toString()
    .padStart(2, '0')
  return `${m.toString().padStart(2, '0')}:${whole}.${frac}`
}

// A new project starts with one empty layer, ready for an image or video.
project.layers = [makeLayer('blank', 'Layer 1')]
project.selectedId = project.layers[0].id
