# Item 2e4 (Preferences > Audio & MIDI, MIDI mappings, and Note input > MIDI devices): the real app's pages, one run per
# case, each with screenshots and Cancel at the end (settings.after.ini shows what was written). The app is maximized;
# the pages are at x 560, y 182 + 45 * n (Note input 362, Audio & MIDI 452, MIDI mappings 497); Cancel 1410,901.
# Edit (74,28) and Preferences… (145,597) are clicked, as in items 2e3c and 2e3f.
# Cases:
#   pages      Audio & MIDI, MIDI mappings, and Note input scrolled to its end (the MIDI devices section)
#   inbox      Audio & MIDI with the MIDI input box opened (INBOX=x,y, the box; 1137,489 in the first screenshot)
#   outbox     Audio & MIDI with the MIDI output box opened (OUTBOX=x,y; 1137,541)
#   devbox     Audio & MIDI with the audio device box opened (DEVBOX=x,y)
#   bufbox     Audio & MIDI with the buffer size box opened (BUFBOX=x,y)
#   midisection  Note input scrolled to its MIDI devices section, closed and with "Real-time input modes" opened
#   notes      real-wizard.mscz: the Flute's first rest, N, 5 (a quarter), C D E F, Esc, Ctrl+S: what the web's MIDI
#              notes are compared with (midi-check.mjs sends the same pitches from a MIDI keyboard)
#   notesup    the same with C, Up (C sharp), D, E, F
# Takes the mouse and keyboard for about a minute per case.
# Usage: midi-real.ps1 <outDir> [-cases a,b] [-ini a,b]
param($outDir, [string[]]$cases = @('pages'), [string[]]$ini = @())
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
$open = 'wait:1500 click:74,28 wait:1000 click:145,597 wait:3000'
$cancel = 'click:1410,901 wait:1000'
function box($name, $default) { $v = [Environment]::GetEnvironmentVariable($name); if ($v) { $v } else { $default } }
$steps = @{
    'pages'  = "$open click:560,452 wait:1500 shot:audiomidi click:560,497 wait:1500 shot:midimappings click:560,362 wait:1500 wheel:1100,600:-1200 wait:800 wheel:1100,600:-1200 wait:1200 shot:noteinput-end $cancel"
    'inbox'  = "$open click:560,452 wait:1500 click:$(box 'INBOX' '1137,489') wait:1200 shot:inbox key:esc wait:600 $cancel"
    'outbox' = "$open click:560,452 wait:1500 click:$(box 'OUTBOX' '1137,541') wait:1200 shot:outbox key:esc wait:600 $cancel"
    'devbox' = "$open click:560,452 wait:1500 click:$(box 'DEVBOX' '1137,296') wait:1200 shot:devbox key:esc wait:600 $cancel"
    'bufbox' = "$open click:560,452 wait:1500 click:$(box 'BUFBOX' '1137,348') wait:1200 shot:bufbox key:esc wait:600 $cancel"
    'midisection' = "$open click:560,362 wait:1500 wheel:1100,600:$(box 'MIDIWHEEL' '-120') wait:1200 shot:midisection click:$(box 'REALTIME' '826,473') wait:1200 shot:midisection-realtime $cancel"
    'notes'   = "wait:1500 click:834,461 wait:300 key:n type:5 type:cdef key:esc wait:500 shot:notes key:ctrl+s wait:3000"
    'notesup' = "wait:1500 click:834,461 wait:300 key:n type:5 type:c key:up type:def key:esc wait:500 shot:notes key:ctrl+s wait:3000"
}
New-Item -ItemType Directory -Force $outDir | Out-Null
foreach ($case in ($cases -join ',').Split(',')) {
    $dir = "$outDir\$case"
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    New-Item -ItemType Directory -Force $dir | Out-Null
    if ($ini.Count) {
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps[$case] -workspacesFrom empty -ini $ini *> "$dir\run.log"
    } else {
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps[$case] -workspacesFrom empty *> "$dir\run.log"
    }
    "$case : $((Get-ChildItem $dir -Filter *.png).Count) screenshots"
}
