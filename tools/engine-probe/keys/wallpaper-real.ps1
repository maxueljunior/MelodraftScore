# Item 2e2b2 (Preferences > Appearance, the images of the page and of the background): the real app on
# tests/fixtures/canvas/triumph.mscz, maximized, one run per case, with screenshots in <outDir>\<case>.
#   dialog    Image for the page, its folder button (the Windows dialog: where it starts, its filter), a test image
#             typed into the dialog's name field; the same for the background; OK. settings.after.ini has what the
#             real app writes, and the screenshots what it shows.
#   stripes   the two test images of tests/fixtures/wallpapers given in MuseScore4.ini for this run only
#   paper     the app's own paper5.png for the page and background1.png for the background, the same way
# keys/wallpaper-check.mjs does the same on the web and compares. Takes the mouse and keyboard for a few minutes.
# Usage: wallpaper-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$score = "$root\tests\fixtures\canvas\triumph.mscz"
$fix = ($root -replace '\\', '/') + '/tests/fixtures/wallpapers'
$walls = 'C:/Program Files/MuseScore 4/wallpapers'
# Typed into the Windows dialog with backslashes: with forward slashes it said "The file name is not valid"
$winFix = "$root\tests\fixtures\wallpapers"
# Edit > Preferences… (Alt+E, P), Appearance (the second page), the page scrolled to its end: there, the page's
# Image 745,313 and its folder button 1300,313, the background's 745,507 and 1300,507; OK 1231,901, Cancel 1410,901
$open = 'wait:2500 shot:01-score key:alt+e wait:900 key:p wait:3500 click:560,227 wait:1500 wheel:1100,700:-1200 wait:1000'
$all = [ordered]@{
  'dialog'  = @{ ini = @(); steps = "$open click:745,313 wait:800 click:1300,313 wait:3500 screen:02-dialog-page text:$winFix\page-stripes.png wait:800 click:1159,697 wait:2500 shot:03-page-picked click:745,507 wait:800 click:1300,507 wait:3500 screen:04-dialog-background text:$winFix\background-stripes.png wait:800 click:1159,697 wait:2500 shot:05-both-picked click:1231,901 wait:2500 shot:06-score" }
  'stripes' = @{ ini = @('[ui]', 'canvas\foreground\useColor=false', "canvas\foreground\wallpaper=$fix/page-stripes.png", 'canvas\background\useColor=false', "canvas\background\wallpaper=$fix/background-stripes.png"); steps = "$open shot:02-appearance-end click:1410,901 wait:1200" }
  'paper'   = @{ ini = @('[ui]', 'canvas\foreground\useColor=false', "canvas\foreground\wallpaper=$walls/paper5.png", 'canvas\background\useColor=false', "canvas\background\wallpaper=$walls/background1.png"); steps = "$open shot:02-appearance-end click:1410,901 wait:1200" }
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  & "$PSScriptRoot\play-real.ps1" $score $d $all[$c].steps -ini $all[$c].ini *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
