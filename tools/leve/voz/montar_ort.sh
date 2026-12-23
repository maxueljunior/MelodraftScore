#!/usr/bin/env bash
# Item L26e: builds the runtime that the voice's recognizer runs on (onnxruntime-web, MIT) with Relaxed SIMD, which its npm package does not
# bring: the same sums of whole numbers, several at once on newer processors. The version is the one of package.json, whose
# JavaScript goes with it. Safe to run again. The result: .cache/leve/voice/ort/, not in Git, which the
# recognizer (leve/src/voice/whisper.worker.ts) uses where the browser takes it.
#   bash tools/leve/voz/montar_ort.sh
# Needs: git, cmake, ninja, python3, and about 6 GB of disk.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
VERSION="$(node -p "require('$ROOT/node_modules/onnxruntime-web/package.json').version")"
W="$ROOT/.cache/leve/ort"
SRC="$W/src"
mkdir -p "$W"
# (its own scripts are not modules, as this repository's are)
echo '{ "type": "commonjs" }' > "$W/package.json"

[ -d "$SRC" ] || git clone --depth 1 --branch "v$VERSION" https://github.com/microsoft/onnxruntime.git "$SRC"
[ "$(cat "$SRC/VERSION_NUMBER")" = "$VERSION" ] || { echo "$SRC is not $VERSION: remove it and run again"; exit 1; }
git -C "$SRC" submodule update --init --depth 1 cmake/external/emsdk cmake/external/onnx

# As its own web.yml builds the package's, and --enable_wasm_relaxed_simd
python3 "$SRC/tools/ci_build/build.py" --build_dir "$W/build" --config Release --parallel "${JOBS:-4}" --cmake_generator Ninja \
  --skip_submodule_sync --skip_tests --compile_no_warning_as_error \
  --build_wasm --enable_wasm_simd --enable_wasm_relaxed_simd --enable_wasm_threads \
  --disable_rtti --target onnxruntime_webassembly $([ "$(id -u)" != 0 ] || echo --allow_running_as_root)

OUT="$ROOT/.cache/leve/voice/ort"
mkdir -p "$OUT"
cp "$W/build/Release/ort-wasm-relaxedsimd-threaded.mjs" "$W/build/Release/ort-wasm-relaxedsimd-threaded.wasm" "$OUT/"
printf '{"version":"%s"}' "$(cat "$OUT"/ort-wasm-*.mjs "$OUT"/ort-wasm-*.wasm | sha256sum | cut -c1-12)" > "$OUT/index.json"
ls -l "$OUT"
