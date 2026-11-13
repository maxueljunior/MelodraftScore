#!/usr/bin/env bash
# Item 7f of docs/PARIDADE.md: Qt's locale tables for the page (distr/qtlocaledata.js), so that the page picks the
# app's language from the browser's languages as Qt does (QLocale::uiLanguages, distr/localefiles.js), and the
# oracle for its unit test (tests/fixtures/locale/ui-languages.json): QLocale::system().uiLanguages() of the
# image's Qt 6.10.2 for each list of languages in tests/fixtures/locale/ui-cases.txt, the system's languages
# given as Qt for WebAssembly gives them (qt-locale-data.cpp).
# Needs .cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz (fetch-qt-source.sh) and the image parity-wasm:1.
# Usage: bash tools/engine-probe/make-qt-locale-data.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
test -f .cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz

MSYS_NO_PATHCONV=1 docker run --rm -v "$ROOT:/repo" -w /repo parity-wasm:1 bash -c '
set -euo pipefail
work=/tmp/qtlocale
mkdir -p $work
tar -xJf .cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz -C $work --strip-components=4 \
    qtbase-everywhere-src-6.10.2/src/corelib/text/qlocale_data_p.h
QT=/opt/qt/6.10.2/gcc_64
g++ -std=c++20 -O1 -fPIC -o $work/qt-locale-data tools/engine-probe/qt-locale-data.cpp \
    -I$work -I$QT/include -I$QT/include/QtCore -I$QT/include/QtCore/6.10.2 -I$QT/include/QtCore/6.10.2/QtCore \
    -L$QT/lib -lQt6Core -Wl,-rpath,$QT/lib
out=tools/engine-probe/overlay/src/web/appjs/distr/qtlocaledata.js
{
  echo "// parity overlay (item 7f): Qt 6.10.2'"'"'s locale tables (qlocale_data_p.h, CLDR), written by"
  echo "// tools/engine-probe/make-qt-locale-data.sh; do not edit. Used by localefiles.js, as QLocale uses them."
  echo "// languages: [ISO 639-1, 639-2/B, 639-2/T, 639-3] by QLocale::Language; scripts and territories: their codes by"
  echo "// QLocale::Script and QLocale::Territory; likely: the likely_subtags pairs (key, value), three numbers each;"
  echo "// locales: the language, script and territory of each row of locale_data; localeIndex: locale_index."
  printf "export const QT_LOCALE_DATA = "
  $work/qt-locale-data dump
  echo ";"
} > $out
oracle=tests/fixtures/locale/ui-languages.json
{
  echo "["
  first=1
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ""|"#"*) continue;; esac
    sys="$line"; [ "$line" = "(empty)" ] && sys=""
    list=$($work/qt-locale-data ui "$sys" | paste -sd, -)
    if [ $first = 1 ]; then first=0; else echo ","; fi
    printf "  {\"system\": \"%s\", \"uiLanguages\": \"%s\"}" "$sys" "$list"
  done < tests/fixtures/locale/ui-cases.txt
  echo
  echo "]"
} > $oracle
echo "wrote $out and $oracle"
'
