# Item 2e2c (Preferences > General: Program start and the welcome screen): the real app started with no score on
# its command line, one run per case, with the case's lines in MuseScore4.ini for that run only, and screenshots in
# <outDir>\<case> of what it shows once started. keys/general-check.mjs does the same on the web and compares.
#   empty          Start empty                                   (the Home page)
#   new            Start with new score                          (the Home page, then File > New: the New score dialog)
#   continue       Continue last session, triumph.mscz the most recent file   (the score opens)
#   continuenone   Continue last session, Open recent empty                  (the Home page)
#   score          Start with score, startScore = triumph.mscz   (the score opens)
#   firstscore     Start with score, the default path            (the app's own My_First_Score.mscx)
#   welcome        Start empty, with the welcome screen on       (the welcome dialog over the Home page)
#   dialog         Edit > Preferences > General, as it is, then Cancel (a screenshot of the page)
# The welcome screen is off in every other case (it is shown at the first start of each new version, whatever the
# setting says, so the version it was last shown for is set above any). Takes the mouse and keyboard for a minute
# per case. Usage: general-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$fixture = "$root\tests\fixtures\canvas\triumph.mscz"
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0')
$look = 'wait:5000 shot:01-start screen:02-screen'
# Edit > Preferences… (Alt+E, P) opens on General, the first page; Cancel 1410,901
$all = [ordered]@{
  'empty'        = @{ ini = $noWelcome + @('startup\modeStart=0'); steps = $look }
  'new'          = @{ ini = $noWelcome + @('startup\modeStart=2'); steps = "$look key:esc wait:1000 shot:03-after-esc" }
  'continue'     = @{ ini = $noWelcome + @('startup\modeStart=1'); steps = $look; recent = 'triumph' }
  'continuenone' = @{ ini = $noWelcome + @('startup\modeStart=1'); steps = $look; recent = 'none' }
  'score'        = @{ ini = $noWelcome + @('startup\modeStart=3'); steps = $look; start = $true }
  'firstscore'   = @{ ini = $noWelcome + @('startup\modeStart=3'); steps = $look }
  'welcome'      = @{ ini = @('[application]', 'welcomeDialogShowOnStartup=true', 'startup\modeStart=0'); steps = "$look key:esc wait:1000 shot:03-after-esc" }
  'dialog'       = @{ ini = $noWelcome + @('startup\modeStart=0'); steps = "wait:3000 key:alt+e wait:900 key:p wait:3500 shot:02-general click:1410,901 wait:1200" }
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  # The score of the case, in a folder of its own (the app may write next to it)
  $score = "$d\files\triumph.mscz"
  New-Item -ItemType Directory -Force "$d\files" | Out-Null
  Copy-Item $fixture $score -Force
  $ini = @($all[$c].ini)
  if ($all[$c].start) { $ini += "startup\startScore=$($score -replace '\\', '/')" }
  $recent = @()
  if ($all[$c].recent -eq 'triumph') { $recent = @($score) } elseif ($all[$c].recent) { $recent = @('none') }
  & "$PSScriptRoot\play-real.ps1" none $d $all[$c].steps -ini $ini -recentFiles $recent *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
