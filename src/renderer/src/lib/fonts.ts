// Bundled fonts (all free for commercial use: OFL or Apache licensed, via Fontsource).
// More can be added here; the plan is about 100.
import '@fontsource/inter/600.css'
import '@fontsource/bebas-neue/400.css'
import '@fontsource/monoton/400.css'
import '@fontsource/neonderthaw/400.css'
import '@fontsource/tilt-neon/400.css'
import '@fontsource/orbitron/700.css'
import '@fontsource/audiowide/400.css'
import '@fontsource/rubik-glitch/400.css'
import '@fontsource/vt323/400.css'
import '@fontsource/press-start-2p/400.css'
import '@fontsource/righteous/400.css'
import '@fontsource/syne/700.css'
import '@fontsource/quicksand/600.css'
import '@fontsource/pacifico/400.css'
import '@fontsource/lobster/400.css'
import '@fontsource/caveat/600.css'
import '@fontsource/permanent-marker/400.css'
import '@fontsource/playfair-display/700.css'

export interface FontInfo {
  family: string
  weight: number
  style: string
}

export const FONTS: FontInfo[] = [
  { family: 'Inter', weight: 600, style: 'Clean' },
  { family: 'Bebas Neue', weight: 400, style: 'Bold caps' },
  { family: 'Monoton', weight: 400, style: 'Neon' },
  { family: 'Neonderthaw', weight: 400, style: 'Neon script' },
  { family: 'Tilt Neon', weight: 400, style: 'Neon' },
  { family: 'Orbitron', weight: 700, style: 'Cyberpunk' },
  { family: 'Audiowide', weight: 400, style: 'Retro future' },
  { family: 'Rubik Glitch', weight: 400, style: 'Glitch' },
  { family: 'VT323', weight: 400, style: 'Terminal' },
  { family: 'Press Start 2P', weight: 400, style: 'Pixel' },
  { family: 'Righteous', weight: 400, style: 'Disco' },
  { family: 'Syne', weight: 700, style: 'Art' },
  { family: 'Quicksand', weight: 600, style: 'Rounded' },
  { family: 'Pacifico', weight: 400, style: 'Script' },
  { family: 'Lobster', weight: 400, style: 'Script' },
  { family: 'Caveat', weight: 600, style: 'Handwritten' },
  { family: 'Permanent Marker', weight: 400, style: 'Marker' },
  { family: 'Playfair Display', weight: 700, style: 'Elegant' }
]

export function fontInfo(family: string): FontInfo {
  return FONTS.find((f) => f.family === family) ?? FONTS[0]
}

export function cssFont(family: string, px: number): string {
  const f = fontInfo(family)
  return `${f.weight} ${px}px "${f.family}"`
}

/** Canvas text only uses a web font once it has loaded, so load them all up front. */
export function preloadFonts(): Promise<unknown> {
  return Promise.all(FONTS.map((f) => document.fonts.load(cssFont(f.family, 40)).catch(() => null)))
}
