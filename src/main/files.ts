// Project files, media streaming, the File menu and the "save changes?" prompt.
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol } from 'electron'
import { execFile } from 'child_process'
import { createReadStream, promises as fs } from 'fs'
import { basename, dirname, extname, join } from 'path'
import { Readable } from 'stream'
import { findFfmpeg } from './export'

export const PROJECT_EXT = 'reinaware'

// Only media files are streamed to the page, never anything else on disk.
const MEDIA_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg'
}

/** Must run before the app is ready. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'reina-media',
      privileges: {
        standard: true,
        secure: true,
        stream: true,
        supportFetchAPI: true,
        corsEnabled: true
      }
    }
  ])
}

// Lets the page draw these files into canvases (thumbnails, filters, merge) without
// the canvas becoming "tainted". Only this app's own page can reach the scheme.
const OPEN_TO_PAGE = { 'Access-Control-Allow-Origin': '*' }

/**
 * reina-media://file/<encoded path> streams a media file from disk, with byte ranges
 * so videos can seek. Big videos are never copied into memory.
 */
function handleMedia(): void {
  protocol.handle('reina-media', async (request) => {
    const path = decodeURIComponent(new URL(request.url).pathname.slice(1))
    const type = MEDIA_TYPES[extname(path).toLowerCase()]
    if (!type) return new Response('Not a media file', { status: 403 })
    let size: number
    try {
      size = (await fs.stat(path)).size
    } catch {
      return new Response('Not found', { status: 404 })
    }
    const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') ?? '')
    if (range) {
      const start = range[1] ? Number(range[1]) : 0
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
      if (start >= size || start > end) {
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
      }
      const stream = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream
      return new Response(stream, {
        status: 206,
        headers: {
          'Content-Type': type,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${size}`,
          'Accept-Ranges': 'bytes',
          ...OPEN_TO_PAGE
        }
      })
    }
    const stream = Readable.toWeb(createReadStream(path)) as ReadableStream
    return new Response(stream, {
      headers: {
        'Content-Type': type,
        'Content-Length': String(size),
        'Accept-Ranges': 'bytes',
        ...OPEN_TO_PAGE
      }
    })
  })
}

const recoveryPath = (): string => join(app.getPath('userData'), `recovery.${PROJECT_EXT}`)

async function exists(path: string): Promise<boolean> {
  try {
    await fs.stat(path)
    return true
  } catch {
    return false
  }
}

/** Write through a temporary file, so a crash mid-save never leaves a half-written project. */
async function writeSafely(path: string, text: string): Promise<void> {
  const tmp = `${path}.saving`
  await fs.writeFile(tmp, text, 'utf8')
  await fs.rename(tmp, path)
}

const projectFilter = { name: 'ReinaWare project', extensions: [PROJECT_EXT] }

/** The mist backgrounds that ship with the app (see scripts/make-backgrounds.py). */
function backgroundsDir(): string {
  // Packaged apps keep resources unpacked next to app.asar, so ffmpeg can read them too.
  return join(app.getAppPath(), 'resources', 'backgrounds').replace('app.asar', 'app.asar.unpacked')
}

async function listBackgrounds(): Promise<{ title: string; path: string; thumb: string }[]> {
  const dir = backgroundsDir()
  try {
    const items = JSON.parse(await fs.readFile(join(dir, 'backgrounds.json'), 'utf8')) as {
      file: string
      thumb: string
      title: string
    }[]
    return items.map((i) => ({
      title: i.title,
      path: join(dir, i.file),
      thumb: join(dir, i.thumb)
    }))
  } catch {
    return []
  }
}

function handleIpc(): void {
  ipcMain.handle('backgrounds:list', () => listBackgrounds())
  ipcMain.handle('project:save-dialog', async (e, suggested: string, currentPath?: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    // Save As starts in the folder the project is already saved in, so a new copy lands next to it.
    const folder = currentPath ? dirname(currentPath) : app.getPath('documents')
    const r = await dialog.showSaveDialog(win, {
      title: currentPath ? 'Save project as' : 'Save project',
      defaultPath: join(folder, `${suggested || 'Untitled'}.${PROJECT_EXT}`),
      filters: [projectFilter]
    })
    return r.canceled ? null : r.filePath
  })

  ipcMain.handle('project:open-dialog', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showOpenDialog(win, {
      title: 'Open project',
      properties: ['openFile'],
      filters: [projectFilter]
    })
    return r.canceled ? null : r.filePaths[0]
  })

  ipcMain.handle('project:write', (_e, path: string, text: string) => writeSafely(path, text))
  ipcMain.handle('project:read', (_e, path: string) => fs.readFile(path, 'utf8'))

  ipcMain.handle('media:exists', async (_e, path: string) => {
    try {
      return (await fs.stat(path)).isFile()
    } catch {
      return false
    }
  })

  /**
   * iPhone photos (HEIC) can't be shown by the app: make a JPG copy with macOS's own
   * converter (sips). It goes next to the photo, so projects link to a file that stays;
   * if that folder can't be written to, into the app's own Converted folder.
   */
  ipcMain.handle('media:convert-heic', async (_e, path: string) => {
    if (process.platform !== 'darwin') {
      throw new Error('HEIC photos can only be converted on a Mac. Save the photo as JPG first')
    }
    const name = basename(path, extname(path))
    const folders = [dirname(path), join(app.getPath('userData'), 'Converted')]
    for (const folder of folders) {
      try {
        await fs.mkdir(folder, { recursive: true })
        let out = join(folder, `${name}.jpg`)
        for (let n = 2; await exists(out); n++) out = join(folder, `${name} ${n}.jpg`)
        await new Promise<void>((resolve, reject) =>
          execFile(
            'sips',
            ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', path, '--out', out],
            (err) => (err ? reject(err) : resolve())
          )
        )
        return out
      } catch {
        // Try the next folder.
      }
    }
    throw new Error("Couldn't convert this HEIC photo. Save it as JPG first")
  })

  /**
   * AIFF sound (from Logic, for example) can't be played by the app: make a WAV copy with
   * ffmpeg, losing nothing. It goes next to the original, or into the app's own Converted
   * folder if that can't be written to.
   */
  ipcMain.handle('media:convert-aiff', async (_e, path: string) => {
    const ffmpeg = findFfmpeg()
    if (!ffmpeg) throw new Error('AIFF files need ffmpeg to convert them. Save it as WAV first')
    const name = basename(path, extname(path))
    const folders = [dirname(path), join(app.getPath('userData'), 'Converted')]
    for (const folder of folders) {
      let out = ''
      try {
        await fs.mkdir(folder, { recursive: true })
        out = join(folder, `${name}.wav`)
        for (let n = 2; await exists(out); n++) out = join(folder, `${name} ${n}.wav`)
        await new Promise<void>((resolve, reject) =>
          execFile(
            ffmpeg,
            // -n: never write over a file. 24-bit holds everything a 16- or 24-bit AIFF has.
            ['-v', 'error', '-n', '-i', path, '-map', '0:a:0', '-c:a', 'pcm_s24le', out],
            (err) => (err ? reject(err) : resolve())
          )
        )
        return out
      } catch {
        // Don't leave half a file behind, then try the next folder.
        if (out) await fs.rm(out, { force: true })
      }
    }
    throw new Error("Couldn't convert this AIFF file. Save it as WAV first")
  })

  /** A moved file is often sitting next to the project file: look there first. */
  ipcMain.handle('media:find-near', async (_e, projectPath: string, oldPath: string) => {
    const candidate = join(dirname(projectPath), basename(oldPath))
    try {
      return (await fs.stat(candidate)).isFile() ? candidate : null
    } catch {
      return null
    }
  })

  ipcMain.handle('media:locate', async (e, name: string, oldPath: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const ask = await dialog.showMessageBox(win, {
      type: 'warning',
      message: `Can't find “${basename(oldPath) || name}”`,
      detail: `It was at:\n${oldPath}\n\nIt may have been moved or renamed. Find it to keep using it, or skip and the layers using it will be empty.`,
      buttons: ['Find it…', 'Skip'],
      defaultId: 0,
      cancelId: 1
    })
    if (ask.response !== 0) return null
    const ext = extname(oldPath).slice(1)
    const r = await dialog.showOpenDialog(win, {
      title: `Find ${basename(oldPath)}`,
      properties: ['openFile'],
      filters: ext
        ? [
            { name: 'Same type', extensions: [ext] },
            { name: 'All files', extensions: ['*'] }
          ]
        : []
    })
    return r.canceled ? null : r.filePaths[0]
  })

  /** Save / Don't save / Cancel, for New, Open and closing with unsaved changes. */
  ipcMain.handle('project:ask-save', async (e, name: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showMessageBox(win, {
      type: 'question',
      message: `Save changes to “${name}”?`,
      detail: "Your changes will be lost if you don't save them.",
      buttons: ['Save', "Don't Save", 'Cancel'],
      defaultId: 0,
      cancelId: 2
    })
    return (['save', 'discard', 'cancel'] as const)[r.response]
  })

  ipcMain.handle('recovery:write', (_e, text: string) => writeSafely(recoveryPath(), text))
  ipcMain.handle('recovery:read', async () => {
    try {
      return await fs.readFile(recoveryPath(), 'utf8')
    } catch {
      return null
    }
  })
  ipcMain.handle('recovery:clear', async () => {
    await fs.rm(recoveryPath(), { force: true })
  })

  ipcMain.on('project:dirty', (e, dirty: boolean) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (win) dirtyWindows[dirty ? 'add' : 'delete'](win.id)
  })
  ipcMain.on('window:close-now', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return
    closingAnyway.add(win.id)
    win.close()
  })
}

const dirtyWindows = new Set<number>()
const closingAnyway = new Set<number>()

/** Ask before closing a window with unsaved changes. */
export function guardClose(win: BrowserWindow): void {
  const id = win.id
  win.on('close', (e) => {
    if (!dirtyWindows.has(id) || closingAnyway.has(id)) return
    e.preventDefault()
    // The page asks Save / Don't Save / Cancel, saves if needed, then sends close-now.
    win.webContents.send('menu', 'close')
  })
  win.on('closed', () => {
    dirtyWindows.delete(id)
    closingAnyway.delete(id)
  })
}

function buildMenu(): void {
  const send = (action: string) => (): void => {
    BrowserWindow.getFocusedWindow()?.webContents.send('menu', action)
  }
  const isMac = process.platform === 'darwin'
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'New Project', accelerator: 'CmdOrCtrl+N', click: send('new') },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: send('open') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: send('save') },
        { label: 'Save As…', accelerator: 'Shift+CmdOrCtrl+S', click: send('save-as') },
        { type: 'separator' },
        // A 9:16 copy of this project, laid out for the tall frame (the original stays).
        { label: 'Make a Reel Copy', click: send('make-reel') },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      // Undo and redo go to the page: it undoes typing in a text box, or project changes.
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: send('undo') },
        { label: 'Redo', accelerator: 'Shift+CmdOrCtrl+Z', click: send('redo') },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { label: 'Duplicate Layer', accelerator: 'CmdOrCtrl+D', click: send('duplicate') },
        { role: 'delete' },
        { role: 'selectAll' }
      ]
    },
    { role: 'viewMenu' },
    { role: 'windowMenu' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

export function setUpFiles(): void {
  handleMedia()
  handleIpc()
  buildMenu()
}
