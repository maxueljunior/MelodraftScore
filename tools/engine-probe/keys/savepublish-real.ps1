# Item 2e3f (Preferences > Save & publish): the real app's page, for the order and the spacing of what the web keeps
# (Auto-save) and the two sections the web hides (Save to cloud, Publish to MuseScore.com). One run: Edit >
# Preferences…, the page Save & publish (the fourth, x 560, y 182 + 45 * 3), a screenshot, Cancel; settings.after.ini
# shows that nothing was written. Takes the mouse and keyboard for about a minute.
# Usage: savepublish-real.ps1 <outDir>
param($outDir)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
# Edit (74,28) and Preferences… (145,597) clicked, as in item 2e3c (Alt+E P once pasted instead); Cancel 1410,901
$steps = 'wait:1500 click:74,28 wait:1000 click:145,597 wait:3000 click:560,317 wait:1500 shot:savepublish click:1410,901 wait:1000'
if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force $outDir | Out-Null
& "$PSScriptRoot\play-real.ps1" $wizard $outDir $steps -workspacesFrom empty *> "$outDir\run.log"
"$((Get-ChildItem $outDir -Filter *.png).Count) screenshots, settings.after.ini $(Test-Path "$outDir\settings.after.ini")"
