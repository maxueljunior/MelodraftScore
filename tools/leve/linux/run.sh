#!/usr/bin/env bash
# Item L21 of docs/LEVE.md: inside the container of tools/leve/linux/Dockerfile, the steps of the jobs app-build and app-tests
# of .github/workflows/publish.yml, on one machine. Started by tools/leve/test-linux.mjs (npm run test:linux), which mounts
# the repository at /src (read only) and the folder of the results at /out, with /out/files.lst, the files to copy.
# The arguments go to Playwright, after publish.yml's own (without --shard: all the tests, one after the other).
set -euo pipefail

step() { printf '\n== %s\n' "$*"; }

step "Copying the files"
# (A link to a folder of Windows does not open here, as the skills in .claude/skills/ linked to .agents/: skipped, with a warning)
(cd /src && tar --null -T /out/files.lst --ignore-failed-read -cf -) | tar -xf -
# The line ends of GitHub's checkout: Git on Windows writes text files with CRLF, the runner gets them with LF.
git init -q
git -c core.autocrlf=input -c core.safecrlf=false add -A
git -c core.autocrlf=false checkout-index -a -f
rm -rf .git

step "npm ci"
npm ci --no-audit --no-fund
if [ "${UNIT:-1}" = 1 ]; then
  step "npm test"
  npm test
fi
step "npm run build:leve"
npm run build:leve
node tools/leve/check-pages-limits.mjs dist-leve

# (Firefox starts no sound on a machine without a sound card, and Play waits: a virtual one)
step "The virtual sound card"
pulseaudio --start --exit-idle-time=-1 --load=module-null-sink
pactl list short sinks | grep null

step "The browser tests"
status=0
npx playwright test -c leve/playwright.config.ts --fully-parallel --workers=1 --retries=2 --reporter=list "$@" || status=$?
for dir in test-results leve/test-results; do
  if [ -d "$dir" ]; then mkdir -p "/out/$dir" && cp -r "$dir/." "/out/$dir/"; fi
done
exit "$status"
