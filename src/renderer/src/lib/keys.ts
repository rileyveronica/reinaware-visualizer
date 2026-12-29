// Shortcuts are written the Mac way in the app's texts; on Windows and Linux they read
// Ctrl and Alt instead.
const isMac = /Mac/.test(navigator.userAgent)
export const isWindows = /Windows/.test(navigator.userAgent)

/** "Undo (⌘Z)" as it's written on this computer. */
export function keys(text: string): string {
  if (isMac) return text
  return text
    .replace(/⇧⌘(\w)/g, 'Ctrl+Shift+$1')
    .replace(/⌘(\w)/g, 'Ctrl+$1')
    .replace(/⌘/g, 'Ctrl')
    .replace(/\bOption\b/g, 'Alt')
}
