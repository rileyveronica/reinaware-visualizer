// Inline SVG icon paths (24×24, stroked). Kept here so components stay readable.
import { keys } from './keys'
import type { Tool } from './project.svelte'

export const TOOL_INFO: Record<
  Tool,
  {
    label: string
    key: string
    path: string
    /** How to use it: shown after resting the mouse on the tool for 2 seconds. */
    tip: string
  }
> = {
  move: {
    label: 'Move',
    key: 'V',
    tip: 'Drag pictures, shapes, text and rings to move them. Drag a corner to resize, or the pink handle to rotate. Drop files on the canvas to add them.',
    path: 'M12 3v18M3 12h18M12 3 9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3'
  },
  select: {
    label: 'Select parts: click a line in a drawing to give that part its own layer',
    key: 'M',
    tip: 'Click a line in a drawing to give that part its own layer. If parts touch or cross, paint over just the part you want. Remove the background first (in Properties).',
    path: 'M4 4h3M10 4h4M17 4h3v3M20 10v4M20 17v3h-3M14 20h-4M7 20H4v-3M4 14v-4M4 7V4'
  },
  brush: {
    label:
      'Brush: click to stamp a dot, or drag to paint, on an empty layer (or paint back what you erased)',
    key: 'B',
    tip: 'Drag to paint, or click to stamp a dot, on an empty layer. On other layers, it paints back what you erased.',
    path: 'M18 3l3 3-10 10-3-3zM8 13c-3 0-4 2-4 4 0 1-1 2-2 2 3 2 8 1 8-3'
  },
  eraser: {
    label: 'Eraser: erase parts of a layer to see below',
    key: 'E',
    tip: 'Drag over the parts of a layer you want to remove, so the layers below show through.',
    path: 'M16 3l5 5-11 11H5l-3-3zM9 10l5 5'
  },
  line: {
    label: 'Line: drag to draw a neon line',
    key: 'N',
    tip: 'Drag to draw a line. Ends snap to other lines. Drag an end to pivot it. Hold Shift for straight angles. Press Delete to remove the selected line.',
    path: 'M4 20 20 4'
  },
  shape: {
    label: 'Shape: drag on the canvas to draw',
    key: 'U',
    tip: 'Drag on the canvas to draw. Hold Shift for equal sides. Press Delete to remove the selected shape.',
    path: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z'
  },
  text: {
    label: 'Text: click on the canvas to add words',
    key: 'T',
    tip: 'Click on the canvas where you want the words, then type them.',
    path: 'M5 5h14M12 5v14M9 19h6'
  },
  zoom: {
    label: keys('Zoom: click to zoom in, Option-click to zoom out, drag to move around'),
    key: 'Z',
    tip: keys(
      'Click to zoom in. Option-click to zoom out. Drag to move around. Press 0 to fit the canvas. With any tool, pinch or ⌘ + scroll to zoom.'
    ),
    path: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l6 6'
  }
}

export const ICONS = {
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff:
    'M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.6 6.6C3.9 8.4 2 12 2 12s4 7 10 7c1.9 0 3.6-.6 5-1.4',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  soundOff: 'M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  play: 'M7 4v16l13-8z',
  pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
  start: 'M6 4v16M20 4 9 12l11 8z',
  fullscreen: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  import: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
  plus: 'M12 5v14M5 12h14',
  /** A curved arrow turning back to the left; redo is its mirror image. */
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  /** The top half of a song's waveform: bars of different heights on one baseline. */
  song: 'M3 19v-4M6 19v-8M9 19v-13M12 19v-6M15 19v-10M18 19v-5M21 19v-8',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'
}
