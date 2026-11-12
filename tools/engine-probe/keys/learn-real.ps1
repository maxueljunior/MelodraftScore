# Item 2i3 (the Home page's Learn section): the real app's Learn page, maximized, with screenshots in <outDir>\<case>.
# keys/learn-check.mjs does the same on the web and compares.
#   learn    Start empty (the Home page), Learn in the menu: "Get started" with the videos of the playlist the app
#            downloads; the pointer on the first video (its hover state); a search ("fret"); the search cleared; the
#            Classes tab; scrolled to its button ("Open Mastering MuseScore")
# A click on a video or on the Classes button opens the system's browser: not done here.
# Takes the mouse and keyboard for about a minute. Usage: learn-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"]
# (-steps: other steps for each case given, to try positions)
param($outDir, [string[]]$cases = @(), [string]$steps = '')
$ErrorActionPreference = 'Stop'
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=0')
# Positions in the maximized window (125 %): Learn in the Home menu 125,388; the search 1734,180; the tabs "Get started"
# and "Classes" (from learn/01-learn.png); the first video's thumbnail
$learnMenu = 'click:125,388 wait:8000'
$all = [ordered]@{
  'learn' = "wait:5000 $learnMenu shot:01-learn move:{VIDEO} wait:900 shot:02-hover click:1734,180 wait:400 text:fret wait:1500 shot:03-search key:ctrl+a key:backspace wait:1500 shot:04-cleared click:{CLASSES} wait:1500 shot:05-classes wheel:1100,700:-1200 wait:1200 shot:06-classes-end"
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $s = if ($steps) { $steps } else { $all[$c] }
  $video = if ($env:LEARN_VIDEO_AT) { $env:LEARN_VIDEO_AT } else { '520,420' }
  $classes = if ($env:LEARN_CLASSES_AT) { $env:LEARN_CLASSES_AT } else { '565,285' }
  $s = $s -replace '\{VIDEO\}', $video -replace '\{CLASSES\}', $classes
  & "$PSScriptRoot\play-real.ps1" none $d $s -ini $noWelcome -recentFiles @('none') *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
