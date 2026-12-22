# ReinaWare Visualizer style guide

The look of the app in one place: the colors, the fonts and the logo. The colors live as
CSS variables in `src/renderer/src/assets/main.css`, so change them there and the whole app
follows. Components use the variables (`var(--pink)`), never their own copies of these colors.

## The feel

Neon on a dark plum night: glowing pink and cyan on near-black panels with a little purple
in them. Pure black would make the neon look like flat stickers. The plum keeps it warm so
the colors glow.

## Colors

### Brand

| Variable   | Color     | Used for                                                          |
| ---------- | --------- | ----------------------------------------------------------------- |
| `--pink`   | `#ff2fa6` | The main accent: primary buttons, the clip bar, handles, the logo |
| `--cyan`   | `#3ff0ff` | The second accent: selected items, links, outlines, glows         |
| `--purple` | `#9b5cff` | A third accent, used sparingly (sliders, highlights)              |

Pink and cyan sit almost opposite each other on the color wheel, so they pop together
without clashing, and both stand out clearly on the dark panels.

### Backgrounds (dark plum, darkest first)

| Variable    | Color     | Used for                               |
| ----------- | --------- | -------------------------------------- |
| `--bg`      | `#0a0814` | The window behind everything           |
| `--panel`   | `#120f22` | Panels: top bar, side panels, timeline |
| `--panel-2` | `#181430` | Buttons, fields and cards on a panel   |
| `--panel-3` | `#211b3d` | Hovered buttons, raised items          |
| `--line`    | `#2a2448` | Borders and dividers                   |

### Text

| Variable  | Color     | Used for                           |
| --------- | --------- | ---------------------------------- |
| `--text`  | `#ece8ff` | Main text (a soft white, not pure) |
| `--muted` | `#8d84b0` | Hints, labels, secondary text      |

### Signals (small, specific uses)

| Color     | Used for                               |
| --------- | -------------------------------------- |
| `#ffd23f` | The snap line on the timeline (yellow) |
| `#ffb84d` | Warnings, such as a very large asset   |
| `#ff7b7b` | Error messages                         |

### Glow

Neon glow is a `text-shadow` or `box-shadow` in the same color, about 6–10 px of blur, for
example `text-shadow: 0 0 8px var(--pink)`. Keep it on accents only. If everything glows,
nothing stands out.

## Fonts

| Font                               | Used for                                                    |
| ---------------------------------- | ----------------------------------------------------------- |
| **Pacifico**                       | The logo (wordmark) only                                    |
| System font (`-apple-system`, ...) | Everything else in the interface, 13 px, so it feels native |
| `ui-monospace`                     | Numbers that change while you watch: timecodes, readouts    |

The fonts people put in their own videos (Text → Basic, Fun, Futuristic) are a separate
list in `src/renderer/src/lib/fonts.ts`. All are free for commercial use (OFL or Apache),
bundled through Fontsource, so nothing loads from the internet. Pacifico comes from that
list. The **My fonts** tab lists what's installed on the person's own computer; those fonts
are only used in place, never copied into the app or a project.

Their licenses live in `licenses/`: `fonts-OFL-1.1.txt` (73 fonts) and
`fonts-Apache-2.0.txt` (4 fonts). Each lists every font it covers with that font's
copyright notice, then the full license once. `electron-builder.yml` copies the folder
into the app (its `licenses` folder, next to the app's resources). When you add a font,
add it to the matching file in `licenses/`, with the
copyright line from its package's `LICENSE`.

## Logo

The wordmark is **ReinaWare Visualizer** set in Pacifico: "ReinaWare" in pink and
"Visualizer" in cyan, each glowing in its own color. It's live text (not a picture), so it
stays sharp at any size, in the top left of the top bar (`TopBar.svelte`).
