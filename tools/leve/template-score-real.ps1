# Item L10a2 (File > New, tab "Create from template"): the real MuseScore Studio 4.7.6 makes a new score from a template,
# one run per case, saves it with Ctrl+S to <outDir>\<case>\<case>.mscz and takes screenshots on the way.
# tools/leve/check-new-score.mjs makes the same scores with the engine (leve_new_score with a template) and compares.
#   treble    General > Treble Clef (the first one, already chosen), Done on the first page: the defaults
#   satb      Choral > SATB + Piano; G major, 3/4, a tempo marking (quarter = 100), a pickup of 1/4, 16 measures; title,
#             subtitle and lyricist (as new-score-real.ps1's choir)
#   guitar    Solo > Guitar + Tablature, Done on the first page
#   symphony  the search "symphony", a double click on the first template found (Symphony Orchestra): done at once
# Positions are for the app maximized at 125 % (play-real.ps1). Usage: template-score-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$play = "$PSScriptRoot\..\engine-probe\keys\play-real.ps1"
$ini = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0',
  '[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1', 'preferredScoreCreationMode=0')
$open = 'wait:4000 key:ctrl+n wait:4000 click:1068,204 wait:3000'
function Category([int]$row) { return "click:470,$([int](308 + 37.5 * $row)) wait:1500" }
function Template([int]$row) { return "click:797,$([int](366 + 37.5 * $row)) wait:3000 shot:01-template" }
function Text([int]$x, [int]$y, [string]$value) { return "click:$x,$y wait:300 text:$value wait:300" }
$save = 'click:815,814 wait:1500 shot:03b-after-promo click:1136,850 wait:1500 shot:03c-clear key:ctrl+s wait:3000 text:{dir}\{name}.mscz wait:500 key:enter wait:4000 shot:04-saved'
# The tab the dialog opens on the next time (updatePreferredScoreCreationMode): settings.after.ini's
# [project] preferredScoreCreationMode (1 after a template). (A second File > New with a score open starts a second
# instance of the app, which this script cannot drive: the first run, by hand, saw it open on "Create from template".)
$done = "click:1506,880 wait:6000 shot:03-score $save"
$all = [ordered]@{
  'treble' = "$open shot:01-template $done"
  'satb' = "$open $(Category 1) $(Template 2) click:1326,880 wait:2500 " +
    "click:498,362 wait:1200 click:537,600 wait:800 click:969,206 wait:600 " +
    "click:811,362 wait:1200 click:770,517 key:ctrl+a type:3 key:tab wait:600 shot:02a-time click:969,206 wait:600 " +
    "click:1125,362 wait:1200 click:915,498 wait:500 click:1115,673 key:ctrl+a type:100 key:tab wait:600 shot:02b-tempo click:969,206 wait:600 " +
    "click:1439,362 wait:1200 click:1249,498 wait:500 click:1262,683 key:ctrl+a type:16 key:tab wait:600 shot:02c-measures click:969,206 wait:600 " +
    "$(Text 655 533 'Coro') $(Text 655 633 'Para%20quatro%20vozes') $(Text 1282 633 'Joana%20Lima') shot:02-options $done"
  'guitar' = "$open $(Category 3) $(Template 1) $done"
  'symphony' = "$open click:797,308 wait:300 text:symphony wait:2000 shot:01-search dblclick:797,366 wait:6000 shot:03-score $save"
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $steps = $all[$c] -replace '\{dir\}', $d -replace '\{name\}', $c
  & $play none $d $steps -ini $ini *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots, $((Get-ChildItem $d -Filter *.mscz).Count) scores"
}
