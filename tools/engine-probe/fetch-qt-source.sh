#!/usr/bin/env bash
# Puts a copy of the Qt sources the WebAssembly build links into <out> (item 3e, decided by the user on
# 2026-11-07: the site keeps its own copy, so the offer of the source does not depend on download.qt.io).
# The build links five Qt 6.10.2 modules (the prebuilt wasm_singlethread libraries of the Dockerfile, made
# by Qt from these release archives): qtbase, qtdeclarative, qtsvg, qtshadertools and qt5compat, the same
# five whose SBOMs make-notices.mjs reads. The archives are fetched once into .cache/qt-src and checked
# against the SHA-256 that download.qt.io publishes, written below.
# Usage (Git Bash): bash tools/engine-probe/fetch-qt-source.sh [out]   (default .cache/phase0/out/web/source/qt-6.10.2)
set -eu
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:-$ROOT/.cache/phase0/out/web/source/qt-6.10.2}"
CACHE="$ROOT/.cache/qt-src"
BASE="https://download.qt.io/archive/qt/6.10/6.10.2/submodules"
SUMS='aeb78d29291a2b5fd53cb55950f8f5065b4978c25fb1d77f627d695ab9adf21e  qtbase-everywhere-src-6.10.2.tar.xz
a249914ff66cdcdbf0df8b5ffad997a2ee6dce01cc17d43c6cc56fdc1d0f4b0f  qtdeclarative-everywhere-src-6.10.2.tar.xz
f07ff80f38caf235187200345392ca7479445ddf49a36c3694cd52a735dad6e1  qtsvg-everywhere-src-6.10.2.tar.xz
18d9dbbc4f7e6e96e6ed89a9965dc032e2b58158b65156c035537826216716c9  qtshadertools-everywhere-src-6.10.2.tar.xz
3fa418f0fac02eb9efc5f762fbe25f20647b0ebb7fa92faf07e6de85044161c2  qt5compat-everywhere-src-6.10.2.tar.xz'

mkdir -p "$CACHE" "$OUT"
printf '%s\n' "$SUMS" > "$CACHE/SHA256SUMS"
cd "$CACHE"
printf '%s\n' "$SUMS" | while read -r sum name; do
    if [ -f "$name" ] && printf '%s  %s\n' "$sum" "$name" | sha256sum -c --status; then continue; fi
    echo "downloading $name"
    curl -fsSL --retry 3 -o "$name.part" "$BASE/$name"
    mv "$name.part" "$name"
done
sha256sum -c SHA256SUMS

printf '%s\n' "$SUMS" | while read -r sum name; do
    cmp -s "$name" "$OUT/$name" 2>/dev/null || cp "$name" "$OUT/$name"
done
cp SHA256SUMS "$OUT/SHA256SUMS"
cat > "$OUT/README.txt" <<EOF
The Qt 6.10.2 sources of the modules this web app links (Qt for WebAssembly, wasm_singlethread), used
under GPL-3.0. They are the release archives of $BASE/,
unchanged; SHA256SUMS has their SHA-256 as Qt publishes them. How Qt is installed for the build: the
Dockerfile in web-build/ (aqtinstall, Qt 6.10.2, wasm_singlethread, with qt5compat and qtshadertools).
EOF
ls -la "$OUT"
