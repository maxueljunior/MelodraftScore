#!/usr/bin/env bash
# Runs inside the parity-wasm image, with the "parity-ms" volume mounted at /work.
# Builds the app-web configuration of MuseScore Studio v4.7.6 with the same CMake
# arguments as upstream's ninja_build.sh, plus the files in overlay/.
# "ninja -k 0" keeps going after errors, so one run lists every file that fails.
# Memory is the limit here, so JOBS stays low.
set -u
JOBS="${JOBS:-4}"
BUILD_DIR="${BUILD_DIR:-build.release}"

if [ ! -d /work/ms/.git ]; then
    git clone --depth 1 --branch v4.7.6 https://github.com/musescore/MuseScore.git /work/ms || exit 1
fi
cd /work/ms || exit 1

# Put the tree back to the tag plus the overlay, so a stale edit can't linger.
# Files already correct keep their timestamps, so a stopped build resumes instead of recompiling them.
git diff --name-only | while read -r f; do
    [ -f "/probe/overlay/$f" ] || git checkout -q -- "$f"
done
(cd /probe/overlay && find . -type f) | while read -r f; do
    if ! cmp -s "/probe/overlay/$f" "$f"; then
        mkdir -p "$(dirname "$f")"
        cp -v "/probe/overlay/$f" "$f"
    fi
done

mkdir -p "$BUILD_DIR" && cd "$BUILD_DIR" || exit 1
date -u +"start %FT%TZ"
cmake .. -GNinja \
    -DCMAKE_BUILD_TYPE=Release \
    -DMUSESCORE_BUILD_CONFIGURATION=app-web \
    -DMUSE_APP_BUILD_MODE=release \
    -DCMAKE_BUILD_NUMBER=261022093 \
    -DMUSESCORE_REVISION=96480d5 \
    -DMUE_DOWNLOAD_SOUNDFONT=OFF \
    -DMUSE_ENABLE_UNIT_TESTS=OFF \
    -DMUSE_COMPILE_USE_UNITY=ON \
    -DCMAKE_EXE_LINKER_FLAGS="${EXTRA_LINK_FLAGS:-}" || { echo "configure failed"; exit 1; }
date -u +"configured %FT%TZ"
ninja -k 0 -j "$JOBS"
echo "ninja exit $?"

# The translations (items 5f and 2e). The web configuration doesn't run lrelease (QT_ADD_LINGUISTTOOLS is
# off), so the .qm files are made here with the host Qt's lrelease, from every .ts of the tag's
# share/locale, as share/locale/CMakeLists.txt does for the desktop; and Qt's own qt_*.qm and qtbase_*.qm
# are copied by that file's install rule (no qt_help_*, no qt_en.qm). The result is the desktop app's
# locale folder (C:\Program Files\MuseScore 4\locale, 210 files). The page downloads only the files of
# the user's language (distr/localefiles.js), found in files.json, the list of the folder's .qm files.
# LOCALES="en_GB en_US" builds only those (a quicker run).
QT_HOST="${QT_HOST_PATH:-/opt/qt/6.10.2/gcc_64}"
LOCALE_OUT=/work/ms/build.artifacts/locale
rm -rf "$LOCALE_OUT"
mkdir -p "$LOCALE_OUT"
cp /work/ms/share/locale/languages.json "$LOCALE_OUT/"
if [ -n "${LOCALES:-}" ]; then
    TS_FILES=""
    for code in $LOCALES; do
        TS_FILES="$TS_FILES /work/ms/share/locale/musescore_${code}.ts /work/ms/share/locale/instruments_${code}.ts"
    done
else
    TS_FILES="$(ls /work/ms/share/locale/*.ts)"
fi
for ts in $TS_FILES; do
    name="$(basename "$ts" .ts)"
    "$QT_HOST/bin/lrelease" -silent "$ts" -qm "$LOCALE_OUT/$name.qm" 2>/dev/null || echo "lrelease failed: $name"
done
for qm in "$QT_HOST"/translations/qt_*.qm "$QT_HOST"/translations/qtbase_*.qm; do
    name="$(basename "$qm")"
    case "$name" in
        qt_help_*|qt_en.qm) continue ;;
    esac
    if [ -z "${LOCALES:-}" ]; then
        cp "$qm" "$LOCALE_OUT/"
    else
        for code in $LOCALES; do
            case "$name" in *"_${code}.qm") cp "$qm" "$LOCALE_OUT/" ;; esac
        done
    fi
done
(cd "$LOCALE_OUT" && ls *.qm | LC_ALL=C sort | awk 'BEGIN { printf "[" } { printf "%s\"%s\"", (NR > 1 ? "," : ""), $0 } END { print "]" }' > files.json)
echo "locale: $(ls "$LOCALE_OUT" | wc -l) files, $(du -sh "$LOCALE_OUT" | cut -f1)"

# The braille tables (item 2e3e): every table the desktop installs, in braille-tables/ with tables.json, which the page
# downloads one at a time when the app needs it (distr/brailletables.js); the build embeds only the default ones.
rm -rf /work/ms/build.artifacts/braille-tables
/emsdk/node/20.18.0_64bit/bin/node /probe/make-braille-tables.mjs /work/ms /work/ms/build.artifacts || echo "braille tables failed"
# The app's score templates (item 2j): every file the desktop installs in its templates folder, in one file,
# templates/templates.json, which the page downloads when the app first needs a template (distr/apptemplates.js).
rm -rf /work/ms/build.artifacts/templates
/emsdk/node/20.18.0_64bit/bin/node /probe/make-templates.mjs /work/ms /work/ms/build.artifacts || echo "templates failed"
# The plugins' pictures (item 2i4): the PNGs of share/extensions and share/plugins, which the desktop installs next to
# the plugins, in appshare/ at the same relative paths. The plugins' text files are embedded in the app
# (src/app/exported_functions.cmake); the page downloads a picture when the Plugins section shows it (distr/appsharefiles.js).
rm -rf /work/ms/build.artifacts/appshare
for dir in extensions plugins; do
    (cd /work/ms/share && find "$dir" -name '*.png') | while read -r f; do
        mkdir -p "/work/ms/build.artifacts/appshare/$(dirname "$f")"
        cp "/work/ms/share/$f" "/work/ms/build.artifacts/appshare/$f"
    done
done
echo "appshare: $(find /work/ms/build.artifacts/appshare -type f | wc -l) files"
date -u +"end %FT%TZ"
find . -maxdepth 4 \( -name '*.wasm' -o -name 'MuseScoreStudio.js' \) -exec ls -la {} \;
