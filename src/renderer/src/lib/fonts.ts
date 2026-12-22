// Bundled fonts (all free for commercial use: OFL or Apache licensed, via Fontsource),
// in three groups for the font picker's tabs.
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
import '@fontsource/arimo/400.css'
import '@fontsource/roboto/400.css'
import '@fontsource/open-sans/400.css'
import '@fontsource/lato/400.css'
import '@fontsource/source-sans-3/400.css'
import '@fontsource/work-sans/500.css'
import '@fontsource/montserrat/600.css'
import '@fontsource/poppins/500.css'
import '@fontsource/nunito/600.css'
import '@fontsource/raleway/600.css'
import '@fontsource/oswald/500.css'
import '@fontsource/merriweather/400.css'
import '@fontsource/lora/500.css'
import '@fontsource/roboto-slab/500.css'
import '@fontsource/bangers/400.css'
import '@fontsource/luckiest-guy/400.css'
import '@fontsource/fredoka/600.css'
import '@fontsource/chewy/400.css'
import '@fontsource/bubblegum-sans/400.css'
import '@fontsource/titan-one/400.css'
import '@fontsource/baloo-2/700.css'
import '@fontsource/sniglet/800.css'
import '@fontsource/comic-neue/700.css'
import '@fontsource/lilita-one/400.css'
import '@fontsource/boogaloo/400.css'
import '@fontsource/gochi-hand/400.css'
import '@fontsource/patrick-hand/400.css'
import '@fontsource/creepster/400.css'
import '@fontsource/rubik-bubbles/400.css'
import '@fontsource/shrikhand/400.css'
import '@fontsource/modak/400.css'
import '@fontsource/exo-2/600.css'
import '@fontsource/michroma/400.css'
import '@fontsource/oxanium/600.css'
import '@fontsource/rajdhani/600.css'
import '@fontsource/major-mono-display/400.css'
import '@fontsource/zen-dots/400.css'
import '@fontsource/bungee/400.css'
import '@fontsource/teko/500.css'
import '@fontsource/share-tech-mono/400.css'
import '@fontsource/wallpoet/400.css'
import '@fontsource/turret-road/700.css'
import '@fontsource/electrolize/400.css'
import '@fontsource/iceland/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/libre-baskerville/400.css'
import '@fontsource/josefin-sans/600.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/anton/400.css'
import '@fontsource/dancing-script/700.css'
import '@fontsource/rye/400.css'
import '@fontsource/rubik-wet-paint/400.css'
import '@fontsource/knewave/400.css'
import '@fontsource/gloria-hallelujah/400.css'
import '@fontsource/space-grotesk/600.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/faster-one/400.css'
import '@fontsource/silkscreen/400.css'
import '@fontsource/megrim/400.css'

declare global {
  interface Window {
    /** Chromium's Local Font Access; not in TypeScript's own types yet. */
    queryLocalFonts?: () => Promise<{ family: string }[]>
  }
}

export type FontGroup = 'basic' | 'fun' | 'futuristic' | 'system'

export const FONT_GROUPS: { value: FontGroup; label: string }[] = [
  { value: 'basic', label: 'Basic' },
  { value: 'fun', label: 'Fun' },
  { value: 'futuristic', label: 'Futuristic' },
  { value: 'system', label: 'My fonts' }
]

export interface FontInfo {
  family: string
  weight: number
  style: string
  group: FontGroup
}

export const FONTS: FontInfo[] = [
  // Basic
  { family: 'Inter', weight: 600, style: 'Clean', group: 'basic' },
  { family: 'Quicksand', weight: 600, style: 'Rounded', group: 'basic' },
  { family: 'Playfair Display', weight: 700, style: 'Elegant', group: 'basic' },
  { family: 'Arimo', weight: 400, style: 'Arial-style', group: 'basic' },
  { family: 'Roboto', weight: 400, style: 'Clean', group: 'basic' },
  { family: 'Open Sans', weight: 400, style: 'Clean', group: 'basic' },
  { family: 'Lato', weight: 400, style: 'Clean', group: 'basic' },
  { family: 'Source Sans 3', weight: 400, style: 'Clean', group: 'basic' },
  { family: 'Work Sans', weight: 500, style: 'Clean', group: 'basic' },
  { family: 'Montserrat', weight: 600, style: 'Geometric', group: 'basic' },
  { family: 'Poppins', weight: 500, style: 'Geometric', group: 'basic' },
  { family: 'Nunito', weight: 600, style: 'Rounded', group: 'basic' },
  { family: 'Raleway', weight: 600, style: 'Elegant', group: 'basic' },
  { family: 'Oswald', weight: 500, style: 'Tall', group: 'basic' },
  { family: 'Merriweather', weight: 400, style: 'Serif', group: 'basic' },
  { family: 'Lora', weight: 500, style: 'Serif', group: 'basic' },
  { family: 'Roboto Slab', weight: 500, style: 'Slab serif', group: 'basic' },
  { family: 'DM Sans', weight: 500, style: 'Clean', group: 'basic' },
  { family: 'Libre Baskerville', weight: 400, style: 'Serif', group: 'basic' },
  { family: 'Josefin Sans', weight: 600, style: 'Vintage', group: 'basic' },
  { family: 'Cormorant Garamond', weight: 600, style: 'Elegant', group: 'basic' },
  { family: 'Anton', weight: 400, style: 'Heavy', group: 'basic' },
  // Fun
  { family: 'Pacifico', weight: 400, style: 'Script', group: 'fun' },
  { family: 'Lobster', weight: 400, style: 'Script', group: 'fun' },
  { family: 'Caveat', weight: 600, style: 'Handwritten', group: 'fun' },
  { family: 'Permanent Marker', weight: 400, style: 'Marker', group: 'fun' },
  { family: 'Bangers', weight: 400, style: 'Comic book', group: 'fun' },
  { family: 'Luckiest Guy', weight: 400, style: 'Cartoon', group: 'fun' },
  { family: 'Fredoka', weight: 600, style: 'Bubbly', group: 'fun' },
  { family: 'Chewy', weight: 400, style: 'Cartoon', group: 'fun' },
  { family: 'Bubblegum Sans', weight: 400, style: 'Bubbly', group: 'fun' },
  { family: 'Titan One', weight: 400, style: 'Chunky', group: 'fun' },
  { family: 'Baloo 2', weight: 700, style: 'Rounded', group: 'fun' },
  { family: 'Sniglet', weight: 800, style: 'Rounded', group: 'fun' },
  { family: 'Comic Neue', weight: 700, style: 'Comic', group: 'fun' },
  { family: 'Lilita One', weight: 400, style: 'Chunky', group: 'fun' },
  { family: 'Boogaloo', weight: 400, style: 'Groovy', group: 'fun' },
  { family: 'Gochi Hand', weight: 400, style: 'Handwritten', group: 'fun' },
  { family: 'Patrick Hand', weight: 400, style: 'Handwritten', group: 'fun' },
  { family: 'Creepster', weight: 400, style: 'Spooky', group: 'fun' },
  { family: 'Rubik Bubbles', weight: 400, style: 'Bubbles', group: 'fun' },
  { family: 'Shrikhand', weight: 400, style: 'Retro', group: 'fun' },
  { family: 'Modak', weight: 400, style: 'Blobby', group: 'fun' },
  { family: 'Dancing Script', weight: 700, style: 'Script', group: 'fun' },
  { family: 'Rye', weight: 400, style: 'Western', group: 'fun' },
  { family: 'Rubik Wet Paint', weight: 400, style: 'Dripping paint', group: 'fun' },
  { family: 'Knewave', weight: 400, style: 'Brush', group: 'fun' },
  { family: 'Gloria Hallelujah', weight: 400, style: 'Handwritten', group: 'fun' },
  // Futuristic
  { family: 'Bebas Neue', weight: 400, style: 'Bold caps', group: 'futuristic' },
  { family: 'Monoton', weight: 400, style: 'Neon', group: 'futuristic' },
  { family: 'Neonderthaw', weight: 400, style: 'Neon script', group: 'futuristic' },
  { family: 'Tilt Neon', weight: 400, style: 'Neon', group: 'futuristic' },
  { family: 'Orbitron', weight: 700, style: 'Cyberpunk', group: 'futuristic' },
  { family: 'Audiowide', weight: 400, style: 'Retro future', group: 'futuristic' },
  { family: 'Rubik Glitch', weight: 400, style: 'Glitch', group: 'futuristic' },
  { family: 'VT323', weight: 400, style: 'Terminal', group: 'futuristic' },
  { family: 'Press Start 2P', weight: 400, style: 'Pixel', group: 'futuristic' },
  { family: 'Righteous', weight: 400, style: 'Disco', group: 'futuristic' },
  { family: 'Syne', weight: 700, style: 'Art', group: 'futuristic' },
  { family: 'Exo 2', weight: 600, style: 'Sci-fi', group: 'futuristic' },
  { family: 'Michroma', weight: 400, style: 'Wide tech', group: 'futuristic' },
  { family: 'Oxanium', weight: 600, style: 'Sci-fi', group: 'futuristic' },
  { family: 'Rajdhani', weight: 600, style: 'Tech', group: 'futuristic' },
  { family: 'Major Mono Display', weight: 400, style: 'Mono', group: 'futuristic' },
  { family: 'Zen Dots', weight: 400, style: 'Space', group: 'futuristic' },
  { family: 'Bungee', weight: 400, style: 'Signage', group: 'futuristic' },
  { family: 'Teko', weight: 500, style: 'Tall tech', group: 'futuristic' },
  { family: 'Share Tech Mono', weight: 400, style: 'Terminal', group: 'futuristic' },
  { family: 'Wallpoet', weight: 400, style: 'Stencil', group: 'futuristic' },
  { family: 'Turret Road', weight: 700, style: 'Racing', group: 'futuristic' },
  { family: 'Electrolize', weight: 400, style: 'Tech', group: 'futuristic' },
  { family: 'Iceland', weight: 400, style: 'Digital', group: 'futuristic' },
  { family: 'Space Grotesk', weight: 600, style: 'Modern tech', group: 'futuristic' },
  { family: 'Chakra Petch', weight: 600, style: 'Sci-fi', group: 'futuristic' },
  { family: 'Faster One', weight: 400, style: 'Speed', group: 'futuristic' },
  { family: 'Silkscreen', weight: 400, style: 'Pixel', group: 'futuristic' },
  { family: 'Megrim', weight: 400, style: 'Thin lines', group: 'futuristic' }
]

export function fontInfo(family: string): FontInfo {
  const builtIn = FONTS.find((f) => f.family === family)
  if (builtIn) return builtIn
  if (!family) return FONTS[0]
  return { family, weight: 400, style: 'On this computer', group: 'system' }
}

/** The family for CSS, with a built-in font behind it in case this computer lacks it. */
export function cssFamily(family: string): string {
  return `"${family.replace(/["\\]/g, '\\$&')}", "${FONTS[0].family}"`
}

export function cssFont(family: string, px: number): string {
  const f = fontInfo(family)
  return `${f.weight} ${px}px ${cssFamily(f.family)}`
}

/** Canvas text only uses a web font once it has loaded, so load them all up front. */
export function preloadFonts(): Promise<unknown> {
  return Promise.all(FONTS.map((f) => document.fonts.load(cssFont(f.family, 40)).catch(() => null)))
}

let systemFonts: FontInfo[] | null = null

/** The computer's own fonts, if they have been listed already. */
export function knownSystemFonts(): FontInfo[] | null {
  return systemFonts
}

/**
 * List the fonts installed on this computer, one entry per family, leaving out the ones
 * the app already has. Chromium only allows this right after a click.
 */
export async function loadSystemFonts(): Promise<FontInfo[]> {
  if (!window.queryLocalFonts) throw new Error('This computer cannot list its fonts')
  const builtIn = new Set(FONTS.map((f) => f.family))
  const families = new Set((await window.queryLocalFonts()).map((f) => f.family))
  systemFonts = [...families]
    // Names starting with a dot are the system's private fonts.
    .filter((family) => family && !family.startsWith('.') && !builtIn.has(family))
    .sort((a, b) => a.localeCompare(b))
    .map(fontInfo)
  return systemFonts
}
