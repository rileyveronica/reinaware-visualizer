#!/bin/bash
# Build the ffmpeg that ships inside the Mac app, from the official source code.
#
#   scripts/build-ffmpeg-mac.sh <arm64|x64> <output file>
#
# Ready-made builds either need the newest macOS or can't be traced to their source, so
# this makes our own: it runs on macOS 13 and later, like the app, and never goes online.
# Building for x64 needs nasm (brew install nasm).
set -euo pipefail

FFMPEG_VERSION=8.1.4
FFMPEG_SHA256=8155bdaf6640bfcec206d543a152832d1737a225eb64edf7d9e4f912f0f04bac
X264_COMMIT=b35605ace3ddf7c1a5d67a2eb553f034aef41d55
export MACOSX_DEPLOYMENT_TARGET=13.0

case "${1:-}" in
  arm64) arch=arm64 host=aarch64-apple-darwin ;;
  x64) arch=x86_64 host=x86_64-apple-darwin
    command -v nasm >/dev/null || { echo 'nasm is needed: brew install nasm' >&2; exit 1; } ;;
  *) echo "Use: $0 <arm64|x64> <output file>" >&2; exit 1 ;;
esac
out="$2"
mkdir -p "$(dirname "$out")"
out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"
# Half the processors, so the computer stays usable. All of them on GitHub (CI is set).
jobs=$(sysctl -n hw.ncpu)
[ -n "${CI:-}" ] || jobs=$(( (jobs + 1) / 2 ))

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"

# After a macOS update the newest developer kit can be ahead of the compiler. If a
# one-line program won't build, use the kit the command line tools point to.
echo 'int main(void) { return 0; }' >try.c
if ! clang -arch "$arch" try.c -o try 2>/dev/null; then
  export SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk
  clang -arch "$arch" try.c -o try
fi

curl -sSfL -o ffmpeg.tar.xz "https://ffmpeg.org/releases/ffmpeg-$FFMPEG_VERSION.tar.xz"
echo "$FFMPEG_SHA256  ffmpeg.tar.xz" | shasum -a 256 -c -
tar xf ffmpeg.tar.xz

# Git checks the commit's own fingerprint.
git init -q x264
git -C x264 fetch -q --depth 1 https://code.videolan.org/videolan/x264.git "$X264_COMMIT"
git -C x264 checkout -q FETCH_HEAD

cc="clang -arch $arch"
(
  cd x264
  # x264 assembles its ARM code with the compiler, and its Intel code with nasm.
  if [ "$arch" = arm64 ]; then export AS="$cc -c"; fi
  CC="$cc" ./configure --host="$host" --prefix="$work/lib" --enable-static --disable-cli \
    --enable-pic --disable-opencl
  make -j"$jobs"
  make install
) >x264.log 2>&1 || { tail -30 x264.log; exit 1; }

# There's no pkg-config on a plain Mac: this answers the only question ffmpeg asks.
cat >pkg-config <<EOF
#!/bin/bash
for a in "\$@"; do last="\$a"; done
case "\$*" in *--version*) echo 0.29; exit 0 ;; esac
case "\$*" in *x264*) ;; *) exit 1 ;; esac
case "\$*" in
  *--cflags*) echo "-I$work/lib/include" ;;
  *--libs*) echo "-L$work/lib/lib -lx264" ;;
esac
EOF
chmod +x pkg-config

(
  cd "ffmpeg-$FFMPEG_VERSION"
  ./configure --arch="$arch" --target-os=darwin --enable-cross-compile --cc="$cc" \
    --pkg-config="$work/pkg-config" --enable-gpl --enable-version3 --enable-libx264 \
    --enable-videotoolbox --enable-audiotoolbox --disable-autodetect --enable-zlib \
    --disable-network --disable-doc --disable-ffplay --disable-ffprobe --disable-debug \
    --disable-shared --enable-static
  make -j"$jobs" ffmpeg
) >ffmpeg.log 2>&1 || { tail -30 ffmpeg.log "ffmpeg-$FFMPEG_VERSION/ffbuild/config.log"; exit 1; }

cp "ffmpeg-$FFMPEG_VERSION/ffmpeg" "$out"
strip -x "$out"
codesign --force --sign - "$out"
echo "Built $out"
