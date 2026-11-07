# Exports scores to MP4 with the real MuseScore Studio, without a window (item 2c3):
# MuseScore4.exe --score-video -o <name>.mp4 <score> [extra options, such as --resolution 720p --fps 30].
# The desktop app finds FFmpeg only in the folder of its setting "ffmpegLibsDir" (Preferences > Video) or
# in the folders the FFmpeg installers register; this computer has neither. So the setting is pointed, for
# this run only, at a shared FFmpeg build (the DLLs the handbook tells users to download), and the
# settings file is backed up and put back afterwards.
# Usage: real-export-video.ps1 <outDir> <ffmpeg bin dir> <score> [<score> ...] [-extra "--fps 30"] [-suffix name]
param([Parameter(Mandatory, Position = 0)] [string]$outDir, [Parameter(Mandatory, Position = 1)] [string]$ffmpegDir, [string]$extra = '',
      [string]$suffix = '', [Parameter(ValueFromRemainingArguments)] [string[]]$scores)
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
New-Item -ItemType Directory -Force $outDir | Out-Null
$settings = "$env:APPDATA\MuseScore\MuseScore4.ini"
Copy-Item $settings "$outDir\settings.backup.ini" -Force
$log = @()
try {
  $dir = (Resolve-Path $ffmpegDir).Path -replace '\\', '/'
  $lines = Get-Content $settings
  $out = New-Object System.Collections.Generic.List[string]
  $done = $false
  foreach ($l in $lines) {
    if ($l -match '^ffmpegLibsDir=') { continue }
    $out.Add($l)
    if (-not $done -and $l -eq '[application]') { $out.Add("ffmpegLibsDir=$dir"); $done = $true }
  }
  if (-not $done) { $out.Add('[application]'); $out.Add("ffmpegLibsDir=$dir") }
  Set-Content $settings $out -Encoding utf8
  foreach ($score in $scores) {
    $name = [IO.Path]::GetFileNameWithoutExtension($score) + $suffix
    $file = Join-Path $outDir "$name.mp4"
    $argList = @('--score-video', '-o', "`"$file`"") + ($extra -split ' ' | Where-Object { $_ }) + @("`"$score`"")
    $t = [Diagnostics.Stopwatch]::StartNew()
    $p = Start-Process $exe -ArgumentList $argList -PassThru -Wait -WindowStyle Hidden
    $size = if (Test-Path $file) { (Get-Item $file).Length } else { -1 }
    $log += [pscustomobject]@{ score = $name; exit = $p.ExitCode; bytes = $size; seconds = [math]::Round($t.Elapsed.TotalSeconds, 1); extra = $extra }
    "{0}: exit {1}, {2} bytes, {3:n1} s" -f $name, $p.ExitCode, $size, $t.Elapsed.TotalSeconds
  }
} finally {
  Copy-Item "$outDir\settings.backup.ini" $settings -Force
  $log | ConvertTo-Json -Depth 3 | Set-Content "$outDir\real-export-video$($suffix).json" -Encoding utf8
}
