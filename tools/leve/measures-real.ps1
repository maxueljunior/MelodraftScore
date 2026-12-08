# Item L10b (Add > Measures, Frames and Image; Tools > Measures; Remove selected range; Remove empty trailing measures):
# the real MuseScore Studio 4.7.6 does the steps of tools/leve/check-measures.mjs's STEPS on
# tests/fixtures/note-input/recorded.mscz, one after the other in one run, and saves the score after each step with
# File > Save as to <outDir>\sNN.mscz. The app starts with tests/fixtures/measures/shortcuts.xml (play-real.ps1
# -shortcuts): every action as by default, plus Ctrl+Alt+Shift and a letter for the ones that have no key (and for
# Ins and Ctrl+Ins, which play-real.ps1 has no key name for). "find:N" is the recorder's way to select measure N (Esc,
# Esc, Ctrl+F, the number, Enter), as tools/record-note-input.ps1's GoToBar.
#   measures-real.ps1 <outDir>
param($outDir)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\.."
$play = "$root\tools\engine-probe\keys\play-real.ps1"
$ini = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0',
  '[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1')
$image = "$root\tests\fixtures\note-input\paste-image.png"
# The keys of tests/fixtures/measures/shortcuts.xml
$keys = @{
  'insert-measure' = 'ctrl+alt+shift+m'; 'insert-measures' = 'ctrl+alt+shift+n'; 'insert-measures-after-selection' = 'ctrl+alt+shift+a'
  'insert-measures-at-start-of-score' = 'ctrl+alt+shift+s'; 'append-measure' = 'ctrl+b'; 'append-measures' = 'alt+shift+b'
  'insert-hbox' = 'ctrl+alt+shift+h'; 'insert-vbox' = 'ctrl+alt+shift+v'; 'insert-textframe' = 'ctrl+alt+shift+t'
  'insert-fretframe' = 'ctrl+alt+shift+f'; 'append-hbox' = 'ctrl+alt+shift+b'; 'append-vbox' = 'ctrl+alt+shift+g'
  'append-textframe' = 'ctrl+alt+shift+x'; 'append-fretframe' = 'ctrl+alt+shift+k'; 'split-measure' = 'ctrl+alt+shift+p'
  'join-measures' = 'ctrl+alt+shift+j'; 'del-empty-measures' = 'ctrl+alt+shift+d'; 'add-image' = 'ctrl+alt+shift+i'
  'time-delete' = 'ctrl+delete'; 'notation-move-right' = 'right'; 'select-next-measure' = 'ctrl+shift+right'
}
$steps = (Get-Content "$root\tests\fixtures\measures\steps.json" -Raw | ConvertFrom-Json)
if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force $outDir | Out-Null
$out = (Resolve-Path $outDir).Path
# (the promotional window and the update question, if they show, are closed by their buttons; never by Enter, which
# opens the promotion in the browser: item L10a)
$run = 'wait:4000 shot:00-opened'
$n = 0
foreach ($step in $steps) {
  $n++
  $name = 's{0:d2}' -f $n
  foreach ($token in $step.keys) {
    if ($token -like 'find:*') {
      $run += " key:esc key:esc key:ctrl+f wait:400 key:ctrl+a type:$($token -replace 'find:', '') wait:400 key:enter wait:700"
    } elseif ($token -like 'count:*') {
      # the dialog that asks how many: its field has the focus, its 1 selected
      $run += " wait:1200 shot:$name-dialog type:$($token -replace 'count:', '') wait:300 key:enter wait:1000"
    } elseif ($token -eq 'image') {
      $run += " wait:2000 screen:$name-file text:$image wait:500 key:enter wait:2000"
    } else {
      $run += " key:$($keys[$token]) wait:900"
    }
  }
  $run += " shot:$name key:ctrl+shift+s wait:2500 text:$out\$name.mscz wait:500 key:enter wait:3500"
}
& $play "$root\tests\fixtures\note-input\recorded.mscz" $out $run -ini $ini -shortcuts "$root\tests\fixtures\measures\shortcuts.xml" *> "$out\run.log"
"$((Get-ChildItem $out -Filter 's*.mscz').Count) scores saved, of $($steps.Count)"
