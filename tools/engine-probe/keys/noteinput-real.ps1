# Item 2e3b (Preferences > Note input and Percussion): the real app with each option set in MuseScore4.ini for that
# run only (play-real.ps1 -ini, the same keys the web's dialog writes, checked by keys/noteinput-check.mjs "dialog"),
# the same keys as keys/noteinput-check.mjs, screenshots, and the score saved with Ctrl+S (<outDir>\<case>\<score>.mscz).
# One run per case, in <outDir>\<case>. Takes the mouse and keyboard for a few minutes.
# Usage: noteinput-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @())
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
$drums = "$root\tests\fixtures\playback\drums.mscz"
# real-wizard.mscz: the Flute's first rest in the maximized window (as keys/editor/keys-real.txt)
$rest = 'click:834,461 wait:300'
# N, a quarter, C, then "." (augmentation dot), D, Shift+S (staccato), E, F, Esc; Ctrl+D on the last note, f, Esc, Esc
$notes = "$rest key:n type:5 type:c.d key:shift+s type:ef key:esc wait:500 key:ctrl+d wait:800 type:f key:esc key:esc wait:500 shot:notes key:ctrl+s wait:3000"
# The default input mode: N is "note-input-by-note-name" (shortcuts.xml), always by note name; the default mode is
# what a duration typed on a selected rest starts (NotationActionController::startNoteInput), and the toolbar's pen.
# The rest selected, then 5 5 4 (by duration: two quarters and an eighth at the cursor's pitch), D, 6, a shot of the
# cursor (by duration: the "ruler" above the staff, unless useNoteInputCursorInInputByDuration), Esc
$duration = "$rest type:554 type:d type:6 wait:500 shot:cursor key:esc wait:500 key:ctrl+s wait:3000"
# A C two octaves up (out of the flute's range), Esc, Esc (nothing selected), a shot
$range = "$rest key:n type:5 type:c key:ctrl+up key:ctrl+up key:esc wait:300 key:esc wait:800 shot:range"
# drums.mscz: the first bass drum note selected, N, Esc (note input ends, the note stays selected), Esc (nothing)
$perc = 'wait:1500 shot:00-open click:800,494 wait:1500 shot:01-select key:n wait:1500 shot:02-input key:esc wait:1500 shot:03-esc key:esc wait:1500 shot:04-none'
$all = [ordered]@{
  'notes'          = @{ score = $wizard; ini = @(); steps = $notes }
  'notesprev'      = @{ score = $wizard; ini = @('[score]', 'addAccidentalDotsArticulationsToNextNoteEntered=false', 'dynamicsApplyToAllVoices=false'); steps = $notes }
  'durationname'   = @{ score = $wizard; ini = @(); steps = $duration }
  'duration'       = @{ score = $wizard; ini = @('[score]', 'defaultInputMethod=BY_DURATION'); steps = $duration }
  'durationcursor' = @{ score = $wizard; ini = @('[score]', 'defaultInputMethod=BY_DURATION', '[ui]', 'canvas\useNoteInputCursorInInputByDuration=true'); steps = $duration }
  'range'          = @{ score = $wizard; ini = @(); steps = $range }
  'rangeoff'       = @{ score = $wizard; ini = @('[score]', 'note\warnPitchRange=false'); steps = $range }
  'percdefault'    = @{ score = $drums; ini = @(); steps = $perc }
  'percinput'      = @{ score = $drums; ini = @('[ui]', 'percussionPanelAutoShowMode=1'); steps = $perc }
  'percnever'      = @{ score = $drums; ini = @('[ui]', 'percussionPanelAutoShowMode=2'); steps = $perc }
  'percnoclose'    = @{ score = $drums; ini = @('[ui]', 'autoClosePercussionPanel=false'); steps = $perc }
  'perclegacy'     = @{ score = $drums; ini = @('[ui]', 'useNewPercussionPanel=false'); steps = $perc }
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $case = $all[$c]
  & "$PSScriptRoot\play-real.ps1" $case.score $d $case.steps -ini $case.ini -workspacesFrom empty *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots, $((Get-ChildItem $d -Filter *.mscz).Count) scores"
}
