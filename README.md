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

Export needs ffmpeg on the computer for now (Mac: `brew install ffmpeg`).
Set `REINAWARE_FFMPEG` to use a specific copy.

## Workflow

- Work on a feature branch, open a PR into `main`. **CI** lints and builds it.
- Changes to `site/` merged into `main` deploy the website to GitHub Pages.
- Release: bump `version` in `package.json`, then `git tag v0.1.0 && git push --tags`.
  **Release** builds Mac/Windows/Linux installers into a draft GitHub Release; publish it when ready.
