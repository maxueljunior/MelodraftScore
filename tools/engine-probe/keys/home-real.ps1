# Item 2i1 (the Home page): the real app's Home page, Scores, with three recent files (triumph.mscz, real-lyrics.mscz and
# testHello.mxl, copied into <outDir>\<case>\files, so "Modified" is today), maximized, and screenshots in <outDir>\<case>.
# keys/home-check.mjs does the same on the web and compares.
#   views    the grid, the pointer on the first recent score (its menu button), the menu, the list view, the grid again,
#            and a search ("lyr")
#   remove   the first recent score's menu, "Remove from recent files list": recent_files.json after (recent.after.json)
#   open     a click on the first recent score (it opens: the Score tab; Esc closes the MuseScore.com promotion that may
#            come up), then File > Close (Ctrl+W): the Home page again
#   start    Start empty, with no recent file: the Home page as the app starts (the same as general-real.ps1 continuenone)
# Takes the mouse and keyboard for about a minute per case. Usage: home-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"]
# (-steps: other steps for each case given, to try positions)
param($outDir, [string[]]$cases = @(), [string]$steps = '')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$fixtures = @("$root\tests\fixtures\canvas\triumph.mscz", "$root\tests\fixtures\editor\real-lyrics.mscz", "$root\tests\fixtures\open-formats\testHello.mxl")
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=0')
# Positions in the maximized window (125 %): the first recent score's card 683..898 x 344..623, its menu button at
# 876,366 (shown while the pointer is on the card); the grid and list buttons 1810,284 and 1853,284; the search 1734,180
$card = 'move:790,480 wait:700'
$all = [ordered]@{
  'views'  = "wait:5000 shot:01-grid $card shot:02-hover click:876,366 wait:900 shot:03-menu key:esc wait:500 click:1853,284 wait:1500 shot:04-list click:1810,284 wait:1500 click:1734,180 wait:400 text:lyr wait:1500 shot:05-search"
  'remove' = "wait:5000 $card click:876,366 wait:900 shot:01-menu click:{REMOVE} wait:1500 shot:02-removed"
  'open'   = "wait:5000 click:790,480 wait:5000 key:esc wait:1000 shot:01-score key:ctrl+w wait:2500 shot:02-closed"
  'start'  = "wait:5000 shot:01-start"
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force "$d\files" | Out-Null
  $recent = @()
  foreach ($f in $fixtures) {
    $to = Join-Path "$d\files" (Split-Path $f -Leaf)
    Copy-Item $f $to -Force
    (Get-Item $to).LastWriteTime = Get-Date
    $recent += $to
  }
  if ($c -eq 'start') { $recent = @('none') }
  $s = if ($steps) { $steps } else { $all[$c] }
  # "Remove from recent files list" is the third item of the menu, under a separator (positions from views/03-menu.png)
  $removeAt = if ($env:HOME_REMOVE_AT) { $env:HOME_REMOVE_AT } else { '970,486' }
  $s = $s -replace '\{REMOVE\}', $removeAt
  & "$PSScriptRoot\play-real.ps1" none $d $s -ini $noWelcome -recentFiles $recent *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
