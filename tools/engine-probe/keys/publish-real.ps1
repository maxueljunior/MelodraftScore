# Item 2i2 (the Publish page): the real app's Publish tab and page, maximized (125 %), with screenshots in <outDir>\<case>.
# keys/publish-check.mjs does the same on the web and compares.
#   page     triumph.mscz: the first note selected on the score page, then the Publish tab (the page: the publish toolbar,
#            the score as printed, no panels), a click on measure 2 (a range selection, not drawn), Up (nothing changes),
#            the pointer on "Publish to MuseScore.com..." (its tooltip), and the Score tab again (the selection drawn)
#   cont     the score page in continuous view (the status bar's menu), then Publish (page view), then Score (continuous)
#   export   Publish, then Export... (the Export dialog), Esc; "Publish to MuseScore.com..." and "Share on Audio.com..."
#            (each asks to sign in), Esc
#   none     no score: the Home page, then the Publish tab (an empty page, the toolbar's buttons disabled), then Score
# Takes the mouse and keyboard for about a minute per case. Usage: publish-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"]
param($outDir, [string[]]$cases = @(), [string]$steps = '')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$score = "$root\tests\fixtures\canvas\triumph.mscz"
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=0')
# Positions in the maximized window (125 %): the tabs Home 47,70, Score 122,70, Publish 202,70; the publish toolbar's
# Print... 60,116, Publish to MuseScore.com... 250,116, Share on Audio.com... 490,116, Export... 660,116; the status bar's
# view mode 1690,1012 and, in its menu, "Continuous view (horizontal)" 1788,930; the first note 555,517 (score page);
# measure 2 at 617,488 (Publish page)
$all = [ordered]@{
  'page'   = 'wait:6000 key:esc wait:800 click:555,517 wait:800 shot:01-selected click:202,70 wait:3000 shot:02-publish click:617,488 wait:800 shot:03-measure key:up wait:600 shot:04-up move:250,116 wait:2000 shot:05-tooltip click:122,70 wait:3000 shot:06-score'
  'cont'   = 'wait:6000 key:esc wait:800 click:1690,1012 wait:1000 click:1788,930 wait:1500 shot:01-continuous click:202,70 wait:3000 shot:02-publish click:122,70 wait:3000 shot:03-score'
  'export' = 'wait:6000 key:esc wait:800 click:202,70 wait:3000 click:660,116 wait:2500 shot:01-export key:esc wait:1000 click:250,116 wait:3000 shot:02-publish-online key:esc wait:1000 click:490,116 wait:3000 shot:03-audio key:esc wait:1000 shot:04-after'
  'none'   = 'wait:6000 shot:01-home click:202,70 wait:3000 shot:02-publish click:122,70 wait:2500 shot:03-score'
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $s = if ($steps) { $steps } else { $all[$c] }
  if ($c -eq 'none') {
    & "$PSScriptRoot\play-real.ps1" none $d $s -ini $noWelcome -recentFiles none *> "$d\run.log"
  } else {
    # play-real.ps1 opens a copy of it in $d
    & "$PSScriptRoot\play-real.ps1" $score $d $s -ini $noWelcome *> "$d\run.log"
  }
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
