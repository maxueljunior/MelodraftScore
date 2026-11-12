# Item 2e3d (Preferences > Score and Import): the real app's dialog, and Parts > Open all with a style for parts.
#   dialog     Edit > Preferences…, the page Score (the sixth, x 560, y 182 + 45 * 5), the page Import (the eleventh: the
#              real app has MIDI mappings, which the web hasn't), its end (the wheel), the Overture list opened
#              (1137,424), Cancel; screenshots of each, to compare the pages and the list with the web's
#   partstyle  real-wizard.mscz, the Parts button, Open all, Ctrl+S (the steps of keys/editor/parts-openall-real.txt,
#              item 5d) with "Style for parts" set to tests/fixtures/import-options/MuseJazz.mss in MuseScore4.ini for
#              this run only; the saved score is <outDir>/partstyle/real-wizard.mscz
# Takes the mouse and keyboard for about a minute each.
# Usage: import-dialog-real.ps1 <outDir> [-cases dialog,partstyle]
param($outDir, [string]$cases = 'dialog,partstyle')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
$style = ("$root\tests\fixtures\import-options\MuseJazz.mss" -replace '\\', '/')
New-Item -ItemType Directory -Force $outDir | Out-Null
foreach ($case in $cases -split ',') {
    $dir = Join-Path $outDir $case
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    New-Item -ItemType Directory -Force $dir | Out-Null
    if ($case -eq 'dialog') {
        # Edit (74,28) and Preferences… (145,597) clicked, as in items 2e3c and 2e3f; Cancel 1410,901
        $steps = 'wait:1500 click:74,28 wait:1000 click:145,597 wait:3000 click:560,407 wait:1500 shot:score ' +
            'click:560,632 wait:1500 shot:import wheel:1100,600:-1200 wait:1000 shot:import-end ' +
            'wheel:1100,600:1200 wait:1000 click:1137,424 wait:1500 shot:overture-list key:esc wait:800 ' +
            'click:1410,901 wait:1000'
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps -workspacesFrom empty *> "$dir\run.log"
    } elseif ($case -eq 'partstyle') {
        $steps = 'click:917,70 wait:2500 click:1091,845 wait:3000 shot:openall key:ctrl+s wait:3000'
        & "$PSScriptRoot\play-real.ps1" $wizard $dir $steps -workspacesFrom empty -ini @('[engraving]', "style\partStyleFile=$style") *> "$dir\run.log"
    }
    "$case`: $((Get-ChildItem $dir -Filter *.png).Count) screenshots, settings.after.ini $(Test-Path "$dir\settings.after.ini")"
}
