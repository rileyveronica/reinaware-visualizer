#!/usr/bin/env python3
"""Draws the built-in mist backgrounds with ffmpeg (math only, no AI, no stock footage).

Each background is a few soft blobs of color drifting on slow circles over a dark base,
with a faint wispy ripple. Every movement repeats exactly once per loop, so the videos
loop seamlessly. They are drawn small and scaled up to 1080p, which keeps them smooth
and the files tiny.

    python3 scripts/make-backgrounds.py            # all of them
    python3 scripts/make-backgrounds.py aurora     # just one
"""
import json
import subprocess
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "resources" / "backgrounds"
LOOP = 12  # seconds; every motion completes whole turns in this time
FPS = 30
W, H = 640, 360  # drawn at this size, then scaled to 1920x1080

# name: (title, base color, [(color, x, y, drift x, drift y, radius, turns, phase)])
# x, y, drift and radius are fractions of the width; turns = laps per loop.
BACKGROUNDS = {
    "pink-blue-mist": ("Pink & blue mist", (6, 4, 18), [
        ((255, 47, 166), 0.30, 0.40, 0.18, 0.12, 0.34, 1, 0.0),
        ((63, 240, 255), 0.72, 0.55, 0.16, 0.14, 0.32, 1, 2.1),
        ((155, 92, 255), 0.50, 0.30, 0.22, 0.10, 0.28, 2, 4.0),
        ((255, 47, 166), 0.80, 0.20, 0.12, 0.10, 0.22, 1, 3.3),
        ((63, 140, 255), 0.15, 0.75, 0.14, 0.12, 0.26, 1, 1.2),
    ]),
    "purple-haze": ("Purple haze", (8, 2, 16), [
        ((155, 60, 255), 0.35, 0.50, 0.20, 0.14, 0.38, 1, 0.5),
        ((255, 60, 200), 0.70, 0.35, 0.16, 0.16, 0.30, 1, 2.8),
        ((90, 40, 200), 0.55, 0.75, 0.22, 0.10, 0.32, 2, 1.4),
        ((220, 120, 255), 0.20, 0.25, 0.12, 0.12, 0.20, 1, 4.4),
    ]),
    "ocean-teal": ("Ocean teal", (2, 8, 14), [
        ((0, 200, 210), 0.30, 0.55, 0.18, 0.12, 0.36, 1, 0.0),
        ((20, 90, 255), 0.70, 0.40, 0.18, 0.14, 0.34, 1, 2.5),
        ((40, 255, 170), 0.55, 0.80, 0.20, 0.08, 0.24, 2, 1.0),
        ((63, 240, 255), 0.85, 0.75, 0.10, 0.10, 0.20, 1, 3.9),
    ]),
    "sunset-glow": ("Sunset glow", (14, 4, 8), [
        ((255, 120, 40), 0.35, 0.65, 0.18, 0.10, 0.36, 1, 0.3),
        ((255, 47, 140), 0.70, 0.40, 0.18, 0.14, 0.34, 1, 2.2),
        ((255, 210, 63), 0.55, 0.80, 0.16, 0.08, 0.24, 2, 4.1),
        ((160, 50, 200), 0.20, 0.20, 0.14, 0.10, 0.26, 1, 1.5),
    ]),
    "aurora": ("Aurora", (2, 6, 12), [
        ((61, 255, 139), 0.25, 0.40, 0.20, 0.10, 0.30, 1, 0.0),
        ((63, 240, 255), 0.55, 0.30, 0.20, 0.12, 0.30, 1, 2.0),
        ((155, 92, 255), 0.80, 0.50, 0.14, 0.14, 0.30, 1, 4.2),
        ((40, 200, 120), 0.45, 0.75, 0.22, 0.08, 0.24, 2, 1.1),
    ]),
    "rainbow-mist": ("Rainbow mist", (6, 4, 12), [
        ((255, 60, 60), 0.20, 0.35, 0.14, 0.12, 0.26, 1, 0.0),
        ((255, 200, 50), 0.45, 0.25, 0.14, 0.10, 0.24, 1, 1.0),
        ((60, 255, 120), 0.70, 0.35, 0.14, 0.12, 0.24, 1, 2.1),
        ((63, 200, 255), 0.80, 0.70, 0.14, 0.12, 0.26, 1, 3.1),
        ((155, 92, 255), 0.50, 0.70, 0.16, 0.10, 0.26, 1, 4.2),
        ((255, 47, 166), 0.22, 0.75, 0.12, 0.10, 0.24, 1, 5.2),
    ]),
}


def channel(base: int, blobs: list, c: int) -> str:
    """ffmpeg geq expression for one color channel (0 = red, 1 = green, 2 = blue)."""
    terms = []
    for color, x, y, dx, dy, r, turns, phase in blobs:
        a = f"(2*PI*{turns}*T/{LOOP}+{phase})"
        cx = f"W*({x}+{dx}*sin({a}))"
        cy = f"(H*{y}+W*{dy}*cos({a}*1.3))" if turns > 1 else f"(H*{y}+W*{dy}*cos({a}))"
        terms.append(f"{color[c] / 255:.3f}*exp(-(pow(X-{cx},2)+pow(Y-{cy},2))/pow(W*{r * 0.72:.3f},2))")
    # A faint ripple so it reads as mist rather than flat gradients; also loops.
    wisp = (f"(0.7+0.18*sin(X/37+1.7*sin(Y/61+2*PI*T/{LOOP}))"
            f"+0.12*sin(Y/29-1.3*sin(X/47-2*PI*T/{LOOP})))")
    light = f"({'+'.join(terms)})*{wisp}"
    # Soft tone curve: overlapping colors brighten without clipping to flat white.
    return f"{base}+(255-{base})*(1-exp(-0.95*{light}))"


def make(name: str) -> None:
    title, base, blobs = BACKGROUNDS[name]
    expr = ":".join(
        f"{k}='{channel(base[i], blobs, i)}'" for i, k in enumerate(("r", "g", "b"))
    )
    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / f"{name}.mp4"
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "lavfi", "-i", f"color=black:s={W}x{H}:r={FPS}:d={LOOP}",
        "-vf", f"format=gbrp,geq={expr},scale=1920:1080:flags=bicubic,"
               "gblur=sigma=6,noise=alls=2:allf=t,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "24",
        "-movflags", "+faststart", "-metadata", f"title={title}",
        "-metadata", "comment=Made with math in ffmpeg for ReinaWare Visualizer",
        str(out),
    ]
    subprocess.run(cmd, check=True)
    # Small poster frame for the Assets panel.
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", "2", "-i", str(out),
                    "-frames:v", "1", "-vf", "scale=320:-1", "-q:v", "4",
                    str(OUT / f"{name}.jpg")], check=True)
    print(f"{out.name}  {out.stat().st_size / 1e6:.1f} MB")


def write_list() -> None:
    """backgrounds.json: what the app shows under Assets > Backgrounds, in this order."""
    items = [{"file": f"{n}.mp4", "thumb": f"{n}.jpg", "title": t}
             for n, (t, _, _) in BACKGROUNDS.items()]
    (OUT / "backgrounds.json").write_text(json.dumps(items, indent=2) + "\n")


if __name__ == "__main__":
    for n in sys.argv[1:] or BACKGROUNDS:
        make(n)
    write_list()
