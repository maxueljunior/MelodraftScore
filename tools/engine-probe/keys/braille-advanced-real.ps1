# Item 2e3e (Preferences > Braille and Advanced): the real app.
#   advanced   Edit > Preferences…, the page Advanced (the fourteenth: the real app has MIDI mappings, which the web
#              hasn't; x 560, y 182 + 45 * 13), its list from the top to the end (the wheel, a screenshot each step); Cancel
#   advanced-change  the same page: Palette scale's up arrow twice, Smooth panning and "Export invisible elements to
#              MusicXML" ticked, OK; what the app wrote is settings.after.ini
#   advanced-reset   Palette scale 2, Smooth panning and "Create backup…" changed in MuseScore4.ini for this run only;
#              "Reset to default" and OK; settings.after.ini
#   braille    the page Braille (the fifteenth), with "Show braille panel" on for this run only (else the lists are
#              grey), and its two lists opened; Cancel
#   panel-<n>  <score> (tests/fixtures/braille/lyrics-tables.mscz) with the Braille panel on and the lyrics table of
#              keys/braille-cases.json's case <n>, both in MuseScore4.ini for this run only; the first note of the flute
#              clicked (the panel shows the first measure and the lyrics under it) and the fourth (the second measure),
#              with a screenshot each, which braille-advanced-check.mjs reads dot by dot (braille-dots.mjs): the panel's
#              keys go to braille input (Ctrl+A and Ctrl+C too), it has no context menu, and its text doesn't reach UI
#              Automation. (File > Export > Braille writes no lyrics, Braille::write: the table only changes the panel.)
# Takes the mouse and keyboard for about a minute each.
# Usage: braille-advanced-real.ps1 <outDir> [-cases advanced,braille,panel-pt] [-score <file.mscz>]
param($outDir, [string]$cases = 'advanced,braille', [string]$score = '')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
if (-not $score) { $score = "$root\tests\fixtures\braille\lyrics-tables.mscz" }
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
$casesFile = Get-Content "$PSScriptRoot\braille-cases.json" -Raw | ConvertFrom-Json
New-Item -ItemType Directory -Force $outDir | Out-Null
# Edit (74,28) and Preferences… (145,597) clicked, as in items 2e3c, 2e3d and 2e3f; Cancel 1410,901, OK 1231,901
$prefs = 'wait:1500 click:74,28 wait:1000 click:145,597 wait:3000'
foreach ($case in $cases -split ',') {
    $dir = Join-Path $outDir $case
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    New-Item -ItemType Directory -Force $dir | Out-Null
    if ($case -eq 'advanced') {
        $steps = "$prefs click:560,767 wait:1500 shot:advanced-0 " +
            'wheel:1200,600:-360 wait:800 shot:advanced-1 wheel:1200,600:-360 wait:800 shot:advanced-2 ' +
            'wheel:1200,600:-1200 wait:800 shot:advanced-end click:1410,901 wait:1000'
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps -workspacesFrom empty *> "$dir\run.log"
    } elseif ($case -eq 'advanced-change') {
        # Palette scale's up arrow 1428,310; Smooth panning 1297,360; Export invisible elements 1297,785
        $steps = "$prefs click:560,767 wait:1500 click:1428,310 wait:400 click:1428,310 wait:400 click:1297,360 wait:400 " +
            'click:1297,785 wait:600 shot:changed click:1231,901 wait:1500'
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps -workspacesFrom empty *> "$dir\run.log"
    } elseif ($case -eq 'advanced-reset') {
        # Reset to default 815,200
        $steps = "$prefs click:560,767 wait:1500 shot:before click:815,200 wait:800 shot:reset click:1231,901 wait:1500"
        $ini = @('[application]', 'paletteScale=2', 'playback\smoothPan=true', '[project]', 'createBackupBeforeSaving=false')
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps -workspacesFrom empty -ini $ini *> "$dir\run.log"
    } elseif ($case -eq 'braille') {
        # The table's list 1137,372 (opened, then the wheel in it), the interval direction's list 1137,424
        $steps = "$prefs click:560,812 wait:1500 shot:braille click:1137,372 wait:1500 shot:tables " +
            'wheel:1137,600:-600 wait:800 shot:tables-scrolled key:esc wait:600 click:1137,424 wait:1200 shot:directions ' +
            'key:esc wait:600 click:1410,901 wait:1000'
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps -workspacesFrom empty -ini @('[score]', 'braille\status=true') *> "$dir\run.log"
    } elseif ($case -like 'panel-*') {
        $name = $case.Substring(6)
        $entry = $casesFile.cases.$name
        if (-not $entry) { throw "no case $name in braille-cases.json" }
        $steps = 'wait:2500 click:817,477 wait:1500 shot:measure1 click:936,463 wait:1500 shot:measure2 key:esc wait:500'
        $ini = @('[score]', 'braille\status=true', "braille\table=$($entry.table)")
        & "$PSScriptRoot\play-real.ps1" $score $dir $steps -workspacesFrom empty -ini $ini *> "$dir\run.log"
    }
    "$case`: $((Get-ChildItem $dir -Filter *.png).Count) screenshots, settings.after.ini $(Test-Path "$dir\settings.after.ini")"
}
