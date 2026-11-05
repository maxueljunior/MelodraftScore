#!/usr/bin/env bash
# Runs on the host (Git Bash). Removes the function names (the "name" custom section) from the
# built .wasm, which cuts about 18 MB from the download. The code itself is untouched.
# The copy with names is kept as MuseScoreStudio.names.wasm, one level up from the served folder,
# for reading crash stacks. Running it twice is harmless.
# Usage: bash tools/engine-probe/strip-names.sh [dir]   (default .cache/phase0/out/web)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd -W)"
DIR="${1:-.cache/phase0/out/web}"
cd "$ROOT" || exit 1
[ -f "$DIR/MuseScoreStudio.wasm" ] || { echo "No $DIR/MuseScoreStudio.wasm"; exit 1; }
DIR_W="$(cd "$DIR" && pwd -W)"
KEEP="$(cd "$DIR/.." && pwd -W)"

MSYS_NO_PATHCONV=1 docker run --rm -v "$DIR_W:/web" -v "$KEEP:/keep" parity-wasm:1 bash -c '
    set -e
    OBJDUMP=/emsdk/upstream/bin/llvm-objdump
    OBJCOPY=/emsdk/upstream/bin/llvm-objcopy
    if ! "$OBJDUMP" -h /web/MuseScoreStudio.wasm | grep -qw name; then
        echo "already without names"; exit 0
    fi
    cp /web/MuseScoreStudio.wasm /keep/MuseScoreStudio.names.wasm
    "$OBJCOPY" --remove-section=name /web/MuseScoreStudio.wasm /web/MuseScoreStudio.stripped.wasm
    mv /web/MuseScoreStudio.stripped.wasm /web/MuseScoreStudio.wasm
    ls -l /keep/MuseScoreStudio.names.wasm /web/MuseScoreStudio.wasm
    "$OBJDUMP" -h /web/MuseScoreStudio.wasm | tail -n +4
' < /dev/null
