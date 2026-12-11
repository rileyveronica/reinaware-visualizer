import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  toggleFullscreen: (): void => ipcRenderer.send('toggle-fullscreen'),
  onFullscreenChanged: (callback: (isFullscreen: boolean) => void): void => {
    ipcRenderer.on('fullscreen-changed', (_event, value: boolean) => callback(value))
  },
  /** Real path of a dropped or picked file, needed later for ffmpeg export. */
  getPathForFile: (file: File): string => webUtils.getPathForFile(file)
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
