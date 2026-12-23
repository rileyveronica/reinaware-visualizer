// Put the right ffmpeg for a system into resources/ffmpeg, to ship inside the app.
//
// electron-builder calls this before packing each installer (beforePack in
// electron-builder.yml). By hand, for this computer: node scripts/get-ffmpeg.mjs
//
// Mac: built from the official source (build-ffmpeg-mac.sh). Windows and Linux: one fixed
// release from the Shaka project, which builds ffmpeg from source in public. Any file
// that doesn't match its checksum is refused.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cache = join(root, 'node_modules', '.cache', 'reinaware-ffmpeg')
const target = join(root, 'resources', 'ffmpeg')

const RELEASE = 'n8.1.2-2'
const DOWNLOADS = {
  'win32-x64': {
    file: 'ffmpeg-win-x64.exe',
    sha256: 'e86f2793c73ae6ab4256428a7b5a75a3d323fcd743a7272a948e77f916a87da0'
  },
  'linux-x64': {
    file: 'ffmpeg-linux-x64',
    sha256: '9eac5b2b5076db5ff853a6fa0dcd6b8de7d0cac8481eadda6c47cd935825f1ee'
  },
  'linux-arm64': {
    file: 'ffmpeg-linux-arm64',
    sha256: '6e7b1d7d1aa8c35e3fedd78a140aa0968717aeb7386ecfb0ee00773d9f0a4503'
  }
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

async function download(key) {
  const { file, sha256: expected } = DOWNLOADS[key]
  const saved = join(cache, `${RELEASE}-${file}`)
  if (existsSync(saved) && sha256(readFileSync(saved)) === expected) return saved
  const url = `https://github.com/shaka-project/static-ffmpeg-binaries/releases/download/${RELEASE}/${file}`
  console.log(`Downloading ${url}`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Couldn't download ffmpeg (${res.status})`)
  const data = Buffer.from(await res.arrayBuffer())
  if (sha256(data) !== expected) throw new Error(`${file} doesn't match its checksum: not using it`)
  writeFileSync(saved, data)
  return saved
}

function buildForMac(arch) {
  const script = join(root, 'scripts', 'build-ffmpeg-mac.sh')
  // Named after the script's contents, so changing the script builds it again.
  const saved = join(cache, `mac-${arch}-${sha256(readFileSync(script)).slice(0, 12)}`)
  if (existsSync(saved)) return saved
  console.log(`Building ffmpeg for Mac (${arch}) from source. This takes a few minutes, once`)
  execFileSync('bash', [script, arch, `${saved}.new`], { stdio: 'inherit' })
  renameSync(`${saved}.new`, saved)
  return saved
}

/** `platform` as in process.platform, `arch` 'x64' or 'arm64'. */
export async function getFfmpeg(platform, arch) {
  mkdirSync(cache, { recursive: true })
  const key = `${platform}-${arch}`
  if (platform !== 'darwin' && !DOWNLOADS[key]) throw new Error(`No ffmpeg for ${key}`)
  const from = platform === 'darwin' ? buildForMac(arch) : await download(key)
  // Only ever one in the folder: the one for the installer being made.
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })
  const to = join(target, platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
  copyFileSync(from, to)
  chmodSync(to, 0o755)
  console.log(`ffmpeg for ${key} is in resources/ffmpeg`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await getFfmpeg(process.platform, process.arch)
}
