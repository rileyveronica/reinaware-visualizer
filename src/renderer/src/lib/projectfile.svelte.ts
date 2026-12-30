// Saving and opening projects (.reinaware files), unsaved-change tracking, and auto-recovery.
//
// A project file is JSON. It stores the layers, settings, erased areas and paint, and
// *links* to media files on disk (videos aren't copied, so files stay small). Images
// that only exist inside the app, like merged layers, are stored in the file itself.
import {
  addLayer,
  DEFAULT_PROPS,
  FORMATS,
  FRAME_RATES,
  makeLayer,
  RESOLUTIONS,
  PROJECT_TYPES,
  project,
  setProjectType,
  reserveIds,
  toast,
  VIDEO_EDIT_MAX,
  type Asset,
  type Format,
  type Layer,
  type ProjectType,
  type Resolution,
  type Transition
} from './project.svelte'
import {
  forgetAllMedia,
  imageAsDataUrl,
  loadAssetFromPath,
  loadEmbeddedImage,
  importFiles,
  noSongLength,
  seek,
  sourcePaths,
  useAsSong,
  useAssetInLayer,
  canUseVideo
} from './media'
import { flipDefaults, type FlipSettings } from './flipbook/timing'
import { adoptOldFlipbook } from './flipbook/adopt'
import { exportSheets, importSheets } from './masks'
import { duplicateLayers } from './clipboard.svelte'
import { clearMulti } from './selection.svelte'
import { redo, resetHistory, undo } from './history.svelte'
import { convertToReel } from './reel'

const VERSION = 1

interface SavedAsset {
  id: string
  kind: Asset['kind']
  name: string
  /** Where the file is on disk; empty for images stored in the project itself. */
  path: string
  /** PNG data URL, for images that don't exist on disk (merged layers). */
  data?: string
  thumb: string
  width: number
  height: number
  duration: number
  cleared?: boolean
}

interface ProjectFile {
  app: 'ReinaWare Visualizer'
  version: number
  savedAt: string
  name: string
  format: Format
  /** Added after version 1 files: older files are full music videos. */
  type?: ProjectType
  clipStart?: number
  clipLength?: number
  /** Made from the Flipbook tile. Added later; older files: false. */
  flipbook?: boolean
  /** How its pages play. Flipbooks from before pages don't have it (see adoptOldFlipbook). */
  flip?: FlipSettings
  /** Video Editor Mode (5 minutes at most). Added later; older files: false. */
  videoEdit?: boolean
  /** Added later: older files open at 720p, 30 fps. */
  resolution?: Resolution
  fps?: number
  bpm: number
  firstBeat: number
  songId: string | null
  /** Added later; older files play the song at full volume. */
  songVolume?: number
  /** Added later; older files start the song at its beginning. */
  songStart?: number
  layers: Layer[]
  /** Added later; older files have none. */
  transitions?: Transition[]
  assets: SavedAsset[]
  masks: Record<string, string>
  paints: Record<string, string>
  /** Recovery copies only: the project file this work belongs to, if it had been saved. */
  projectPath?: string
}

/** The open project file and whether it has unsaved changes. */
export const doc = $state({
  path: '',
  dirty: false,
  /** Set while opening a file, so loading doesn't count as a change. */
  busy: false
})

// ---- Writing --------------------------------------------------------------------------

function serialize(): ProjectFile {
  const sheets = exportSheets()
  const assets: SavedAsset[] = project.assets.map((a) => {
    const path = sourcePaths.get(a.id) ?? ''
    const saved: SavedAsset = {
      id: a.id,
      kind: a.kind,
      name: a.name,
      path,
      thumb: a.thumb,
      width: a.width,
      height: a.height,
      duration: a.duration,
      cleared: a.cleared
    }
    if (!path && a.kind === 'image') saved.data = imageAsDataUrl(a.id) ?? undefined
    return saved
  })
  return {
    app: 'ReinaWare Visualizer',
    version: VERSION,
    savedAt: new Date().toISOString(),
    name: project.name,
    format: project.format,
    type: project.type,
    clipStart: project.clipStart,
    clipLength: project.clipLength,
    flipbook: project.flipbook || undefined,
    flip: project.flipbook ? { ...project.flip } : undefined,
    videoEdit: project.videoEdit || undefined,
    resolution: project.resolution,
    fps: project.fps,
    bpm: project.bpm,
    firstBeat: project.firstBeat,
    songId: project.audio?.assetId ?? null,
    songVolume: project.songVolume,
    songStart: project.songStart,
    layers: $state.snapshot(project.layers) as Layer[],
    // Without the ones whose layers were deleted.
    transitions: $state
      .snapshot(project.transitions)
      .filter((t) => [t.a, t.b].every((id) => project.layers.some((l) => l.id === id))),
    assets,
    masks: sheets.masks,
    paints: sheets.paints
  }
}

/** Everything that counts as "the project", for spotting unsaved changes (cheap to compute). */
export function fingerprint(): string {
  return JSON.stringify([
    project.name,
    project.format,
    project.type,
    project.clipStart,
    project.clipLength,
    project.flip,
    project.resolution,
    project.fps,
    project.bpm,
    project.firstBeat,
    project.audio?.assetId ?? null,
    project.layers,
    project.transitions,
    project.songVolume,
    project.songStart,
    project.videoEdit,
    project.assets.map((a) => a.id),
    project.maskVersion
  ])
}

let savedFingerprint = ''

function markSaved(): void {
  savedFingerprint = fingerprint()
  doc.dirty = false
  window.api.setDirty(false)
}

/** Called by the app whenever the project changes. */
export function noteChange(): void {
  if (doc.busy) return
  const dirty = fingerprint() !== savedFingerprint
  if (dirty !== doc.dirty) {
    doc.dirty = dirty
    window.api.setDirty(dirty)
  }
  if (dirty) scheduleRecovery()
}

/** Save to the current file, or ask where if it hasn't been saved yet. Returns false if cancelled. */
export async function save(): Promise<boolean> {
  if (!doc.path) return saveAs()
  return writeTo(doc.path)
}

/** Save under a new name or folder; from then on, Save writes to the new file. */
export async function saveAs(): Promise<boolean> {
  const path = await window.api.saveDialog(project.name, doc.path)
  if (!path) return false
  return writeTo(path)
}

async function writeTo(path: string): Promise<boolean> {
  // The project takes its file's name (used for the window title and export file names).
  project.name = fileName(path).replace(/\.[^.]+$/, '') || project.name
  try {
    await window.api.writeProject(path, JSON.stringify(serialize()))
  } catch (err) {
    toast(`Couldn't save: ${(err as Error).message}`)
    return false
  }
  doc.path = path
  markSaved()
  void window.api.clearRecovery()
  toast(`Saved ${fileName(path)}`)
  return true
}

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

// ---- Reading --------------------------------------------------------------------------

/** Ask to save unsaved changes first. Returns false if the user cancelled. */
async function okToLeave(): Promise<boolean> {
  if (!doc.dirty) return true
  const answer = await window.api.askSave(project.name)
  if (answer === 'cancel') return false
  if (answer === 'save') return save()
  return true
}

function resetTo(layers: Layer[]): void {
  clearMulti()
  forgetAllMedia()
  project.playing = false
  project.time = 0
  project.layers = layers
  project.transitions = []
  project.flip = flipDefaults()
  project.songVolume = 1
  project.songStart = 0
  project.selectedId = layers[0]?.id ?? null
}

/** The "New project" window, where you pick what the project is for. */
export const picker = $state({ open: false })

/** File > New: ask what kind of project first. */
export function newProject(): void {
  picker.open = true
}

/** Start a new project of the chosen type (after asking to save the current one). */
/** `quiet`: no welcome message (the Flipbook, built on a square, has its own how-to). */
export async function createProject(
  type: ProjectType,
  opts: { quiet?: boolean } = {}
): Promise<boolean> {
  if (!(await okToLeave())) return false
  picker.open = false
  doc.busy = true
  resetTo([makeLayer('blank', 'Layer 1')])
  await importSheets({})
  project.name = 'Untitled visualizer'
  setProjectType(type)
  project.flipbook = false
  project.videoEdit = false
  project.clipStart = 0
  project.duration = noSongLength()
  project.resolution = '720p'
  project.fps = 30
  project.bpm = 120
  project.firstBeat = 0
  doc.path = ''
  doc.busy = false
  markSaved()
  resetHistory()
  void window.api.clearRecovery()
  if (opts.quiet) return true
  if (type === 'square') {
    toast(
      'New square: add images, text and effects, then Export a picture. Add a song to export a short video too'
    )
  } else if (type === 'poster') {
    toast(
      'New poster: 4:5 to start (pick 3:4 at the top for a taller poster). Add images, text and effects, then Export a picture'
    )
  } else if (type !== 'video') {
    toast(`New ${PROJECT_TYPES[type].label}: add a song, then pick where the clip starts`)
  }
  return true
}

/**
 * "Video edit": a new 16:9 project with the chosen videos laid end to end, each on its own
 * row and filling the frame, ready to cut with S and tidy with Delete. A song is optional.
 */
export async function createVideoEdit(files: File[]): Promise<void> {
  if (!(await createProject('video'))) return
  project.name = 'Untitled video edit'
  project.videoEdit = true
  const tip =
    'Press S to split a clip at the playhead, Delete to remove a part, Shift-Delete to also close the gap. Clips snap to each other as you drag them.'
  if (!files.length) {
    toast(
      `New video edit: import videos in Assets and click each one; they line up one after another. ${tip}`
    )
    return
  }
  doc.busy = true
  const videos = (await importFiles(files, { quiet: true })).filter((a) => a.kind === 'video')
  let at = 0
  let placed = 0
  for (const asset of videos) {
    // The first video goes in the empty starting layer; the rest get layers of their own.
    if (
      placed > 0 &&
      !canUseVideo(asset, undefined, [{ start: at, end: at + (asset.duration || 5) }])
    )
      break
    const layer = placed === 0 ? project.layers[0] : makeLayer('blank', asset.name)
    if (at >= VIDEO_EDIT_MAX - 0.5) break
    if (placed > 0 && !addLayer(layer)) break
    useAssetInLayer(layer, asset)
    if (layer.kind !== 'media') break
    // One after another, each filling the frame.
    layer.props.fit = 'cover'
    layer.props.blend = 'source-over'
    layer.start = at
    // The last one that fits is cut off at 5 minutes.
    layer.end = Math.min(VIDEO_EDIT_MAX, at + (asset.duration || 5))
    at = layer.end
    placed++
  }
  project.duration = Math.max(noSongLength(), at)
  seek(0)
  doc.busy = false
  noteChange()
  resetHistory()
  if (placed < videos.length) {
    toast(
      `Added ${placed} of ${videos.length} videos: a Video edit is up to ${VIDEO_EDIT_MAX / 60} minutes, and the preview plays up to four at the same time. ${tip}`
    )
  } else toast(`${placed} video${placed === 1 ? '' : 's'} laid end to end. ${tip}`)
}

/** "Flipbook": a new project with one empty page and the brush picked. */
export async function createFlipbookProject(): Promise<void> {
  if (!(await createProject('square', { quiet: true }))) return
  project.name = 'Untitled flipbook'
  project.flipbook = true
  // The widest shape to start; pick another in the top bar before drawing.
  project.format = '16:9'
  project.layers = [makeLayer('blank', 'Drawing 1', {}, { page: true })]
  project.selectedId = project.layers[0].id
  project.tool = 'brush'
  markSaved()
  resetHistory()
  // No pop-up message: the how-to is on the empty first page.
}

/**
 * "Reel from a video": a new TikTok/Reel with a finished video filling the tall frame and
 * its sound as the song. Then pick the 30–60 seconds, slide the video to choose which part
 * shows, and add text and effects on top.
 */
export async function createReelFromVideo(file: File): Promise<void> {
  if (!(await createProject('reel'))) return
  doc.busy = true
  const [asset] = await importFiles([file])
  if (!asset || asset.kind !== 'video') {
    doc.busy = false
    if (asset) toast(`${file.name} isn't a video. Pick an MP4 or MOV file`)
    return
  }
  const layer = project.layers[0]
  useAssetInLayer(layer, asset)
  // All of it, to the end of its own sound.
  layer.start = 0
  layer.end = null
  try {
    await useAsSong(asset)
  } catch {
    toast(`Couldn't play the sound in ${file.name}. Add the song from Assets instead`)
  }
  project.name = `${asset.name} (Reel)`
  project.clipStart = 0
  seek(0)
  doc.busy = false
  noteChange()
  // Undo starts from here, not from the empty project.
  resetHistory()
  if (project.audio && project.audio.peaks.length) {
    toast(
      'Reel ready. Drag the pink clip bar to pick the part you want, drag the video sideways to choose what shows, then add text and effects on top.'
    )
  }
}

/**
 * "Make reel": turn this project into a TikTok/Reel copy. The original file is never
 * changed: the reel is a new, unsaved project, and Save asks where to put it.
 */
export async function makeReel(): Promise<void> {
  if (project.type === 'reel') {
    toast('This project is already a TikTok / Reel')
    return
  }
  if (project.flipbook) {
    toast('For a tall Flipbook, pick Reel 9:16 in the shape menu at the top')
    return
  }
  // Offer to save the landscape version first, so it's kept as it is now.
  if (!(await okToLeave())) return
  project.playing = false
  convertToReel()
  if (!/\(Reel\)$/.test(project.name)) project.name = `${project.name} (Reel)`
  // The clip starts where the playhead is, so park it on the part of the song you want first.
  project.clipStart = Math.max(0, Math.min(project.time, project.duration - project.clipLength))
  seek(project.clipStart)
  doc.path = ''
  noteChange()
  toast(
    'Made a reel copy. Move layers to fit, drag the pink clip bar to pick the part of the song, then Save it as a new project. Your original is unchanged.'
  )
}

export async function openProject(): Promise<void> {
  if (!(await okToLeave())) return
  const path = await window.api.openDialog()
  if (path) await openPath(path)
}

/** Open a project file by its path (no questions asked). */
export async function openPath(path: string): Promise<void> {
  let data: ProjectFile
  try {
    data = JSON.parse(await window.api.readProject(path))
  } catch {
    toast("That file couldn't be read as a ReinaWare project")
    return
  }
  await load(data, path)
  markSaved()
  resetHistory()
  void window.api.clearRecovery()
}

/** Find a moved media file: next to the project first, then ask the user. */
async function findFile(asset: SavedAsset, projectPath: string): Promise<string | null> {
  if (await window.api.mediaExists(asset.path)) return asset.path
  // A built-in background, saved with the path inside an older or moved copy of the app.
  if (/[\\/]resources[\\/]backgrounds[\\/]/.test(asset.path)) {
    const name = asset.path.split(/[\\/]/).pop()
    const builtIn = (await window.api.listBackgrounds()).find(
      (b) => b.path.split(/[\\/]/).pop() === name
    )
    if (builtIn) return builtIn.path
  }
  if (projectPath) {
    const near = await window.api.findNear(projectPath, asset.path)
    if (near) return near
  }
  return window.api.locateMedia(asset.name, asset.path)
}

async function load(data: ProjectFile, path: string): Promise<void> {
  if (data.app !== 'ReinaWare Visualizer' || !Array.isArray(data.layers)) {
    toast("That file isn't a ReinaWare project")
    return
  }
  if (data.version > VERSION) {
    toast('This project was saved by a newer version of the app. Some things may not load.')
  }
  doc.busy = true
  try {
    resetTo([])
    project.name = data.name
    project.format = data.format in FORMATS ? data.format : '16:9'
    project.type = data.type && data.type in PROJECT_TYPES ? data.type : 'video'
    project.clipStart = data.clipStart ?? 0
    project.clipLength = data.clipLength ?? PROJECT_TYPES[project.type].defaultLength
    project.flipbook = !!data.flipbook
    project.flip = { ...flipDefaults(), ...data.flip }
    project.videoEdit = !!data.videoEdit
    project.duration = noSongLength()
    project.resolution =
      data.resolution && RESOLUTIONS.includes(data.resolution) ? data.resolution : '720p'
    project.fps = data.fps && FRAME_RATES.includes(data.fps) ? data.fps : 30
    project.bpm = data.bpm || 120
    project.firstBeat = data.firstBeat || 0

    const missing: string[] = []
    for (const saved of data.assets ?? []) {
      let asset: Asset | null = null
      try {
        if (saved.data) asset = await loadEmbeddedImage(saved.id, saved.name, saved.data)
        else if (saved.path) {
          const found = await findFile(saved, path)
          if (found) asset = await loadAssetFromPath(saved.id, saved.kind, found)
        }
      } catch {
        asset = null
      }
      if (!asset) {
        // Keep it listed (with its thumbnail and path) so it can be found or replaced later.
        missing.push(saved.name)
        sourcePaths.set(saved.id, saved.path)
        asset = { ...saved, url: '', missing: true }
      }
      if (saved.cleared) asset.cleared = true
      project.assets.push(asset)
    }

    // Settings added in newer versions get their defaults in older files.
    project.layers = data.layers.map((l) => ({
      ...l,
      props: { ...(DEFAULT_PROPS[l.kind] ?? {}), ...l.props }
    }))
    project.transitions = data.transitions ?? []
    project.songVolume = data.songVolume ?? 1
    project.songStart = data.songStart ?? 0
    reserveIds([
      ...data.layers.map((l) => l.id),
      ...project.transitions.map((t) => t.id),
      ...project.assets.map((a) => a.id)
    ])
    project.selectedId = null
    await importSheets(data)
    if (project.flipbook && !data.flip) adoptOldFlipbook()

    const song = project.assets.find((a) => a.id === data.songId && !a.missing)
    if (song) await useAsSong(song, { keepTempo: true })
    // Now the clips are in, a Video edit without a song is as long as they are.
    else project.duration = noSongLength()
    // useAsSong names the project after the song; keep the saved name instead.
    project.name = data.name

    doc.path = path
    toast(
      missing.length
        ? `Opened, but these files are missing: ${missing.join(', ')}`
        : `Opened ${fileName(path) || project.name}`
    )
  } finally {
    doc.busy = false
  }
}

// ---- Auto-recovery -------------------------------------------------------------------
// While there are unsaved changes, a copy is written to the app's own folder every few
// seconds. If the app closes unexpectedly, the next launch offers to bring it back.

let recoveryTimer: ReturnType<typeof setTimeout> | undefined

function scheduleRecovery(): void {
  clearTimeout(recoveryTimer)
  recoveryTimer = setTimeout(() => {
    if (!doc.dirty) return
    const data = serialize()
    data.projectPath = doc.path
    void window.api.writeRecovery(JSON.stringify(data))
  }, 3000)
}

/** A recovery copy from last time, if there is one worth offering. */
export async function findRecovery(): Promise<{ name: string; savedAt: string } | null> {
  const text = await window.api.readRecovery()
  if (!text) return null
  try {
    const data = JSON.parse(text) as ProjectFile
    return { name: data.name, savedAt: data.savedAt }
  } catch {
    return null
  }
}

export async function restoreRecovery(): Promise<void> {
  const text = await window.api.readRecovery()
  if (!text) return
  const data = JSON.parse(text) as ProjectFile
  await load(data, data.projectPath ?? '')
  doc.path = data.projectPath ?? ''
  // Restored work hasn't been saved to its project file yet.
  savedFingerprint = ''
  noteChange()
  resetHistory()
}

export function discardRecovery(): void {
  void window.api.clearRecovery()
}

/** The starting state counts as saved, so a fresh window isn't "unsaved". */
export function startTracking(): void {
  markSaved()
  resetHistory()
}

/** Menu and window actions from the main process. */
export async function handleMenu(action: string): Promise<void> {
  if (action === 'new') newProject()
  else if (action === 'open') await openProject()
  else if (action === 'save') await save()
  else if (action === 'save-as') await saveAs()
  else if (action === 'make-reel') await makeReel()
  else if (action === 'duplicate') duplicateLayers()
  else if (action === 'undo' || action === 'redo') {
    // In a text box, undo the typing like any other app; elsewhere, the project.
    const el = document.activeElement as HTMLElement | null
    const typing =
      !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
    if (typing) document.execCommand(action)
    else if (action === 'undo') undo()
    else redo()
  } else if (action === 'close') {
    if (await okToLeave()) {
      void window.api.clearRecovery()
      window.api.closeNow()
    }
  }
}

// Test builds only (VITE_TEST_HOOKS=1): lets automated tests save and open without the
// native file dialogs. Normal builds leave this out entirely.
if (import.meta.env.VITE_TEST_HOOKS === '1') {
  Object.assign(window, {
    __rw: {
      doc,
      saveTo: async (path: string) => {
        doc.path = path
        return save()
      },
      openPath,
      createProject,
      flipbook: async () => {
        markSaved()
        return createFlipbookProject()
      },
      project,
      addLayer,
      makeLayer,
      picker,
      // A fresh project without asking to save the last one: test projects are throwaway.
      fresh: async (type: ProjectType) => {
        markSaved()
        return createProject(type)
      }
    }
  })
}
