#!/usr/bin/env bash
# Writes the source code offer of the WebAssembly build into <out>/source (item 3, "Antes de publicar"):
#   web-patch.diff        the patch: every file of overlay/ against tag v4.7.6, as a unified diff (patch -p1)
#   web-build.tar.gz      tools/engine-probe: the overlay, the Dockerfile, the build scripts and the page
#   MuseScore-4.7.6-web-source.tar.xz   (FULL=1) the complete source: the tag with the overlay applied,
#                         and web-build/ with the build scripts, as GPL-3.0 section 6 asks of a binary copy
# The tree stays untouched: the files are read with "git show", and the full copy is built in /tmp.
# Runs inside the parity-wasm image, as rebuild.sh does it:
#   docker run --rm -v parity-ms:/work:ro -v <repo>/tools/engine-probe:/probe:ro -v <out>:/out parity-wasm:1 bash /probe/make-source.sh
set -eu
OUT="${OUT:-/out/source}"
TREE="${TREE:-/work/ms}"
mkdir -p "$OUT"
cd "$TREE"
TAG="$(git describe --tags --exact-match HEAD 2>/dev/null || git rev-parse HEAD)"
COMMIT="$(git rev-parse HEAD)"

# The patch. New files (not in the tag) come out as additions.
A="$(mktemp -d)"
(cd /probe/overlay && find . -type f | sort) | while read -r f; do
    f="${f#./}"
    if git cat-file -e "HEAD:$f" 2>/dev/null; then
        mkdir -p "$A/a/$(dirname "$f")"
        git show "HEAD:$f" > "$A/a/$f"
    fi
done
mkdir -p "$A/a" && ln -s /probe/overlay "$A/b"
(cd "$A" && diff -ruN a b > "$A/patch.diff") || true
# A unified diff can't carry a binary file (since item 3d, the video clip "Made with Notavia"): a note at
# the top, which patch skips, says where it is. Each is also whole in web-build.tar.gz (engine-probe/overlay/).
BINARIES="$(grep -a '^Binary files ' "$A/patch.diff" | sed 's,^Binary files a/\([^ ]*\) and .*,\1,')"
{
    if [ -n "$BINARIES" ]; then
        echo "Binary files this patch replaces, which it cannot carry: take them from web-build.tar.gz,"
        echo "engine-probe/overlay/<path>:"
        echo "$BINARIES" | sed 's,^,  ,'
        echo
    fi
    cat "$A/patch.diff"
} > "$OUT/web-patch.diff"
rm -rf "$A"

# FFmpeg and x264, linked into the app for the MP4 video export (item 2c3; build-ffmpeg.sh), as checked out
FF="${FFMPEG_SRC:-/work/ffmpeg-wasm/src}"
if [ -d "$FF/ffmpeg/.git" ] && [ -d "$FF/x264/.git" ]; then
    git -C "$FF/ffmpeg" archive --format=tar --prefix=ffmpeg-n8.1.3/ HEAD | xz -T2 > "$OUT/ffmpeg-n8.1.3.tar.xz"
    git -C "$FF/x264" archive --format=tar --prefix=x264-b35605a/ HEAD | xz -T2 > "$OUT/x264-b35605a.tar.xz"
else
    echo "no FFmpeg and x264 sources in $FF (run build-ffmpeg.sh first)" >&2
    exit 1
fi

# The build scripts and the page, without the test fixtures of other tools
tar -czf "$OUT/web-build.tar.gz" -C / --exclude='probe/keys/*.png' --transform 's,^probe,engine-probe,' probe

if [ "${FULL:-0}" = 1 ]; then
    W="$(mktemp -d)"
    mkdir -p "$W/MuseScore-4.7.6-web"
    git archive --format=tar HEAD | tar -x -C "$W/MuseScore-4.7.6-web"
    cp -r /probe/overlay/. "$W/MuseScore-4.7.6-web/"
    cp -r /probe "$W/MuseScore-4.7.6-web/web-build"
    cat > "$W/MuseScore-4.7.6-web/web-build/SOURCE.txt" <<EOF
MuseScore Studio $TAG (commit $COMMIT) with the files of web-build/overlay/ already copied over it.
To build the WebAssembly version: docker build -t parity-wasm:1 web-build, then run web-build/build-app-web.sh
and web-build/build-audio.sh inside it, with this folder as /work/ms and web-build as /probe.
Qt 6.10.2 (wasm_singlethread, with qt5compat and qtshadertools) and Emscripten 4.0.7 come from the Dockerfile.
EOF
    tar -cJf "$OUT/MuseScore-4.7.6-web-source.tar.xz" -C "$W" MuseScore-4.7.6-web
    rm -rf "$W"
fi

cat > "$OUT/VERSION.txt" <<EOF
upstream: MuseScore Studio $TAG, commit $COMMIT (https://github.com/musescore/MuseScore/tree/$TAG)
made: $(date -u +%FT%TZ)
EOF
ls -la "$OUT"
