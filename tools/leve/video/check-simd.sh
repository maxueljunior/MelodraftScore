#!/usr/bin/env bash
# Checks the WebAssembly SIMD routines of the video encoder (item L6j2) against the C they replace: check-simd.c on
# random inputs and the extremes. With Emscripten and Node in the PATH, after build-ffmpeg.sh (the patched sources).
# Usage: bash tools/leve/video/check-simd.sh <dir>   (the build-ffmpeg.sh folder, as .cache/leve/ffmpeg-simd)
set -eu
SRC="$1/src"
OUT="$(mktemp -d)"
sed -n '/wasm-simd-pixel begin/,/wasm-simd-pixel end/p' "$SRC/x264/common/pixel.c" > "$OUT/pixel.inc"
sed -n '/wasm-simd-mc begin/,/wasm-simd-mc end/p' "$SRC/x264/common/mc.c" > "$OUT/mc.inc"
sed -n '/wasm-simd-swscale begin/,/wasm-simd-swscale end/p' "$SRC/ffmpeg/libswscale/swscale.c" > "$OUT/swscale.inc"
sed -n '/wasm-simd-output begin/,/wasm-simd-output end/p' "$SRC/ffmpeg/libswscale/output.c" > "$OUT/output.inc"
for f in "$OUT"/*.inc; do [ -s "$f" ] || { echo "no SIMD code in $f: are the patches applied?"; exit 1; }; done
emcc -O3 -msimd128 -Wall -sALLOW_MEMORY_GROWTH=1 -I"$OUT" "$(dirname "$0")/check-simd.c" -o "$OUT/check-simd.cjs"
node "$OUT/check-simd.cjs"
rm -rf "$OUT"
