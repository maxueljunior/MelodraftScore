#!/usr/bin/env bash
# Prepares everything the light version's engine needs, in .cache/leve (not in Git), and builds it.
# Safe to run again: each step is skipped when its result is already there.
#   bash tools/leve/setup.sh          # tools, sources, data folder and the engine build
#   bash tools/leve/setup.sh nobuild  # everything except the build
# Needs: git, cmake, ninja, python3, node, xz, and apt (for zlib's source). About 2 GB of disk.
# First run: about 5 minutes of downloads, then about 25 minutes of build with 4 jobs.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
L="$ROOT/.cache/leve"
JOBS="${JOBS:-4}"
mkdir -p "$L/deps"

# 1. Emscripten 4.0.7, the version upstream builds its web target with.
if [ ! -x "$L/emsdk/upstream/emscripten/emcc" ]; then
  [ -d "$L/emsdk" ] || git clone --depth 1 https://github.com/emscripten-core/emsdk.git "$L/emsdk"
  "$L/emsdk/emsdk" install 4.0.7
  "$L/emsdk/emsdk" activate 4.0.7
fi
# Emscripten downloads zlib from an address that some networks block. With this line it accepts a local copy.
ZLIB_PORT="$L/emsdk/upstream/emscripten/tools/ports/zlib.py"
grep -q '^SUBDIR' "$ZLIB_PORT" || sed -i "s/^VERSION = '1.3.1'$/VERSION = '1.3.1'\nSUBDIR = 'zlib-' + VERSION/" "$ZLIB_PORT"

# 2. zlib's source, from the Ubuntu archive.
if [ ! -f "$L/deps/zlib-src/zlib-1.3.dfsg/zlib.h" ]; then
  mkdir -p "$L/deps/zlib-src" "$L/deps/apt/lists/partial"
  printf 'Types: deb-src\nURIs: http://archive.ubuntu.com/ubuntu/\nSuites: noble noble-updates\nComponents: main\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n' > "$L/deps/apt/src.sources"
  APT="-o Dir::Etc::sourcelist=$L/deps/apt/src.sources -o Dir::Etc::sourceparts=/dev/null -o Dir::State::lists=$L/deps/apt/lists"
  (cd "$L/deps/zlib-src" && apt-get $APT update && apt-get $APT source --download-only zlib && tar xf zlib_1.3.dfsg.orig.tar.xz)
fi
export EMCC_LOCAL_PORTS="zlib=$L/deps/zlib-src/zlib-1.3.dfsg"

# 3. MuseScore Studio 4.7.6, with the light version's patches.
if [ ! -d "$L/ms/.git" ]; then
  git clone --depth 1 --branch v4.7.6 https://github.com/musescore/MuseScore.git "$L/ms"
fi
# When the patches change, the source goes back to v4.7.6 and all of them are applied again.
PATCHES="$(cat "$ROOT"/tools/leve/engine/patches/*.patch | sha256sum | cut -d' ' -f1)"
if [ "$(cat "$L/ms/.git/leve-patches" 2>/dev/null)" != "$PATCHES" ]; then
  git -C "$L/ms" checkout -- .
  for patch in "$ROOT"/tools/leve/engine/patches/*.patch; do
    git -C "$L/ms" apply "$patch"
    echo "applied $(basename "$patch")"
  done
  echo "$PATCHES" > "$L/ms/.git/leve-patches"
fi

# 4. HarfBuzz's source, from MuseScore's own dependency repository (only that folder is downloaded).
if [ ! -f "$L/deps/harfbuzz/harfbuzz/CMakeLists.txt" ]; then
  [ -d "$L/deps/muse_deps" ] || GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --branch legacy --filter=blob:none --sparse \
    https://github.com/musescore/muse_deps "$L/deps/muse_deps"
  git -C "$L/deps/muse_deps" sparse-checkout set harfbuzz/12.3.0
  mkdir -p "$L/deps/harfbuzz"
  (cd "$L/deps/harfbuzz" && cmake -E tar xf "$L/deps/muse_deps/harfbuzz/12.3.0/harfbuzz_src.7z")
fi

# 5. The engine's data folder: fonts, styles, instruments.
[ -d "$L/res/fonts" ] || node "$ROOT/tools/leve/make-res.mjs" "$L/ms" "$L/res"

[ "${1:-}" = "nobuild" ] && exit 0

# 6. The build. ccache, when installed, makes a repeated build take seconds.
# shellcheck disable=SC1091
. "$L/emsdk/emsdk_env.sh" > /dev/null 2>&1
LAUNCH=()
if command -v ccache > /dev/null; then
  export CCACHE_DIR="$L/ccache"
  LAUNCH=(-DCMAKE_C_COMPILER_LAUNCHER=ccache -DCMAKE_CXX_COMPILER_LAUNCHER=ccache)
fi
embuilder build zlib
mkdir -p "$L/engine"
cd "$L/engine"
[ -f build.ninja ] || emcmake cmake "$ROOT/tools/leve/engine" -GNinja -DCMAKE_BUILD_TYPE=Release \
  -DMU_ROOT="$L/ms" -DHARFBUZZ_SRC="$L/deps/harfbuzz/harfbuzz" "${LAUNCH[@]}"
ninja -j "$JOBS"
ls -la leve_engine.js leve_engine.wasm
