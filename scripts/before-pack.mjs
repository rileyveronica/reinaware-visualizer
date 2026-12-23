// electron-builder runs this before packing each installer: add that system's ffmpeg.
import { Arch } from 'electron-builder'
import { getFfmpeg } from './get-ffmpeg.mjs'

export default async function beforePack(context) {
  await getFfmpeg(context.electronPlatformName, Arch[context.arch])
}
