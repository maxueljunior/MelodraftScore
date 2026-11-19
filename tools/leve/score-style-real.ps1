# Preferences > Score > "Style for full score" in the real app (item L3j of docs/LEVE.md), without a window: files
# opened or imported by MuseScore Studio 4.7.6 and saved as .mscz (MuseScore4.exe -o, which makes its project with
# the same EngravingProject::create as opening a file), once with the line Preferences writes for a style for full
# score (tests/fixtures/import-options/MuseJazz.mss) in MuseScore4.ini and once without it. The files: the case
# "defaultstyle" of tools/engine-probe/keys/import-cases.json (a MusicXML and a MIDI), a score of version 4.7
# (.mscz, its whole style inside), one of 4.4 with no style (.mscx, from MuseScore's tests) and one of 3.01 (.mscx).
# MuseScore4.ini is backed up first and put back after. Writes <outDir>/<case>/<file>.mscz, for
# tools/leve/check-score-style.mjs.
# Usage: powershell -File tools/leve/score-style-real.ps1 <outDir>
param([string]$Out)
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
$ini = "$env:APPDATA\MuseScore\MuseScore4.ini"
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$style = (Join-Path $root 'tests\fixtures\import-options\MuseJazz.mss') -replace '\\', '/'
$files = @(
    'tests\fixtures\import-options\testLayout.xml',
    'tests\fixtures\import-options\human_tempo.mid',
    'tests\fixtures\editor\real-wizard.mscz',
    'tests\fixtures\score-style\dynamics_compound.mscx',
    'tests\fixtures\score-style\testGraceBefore.mscx'
)
New-Item -ItemType Directory -Force $Out | Out-Null
$backup = Join-Path $Out 'MuseScore4.ini.backup'
Copy-Item $ini $backup -Force
try {
    foreach ($case in @('none', 'musejazz')) {
        Copy-Item $backup $ini -Force
        if ($case -eq 'musejazz') {
            Add-Content $ini @('', '[engraving]', "style\defaultStyleFile=$style") -Encoding ascii
        }
        $dir = Join-Path $Out $case
        New-Item -ItemType Directory -Force $dir | Out-Null
        Copy-Item $ini (Join-Path $dir 'settings.ini') -Force
        foreach ($file in $files) {
            $source = Join-Path $root $file
            $target = Join-Path $dir (([IO.Path]::GetFileNameWithoutExtension($file)) + '.mscz')
            if (Test-Path $target) { Remove-Item $target }
            $p = Start-Process -FilePath $exe -ArgumentList @('-o', "`"$target`"", "`"$source`"") -PassThru -Wait -WindowStyle Hidden
            "{0} {1} exit={2} written={3}" -f $case, $file, $p.ExitCode, (Test-Path $target)
        }
    }
} finally {
    Copy-Item $backup $ini -Force
    Remove-Item $backup
}
