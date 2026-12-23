# ReinaWare Visualizer

Free, open source app for making music visualizers. Electron + Svelte + TypeScript.
Licensed under GPL-3.0-or-later (see `LICENSE`).

The fonts bundled with the app keep their own licenses: see `licenses/` (one SIL Open
Font License 1.1 file and one Apache 2.0 file, each listing every font it covers with
its copyright notice). The installed app carries the same files in its `licenses` folder.

## Develop

```bash
npm install
npm run dev
```

The installed app has its own ffmpeg. For development, get the same one with
`node scripts/get-ffmpeg.mjs` (on a Mac this builds it from source, which takes a few
minutes, once), or use any ffmpeg already on the computer. Set `REINAWARE_FFMPEG` to use a
specific copy.

## Installers

`npm run build:mac`, `build:win` and `build:linux` put the installer in `dist/`, with that
system's ffmpeg inside. **Actions > Installers > Run workflow** on GitHub builds the Mac and
Windows ones, tries the app inside them, and keeps them for 14 days to download. ffmpeg's
license and where its source is: `licenses/ffmpeg.txt`.

## Workflow

- Work on a feature branch, open a PR into `main`. **CI** lints and builds it.
- Changes to `site/` merged into `main` deploy the website to GitHub Pages.
- Release: bump `version` in `package.json`, then `git tag v0.1.0 && git push --tags`.
  **Release** builds Mac/Windows/Linux installers into a draft GitHub Release; publish it when ready.
