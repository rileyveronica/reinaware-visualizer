// Try the packed app the way a person would get it: start it, then import, convert and
// export with the ffmpeg inside it. Used by the Installers workflow.
//
//   node scripts/smoke-test.mjs <the app's program file> <folder for a picture of it>
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const exe = resolve(process.argv[2])
const pictures = resolve(process.argv[3] ?? '.')
const PORT = 9555
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}

const resources =
  process.platform === 'darwin'
    ? join(dirname(exe), '..', 'Resources')
    : join(dirname(exe), 'resources')
const folder = join(resources, 'app.asar.unpacked', 'resources', 'ffmpeg')
const ffmpeg = join(folder, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
check(existsSync(ffmpeg), 'ffmpeg is inside the app')
check(readdirSync(folder).length === 1, 'and only one copy of it')
check(existsSync(join(resources, 'licenses', 'ffmpeg.txt')), 'its license is there')

// A folder name with spaces and accents, as people have.
const dir = join(mkdtempSync(join(tmpdir(), 'reina-')), 'Mes vidéos & more')
mkdirSync(dir)
const make = (...args) => execFileSync(ffmpeg, ['-v', 'error', '-y', ...args], { stdio: 'inherit' })
const video = join(dir, 'my video.mp4')
const aiff = join(dir, 'my voice.aiff')
const out = join(dir, 'exported.mp4')
make(
  ...['-f', 'lavfi', '-i', 'color=red:s=320x180:r=30:d=2', '-f', 'lavfi'],
  ...['-i', 'sine=frequency=440:duration=2', '-pix_fmt', 'yuv420p', video]
)
make('-f', 'lavfi', '-i', 'sine=frequency=880:duration=2', aiff)

// Without the computer's own programs, so only the ffmpeg inside the app can be used.
const env = { ...process.env, REINAWARE_USER_DATA: mkdtempSync(join(tmpdir(), 'reina-data-')) }
delete env.REINAWARE_FFMPEG
for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') env[k] = ''
if (process.platform === 'win32') env.PATH = 'C:\\Windows\\System32;C:\\Windows'
const app = spawn(exe, [`--remote-debugging-port=${PORT}`], { env, stdio: 'ignore' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const tooLong = setTimeout(() => {
  console.error('FAILED: took more than 90 seconds')
  app.kill()
  process.exit(1)
}, 90_000)

let code = 0
try {
  let page
  for (let i = 0; i < 80 && !page; i++) {
    await wait(500)
    const list = await fetch(`http://127.0.0.1:${PORT}/json`).then(
      (r) => r.json(),
      () => []
    )
    page = list.find((t) => t.type === 'page' && t.url.includes('index.html'))
  }
  check(page, 'the app starts')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r, no) => ((ws.onopen = r), (ws.onerror = no)))
  const waiting = new Map()
  let id = 0
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    waiting.get(d.id)?.(d)
  }
  const send = (method, params = {}) =>
    new Promise((r) => {
      waiting.set(++id, r)
      ws.send(JSON.stringify({ id, method, params }))
    })
  const run = async (body) => {
    const r = await send('Runtime.evaluate', {
      expression: `(async () => { ${body} })()`,
      awaitPromise: true,
      returnByValue: true
    })
    const wrong = r.result.exceptionDetails
    if (wrong) throw new Error(wrong.exception?.description ?? wrong.text)
    return r.result.result.value
  }
  const q = JSON.stringify

  for (let i = 0; i < 40 && !(await run(`return !!document.querySelector('.tracks')`)); i++)
    await wait(250)
  check(await run(`return document.body.innerText.includes('Export')`), 'its window is drawn')
  check(await run(`return api.hasFfmpeg()`), 'it finds its ffmpeg')

  const wav = await run(`return api.convertAiff(${q(aiff)})`)
  check(existsSync(wav) && dirname(wav) === dir, 'AIFF becomes WAV, next to the original')

  const size = await run(`
    const v = document.createElement('video')
    v.muted = true
    v.src = 'reina-media://file/' + encodeURIComponent(${q(video)})
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('no video')) })
    return v.videoWidth + 'x' + v.videoHeight`)
  check(size === '320x180', 'a video from the disk plays')

  const red = await run(`
    const h = await api.videoFramesOpen(${q(video)}, 320, 180)
    const f = await api.videoFrame(h, 1)
    await api.videoFramesClose(h)
    return f.pixels[0] > 200 && f.pixels[1] < 60`)
  check(red, 'export reads its frames')

  const piece = { start: 0, end: 2, from: 0, rate: 1, volume: 0.5, loop: 0, fadeIn: 0, fadeOut: 0 }
  const options = {
    ...{ path: out, width: 320, height: 180, fps: 30, title: 'Test' },
    audio: { path: wav, start: 0, length: 2, fadeOut: 0 },
    sounds: [
      { path: wav, ...piece },
      { path: video, ...piece }
    ]
  }
  const done = await run(`
    await api.exportStart(${q(options)})
    const px = new Uint8Array(320 * 180 * 4).fill(180)
    for (let i = 0; i < 60; i++) await api.exportFrame(px)
    return api.exportFinish()`)
  check(done.ok, `it exports a video ${done.error ?? ''}`)
  const about = spawnSync(ffmpeg, ['-hide_banner', '-i', out], { encoding: 'utf8' }).stderr
  check(/Video: h264.*320x180/.test(about), 'the export is H.264 video')
  check(/Audio: aac/.test(about), 'with sound')
  check(/yuv420p\(tv, bt709[,)]/.test(about), 'and all its color labels')
  check(!done.silent, 'and it knows it has sound')
  check(/Duration: 00:00:02/.test(about) && statSync(out).size > 1000, 'and 2 seconds long')

  // A "song" with no sound in it (the exported video's picture only) must be reported.
  const mute = join(dir, 'mute.mp4')
  spawnSync(ffmpeg, ['-y', '-i', out, '-an', '-c:v', 'copy', mute])
  const quiet = {
    ...{ path: join(dir, 'quiet.mp4'), width: 320, height: 180, fps: 30, title: 'Test' },
    audio: { path: mute, start: 0, length: 1, fadeOut: 0 }
  }
  const told = await run(`
    await api.exportStart(${q(quiet)})
    const px = new Uint8Array(320 * 180 * 4).fill(180)
    for (let i = 0; i < 30; i++) await api.exportFrame(px)
    return api.exportFinish()`)
  check(told.ok && told.silent, 'it says when a song has no sound')

  mkdirSync(pictures, { recursive: true })
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(pictures, 'app.png'), Buffer.from(shot.result.data, 'base64'))
  ws.close()
  console.log('Everything works')
} catch (e) {
  console.error(e.message)
  code = 1
}
clearTimeout(tooLong)
app.kill()
process.exit(code)
