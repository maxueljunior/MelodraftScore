# Item 2e3d of docs/PARIDADE.md: Preferences > Import and the default styles of Preferences > Score, in the real app.
# Each case converts its files of tests/fixtures/import-options to .mscz with the installed MuseScore Studio
# (MuseScore4.exe -o, the real app's own import of each format, without a window), with the case's lines added to
# MuseScore4.ini for that case only (the keys and values Preferences writes; the web's dialog is checked to write
# the same in keys/import-check.mjs). MuseScore4.ini is backed up first and put back after each case.
# The cases, their files and their lines are in keys/import-cases.json, which import-check.mjs reads too. A style
# file is named there by its name in tests/fixtures/import-options; here it becomes that file's full path.
# Usage: powershell -File tools/engine-probe/keys/import-real.ps1 <outDir> [-cases a,b]
param([string]$Out, [string]$Cases = '')
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
$ini = "$env:APPDATA\MuseScore\MuseScore4.ini"
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$fixtures = Join-Path $root 'tests\fixtures\import-options'
$all = Get-Content (Join-Path $PSScriptRoot 'import-cases.json') -Raw | ConvertFrom-Json
$wanted = if ($Cases) { $Cases -split ',' } else { @($all.cases.PSObject.Properties.Name) }
New-Item -ItemType Directory -Force $Out | Out-Null
$backup = Join-Path $Out 'MuseScore4.ini.backup'
Copy-Item $ini $backup -Force
try {
    foreach ($name in $wanted) {
        $case = $all.cases.$name
        if (-not $case) { throw "no case $name" }
        Copy-Item $backup $ini -Force
        $lines = [Collections.Generic.List[string]](Get-Content $ini)
        foreach ($section in $case.ini.PSObject.Properties) {
            $lines.Add('')
            $lines.Add("[$($section.Name)]")
            foreach ($l in $section.Value) {
                $lines.Add(($l -replace '\{fixtures\}', ($fixtures -replace '\\', '/')))
            }
        }
        Set-Content $ini $lines -Encoding ascii
        $dir = Join-Path $Out $name
        New-Item -ItemType Directory -Force $dir | Out-Null
        Copy-Item $ini (Join-Path $dir 'settings.ini') -Force
        foreach ($file in $case.files) {
            $source = Join-Path $fixtures $file
            $target = Join-Path $dir (($file -replace '\.[^.]+$', '') + '.mscz')
            if (Test-Path $target) { Remove-Item $target }
            $p = Start-Process -FilePath $exe -ArgumentList @('-o', "`"$target`"", "`"$source`"") -PassThru -Wait -WindowStyle Hidden
            "{0} {1} exit={2} written={3}" -f $name, $file, $p.ExitCode, (Test-Path $target)
        }
    }
} finally {
    Copy-Item $backup $ini -Force
    Remove-Item $backup
}
