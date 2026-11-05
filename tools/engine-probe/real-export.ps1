# Runs the installed MuseScore Studio without a window, exporting positions and page images.
# A score whose last export (.musicxml) exists is skipped, so a stopped run can resume.
# Usage: powershell -File tools/engine-probe/real-export.ps1 <scoresDir> <outDir>
param([string]$Scores, [string]$Out)
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
New-Item -ItemType Directory -Force $Out | Out-Null
foreach ($score in Get-ChildItem $Scores -Filter *.mscz) {
    if (Test-Path (Join-Path $Out "$($score.BaseName).musicxml")) { "$($score.Name) already done"; continue }
    foreach ($ext in 'mpos', 'spos', 'png', 'svg', 'musicxml') {
        $target = Join-Path $Out "$($score.BaseName).$ext"
        $p = Start-Process -FilePath $exe -ArgumentList @('-o', "`"$target`"", "`"$($score.FullName)`"") -PassThru -Wait -WindowStyle Hidden
        "$($score.Name) $ext exit=$($p.ExitCode)"
    }
}
