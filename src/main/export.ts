// Export to MP4. The page draws every frame and sends it here; ffmpeg encodes the frames
// and adds the song. One export at a time per window.
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { existsSync, promises as fs } from 'fs'
import { delimiter, dirname, join } from 'path'
import { MIX_RATE, mixSound, type MixPiece } from './soundmix'

export interface ExportOptions {
  path: string
  width: number
  height: number
  fps: number
  title: string
  /** The song clip to add, or null for no sound (Spotify Canvas). */
  audio: { path: string; start: number; length: number; fadeOut: number } | null
  /** The videos' own sound (and the song's, with them): mixed together instead of `audio.path`. */
  sounds?: MixPiece[]
}

interface Job {
  ff: ChildProcessWithoutNullStreams
  path: string
  log: string
  done: Promise<number | null>
  cancelled: boolean
  /** The export should have sound. */
  wantsSound: boolean
  /** The mixed sound's temporary file, removed when the export ends. */
  mix: string | null
}

const jobs = new Map<number, Job>()

/** ffmpeg: the one shipped with the app, then the usual install places, then PATH. */
export function findFfmpeg(): string | null {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  const bundled = join(app.getAppPath(), 'resources', 'ffmpeg', exe).replace(
    'app.asar',
    'app.asar.unpacked'
  )
  const candidates = [
    process.env.REINAWARE_FFMPEG,
    bundled,
    // Apps opened from the Finder don't get the shell's PATH, so check these by name.
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/usr/bin/ffmpeg',
    ...(process.env.PATH ?? '').split(delimiter).map((d) => join(d, exe))
  ]
  return candidates.find((p): p is string => !!p && existsSync(p)) ?? null
}

/** Whether this ffmpeg has the x264 encoder (best quality); otherwise use the system one. */
function hasX264(ffmpeg: string): Promise<boolean> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-encoders'])
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.on('error', () => resolve(false))
    p.on('close', () => resolve(out.includes('libx264')))
  })
}

async function start(sender: number, o: ExportOptions): Promise<void> {
  if (jobs.has(sender)) throw new Error('An export is already running')
  const ffmpeg = findFfmpeg()
  if (!ffmpeg) throw new Error('ffmpeg was not found')

  const video = (await hasX264(ffmpeg))
    ? ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high']
    : process.platform === 'darwin'
      ? ['-c:v', 'h264_videotoolbox', '-q:v', '70']
      : ['-c:v', 'mpeg4', '-q:v', '2']

  const mix =
    o.audio && o.sounds?.length
      ? await mixSound(ffmpeg, o.sounds, o.audio.start, o.audio.length)
      : null

  const args = [
    '-hide_banner',
    '-y',
    // Frames from the page: raw RGBA pixels, one after another.
    ...['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${o.width}x${o.height}`],
    ...['-r', String(o.fps), '-i', 'pipe:0']
  ]
  if (mix) {
    args.push('-f', 'f32le', '-ar', String(MIX_RATE), '-ac', '2', '-i', mix)
  } else if (o.audio) {
    args.push('-ss', o.audio.start.toFixed(3), '-t', o.audio.length.toFixed(3), '-i', o.audio.path)
  }
  args.push(
    '-map',
    '0:v',
    // Canvas pixels are sRGB; tag the video as standard HD color so it looks the same everywhere.
    // setparams tags the frames too: ffmpeg drops the primaries and trc options without it.
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,' +
      'setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709',
    ...['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'],
    ...video
  )
  if (o.audio) {
    // '?': a video used as the song might have no sound track; then the reel is silent.
    args.push('-map', '1:a?', '-c:a', 'aac', '-b:a', '320k')
    if (o.audio.fadeOut > 0) {
      const at = Math.max(0, o.audio.length - o.audio.fadeOut)
      args.push('-af', `afade=t=out:st=${at.toFixed(3)}:d=${o.audio.fadeOut}`)
    }
    args.push('-shortest')
  } else {
    args.push('-an')
  }
  args.push(
    '-movflags',
    '+faststart',
    ...['-metadata', `title=${o.title}`],
    ...['-metadata', 'comment=Created with ReinaWare Visualizer'],
    o.path
  )

  const ff = spawn(ffmpeg, args)
  const job: Job = {
    ff,
    path: o.path,
    log: '',
    cancelled: false,
    wantsSound: !!o.audio,
    done: Promise.resolve(null),
    mix
  }
  ff.stderr.on('data', (d) => {
    // Keep the end of ffmpeg's messages, to explain a failure.
    job.log = (job.log + d).slice(-4000)
  })
  // A closed pipe (ffmpeg stopped) is reported by finish(), not thrown here.
  ff.stdin.on('error', () => {})
  job.done = new Promise((resolve) => {
    ff.on('close', (code) => {
      if (mix) void fs.rm(mix, { force: true })
      resolve(code)
    })
    ff.on('error', (err) => {
      job.log += `\n${err.message}`
      resolve(-1)
    })
  })
  jobs.set(sender, job)
}

/** Write one frame; resolves once ffmpeg is ready for more (so memory stays flat). */
function frame(sender: number, pixels: Uint8Array): Promise<boolean> {
  const job = jobs.get(sender)
  if (!job || job.ff.exitCode !== null || job.ff.stdin.destroyed) return Promise.resolve(false)
  return new Promise((resolve) => {
    if (job.ff.stdin.write(pixels)) resolve(true)
    else job.ff.stdin.once('drain', () => resolve(true))
  })
}

/** `silent`: it should have sound, but the song's file had none ffmpeg could use. */
async function finish(sender: number): Promise<{ ok: boolean; error?: string; silent?: boolean }> {
  const job = jobs.get(sender)
  if (!job) return { ok: false, error: 'No export is running' }
  job.ff.stdin.end()
  const code = await job.done
  jobs.delete(sender)
  // ffmpeg ends with a summary of what it wrote: "video:812KiB audio:0KiB ...".
  if (code === 0) return { ok: true, silent: job.wantsSound && /\baudio:0[kK]i?B/.test(job.log) }
  await fs.rm(job.path, { force: true })
  const last = job.log.trim().split('\n').slice(-3).join(' ')
  return { ok: false, error: `ffmpeg stopped (${code}): ${last}` }
}

async function cancel(sender: number): Promise<void> {
  const job = jobs.get(sender)
  if (!job) return
  job.cancelled = true
  job.ff.kill('SIGKILL')
  await job.done
  jobs.delete(sender)
  // Don't leave half a video behind.
  await fs.rm(job.path, { force: true })
}

let lastFolder = ''
/** The picture file chosen in the last "Save picture" window (the only one we may write). */
let pictureTarget = ''

export function setUpExport(): void {
  ipcMain.handle('export:has-ffmpeg', () => findFfmpeg() !== null)
  ipcMain.handle('export:save-dialog', async (e, suggested: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showSaveDialog(win, {
      title: 'Export video',
      defaultPath: join(lastFolder || app.getPath('videos'), suggested),
      filters: [{ name: 'MP4 video', extensions: ['mp4'] }]
    })
    if (r.canceled || !r.filePath) return null
    lastFolder = dirname(r.filePath)
    return r.filePath
  })
  ipcMain.handle('export:start', async (e, o: ExportOptions) => {
    await start(e.sender.id, o)
    // Closing the window mid-export stops ffmpeg and removes the partial file.
    e.sender.once('destroyed', () => void cancel(e.sender.id))
  })
  ipcMain.handle('export:frame', (e, pixels: Uint8Array) => frame(e.sender.id, pixels))
  ipcMain.handle('export:finish', (e, timing?: string) => {
    if (timing) console.log(`[export] ${timing}`)
    return finish(e.sender.id)
  })
  ipcMain.handle('export:cancel', (e, timing?: string) => {
    if (timing) console.log(`[export] cancelled: ${timing}`)
    return cancel(e.sender.id)
  })
  ipcMain.handle('export:show', (_e, path: string) => shell.showItemInFolder(path))
  ipcMain.handle('export:picture-dialog', async (e, suggested: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showSaveDialog(win, {
      title: 'Save picture',
      defaultPath: join(lastFolder || app.getPath('pictures'), suggested),
      filters: [{ name: 'PNG picture', extensions: ['png'] }]
    })
    if (r.canceled || !r.filePath) return null
    lastFolder = dirname(r.filePath)
    pictureTarget = r.filePath
    return r.filePath
  })
  // Only writes to the path just chosen in the save window, so the page can't write anywhere else.
  ipcMain.handle('export:write-picture', async (_e, path: string, bytes: Uint8Array) => {
    if (!pictureTarget || path !== pictureTarget)
      throw new Error('Pick where to save the picture first')
    pictureTarget = ''
    await fs.writeFile(path, bytes)
  })
}
