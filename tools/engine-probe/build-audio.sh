#!/usr/bin/env bash
# Runs inside the parity-wasm image, with the "parity-ms" volume mounted at /work.
# Builds MuseAudio.js, the audio engine that runs in the browser's AudioWorklet.
# Upstream builds it as a separate CMake project after the app (buildscripts/ci/wasm/build.sh,
# "BUILD MuseAudio"), which is why the app build alone never produces it.
# Expects build-app-web.sh to have run first: it puts the overlay over the tag.
set -u
JOBS="${JOBS:-4}"
BUILD_DIR="${AUDIO_BUILD_DIR:-build.audio.release}"
cd /work/ms || exit 1

# Same overlay sync as build-app-web.sh, so this script can also run on its own.
(cd /probe/overlay && find . -type f) | while read -r f; do
    if ! cmp -s "/probe/overlay/$f" "$f"; then
        mkdir -p "$(dirname "$f")"
        cp -v "/probe/overlay/$f" "$f"
    fi
done

mkdir -p "$BUILD_DIR" && cd "$BUILD_DIR" || exit 1
date -u +"start %FT%TZ"
# Same call as upstream's CI. CMAKE_TOOLCHAIN_FILE comes from the image (Qt's, which loads Emscripten's).
cmake ../src/web/audioengine -GNinja -DCMAKE_BUILD_TYPE=Release || { echo "configure failed"; exit 1; }
date -u +"configured %FT%TZ"
ninja -k 0 -j "$JOBS"
echo "ninja exit $?"
date -u +"end %FT%TZ"

# The app's link step runs install.js, which copies the page files and the sound font.
# Run it again here: the overlay fixes its path to the sound font, and a link that is
# already up to date doesn't run it.
node /work/ms/src/web/appjs/install.js /work/ms/build.artifacts
ls -la /work/ms/build.artifacts/MuseAudio* /work/ms/build.artifacts/sound 2>/dev/null
