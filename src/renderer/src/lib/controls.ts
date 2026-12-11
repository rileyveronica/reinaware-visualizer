// Which controls the Properties panel shows for each kind of layer.
import type { LayerKind } from './project.svelte'

export type Control =
  | {
      type: 'slider'
      key: string
      label: string
      min: number
      max: number
      step: number
      percent?: boolean
      unit?: string
    }
  | { type: 'color'; key: string; label: string }
  | {
      type: 'segment'
      key: string
      label: string
      options: { label: string; value: string | number }[]
    }
  | { type: 'select'; key: string; label: string; options: { label: string; value: string }[] }
  | { type: 'text'; key: string; label: string }

const blend: Control = {
  type: 'select',
  key: 'blend',
  label: 'Blend mode',
  options: [
    { label: 'Screen', value: 'screen' },
    { label: 'Add (lighter)', value: 'lighter' },
    { label: 'Normal', value: 'source-over' },
    { label: 'Overlay', value: 'overlay' }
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

const fit: Control = {
  type: 'segment',
  key: 'fit',
  label: 'Fit',
  options: [
    { label: 'Fill', value: 'cover' },
    { label: 'Fit', value: 'contain' }
  ]
}

export const CONTROLS: Record<LayerKind, Control[]> = {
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
      percent: true
    },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    {
      type: 'slider',
      key: 'strength',
      label: 'Pulse strength',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    {
      type: 'segment',
      key: 'every',
      label: 'Pulse on',
      options: [
        { label: 'Every beat', value: 1 },
        { label: 'Half time', value: 2 },
        { label: 'Every bar', value: 4 }
      ]
    },
    { type: 'color', key: 'color', label: 'Color' },
    blend,
    opacity
  ],
  text: [
    { type: 'text', key: 'text', label: 'Text' },
    { type: 'slider', key: 'size', label: 'Size', min: 0.02, max: 0.2, step: 0.001, percent: true },
    { type: 'color', key: 'color', label: 'Color' },
    { type: 'slider', key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.01, percent: true },
    { type: 'color', key: 'glowColor', label: 'Glow color' },
    opacity
  ],
  dark: [
    {
      type: 'slider',
      key: 'opacity',
      label: 'Darkness',
      min: 0,
      max: 1,
      step: 0.01,
      percent: true
    },
    { type: 'color', key: 'color', label: 'Tint' }
  ],
  video: [
    fit,
    { type: 'slider', key: 'speed', label: 'Speed', min: 0.25, max: 2, step: 0.05, unit: '×' },
    opacity
  ],
  image: [fit, opacity]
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
