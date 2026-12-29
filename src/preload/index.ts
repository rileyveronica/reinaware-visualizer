import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  toggleFullscreen: (): void => ipcRenderer.send('toggle-fullscreen'),
  onFullscreenChanged: (callback: (isFullscreen: boolean) => void): void => {
    ipcRenderer.on('fullscreen-changed', (_event, value: boolean) => callback(value))
  },
  /** Real path of a dropped or picked file, needed later for ffmpeg export. */
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),

  // ---- Project files ----
  /** File menu and window events: new, open, save, save-as, close. */
  onMenu: (callback: (action: string) => void): void => {
    ipcRenderer.on('menu', (_event, action: string) => callback(action))
  },
  saveDialog: (suggested: string, currentPath?: string | null): Promise<string | null> =>
    ipcRenderer.invoke('project:save-dialog', suggested, currentPath),
  openDialog: (): Promise<string | null> => ipcRenderer.invoke('project:open-dialog'),
  writeProject: (path: string, text: string): Promise<void> =>
    ipcRenderer.invoke('project:write', path, text),
  readProject: (path: string): Promise<string> => ipcRenderer.invoke('project:read', path),
  askSave: (name: string): Promise<'save' | 'discard' | 'cancel'> =>
    ipcRenderer.invoke('project:ask-save', name),
  setDirty: (dirty: boolean): void => ipcRenderer.send('project:dirty', dirty),
  closeNow: (): void => ipcRenderer.send('window:close-now'),
  mediaExists: (path: string): Promise<boolean> => ipcRenderer.invoke('media:exists', path),
  findNear: (projectPath: string, oldPath: string): Promise<string | null> =>
    ipcRenderer.invoke('media:find-near', projectPath, oldPath),
  locateMedia: (name: string, oldPath: string): Promise<string | null> =>
    ipcRenderer.invoke('media:locate', name, oldPath),
  /** Make a JPG copy of an iPhone (HEIC) photo; returns the JPG's path. Mac only. */
  convertHeic: (path: string): Promise<string> => ipcRenderer.invoke('media:convert-heic', path),
  /** Make a WAV copy of an AIFF sound; returns the WAV's path. */
  convertAiff: (path: string): Promise<string> => ipcRenderer.invoke('media:convert-aiff', path),
  writeRecovery: (text: string): Promise<void> => ipcRenderer.invoke('recovery:write', text),
  readRecovery: (): Promise<string | null> => ipcRenderer.invoke('recovery:read'),
  clearRecovery: (): Promise<void> => ipcRenderer.invoke('recovery:clear'),
  // ---- Export ----
  /** Keep the window at least this wide (what the top bar needs to show everything). */
  setMinWidth: (width: number): Promise<void> => ipcRenderer.invoke('window:min-width', width),
  hasFfmpeg: (): Promise<boolean> => ipcRenderer.invoke('export:has-ffmpeg'),
  /** Export: decode a video straight through with ffmpeg, at this size. Null if it can't. */
  videoFramesOpen: (path: string, width: number, height: number): Promise<number | null> =>
    ipcRenderer.invoke('videoframes:open', path, width, height),
  /** The frame showing at time `t` in that video (raw RGBA pixels). */
  videoFrame: (
    handle: number,
    t: number
  ): Promise<{ width: number; height: number; pixels: Uint8Array } | null> =>
    ipcRenderer.invoke('videoframes:frame', handle, t),
  /** Stop that video's ffmpeg while it's off screen (it starts again when asked for a frame). */
  videoFramesPause: (handle: number): Promise<void> =>
    ipcRenderer.invoke('videoframes:pause', handle),
  videoFramesClose: (handle: number): Promise<void> =>
    ipcRenderer.invoke('videoframes:close', handle),
  exportDialog: (suggested: string): Promise<string | null> =>
    ipcRenderer.invoke('export:save-dialog', suggested),
  exportStart: (options: {
    path: string
    width: number
    height: number
    fps: number
    title: string
    audio: { path: string; start: number; length: number; fadeOut: number } | null
    /** Videos' own sound, and the song's with them, to mix together. */
    sounds?: {
      path: string
      start: number
      end: number
      from: number
      rate: number
      volume: number
      loop: number
      fadeIn: number
      fadeOut: number
    }[]
  }): Promise<void> => ipcRenderer.invoke('export:start', options),
  /** One frame of raw RGBA pixels. False if ffmpeg has stopped. */
  exportFrame: (pixels: Uint8Array): Promise<boolean> => ipcRenderer.invoke('export:frame', pixels),
  /** `timing`: a one-line summary of where the export's time went, written to the log. */
  exportFinish: (timing?: string): Promise<{ ok: boolean; error?: string; silent?: boolean }> =>
    ipcRenderer.invoke('export:finish', timing),
  exportCancel: (timing?: string): Promise<void> => ipcRenderer.invoke('export:cancel', timing),
  showInFolder: (path: string): Promise<void> => ipcRenderer.invoke('export:show', path),
  /** Save a still picture (PNG): where to put it, then its bytes. */
  pictureDialog: (suggested: string): Promise<string | null> =>
    ipcRenderer.invoke('export:picture-dialog', suggested),
  writePicture: (path: string, bytes: Uint8Array): Promise<void> =>
    ipcRenderer.invoke('export:write-picture', path, bytes),

  /** Built-in mist backgrounds: title, video path and poster image path. */
  listBackgrounds: (): Promise<{ title: string; path: string; thumb: string }[]> =>
    ipcRenderer.invoke('backgrounds:list')
}

export type Api = typeof api

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
