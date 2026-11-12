# Item 2j (the score templates, File > New > Create from template): the real app started with no score, one run per
# case, with screenshots in <outDir>\<case>. keys/templates-check.mjs does the same on the web and compares.
#   list         File > New, Create from template: each of the eight categories, a search, and the preview of a
#                template of another category
#   satbpiano    Choral > SATB + Piano, Done, Ctrl+S to <outDir>\satbpiano\satbpiano.mscz
#   jazzlead     Jazz > Jazz Lead Sheet, the same
#   guitartab    Solo > Guitar + Tablature, the same
#   bigband      Jazz > Big Band, the same
#   firstscore   Start with score, the default path (the app's own My_First_Score.mscx), then Save as to
#                <outDir>\firstscore\firstscore.mscz
# The welcome screen is off (as in general-real.ps1), and a first save goes straight to the system's file dialog
# ([project] shouldAskSaveLocationType=false, lastUsedSaveLocationType=1). Positions are for the app maximized at
# 125 %: the tab "Create from template" 1068,204; the categories at x 420 from y 308, 37.5 px apart; the templates at
# x 797 from y 366, 37.5 px apart; the template search 797,308; Done 1506,880.
# Usage: templates-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0')
$save = @('[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1')
$open = 'wait:4000 key:ctrl+n wait:4000 click:1068,204 wait:2500'
function CategoryAt([int]$i) { return "click:420,$([int](308 + 37.5 * $i))" }
function TemplateAt([int]$i) { return "click:797,$([int](366 + 37.5 * $i))" }
function Create([int]$cat, [int]$tpl, [string]$name) {
  return "$open $(CategoryAt $cat) wait:1500 $(TemplateAt $tpl) wait:2500 shot:01-chosen click:1506,880 wait:6000 shot:02-score key:ctrl+s wait:3000 text:{dir}\$name.mscz wait:500 key:enter wait:4000 shot:03-saved"
}
$listSteps = "$open shot:00-tab"
for ($i = 0; $i -lt 8; $i++) { $listSteps += " $(CategoryAt $i) wait:1800 shot:cat-$i" }
$listSteps += " click:797,308 wait:500 type:quartet wait:1500 shot:search-quartet key:ctrl+a key:backspace wait:800 $(CategoryAt 7) wait:1500 $(TemplateAt 2) wait:2500 shot:preview-string-orchestra"
$all = [ordered]@{
  'list'       = @{ ini = $noWelcome; steps = $listSteps }
  'satbpiano'  = @{ ini = $noWelcome + $save; steps = (Create 1 2 'satbpiano') }
  'jazzlead'   = @{ ini = $noWelcome + $save; steps = (Create 4 0 'jazzlead') }
  'guitartab'  = @{ ini = $noWelcome + $save; steps = (Create 3 1 'guitartab') }
  'bigband'    = @{ ini = $noWelcome + $save; steps = (Create 4 1 'bigband') }
  'firstscore' = @{ ini = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=3') + $save;
                   steps = 'wait:6000 shot:01-start key:ctrl+shift+s wait:3000 text:{dir}\firstscore.mscz wait:500 key:enter wait:4000 shot:02-saved' }
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $steps = $all[$c].steps -replace '\{dir\}', $d
  & "$PSScriptRoot\play-real.ps1" none $d $steps -ini @($all[$c].ini) *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots, $((Get-ChildItem $d -Filter *.mscz).Count) scores"
}
