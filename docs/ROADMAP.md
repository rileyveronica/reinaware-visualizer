# Features and roadmap

Everything in the app is made with code and math: no generative AI. Art, music and
video come from you.

## Built

- Layers like Photoshop: images, videos, text, shapes, lines, opacity layers; merge layers
- Effects library with live thumbnails: beat pulses, math shapes (Desmos-style curves),
  heart particles, overlays
- Neon tunnels: square, rectangle, triangle, hexagon, octagon, star, any polygon, with twist
- Sacred geometry: Seed, Flower and Fruit of Life, Metatron's Cube, Vesica Piscis,
  Merkaba, Torus, Sri Yantra, Tree of Life, Golden spiral
- Filters for images and videos: Neon, B&W, Duotone, Glitch, VHS, Rainbow
- Eraser with soft or hard edges; move, resize and rotate on the canvas
- Zoom and pan the canvas (up to 1600%) for close-up erasing, with any tool
- Make reel: turn a finished music video project into a 9:16 TikTok/Reel copy, laid out
  for the tall frame; Fill-frame pictures can slide to pick which part shows
- Reel from a video: any finished video, cropped tall, with its own sound as the song
- Animate a drawing: photo of a drawing → remove the white paper → click or paint over parts
  to give each its own layer → pulse, float, glow and glow on the beat; recolor lines;
  iPhone HEIC photos convert to JPG
- Square cover or flyer (1:1): export a PNG picture (song covers, show flyers) or a short
  square video; any project can export a picture of the frame at the playhead
- Song waveform, BPM and tap tempo; everything can pulse on the beat
- Save, Save As and open projects (`.reinaware`), with auto-recovery after a crash
- Undo and redo (⌘Z, ⇧⌘Z) for layers, settings and eraser strokes
- New project picker: Music video (16:9, whole song), Spotify Canvas (9:16, 3–8 s loop)
  and TikTok/Reel (9:16, 30–60 s), with a clip you can move along the song
- Export to MP4 in 720p, 1080p or 4K (4K for clips up to 60 s), with the song clip;
  Canvas exports have no sound. Uses ffmpeg installed on the computer for now
- Ladder shape and a Perspective slider for every shape (wide near, narrow far)
- Crop circles: rings, galaxy and Julia spirals, triskelion, seed of life, moon phases;
  neon or pressed into a wheat field; spin or draw in
- Landscapes: Tron mountains with a road, synthwave peaks, a canyon to fly through and an
  endless grid, with a striped sun
- Landscapes: Tron mountains with a road, synthwave peaks, a canyon to fly through and an
  endless grid, with a striped sun
- Cyberpunk circuits (from the Engage artwork): circuit frame, corner brackets, HUD dials,
  circuit traces and data bars; neon or ink, with turning rings and flowing data
- Circuit parts to build your own circuit: trace, bus, node, circle chain, reticle, radar,
  microchip, hexagons, barcode, oscilloscope, loading bar, binary code, ruler, data blocks
- Heads: gray alien and a woman's face with long hair, as 3D wireframes
- Alien shapes: geodesic orb, star tetrahedron, endless knot, tesseract (4D cube);
  more ships: mothership, ring ship. Turn, tilt and roll on all three axes
- 3D wireframes that turn in space and fade into the distance: skull, flying saucer,
  starfighter, cruiser; antlers can be 3D wireframes too
- Antlers: deer, elk, moose (palm) and wild fractal antlers; soft or neon, sway or grow in,
  with a Shape number so every pair can be different
- Fractals: Mandelbrot zoom, Julia morph, fractal tree (sway or grow), Koch snowflake
  (builds up), Sierpinski endless zoom, dragon curve (draws itself in)
- Flowers drawn with math: rose, daisy, sunflower, lotus, tulip, cherry blossom, lily,
  poppy. Soft or neon, any colors or rainbow, sway, bloom or spin, one flower or a field
- Six looping color-mist backgrounds, drawn with math in ffmpeg (Assets > Backgrounds)
- Text: italic, and Across, Down, Up or Stacked; text can float gently up and down and side to side
- Copy, cut, paste and duplicate layers (⌘C, ⌘X, ⌘V, ⌘D), one at a time or a picked
  group, such as two lines making a V; a pasted group drags as one piece

## In progress

- **Lyrics:** paste your lyrics, tap along to time each line to the singing, then
  nudge or drag the timing. Styles: across the screen, roll up, karaoke, one line.
  Import and save `.lrc` files.

## Next

- **More math art** (in this order):
  1. Serpent dragon: a wavy scaled body that slithers (stylized line art)
  2. Hazard signs: biohazard (drawn from its geometry), and variations: in a warning
     triangle, neon, spinning, pulsing
- **Full user guide** on the website, step by step with screenshots (the short
  bullet-point version is `docs/QUICK_START.md`, which links to it). Make sure it says: click a layer (on the canvas or in Layers) to see
  its settings in Properties. Every kind of layer has its own, for example text has
  font, italic, direction and float. Also cover picking several layers with ⌘-click
  or Shift-click to copy, move or merge them together
- Ship ffmpeg inside the app, so export works without installing it (Mac, Windows, Linux)

## Later

- **Video editing** (planned for about two weeks from now, late December 2026; once the
  app is solid and usable). For example, to make social media videos of building a project:
  - Cut, trim and splice your own clips (for example a 30-second video of yourself)
    on the timeline
  - Import a video, split it, and delete sections
  - Fades at each cut: the section before fades out, the next one fades in
  - Fade in at the start of the video, fade out at the end
  - Transition effects later, such as a TV turning on and turning off, and more like it
  - Video glitch effects that drop, repeat and stutter frames
  - Add an audio file that plays along with the video
- Layer groups and folders
- Click on part of an image to animate it (selection by color and edges, not AI)
- Brush tool
