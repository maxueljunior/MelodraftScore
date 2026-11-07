#!/usr/bin/env bash
# Builds the Docker image of the published site (item 3e) from the current build in .cache/phase0/out/web.
# Usage (Git Bash):
#   bash tools/engine-probe/make-site-image.sh [tag]          builds <tag> here (default musescore-web:local)
#   PUSH=1 bash tools/engine-probe/make-site-image.sh <registry/name:tag>
#       builds for PLATFORMS (default linux/amd64,linux/arm64, since the server may be either) and pushes it
#       to the registry, after "docker login" to it. This publishes the site's files: only the user runs it.
# It first checks that the build carries what a published copy must: the Brotli copies, the license notices,
# the complete source code and the Qt sources (rebuild.sh makes all of them; fetch-qt-source.sh the last).
set -eu
ROOT="$(cd "$(dirname "$0")/../.." && pwd -W 2>/dev/null || pwd)"
WEB="$ROOT/.cache/phase0/out/web"
TAG="${1:-musescore-web:local}"
cd "$ROOT"

[ -d "$WEB/source/qt-6.10.2" ] || bash tools/engine-probe/fetch-qt-source.sh "$WEB/source/qt-6.10.2"
missing=0
for f in MuseScoreStudio.wasm MuseScoreStudio.wasm.br MuseScoreStudio.js.br MuseAudio.js.br THIRD-PARTY-NOTICES.txt \
    source/web-patch.diff source/web-build.tar.gz source/MuseScore-4.7.6-web-source.tar.xz source/VERSION.txt \
    source/qt-6.10.2/SHA256SUMS source/qt-6.10.2/qtbase-everywhere-src-6.10.2.tar.xz; do
    [ -f "$WEB/$f" ] || { echo "missing in the build: $f"; missing=1; }
done
[ "$missing" = 0 ] || { echo "Run bash tools/engine-probe/rebuild.sh <name> (with SOURCE_FULL=1, the default) first."; exit 1; }
# A .br older than its file would not be sent (serve.mjs falls back to gzip made on the fly)
for f in MuseScoreStudio.wasm MuseScoreStudio.js MuseAudio.js; do
    [ ! "$WEB/$f" -nt "$WEB/$f.br" ] || { echo "$f.br is older than $f: run node tools/engine-probe/precompress.mjs"; exit 1; }
done

if [ "${PUSH:-0}" = 1 ]; then
    MSYS_NO_PATHCONV=1 docker buildx build --platform "${PLATFORMS:-linux/amd64,linux/arm64}" --push \
        -f tools/engine-probe/deploy/Dockerfile --build-context app=tools/engine-probe -t "$TAG" "$WEB"
else
    MSYS_NO_PATHCONV=1 docker build -f tools/engine-probe/deploy/Dockerfile --build-context app=tools/engine-probe -t "$TAG" "$WEB"
fi
echo "image: $TAG"
