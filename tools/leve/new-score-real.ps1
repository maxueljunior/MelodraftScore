# Item L10a (File > New): the real MuseScore Studio 4.7.6 makes a new score from its New score dialog, tab "Choose
# instruments", one run per case, saves it with Ctrl+S to <outDir>\<case>\<case>.mscz and takes screenshots on the way.
# tools/leve/check-new-score.mjs makes the same scores with the engine (leve_new_score) and compares the files.
#   flute   Flute; the defaults (C major, 4/4, no tempo marking, 32 measures); title and composer
#   choir   the first instrument the search finds for "soprano", "alto", "tenor", "bass" and "piano" (the ids soprano,
#           alto-guitar, tenor, bass-synthesizer and piano); G major, 3/4, a tempo marking (quarter = 100), a pickup of 1/4,
#           16 measures; title, subtitle and lyricist
#   band    the first for "trumpet", "electric guitar", "electric bass" and "drumset" (bb-trumpet,
#           electric-guitar-tablature and electric-bass-4-str-tab; "drumset" finds none); F major, cut time, 8 measures; no
#           texts (the title and the composer are the dialog's hints)
# Positions are for the app maximized at 125 % (play-real.ps1). Usage: new-score-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$play = "$PSScriptRoot\..\engine-probe\keys\play-real.ps1"
$ini = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0',
  '[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1')
$open = 'wait:4000 key:ctrl+n wait:4000 click:863,204 wait:2500'
function Add([string]$name, [int]$row = 0) {
  return "click:797,308 key:ctrl+a text:$name wait:1500 dblclick:656,$([int](356 + 37.5 * $row)) wait:1200"
}
$next = 'shot:01-instruments click:1326,880 wait:2500'
function Text([int]$x, [int]$y, [string]$value) { return "click:$x,$y wait:300 text:$value wait:300" }
function Finish([string]$name) {
  return "shot:02-options click:1506,880 wait:6000 shot:03-score click:815,814 wait:1500 shot:03b-after-promo click:1136,850 wait:1500 shot:03c-clear key:ctrl+s wait:3000 text:{dir}\$name.mscz wait:500 key:enter wait:4000 shot:04-saved"
}
$all = [ordered]@{
  'flute' = "$open $(Add 'flute') $next $(Text 655 533 'Minha%20flauta') $(Text 1282 533 'Ana%20Souza') $(Finish 'flute')"
  'choir' = "$open $(Add 'soprano') $(Add 'alto') $(Add 'tenor') $(Add 'bass') $(Add 'piano') $next " +
    "click:498,362 wait:1200 click:537,600 wait:800 click:969,206 wait:600 " +
    "click:811,362 wait:1200 click:770,517 key:ctrl+a type:3 key:tab wait:600 shot:02a-time click:969,206 wait:600 " +
    "click:1125,362 wait:1200 click:915,498 wait:500 click:1115,673 key:ctrl+a type:100 key:tab wait:600 shot:02b-tempo click:969,206 wait:600 " +
    "click:1439,362 wait:1200 click:1249,498 wait:500 click:1262,683 key:ctrl+a type:16 key:tab wait:600 shot:02c-measures click:969,206 wait:600 " +
    "$(Text 655 533 'Coro') $(Text 655 633 'Para%20quatro%20vozes') $(Text 1282 633 'Joana%20Lima') $(Finish 'choir')"
  'band' = "$open $(Add 'trumpet') $(Add 'electric%20guitar') $(Add 'electric%20bass') $(Add 'drumset') $next " +
    "click:498,362 wait:1200 click:538,718 wait:800 click:969,206 wait:600 " +
    "click:811,362 wait:1200 click:700,672 wait:600 click:969,206 wait:600 " +
    "click:1439,362 wait:1200 click:1262,683 key:ctrl+a type:8 key:tab wait:600 shot:02c-measures click:969,206 wait:600 $(Finish 'band')"
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $steps = $all[$c] -replace '\{dir\}', $d
  & $play none $d $steps -ini $ini *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots, $((Get-ChildItem $d -Filter *.mscz).Count) scores"
}




