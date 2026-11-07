#!/usr/bin/env bash
# Runs on the host (Git Bash): rebuilds in Docker, copies the output, then tries starting it.
# Usage: bash tools/engine-probe/rebuild.sh <run name>
# Expects serve.mjs already running on port 8091, serving .cache/phase0/out/web.
set -u
RUN="$1"
ROOT="$(cd "$(dirname "$0")/../.." && pwd -W)"
P="$ROOT/.cache/phase0"
LOG=".cache/phase0/build-$RUN.log"
cd "$ROOT" || exit 1

# FFmpeg and x264 for the MP4 video export (item 2c3): built once into the volume, then skipped.
MSYS_NO_PATHCONV=1 docker run --rm --name parity-build --memory="${MEM_LIMIT:-5g}" --memory-swap="${MEM_SWAP_LIMIT:-7g}" -e JOBS="${JOBS:-4}" \
    -v parity-ms:/work -v "$ROOT/tools/engine-probe:/probe:ro" parity-wasm:1 bash /probe/build-ffmpeg.sh < /dev/null > "$LOG" 2>&1
echo "ffmpeg docker exit $?" >> "$LOG"

# The memory cap makes a shortage kill one compiler inside the container, not processes on the host.
MSYS_NO_PATHCONV=1 docker run --rm --name parity-build --memory="${MEM_LIMIT:-5g}" --memory-swap="${MEM_SWAP_LIMIT:-7g}" -e JOBS="${JOBS:-4}" \
    -e EXTRA_LINK_FLAGS="${EXTRA_LINK_FLAGS---profiling-funcs}" \
    -v parity-ms:/work -v "$ROOT/tools/engine-probe:/probe:ro" \
    parity-wasm:1 bash /probe/build-app-web.sh < /dev/null >> "$LOG" 2>&1
echo "docker exit $?" >> "$LOG"

# The audio engine (MuseAudio.js) is a separate CMake project, as in upstream's CI. It is small:
# about a minute from scratch. It also copies the sound font into build.artifacts/sound.
MSYS_NO_PATHCONV=1 docker run --rm --name parity-build --memory="${MEM_LIMIT:-5g}" --memory-swap="${MEM_SWAP_LIMIT:-7g}" -e JOBS="${JOBS:-4}" \
    -v parity-ms:/work -v "$ROOT/tools/engine-probe:/probe:ro" \
    parity-wasm:1 bash /probe/build-audio.sh < /dev/null >> "$LOG" 2>&1
echo "audio docker exit $?" >> "$LOG"

MSYS_NO_PATHCONV=1 docker run --rm -v parity-ms:/work -v "$P/out:/out" parity-wasm:1 \
    bash -c 'rm -rf /out/web && mkdir -p /out/web && cp -r /work/ms/build.artifacts/. /out/web/' < /dev/null >> "$LOG" 2>&1

# What a published copy must carry (item 3): THIRD-PARTY-NOTICES.txt, with every license text, and the
# source code offer in source/ (SOURCE_FULL=0 leaves out the 120 MB complete archive, about 3 minutes).
# The Qt license texts come from the LICENSES folders of the Qt sources, fetched once.
for repo in qtbase qtdeclarative qtsvg qtshadertools qt5compat; do
    d=".cache/qt-licenses/$repo"
    [ -d "$d/LICENSES" ] && continue
    git clone -q --filter=blob:none --no-checkout --depth 1 --branch v6.10.2 "https://github.com/qt/$repo.git" "$d" >> "$LOG" 2>&1
    git -C "$d" sparse-checkout set --no-cone /LICENSES/ >> "$LOG" 2>&1
    git -C "$d" checkout -q v6.10.2 >> "$LOG" 2>&1
done
MSYS_NO_PATHCONV=1 docker run --rm -v parity-ms:/work:ro -v "$ROOT/tools/engine-probe:/probe:ro" -v "$ROOT/.cache/qt-licenses:/qtlic:ro" -v "$P/out:/out" \
    parity-wasm:1 /emsdk/node/20.18.0_64bit/bin/node /probe/make-notices.mjs /out/web/THIRD-PARTY-NOTICES.txt < /dev/null >> "$LOG" 2>&1
echo "notices exit $?" >> "$LOG"
MSYS_NO_PATHCONV=1 docker run --rm -e FULL="${SOURCE_FULL:-1}" -e OUT=/out/web/source -v parity-ms:/work:ro -v "$ROOT/tools/engine-probe:/probe:ro" -v "$P/out:/out" \
    parity-wasm:1 bash /probe/make-source.sh < /dev/null >> "$LOG" 2>&1
echo "source exit $?" >> "$LOG"
# The site's own copy of the Qt sources (item 3e): source/qt-6.10.2, about 100 MB, fetched once.
bash tools/engine-probe/fetch-qt-source.sh "$P/out/web/source/qt-6.10.2" < /dev/null >> "$LOG" 2>&1
echo "qt source exit $?" >> "$LOG"

# The served .wasm goes without function names; the copy with names stays in .cache/phase0/out.
# Then the compressed copies that serve.mjs sends (PRECOMPRESS=0 skips this; Brotli takes minutes).
bash tools/engine-probe/strip-names.sh >> "$LOG" 2>&1
[ "${PRECOMPRESS:-1}" = 0 ] || node tools/engine-probe/precompress.mjs < /dev/null >> "$LOG" 2>&1

node tools/engine-probe/diag-start.mjs ".cache/phase0/$RUN" http://localhost:8091/viewer.html "${WAIT_SECONDS:-30}" < /dev/null >> "$LOG" 2>&1
echo "probe exit $?" >> "$LOG"
