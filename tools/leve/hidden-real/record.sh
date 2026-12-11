#!/bin/bash
# The real MuseScore Studio 4.7.6 doing a check's steps (the keys of steps.json), with nothing on the user's screen and no
# key of the user's: the app runs on a Windows desktop of its own (CreateDesktop) and its keys are posted to its window.
# So it records while the computer is in use (text-real.ps1 needs the keyboard). Its settings are copied before and put
# back after, and every difference left is said (none, but the logs). Not for clicks, nor the system's dialogs.
#   MAX=<seconds> record.sh <new dir> <prefix> <score.mscz> <steps.json> <shortcuts.xml> [ini lines...]
# (item L10d: record.sh .cache/leve/l10d/v v tests/fixtures/lines/base.mscz tests/fixtures/lines/voice-steps.json
#  tests/fixtures/lines/shortcuts.xml '[score]' 'dynamicsApplyToAllVoices=false')
H=$(cd "$(dirname "$0")" && pwd)
tasklist > /tmp/leve-tl.txt; if /usr/bin/grep -qi musescore /tmp/leve-tl.txt; then echo "MuseScore is open"; exit 1; fi
D=$1; P=$2; SCORE=$3; STEPS=$4; KEYS=$5; shift 5
node "$H/steps.mjs" "$D" $P "$SCORE" "$STEPS" || exit 1
D=$(cd "$D" && pwd); B=$D-settings-$(date +%Y%m%d-%H%M%S); mkdir -p "$B/local" "$B/roaming"
L="$LOCALAPPDATA/MuseScore/MuseScore4"; R="$APPDATA/MuseScore"
cp -r "$L/." "$B/local/" && cp -r "$R/." "$B/roaming/" || exit 1
cp "$KEYS" "$L/shortcuts.xml"
printf '\r\n[application]\r\nwelcomeDialogShowOnStartup=false\r\nwelcomeDialogLastShownVersion=99.0.0\r\ncheckForUpdate=false\r\n' >> "$R/MuseScore4.ini"
for l in "$@"; do printf '%s\r\n' "$l" >> "$R/MuseScore4.ini"; done
powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$H/desktop.ps1")" "$(cygpath -w "$D")" ${MAX:-280}
# every file that changed goes back, the new ones are removed; the logs stay
for part in local roaming; do
  [ $part = local ] && T=$L || T=$R
  (cd "$B/$part" && find . -type f -not -path "./logs/*" | while read f; do cmp -s "$f" "$T/$f" || cp "$f" "$T/$f"; done)
  (cd "$T" && find . -type f -not -path "./logs/*" | while read f; do [ -e "$B/$part/$f" ] || { echo "removed: $f"; rm -f "$T/$f"; }; done)
  diff -rq "$B/$part" "$T" | /usr/bin/grep -v logs
done
echo "settings back (backup $B)"; ls "$D" | /usr/bin/grep -c "^$P.*mscz"
