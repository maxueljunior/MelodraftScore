#!/usr/bin/env bash
# The FFmpeg and x264 libraries of File > Export > MP4 video (item L6g of docs/LEVE.md), for WebAssembly, as static
# libraries in <dir>/prefix, which tools/leve/video/levevideo.cpp links. tools/leve/setup.sh runs it (step 9).
# The same versions, options and cut as the web prototype's build (tools/engine-probe/build-ffmpeg.sh, item 2c3):
# FFmpeg 8.1.3 (avformat 62, the "v8" code of MuseScore's src/framework/media) and x264 (core 165), with only what
# the video writer uses: the libx264 encoder and the mp4 muxer; the mov demuxer, the h264 decoder and parser (the
# "Made with MuseScore" clip); the aac demuxer, parser and decoder and the aac_adtstoasc filter (the AAC the audio
# engine writes, put into the MP4 as it comes); the file protocol, swscale and swresample. No threads, no assembly.
# Item L6j: both with WebAssembly SIMD (-msimd128), and x264's C loops vectorized by the compiler (its configure
# turns that off with -fno-tree-vectorize, a guard against old GCCs): encoding is 1.4 times as fast, and the video
# comes out the same, byte for byte.
# Item L6j2: the routines that took most of the time written by hand with WebAssembly SIMD (wasm_simd128.h), in the
# patches of tools/leve/video/patches/ (x264's SAD, SATD and half-pixel filter; swscale's scalers of the RGBA to
# YUV conversion): integer math giving the same results as the C, so the video is still the same, byte for byte.
# Item L6j3: more of them the same way (x264's variance, 4x4 transform, quantization, average of two predictions,
# weighted prediction and block copy; swscale's RGBA to Y and to half-width U and V).
# Item L6j4: x264's chroma (de)interleaving, lookahead half-size planes and deblocking strength, and swscale's scaler of
# the same width in 16-bit lanes.
# The libraries are built again when this script or a patch changes (<dir>/prefix/.key).
# Usage: bash tools/leve/video/build-ffmpeg.sh <dir>   (with Emscripten in the PATH; about ten minutes)
set -eu
ROOT="$1"
JOBS="${JOBS:-4}"
FFMPEG_TAG=n8.1.3
X264_REF=b35605ace3ddf7c1a5d67a2eb553f034aef41d55 # the "stable" branch: core 165
PREFIX="$ROOT/prefix"
SIMD=-msimd128
PATCHES="$(cd "$(dirname "$0")" && pwd)/patches"
KEY="$(cat "$0" "$PATCHES"/*.patch | tr -d '\r' | sha256sum | cut -d' ' -f1)"
mkdir -p "$ROOT/src" "$PREFIX"
if [ -f "$PREFIX/lib/libavformat.a" ] && [ -f "$PREFIX/lib/libx264.a" ] && [ "$(cat "$PREFIX/.key" 2>/dev/null)" = "$KEY" ]; then
    exit 0
fi
rm -f "$PREFIX/.key" "$PREFIX"/lib/*.a

[ -d "$ROOT/src/x264/.git" ] || git clone -q https://code.videolan.org/videolan/x264.git "$ROOT/src/x264"
git -C "$ROOT/src/x264" checkout -q -f "$X264_REF"
[ -d "$ROOT/src/ffmpeg/.git" ] || git clone -q --depth 1 --branch "$FFMPEG_TAG" https://github.com/FFmpeg/FFmpeg.git "$ROOT/src/ffmpeg"

if [ ! -f "$PREFIX/lib/libx264.a" ]; then
    cd "$ROOT/src/x264"
    git clean -qfdx
    emconfigure ./configure --prefix="$PREFIX" --host=i686-gnu --enable-static --disable-cli --disable-asm \
        --disable-thread --disable-opencl --disable-interlaced --bit-depth=8 --chroma-format=420 --extra-cflags="-O3 $SIMD"
    sed -i 's/ -fno-tree-vectorize//' config.mak
    # After configure: its version.sh marks a changed source with an "M" in the version, which x264 writes into the
    # video (the SEI), and the video would no longer be the same.
    tr -d '\r' < "$PATCHES/x264-wasm-simd.patch" | git apply -
    emmake make -j "$JOBS"
    emmake make install-lib-static
fi

# FFmpeg's configure finds x264 with pkg-config.
command -v pkg-config > /dev/null || { apt-get update -qq && apt-get install -y -qq --no-install-recommends pkg-config > /dev/null; }
cd "$ROOT/src/ffmpeg"
git checkout -q -f
git clean -qfdx
tr -d '\r' < "$PATCHES/ffmpeg-wasm-simd.patch" | git apply -
export PKG_CONFIG_PATH="$PREFIX/lib/pkgconfig" EM_PKG_CONFIG_PATH="$PREFIX/lib/pkgconfig"
emconfigure ./configure --prefix="$PREFIX" --target-os=none --arch=x86_32 --enable-cross-compile \
    --cc=emcc --cxx=em++ --ar=emar --ranlib=emranlib --nm=emnm --objcc=emcc --dep-cc=emcc \
    --pkg-config=pkg-config --pkg-config-flags=--static \
    --disable-asm --disable-x86asm --disable-inline-asm --disable-stripping --disable-programs --disable-doc \
    --disable-debug --disable-runtime-cpudetect --disable-autodetect --disable-network \
    --disable-pthreads --disable-w32threads --disable-os2threads \
    --disable-avdevice --disable-avfilter \
    --enable-gpl --enable-libx264 \
    --disable-everything \
    --enable-encoder=libx264 \
    --enable-decoder=h264,aac \
    --enable-parser=h264,aac \
    --enable-demuxer=mov,aac \
    --enable-muxer=mp4,mov \
    --enable-bsf=aac_adtstoasc \
    --enable-protocol=file \
    --enable-swscale --enable-swresample \
    --extra-cflags="-O3 $SIMD -I$PREFIX/include" --extra-ldflags="-L$PREFIX/lib"
emmake make -j "$JOBS"
emmake make install
echo "$KEY" > "$PREFIX/.key"
