# Item 2e3c (Preferences > Note input > Note preview): the real app's dialog. The sound itself can't be recorded on
# this computer (Kaspersky asks for the microphone), so only the dialog is compared: which boxes are greyed out with
# "Hear playback when adding, editing, and selecting notes" off, and the line OK writes (settings.after.ini).
# Cases: explore (Preferences > Note input, screenshots while scrolling, Cancel), dialog (the section shown, a
# screenshot, the toggle clicked, a screenshot, OK; HEAR=755,330 is the toggle) and duration ("1500" typed in Playback
# duration, OK). In <outDir>\<case>. Takes the mouse and keyboard for a minute or two.
# Usage: notepreview-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
# Alt+E P opens Preferences on General (maximized window, 125 %); the pages are at x 560 from y 182, 45 apart:
# Note input is the fifth. Cancel 1410,901, OK 1231,901.
# (Alt+E P pasted instead in the first run of this item: "No destination to paste"; the menu is clicked instead.)
$open = 'wait:1500 click:74,28 wait:1000 shot:menu click:145,597 wait:3000 click:560,362 wait:1500'
$scroll = 'wheel:1100,600:-240 wait:1000'
$all = [ordered]@{
  'explore' = "$open shot:page0 $scroll shot:page1 $scroll shot:page2 $scroll shot:page3 click:1410,901 wait:1000"
  'dialog'  = "$open $scroll shot:on click:__HEAR__ wait:800 shot:off click:1231,901 wait:1500"
  # "1500" typed in Playback duration (the field at 1043,376 after the scroll), Enter, OK: the field takes at most 999
  'duration' = "$open $scroll click:1043,376 wait:500 key:ctrl+a type:1500 key:enter wait:800 shot:duration click:1231,901 wait:1500"
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $steps = $all[$c].Replace('__HEAR__', $(if ($env:HEAR) { $env:HEAR } else { '800,300' }))
  & "$PSScriptRoot\play-real.ps1" $wizard $d $steps -workspacesFrom empty *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots, settings.after.ini $(Test-Path "$d\settings.after.ini")"
}
