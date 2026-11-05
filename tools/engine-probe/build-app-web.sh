#!/usr/bin/env bash
# Runs inside the parity-wasm image, with the "parity-ms" volume mounted at /work.
# Builds the app-web configuration of MuseScore Studio v4.7.6 with the same CMake
# arguments as upstream's ninja_build.sh, plus the files in overlay/.
# "ninja -k 0" keeps going after errors, so one run lists every file that fails.
# Memory is the limit here, so JOBS stays low.
set -u
JOBS="${JOBS:-4}"
BUILD_DIR="${BUILD_DIR:-build.release}"

if [ ! -d /work/ms/.git ]; then
    git clone --depth 1 --branch v4.7.6 https://github.com/musescore/MuseScore.git /work/ms || exit 1
fi
cd /work/ms || exit 1

# Put the tree back to the tag plus the overlay, so a stale edit can't linger.
# Files already correct keep their timestamps, so a stopped build resumes instead of recompiling them.
git diff --name-only | while read -r f; do
    [ -f "/probe/overlay/$f" ] || git checkout -q -- "$f"
done
(cd /probe/overlay && find . -type f) | while read -r f; do
    if ! cmp -s "/probe/overlay/$f" "$f"; then
        mkdir -p "$(dirname "$f")"
        cp -v "/probe/overlay/$f" "$f"
    fi
done

mkdir -p "$BUILD_DIR" && cd "$BUILD_DIR" || exit 1
date -u +"start %FT%TZ"
cmake .. -GNinja \
    -DCMAKE_BUILD_TYPE=Release \
    -DMUSESCORE_BUILD_CONFIGURATION=app-web \
    -DMUSE_APP_BUILD_MODE=release \
    -DCMAKE_BUILD_NUMBER=261022093 \
    -DMUSESCORE_REVISION=96480d5 \
    -DMUE_DOWNLOAD_SOUNDFONT=OFF \
    -DMUSE_ENABLE_UNIT_TESTS=OFF \
    -DMUSE_COMPILE_USE_UNITY=ON \
    -DCMAKE_EXE_LINKER_FLAGS="${EXTRA_LINK_FLAGS:-}" || { echo "configure failed"; exit 1; }
date -u +"configured %FT%TZ"
ninja -k 0 -j "$JOBS"
echo "ninja exit $?"
date -u +"end %FT%TZ"
find . -maxdepth 4 \( -name '*.wasm' -o -name 'MuseScoreStudio.js' \) -exec ls -la {} \;
