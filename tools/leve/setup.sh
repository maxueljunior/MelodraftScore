#!/usr/bin/env bash
# Prepares everything the light version's engine needs, in .cache/leve (not in Git), and builds it.
# Safe to run again: each step is skipped when its result is already there.
#   bash tools/leve/setup.sh          # tools, sources, data folder and the engine build
#   bash tools/leve/setup.sh nobuild  # everything except the build
#   bash tools/leve/setup.sh source   # only MuseScore's source with the patches, what tools/leve/menus.mjs and
#                                     # tools/leve/plugins.mjs read (also in Git Bash on Windows, without the compiler)
# Needs: git, cmake, ninja, python3, node, xz, and apt (for zlib's source). About 2 GB of disk.
# First run: about 5 minutes of downloads, then about 30 minutes of build with 4 jobs (the engine, then the
# audio engine).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
L="$ROOT/.cache/leve"
JOBS="${JOBS:-4}"
mkdir -p "$L/deps"

MODE="${1:-}"

# 1. Emscripten 4.0.7, the version upstream builds its web target with.
if [ "$MODE" != "source" ] && [ ! -x "$L/emsdk/upstream/emscripten/emcc" ]; then
  [ -d "$L/emsdk" ] || git clone --depth 1 https://github.com/emscripten-core/emsdk.git "$L/emsdk"
  "$L/emsdk/emsdk" install 4.0.7
  "$L/emsdk/emsdk" activate 4.0.7
fi
# Emscripten downloads zlib from an address that some networks block. With this line it accepts a local copy.
ZLIB_PORT="$L/emsdk/upstream/emscripten/tools/ports/zlib.py"
[ "$MODE" = "source" ] || grep -q '^SUBDIR' "$ZLIB_PORT" || sed -i "s/^VERSION = '1.3.1'$/VERSION = '1.3.1'\nSUBDIR = 'zlib-' + VERSION/" "$ZLIB_PORT"

# 2. zlib's source, from the Ubuntu archive.
if [ "$MODE" != "source" ] && [ ! -f "$L/deps/zlib-src/zlib-1.3.dfsg/zlib.h" ]; then
  mkdir -p "$L/deps/zlib-src" "$L/deps/apt/lists/partial"
  printf 'Types: deb-src\nURIs: http://archive.ubuntu.com/ubuntu/\nSuites: noble noble-updates\nComponents: main\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\n' > "$L/deps/apt/src.sources"
  APT="-o Dir::Etc::sourcelist=$L/deps/apt/src.sources -o Dir::Etc::sourceparts=/dev/null -o Dir::State::lists=$L/deps/apt/lists"
  (cd "$L/deps/zlib-src" && apt-get $APT update && apt-get $APT source --download-only zlib && tar xf zlib_1.3.dfsg.orig.tar.xz)
fi
export EMCC_LOCAL_PORTS="zlib=$L/deps/zlib-src/zlib-1.3.dfsg"

# 3. MuseScore Studio 4.7.6, with the light version's patches. Fetched into the folder rather than cloned, so that a
# folder that already has some of its files without Git (copied out of the Docker build) is completed, not refused.
if [ ! -d "$L/ms/.git" ]; then
  git init -q "$L/ms"
  # (LF line ends also on Windows, where text=auto would give CRLF: tools/leve/menus.mjs reads the texts as they are)
  git -C "$L/ms" config core.autocrlf false
  git -C "$L/ms" config core.eol lf
  git -C "$L/ms" fetch --depth 1 https://github.com/musescore/MuseScore.git tag v4.7.6
  git -C "$L/ms" checkout -q -f v4.7.6
fi
# When the patches change, the source goes back to v4.7.6 and all of them are applied again. Read without carriage
# returns, which a Windows checkout puts in some of them (MuseScore's source has LF line ends).
PATCHES="$(cat "$ROOT"/tools/leve/engine/patches/*.patch | tr -d '\r' | sha256sum | cut -d' ' -f1)"
if [ "$(cat "$L/ms/.git/leve-patches" 2>/dev/null)" != "$PATCHES" ]; then
  git -C "$L/ms" checkout -- .
  for patch in "$ROOT"/tools/leve/engine/patches/*.patch; do
    tr -d '\r' < "$patch" | git -C "$L/ms" apply -
    echo "applied $(basename "$patch")"
  done
  echo "$PATCHES" > "$L/ms/.git/leve-patches"
fi
[ "$MODE" = "source" ] && exit 0

# 4. HarfBuzz's source, from MuseScore's own dependency repository (only that folder is downloaded).
if [ ! -f "$L/deps/harfbuzz/harfbuzz/CMakeLists.txt" ]; then
  [ -d "$L/deps/muse_deps" ] || GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --branch legacy --filter=blob:none --sparse \
    https://github.com/musescore/muse_deps "$L/deps/muse_deps"
  git -C "$L/deps/muse_deps" sparse-checkout set harfbuzz/12.3.0
  mkdir -p "$L/deps/harfbuzz"
  (cd "$L/deps/harfbuzz" && cmake -E tar xf "$L/deps/muse_deps/harfbuzz/12.3.0/harfbuzz_src.7z")
fi

# 4b. The MNX export's and import's libraries (items L6d, L4c), the versions MuseScore's
# src/importexport/mnx/CMakeLists.txt fetches: mnxdom at its commit, the nlohmann JSON release mnxdom fetches, checked
# by its hash, and the schema validator.
if [ ! -f "$L/deps/mnxdom/src/mnxdom.h" ]; then
  rm -rf "$L/deps/mnxdom"
  git clone https://github.com/rpatters1/mnxdom.git "$L/deps/mnxdom"
  git -C "$L/deps/mnxdom" checkout 488aa8757ec602c20ff8cf599a2c6857339d8e93
fi
if [ ! -f "$L/deps/json/include/nlohmann/json.hpp" ]; then
  curl -fsSLo "$L/deps/json.tar.xz" https://github.com/nlohmann/json/releases/download/v3.12.0/json.tar.xz
  echo "42f6e95cad6ec532fd372391373363b62a14af6d771056dbfc86160e6dfff7aa  $L/deps/json.tar.xz" | sha256sum -c
  (cd "$L/deps" && tar xf json.tar.xz)
fi
# The MNX import's schema validator (item L4c): the JSON schema validator mnxdom's CMakeLists.txt fetches, at its commit.
if [ ! -f "$L/deps/json-schema-validator/src/json-validator.cpp" ]; then
  rm -rf "$L/deps/json-schema-validator"
  git clone https://github.com/pboettch/json-schema-validator "$L/deps/json-schema-validator"
  git -C "$L/deps/json-schema-validator" checkout 40af3ec39670e768fc3f01f935140af311d71024
fi

# 4c. Free fonts for Windows fonts the desktop app finds in Windows and can't bring (items L2j and L2k), each folder
# with its licence: Liberation Sans, Serif and Mono (SIL OFL) for Arial, Times New Roman and Courier New, and Carlito
# (SIL OFL) and Caladea (SIL OFL) for Calibri and Cambria, from the Ubuntu archive (noble's packages, checked by the
# hash in its package lists); Selawik (SIL OFL), Microsoft's free font for Segoe UI, from Microsoft's repository
# (its only release, and the licence at its last commit, checked by their hashes).
deb_fonts() { # <path in the archive> <sha256> <folder in the package> <fonts> <folder in deps> [<copyright suffix>]
  local deb="$L/deps/$(basename "$1")" tmp="$L/deps/deb-tmp" to="$L/deps/$5"
  curl -fsSLo "$deb" "http://archive.ubuntu.com/ubuntu/pool/$1"
  echo "$2  $deb" | sha256sum -c
  rm -rf "$tmp" && dpkg-deb -x "$deb" "$tmp" && mkdir -p "$to"
  (cd "$tmp/usr/share/fonts/truetype/$3" && cp $4 "$to/")
  cp "$tmp/usr/share/doc/$(basename "$1" | cut -d_ -f1)/copyright" "$to/copyright${6:+-$6}"
  rm -rf "$tmp"
}
if [ ! -f "$L/deps/liberation/LiberationMono-BoldItalic.ttf" ]; then
  deb_fonts main/f/fonts-liberation/fonts-liberation_2.1.5-3_all.deb \
    065c2ab1abc9108b17d401016dc594b79750904390f095845c93bb06e1153acc liberation 'LiberationSans-* LiberationSerif-* LiberationMono-*' liberation
fi
# Liberation Sans Narrow, for Arial Narrow (item L2l, the user's decision of 2026-11-20): only in the 1.07 fonts
# (jammy's fonts-liberation, checked by the hash in its package list), under the GPL-2 with a font exception, in a
# folder of its own with that licence and the GPL-2's text (FreeType's copy, in MuseScore's source).
if [ ! -f "$L/deps/liberation-narrow/GPL-2.txt" ]; then
  deb_fonts main/f/fonts-liberation/fonts-liberation_1.07.4-11_all.deb \
    d359cba9c3ac8a40fb57773881e20827845e9fab1b2d6fd25cde4b7bade7d57f liberation 'LiberationSansNarrow-*' liberation-narrow
  cp "$L/ms/src/framework/draw/thirdparty/freetype/freetype-2.14.1/docs/GPLv2.TXT" "$L/deps/liberation-narrow/GPL-2.txt"
fi
if [ ! -f "$L/deps/crosextra/Caladea-BoldItalic.ttf" ]; then
  deb_fonts universe/f/fonts-crosextra-carlito/fonts-crosextra-carlito_20230309-2_all.deb \
    c238087a909a4f1d1c5c1a5e1ed42ab9cb522f09ea2715e8deab6ee2751b9a01 crosextra 'Carlito-*.ttf' crosextra carlito
  deb_fonts universe/f/fonts-crosextra-caladea/fonts-crosextra-caladea_20200211-2_all.deb \
    1a85651d71331a0e07dafa5d54e9aa54b445c29ae0dacb8c7cd224b1b7baaf82 crosextra 'Caladea-*.ttf' crosextra caladea
fi
if [ ! -f "$L/deps/selawik/selawkl.ttf" ]; then
  curl -fsSLo "$L/deps/Selawik_Release.zip" https://github.com/microsoft/Selawik/releases/download/1.01/Selawik_Release.zip
  echo "3f62c51e05e3b5a1e6241cf92a371f0be2ea1183aa87b30718bbd40832a8d423  $L/deps/Selawik_Release.zip" | sha256sum -c
  mkdir -p "$L/deps/selawik"
  unzip -o -j "$L/deps/Selawik_Release.zip" selawk.ttf selawkb.ttf selawkl.ttf -d "$L/deps/selawik"
  curl -fsSLo "$L/deps/selawik/LICENSE.txt" \
    https://raw.githubusercontent.com/microsoft/Selawik/89362e84731d1f5777fa078fd4d5ebbd339e4378/LICENSE.txt
  echo "77b7c2506d4efb22e09c8ccf10159f4956eab3ef7c007fef95de136bcf45300c  $L/deps/selawik/LICENSE.txt" | sha256sum -c
fi

# 4d. The fonts the web prototype falls back to for a character a text's font has not got (item L2d), besides MuseScore's
# own: DejaVu Sans and DejaVu Sans Mono, which Qt for WebAssembly brings (qtbase's src/3rdparty/wasm, under the
# Bitstream Vera licence with DejaVu's changes in the public domain), from Qt's repository at v6.10.2 with their licence,
# checked by their hashes; and the interface's icon font and the video title's font, which the prototype registers too,
# from MuseScore's source. tools/leve/fallback-fonts.mjs lists them all.
if [ ! -f "$L/deps/dejavu/DEJAVU-LICENSE" ]; then
  mkdir -p "$L/deps/dejavu"
  for file in DejaVuSans.ttf:7da195a74c55bef988d0d48f9508bd5d849425c1770dba5d7bfc6ce9ed848954 \
              DejaVuSansMono.ttf:d8da0c65590df179c68d04aa9b5e457a9c53e3de0a9d850840f4cb8e38354afe \
              DEJAVU-LICENSE:7a083b136e64d064794c3419751e5c7dd10d2f64c108fe5ba161eae5e5958a93; do
    curl -fsSLo "$L/deps/dejavu/${file%%:*}" "https://raw.githubusercontent.com/qt/qtbase/v6.10.2/src/3rdparty/wasm/${file%%:*}"
    echo "${file##*:}  $L/deps/dejavu/${file%%:*}" | sha256sum -c
  done
fi
if [ ! -f "$L/deps/musesans/MuseSans-Medium.ttf" ]; then
  mkdir -p "$L/deps/musescoreicon" "$L/deps/musesans"
  cp "$L/ms/src/framework/ui/data/MusescoreIcon.ttf" "$L/deps/musescoreicon/"
  cp "$L/ms/src/importexport/videoexport/internal/resources/MuseSans-Medium.ttf" "$L/deps/musesans/"
fi

# 5. The engine's data folder: fonts, styles, instruments, the codec tables of the Overture import (items L4b4, L4m),
# the Braille panel's liblouis tables (item L3f), Segoe UI's kerning for Selawik (item L2k2) and the fonts cut for its
# parts (item L2k18).
{ [ -f "$L/res/fonts/liberation/LiberationMono-BoldItalic.ttf" ] && [ -f "$L/res/fonts/crosextra/Caladea-BoldItalic.ttf" ] && [ -f "$L/res/fonts/selawik/selawkl.ttf" ] && [ -f "$L/res/fonts/liberation-narrow/GPL-2.txt" ] && [ -f "$L/res/fonts/dejavu/DEJAVU-LICENSE" ] && [ -f "$L/res/fonts/musesans/MuseSans-Medium.ttf" ] && [ -d "$L/res/mpe" ] && [ -f "$L/res/braille/en-ueb-g1.ctb" ] && cmp -s "$ROOT/tools/leve/engine/codecs/big5.bin" "$L/res/codecs/big5.bin" && cmp -s "$ROOT/tools/leve/engine/codecs/simple.bin" "$L/res/codecs/simple.bin" && cmp -s "$ROOT/tools/leve/engine/fonts/segoe-kerning.txt" "$L/res/fonts/selawik/segoe-kerning.txt" && diff -rq "$ROOT/tools/leve/engine/fonts/segoe-parts" "$L/res/fonts/segoe-parts" > /dev/null; } || node "$ROOT/tools/leve/make-res.mjs" "$L/ms" "$L/res" "$L/deps/liberation" "$L/deps/crosextra" "$L/deps/selawik" "$L/deps/liberation-narrow" "$L/deps/dejavu" "$L/deps/musescoreicon" "$L/deps/musesans"
# 5b. What the prototype's fonts have (item L2d): fonts/fallback.txt, which the engine reads for a character a text's
# font has not got. A second.
node "$ROOT/tools/leve/fallback-fonts.mjs" "$L/res"
# 5c. The score templates of File > New's "Create from template" (item L10a2): res/templates.json. A second.
node "$ROOT/tools/leve/templates.mjs" "$L/ms/share/templates" "$L/res"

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

# 6b. The engine in parts (item L4d): the importers, the exporters and playback each go to a file of their own,
# downloaded only when needed (tools/leve/split-engine.mjs, into .cache/leve/engine/split, what the page and the
# tools use). About two minutes; done again only when the build changed.
node "$ROOT/tools/leve/split-engine.mjs"

# 6c. The fallback music font's symbol codes (item L2m): the engine writes them from Bravura into res/, so a <sym> in a
# text no longer downloads the font, and checks them against it, every symbol and every code. And the symbols each other
# music font has not got (item L2o), for leve_wanted_files to guess that a score's layout opens Bravura. A few seconds.
node "$ROOT/tools/leve/sym-codes.mjs"

# 6d. The text fonts cut to the Latin, Greek and Cyrillic scripts (item L2f): GNU FreeFont's, such as FreeSerif.ttf
# (1.42 MB with Brotli) as fonts/cut/FreeSerif.ttf (0.25 MB), which the engine reads until a text has a character it
# does not cover; then the engine checks that each measures as the whole font for every character it covers. Half a
# minute.
node "$ROOT/tools/leve/text-subsets.mjs"

# 7. The audio engine (item L5): MuseAudio.js, as the web prototype builds it (tools/engine-probe/build-audio.sh).
# It is MuseScore's own audio engine (src/web/audioengine: sequencer, mixer, FluidSynth, the export encoders),
# a CMake project apart, without Qt. Built from a second copy of the v4.7.6 source with the prototype's overlay
# over it, so the engine's source keeps only the light version's patches. About 5 minutes the first time.
if [ ! -e "$L/ms-audio/.git" ]; then
  git -C "$L/ms" worktree add --detach "$L/ms-audio" HEAD
fi
# The light version's own patches to the audio engine (tools/leve/engine/patches/audio, none of them on a file of
# the overlay). When they change, the copy goes back to v4.7.6, the overlay below is copied again over it, and then
# the patches are applied again.
AUDIO_PATCHES="$(cat "$ROOT"/tools/leve/engine/patches/audio/*.patch | sha256sum | cut -d' ' -f1)"
AUDIO_PATCHED="$(cat "$L/ms-audio/.leve-audio-patches" 2>/dev/null || true)"
[ "$AUDIO_PATCHED" = "$AUDIO_PATCHES" ] || git -C "$L/ms-audio" checkout -- .
(cd "$ROOT/tools/engine-probe/overlay" && find . -type f) | while read -r f; do
  if ! cmp -s "$ROOT/tools/engine-probe/overlay/$f" "$L/ms-audio/$f"; then
    mkdir -p "$(dirname "$L/ms-audio/$f")"
    cp "$ROOT/tools/engine-probe/overlay/$f" "$L/ms-audio/$f"
  fi
done
if [ "$AUDIO_PATCHED" != "$AUDIO_PATCHES" ]; then
  for patch in "$ROOT"/tools/leve/engine/patches/audio/*.patch; do
    git -C "$L/ms-audio" apply "$patch"
    echo "applied audio/$(basename "$patch")"
  done
  echo "$AUDIO_PATCHES" > "$L/ms-audio/.leve-audio-patches"
fi
mkdir -p "$L/audio"
cd "$L/audio"
[ -f build.ninja ] || emcmake cmake "$L/ms-audio/src/web/audioengine" -GNinja -DCMAKE_BUILD_TYPE=Release "${LAUNCH[@]}"
ninja -j "$JOBS"
ls -la "$L/ms-audio/build.artifacts/MuseAudio.js"

# 8. HarfBuzz on its own (item L6b): tools/leve/hb/levehb.cc, the same HarfBuzz source as the engine's, with its
# subsetter. File > Export downloads it only to write a PDF or an SVG (text shaped as the page draws it, glyph
# outlines, and the fonts a PDF embeds, cut to the glyphs it uses). About a minute; built again when the source
# or this line changes.
HB_SRC="$L/deps/harfbuzz/harfbuzz/harfbuzz/src"
HB_OPTS="-DHB_NO_MT -DHB_NO_ATEXIT -DHB_NO_BUFFER_MESSAGE -DHB_NO_BUFFER_SERIALIZE -DHB_NO_BUFFER_VERIFY -DHB_NO_BITMAP \
-DHB_NO_COLOR -DHB_NO_PAINT -DHB_NO_ERRNO -DHB_NO_GETENV -DHB_NO_MMAP -DHB_NO_OPEN -DHB_NO_SETLOCALE -DHB_NO_AAT \
-DHB_NO_LEGACY -DHB_NO_META -DHB_NO_VERTICAL -DHB_NO_SUBSET_LAYOUT -DHB_NO_MATH -DHB_NO_LAYOUT_FEATURE_PARAMS \
-DHB_NO_OT_FONT_GLYPH_NAMES -DHB_OPTIMIZE_SIZE -DHB_OPTIMIZE_SIZE_MORE -DHB_MINIMIZE_MEMORY_USAGE -DHB_NO_BEYOND_64K \
-DHB_NO_UCD_UNASSIGNED -DHB_NO_LAYOUT_RARELY_USED -DHB_NO_LAYOUT_UNUSED -DHB_NO_FACE_COLLECT_UNICODES"
HB_KEY="$( (cat "$ROOT/tools/leve/hb/levehb.cc"; echo "$HB_OPTS") | sha256sum | cut -d' ' -f1)"
mkdir -p "$L/hb"
if [ "$(cat "$L/hb/.key" 2>/dev/null)" != "$HB_KEY" ] || [ ! -f "$L/hb/leve_hb.wasm" ]; then
  # shellcheck disable=SC2086
  em++ -std=c++17 -Oz -flto -fno-exceptions -fno-rtti -fno-threadsafe-statics $HB_OPTS -I"$HB_SRC" \
    "$HB_SRC/harfbuzz-subset.cc" "$ROOT/tools/leve/hb/levehb.cc" -o "$L/hb/leve_hb.mjs" \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=0 \
    -sMALLOC=emmalloc --no-entry \
    -sEXPORTED_FUNCTIONS=_lh_open,_lh_close,_lh_info,_lh_shape,_lh_advances,_lh_outline,_lh_subset,_lh_unicodes,_lh_free,_malloc,_free \
    -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP32,HEAPU32,HEAPF32,UTF8ToString
  echo "$HB_KEY" > "$L/hb/.key"
fi
ls -la "$L/hb/leve_hb.mjs" "$L/hb/leve_hb.wasm"

# 8b. FreeType on its own (item L6l2): tools/leve/ft/leveft.c, with MuseScore's copy of FreeType 2.14.1, the version
# and options of the desktop app's Qt 6.10.2, and only the modules that read a TrueType or a CFF outline. File > Export
# downloads it only to write an SVG (the glyphs' points as the desktop loads them, hinted). Seconds; built again when
# the source or this line changes. Its files go next to HarfBuzz's (served as export/).
FT_SRC="$L/ms/src/framework/draw/thirdparty/freetype/freetype-2.14.1"
FT_FILES="base/ftbase.c base/ftinit.c base/ftsystem.c base/ftdebug.c base/ftsynth.c base/ftbitmap.c base/ftmm.c \
autofit/autofit.c truetype/truetype.c cff/cff.c psaux/psaux.c pshinter/pshinter.c psnames/psnames.c sfnt/sfnt.c"
FT_KEY="$( (cat "$ROOT"/tools/leve/ft/*; echo "$FT_FILES") | sha256sum | cut -d' ' -f1)"
if [ "$(cat "$L/hb/.ft-key" 2>/dev/null)" != "$FT_KEY" ] || [ ! -f "$L/hb/leve_ft.wasm" ]; then
  # shellcheck disable=SC2086
  emcc -std=c11 -Oz -flto -DFT2_BUILD_LIBRARY '-DFT_CONFIG_MODULES_H=<leveftmodule.h>' '-DFT_CONFIG_OPTIONS_H=<leveftoption.h>' \
    -I"$ROOT/tools/leve/ft" -I"$FT_SRC/include" $(for f in $FT_FILES; do echo "$FT_SRC/src/$f"; done) \
    "$ROOT/tools/leve/ft/leveft.c" -o "$L/hb/leve_ft.mjs" \
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=0 \
    -sMALLOC=emmalloc --no-entry -sEXPORTED_FUNCTIONS=_lf_open,_lf_close,_lf_glyph,_malloc,_free \
    -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP32
  echo "$FT_KEY" > "$L/hb/.ft-key"
fi
ls -la "$L/hb/leve_ft.mjs" "$L/hb/leve_ft.wasm"

# 9. The video encoder on its own (item L6g): tools/leve/video/levevideo.cpp, MuseScore's VideoEncoder for FFmpeg 8,
# linked with FFmpeg 8.1.3 and x264 (tools/leve/video/build-ffmpeg.sh, about ten minutes the first time), and the
# video writer's two resources (the title's font and the "Made with Notavia" clip). File > Export downloads them
# only to write an MP4 video. Built again when the source or this line changes. With WebAssembly SIMD since item L6j
# (in its own folder, so that a build from before it is not taken), and its heaviest routines by hand since L6j2
# (more of them in L6j3).
bash "$ROOT/tools/leve/video/build-ffmpeg.sh" "$L/ffmpeg-simd"
FF="$L/ffmpeg-simd/prefix"
VIDEO_OPTS="-O3 -msimd128 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB \
-sMAXIMUM_MEMORY=2GB -sSTACK_SIZE=1MB -sEXPORTED_FUNCTIONS=_lv_open,_lv_frame,_lv_clip,_lv_finish,_lv_add_audio,_lv_close,_malloc,_free \
-sEXPORTED_RUNTIME_METHODS=FS,HEAPU8,ccall"
VIDEO_KEY="$( (cat "$ROOT/tools/leve/video/levevideo.cpp" "$FF/.key"; echo "$VIDEO_OPTS") | sha256sum | cut -d' ' -f1)"
mkdir -p "$L/video"
if [ "$(cat "$L/video/.key" 2>/dev/null)" != "$VIDEO_KEY" ] || [ ! -f "$L/video/leve_video.wasm" ]; then
  # shellcheck disable=SC2086
  em++ -std=c++17 -I"$FF/include" "$ROOT/tools/leve/video/levevideo.cpp" -o "$L/video/leve_video.mjs" $VIDEO_OPTS \
    -L"$FF/lib" -lavformat -lavcodec -lswscale -lswresample -lavutil -lx264
  echo "$VIDEO_KEY" > "$L/video/.key"
fi
# The clip at the end is the project's own, "Made with Notavia" (tools/engine-probe/make-brand-assets.mjs, item L15).
cp "$ROOT/tools/engine-probe/overlay/src/importexport/videoexport/internal/resources/video_made_with.mp4" \
   "$L/ms/src/importexport/videoexport/internal/resources/MuseSans-Medium.ttf" "$L/video/"
ls -la "$L/video"
