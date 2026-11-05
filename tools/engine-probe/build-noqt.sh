#!/usr/bin/env bash
# Runs inside the parity-wasm image, with the "parity-ms" volume mounted at /work.
# Builds upstream's tools/check_build_without_qt for WebAssembly, using Emscripten's toolchain instead of Qt's.
# This shows whether src/engraving compiles without Qt. Its font provider is a stub, so it can't measure a real layout.
set -u
unset CMAKE_TOOLCHAIN_FILE QT_ROOT_DIR QT_HOST_PATH
JOBS="${JOBS:-3}"
mkdir -p /work/noqt && cd /work/noqt || exit 1
date -u +"start %FT%TZ"
emcmake cmake /work/ms/tools/check_build_without_qt -GNinja -DCMAKE_BUILD_TYPE=Release || { echo "configure failed"; exit 1; }
date -u +"configured %FT%TZ"
ninja -k 0 -j "$JOBS"
echo "ninja exit $?"
date -u +"end %FT%TZ"
ls -la engraving_app* 2>/dev/null
