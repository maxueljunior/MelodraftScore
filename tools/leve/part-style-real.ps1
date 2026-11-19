# Preferences > Score > "Style for parts" in the real app (item L3h of docs/LEVE.md), without a window: the parts of
# tests/fixtures/editor/real-wizard.mscz, which has none made yet, made by MuseScore Studio 4.7.6 itself
# (--score-parts-pdf and --score-parts make every part not made yet, BackendApi::allExcerpts, the same
# MasterScore::initExcerpt as Parts > Open all), once with the line Preferences writes for a style for parts
# (tests/fixtures/import-options/MuseJazz.mss) in MuseScore4.ini and once without it. MuseScore4.ini is backed up
# first and put back after. Writes <outDir>/<case>/real-wizard.json (the PDFs) and real-wizard-parts.json (each part
# as an .mscz), for tools/leve/check-part-style.mjs.
# Usage: powershell -File tools/leve/part-style-real.ps1 <outDir>
param([string]$Out)
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
$ini = "$env:APPDATA\MuseScore\MuseScore4.ini"
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$score = Join-Path $root 'tests\fixtures\editor\real-wizard.mscz'
$style = (Join-Path $root 'tests\fixtures\import-options\MuseJazz.mss') -replace '\\', '/'
New-Item -ItemType Directory -Force $Out | Out-Null
$backup = Join-Path $Out 'MuseScore4.ini.backup'
Copy-Item $ini $backup -Force
try {
    foreach ($case in @('none', 'musejazz')) {
        Copy-Item $backup $ini -Force
        if ($case -eq 'musejazz') {
            Add-Content $ini @('', '[engraving]', "style\partStyleFile=$style") -Encoding ascii
        }
        $dir = Join-Path $Out $case
        New-Item -ItemType Directory -Force $dir | Out-Null
        Copy-Item $ini (Join-Path $dir 'settings.ini') -Force
        foreach ($run in @(@('--score-parts-pdf', 'real-wizard.json'), @('--score-parts', 'real-wizard-parts.json'))) {
            $target = Join-Path $dir $run[1]
            if (Test-Path $target) { Remove-Item $target }
            $p = Start-Process -FilePath $exe -ArgumentList @($run[0], "`"$score`"", '-o', "`"$target`"") -PassThru -Wait -WindowStyle Hidden
            "{0} {1} exit={2} written={3}" -f $case, $run[0], $p.ExitCode, (Test-Path $target)
        }
    }
} finally {
    Copy-Item $backup $ini -Force
    Remove-Item $backup
}
