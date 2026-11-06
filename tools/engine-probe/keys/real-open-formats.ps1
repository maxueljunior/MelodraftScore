# Converts every file in a folder to .mscz with the installed MuseScore Studio, without a window.
# This is the real app's import of each format, to compare with what the web version saves after
# opening the same file (open-formats.mjs).
# Usage: powershell -File tools/engine-probe/keys/real-open-formats.ps1 <fixturesDir> <outDir>
param([string]$Fixtures, [string]$Out)
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
New-Item -ItemType Directory -Force $Out | Out-Null
foreach ($file in Get-ChildItem $Fixtures -File) {
    # The web saves an import under the file's name without its suffix, so the same name here.
    $name = $file.Name -replace '\.[^.]+$', ''
    $target = Join-Path $Out "$name.mscz"
    $p = Start-Process -FilePath $exe -ArgumentList @('-o', "`"$target`"", "`"$($file.FullName)`"") -PassThru -Wait -WindowStyle Hidden
    "{0} exit={1} written={2}" -f $file.Name, $p.ExitCode, (Test-Path $target)
}
