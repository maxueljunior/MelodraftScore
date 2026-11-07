#!/usr/bin/env bash
# Runs inside the parity-wasm image, with the "parity-ms" volume mounted at /work (item 2c3).
# Builds the FFmpeg libraries that File > Export > MP4 video uses, for WebAssembly, as static libraries
# in /work/ffmpeg-wasm/prefix, which the app links (overlay/src/framework/media/CMakeLists.txt).
#
# The desktop app doesn't bring FFmpeg: it loads the user's FFmpeg DLLs (Preferences > Video, or the
# folder the FFmpeg installers register) and calls avcodec_find_encoder(AV_CODEC_ID_H264), which in the
# builds the handbook points to is libx264. A page can't load DLLs, so the site brings the same libraries:
# FFmpeg 8.1.3 (avformat 62, the "v8" code of src/framework/media) and x264 (core 165, as in the
# BtbN build the real app was checked with), cut down to what the video writer uses:
#   - libx264, the H.264 encoder, and the mp4 muxer (VideoEncoder::open, encodeImage);
#   - the mov demuxer, the h264 decoder and parser (encodeVideo: video_made_with.mp4, the last 3 seconds);
#   - the aac demuxer, parser and decoder, and the aac_adtstoasc filter (addAudio: the AAC the audio
#     writer makes, put into the MP4 as it comes);
#   - the file protocol (avio_open on the app's file system), swscale (RGB to YUV) and swresample
#     (loaded by the desktop too).
# No threads (the web build has none) and no assembly (there is none for WebAssembly).
# Usage: bash /probe/build-ffmpeg.sh   (JOBS=4 by default; about ten minutes from scratch)
set -eu
JOBS="${JOBS:-4}"
FFMPEG_TAG="${FFMPEG_TAG:-n8.1.3}"
X264_REF="${X264_REF:-b35605ace3ddf7c1a5d67a2eb553f034aef41d55}" # the "stable" branch: core 165
ROOT=/work/ffmpeg-wasm
PREFIX="$ROOT/prefix"
mkdir -p "$ROOT/src" "$PREFIX"
if [ -f "$PREFIX/lib/libavformat.a" ] && [ -f "$PREFIX/lib/libx264.a" ] && [ "${FORCE:-0}" != 1 ]; then
    echo "FFmpeg and x264 already built in $PREFIX (FORCE=1 builds them again)"
    exit 0
fi
date -u +"start %FT%TZ"

if [ ! -d "$ROOT/src/x264/.git" ]; then
    git clone -q https://code.videolan.org/videolan/x264.git "$ROOT/src/x264"
fi
git -C "$ROOT/src/x264" checkout -q "$X264_REF"

if [ ! -d "$ROOT/src/ffmpeg/.git" ]; then
    git clone -q --depth 1 --branch "$FFMPEG_TAG" https://github.com/FFmpeg/FFmpeg.git "$ROOT/src/ffmpeg"
fi

CFLAGS_COMMON="-O3"

# x264
if [ ! -f "$PREFIX/lib/libx264.a" ]; then
    cd "$ROOT/src/x264"
    git clean -qfdx
    emconfigure ./configure --prefix="$PREFIX" --host=i686-gnu --enable-static --disable-cli --disable-asm \
        --disable-thread --disable-opencl --disable-interlaced --bit-depth=8 --chroma-format=420 \
        --extra-cflags="$CFLAGS_COMMON"
    emmake make -j "$JOBS"
    emmake make install-lib-static
fi
date -u +"x264 done %FT%TZ"

# FFmpeg (its configure finds x264 with pkg-config, which the image lacks)
command -v pkg-config > /dev/null || { apt-get update -qq && apt-get install -y -qq --no-install-recommends pkg-config > /dev/null; }
cd "$ROOT/src/ffmpeg"
git clean -qfdx
export PKG_CONFIG_PATH="$PREFIX/lib/pkgconfig" EM_PKG_CONFIG_PATH="$PREFIX/lib/pkgconfig" # emconfigure passes on only EM_PKG_CONFIG_PATH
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
    --extra-cflags="$CFLAGS_COMMON -I$PREFIX/include" --extra-ldflags="-L$PREFIX/lib"
emmake make -j "$JOBS"
emmake make install
date -u +"ffmpeg done %FT%TZ"
ls -la "$PREFIX/lib"
