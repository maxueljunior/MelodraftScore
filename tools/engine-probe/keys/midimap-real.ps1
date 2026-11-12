# Item 2e4c (Preferences > MIDI mappings): the real app's page, one run per case, each with screenshots; the app starts
# with a given midi_mappings.xml (play-real.ps1 -midiMappings), and what it left is in <case>/midi_mappings.after.xml,
# its settings in <case>/settings.after.ini. The app is maximized; Edit (74,28) and Preferences… (145,597) are clicked,
# the page MIDI mappings is at 560,497; on it, "MIDI remote control" 745,194, the rows from Rewind at y 301, 42.5 px
# apart (Play 386), "Assign MIDI mapping…" 1115,800, Clear 1283,800, Clear all 1418,800; OK 1231,901, Cancel 1410,901,
# Reset preferences 526,901.
# Cases (the file the app starts with in brackets; mapped = tests/fixtures/midi/mappings/mapped.xml, Play on the note
# C4 (60) and Toggle 'Loop playback' on CC 64):
#   page      [none]   the page, and the list scrolled to its end; Cancel
#   ok        [none]   the page, OK: the file the app writes with no mapping
#   mapped    [mapped] the page with the two mappings, Play selected, the Assign dialog opened (no MIDI device here)
#                      and closed with Esc; OK with nothing changed
#   clear     [mapped] Play selected, Clear, OK
#   clearall  [mapped] Clear all, OK
#   uncheck   [none]   "MIDI remote control" unchecked, OK
#   reset     [mapped] Reset preferences, the question answered Reset (1035,637; Enter is Cancel, the default), then the page again
#   effect    [none]   real-wizard.mscz: the keys of the actions that midimap-check.mjs "effect" maps to MIDI keys,
#                      saved with Ctrl+S (<case>/real-wizard.mscz)
# Takes the mouse and keyboard for about a minute per case.
# Usage: midimap-real.ps1 <outDir> [-cases a,b]
param($outDir, [string[]]$cases = @('page', 'ok', 'mapped', 'clear', 'clearall', 'uncheck', 'reset', 'effect'))
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
$mapped = "$root\tests\fixtures\midi\mappings\mapped.xml"
$open = 'wait:1500 click:74,28 wait:1000 click:145,597 wait:3000 click:560,497 wait:1500'
$ok = 'click:1231,901 wait:1500'
$cancel = 'click:1410,901 wait:1000'
$steps = @{
    'page'     = @('none', "$open shot:page wheel:1100,600:-1200 wait:1000 shot:page-end $cancel")
    'ok'       = @('none', "$open shot:page $ok")
    'mapped'   = @($mapped, "$open shot:page click:900,386 wait:800 shot:selected click:1115,800 wait:1500 shot:assign screen:assign-screen key:esc wait:1000 shot:closed $ok")
    'clear'    = @($mapped, "$open click:900,386 wait:800 click:1283,800 wait:800 shot:cleared $ok")
    'clearall' = @($mapped, "$open click:1418,800 wait:800 shot:cleared $ok")
    'uncheck'  = @('none', "$open click:745,194 wait:800 shot:unchecked $ok")
    'reset'    = @($mapped, "$open shot:page click:526,901 wait:1500 screen:question click:1035,637 wait:2000 shot:after-reset screen:after-reset-screen $cancel")
    # The actions of the mapped keys of midimap-check.mjs "effect", by their keys and buttons: the Flute's first rest,
    # the note input button (note-input, no key), 4 (pad-note-8), C D, . (pad-dot), E, T (tie), 0 (rest), Ctrl+Z
    # (undo), F, Esc, Ctrl+S
    'effect'   = @('none', "wait:1500 click:834,461 wait:300 click:70,120 wait:500 type:4 type:cd type:. type:e key:t type:0 key:ctrl+z type:f key:esc wait:500 shot:notes key:ctrl+s wait:3000")
}
New-Item -ItemType Directory -Force $outDir | Out-Null
foreach ($case in ($cases -join ',').Split(',')) {
    $dir = "$outDir\$case"
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    New-Item -ItemType Directory -Force $dir | Out-Null
    $file, $s = $steps[$case]
    & "$PSScriptRoot\play-real.ps1" $wizard $dir $s -workspacesFrom empty -midiMappings $file *> "$dir\run.log"
    "$case : $((Get-ChildItem $dir -Filter *.png).Count) screenshots, after file: $(Test-Path "$dir\midi_mappings.after.xml")"
}
