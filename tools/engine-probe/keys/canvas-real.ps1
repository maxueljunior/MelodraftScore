# Item 2e2 (Preferences > Canvas): the real app opened on the same score with each Canvas option set in
# MuseScore4.ini for that run only (play-real.ps1 -ini, the same keys the web writes from its dialog), with
# the same wheel turns as keys/canvas-check.mjs, and screenshots. One run per case, in <outDir>\<case>.
# Takes the mouse and keyboard for a few minutes. Usage: canvas-real.ps1 <outDir> [case ...]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$score = "$root\tests\fixtures\canvas\triumph.mscz"
# The score's middle in the maximized window, and the turns: 12 notches with Ctrl (a quarter, at the default
# precision of 6), and 60 notches down (past the end of the score)
$at = '1100,600'
$all = [ordered]@{
  'defaults'   = @{ ini = @(); steps = "wait:2500 shot:01-open wheel:${at}:-120:ctrl wait:800 shot:02-out1 wheel:${at}:120:ctrl wait:800 wheel:${at}:-1440:ctrl wait:1200 shot:03-out12 wheel:${at}:1440:ctrl wait:1200 wheel:${at}:-7200 wait:1200 shot:04-down60" }
  'zoom150'    = @{ ini = @('[ui]', 'canvas\zoomDefaultLevel=150', 'canvas\zoomPrecisionMouse=3'); steps = "wait:2500 shot:01-open wheel:${at}:-120:ctrl wait:800 shot:02-out1 wheel:${at}:120:ctrl wait:800 shot:03-in1" }
  'vertical'   = @{ ini = @('[ui]', 'canvas\scroll\verticalOrientation=true'); steps = "wait:2500 shot:01-open wheel:${at}:-1440:ctrl wait:1200 shot:03-out12" }
  'limit'      = @{ ini = @('[ui]', 'canvas\scroll\limitScrollArea=true'); steps = "wait:2500 shot:01-open wheel:${at}:-7200 wait:1200 shot:04-down60 wheel:${at}:14400 wait:1200 shot:05-up120 wheel:${at}:-1440:ctrl wait:1200 shot:06-out12" }
  'pagewidth'  = @{ ini = @('[ui]', 'canvas\zoomDefaultType=1'); steps = 'wait:2500 shot:01-open' }
  'wholepage'  = @{ ini = @('[ui]', 'canvas\zoomDefaultType=2'); steps = 'wait:2500 shot:01-open' }
  'twopages'   = @{ ini = @('[ui]', 'canvas\zoomDefaultType=3'); steps = 'wait:2500 shot:01-open' }
  'twopagesv'  = @{ ini = @('[ui]', 'canvas\zoomDefaultType=3', 'canvas\scroll\verticalOrientation=true'); steps = 'wait:2500 shot:01-open' }
  # A click 8 logical pixels (10 physical, the screen is at 125 %) right of the first chord symbol, "FMA7#5", whose
  # ink ends at x 615 (y 415 to 440) at 100 %: selectionProximity is how near a click must be, in logical pixels
  # (twice the hit margin, NotationViewInputController::hitWidth)
  'prox2'      = @{ ini = @(); steps = 'wait:2500 shot:01-open click:625,427 wait:1000 shot:02-click' }
  'prox20'     = @{ ini = @('[ui]', 'canvas\misc\selectionProximity=20'); steps = 'wait:2500 shot:01-open click:625,427 wait:1000 shot:02-click' }
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $case = $all[$c]
  & "$PSScriptRoot\play-real.ps1" $score $d $case.steps -ini $case.ini *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
