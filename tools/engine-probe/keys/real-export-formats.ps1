# Exports scores with the real MuseScore Studio, without a window, to every File > Export format that the
# web version writes (item 2c): MuseScore4.exe -o <name>.<suffix> <score>. -o uses the same writers as the
# Export dialog, with the main score only; a .png or .svg gets one file per page (<name>-1.png ...).
# The settings file is backed up and put back, as -o may write it.
# Usage: real-export-formats.ps1 <outDir> <score> [<score> ...]
# -suffixes mp3,wav,ogg,flac,aac exports other formats instead (the audio formats, item 2c2).
param([Parameter(Mandatory)] [string]$outDir, [string]$suffixes = '', [Parameter(ValueFromRemainingArguments)] [string[]]$scores)
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
$list = if ($suffixes) { $suffixes -split ',' } else { @('pdf', 'png', 'svg', 'mid', 'mxl', 'musicxml', 'xml', 'brf', 'mei', 'mnx', 'lrc') }
New-Item -ItemType Directory -Force $outDir | Out-Null
$settings = "$env:APPDATA\MuseScore\MuseScore4.ini"
Copy-Item $settings "$outDir\settings.backup.ini" -Force
$log = @()
try {
  foreach ($score in $scores) {
    $name = [IO.Path]::GetFileNameWithoutExtension($score)
    foreach ($suffix in $list) {
      $out = Join-Path $outDir "$name.$suffix"
      $p = Start-Process $exe -ArgumentList '-o', "`"$out`"", "`"$score`"" -PassThru -Wait -WindowStyle Hidden
      $files = @(Get-ChildItem $outDir -Filter "$name*.$suffix" | ForEach-Object { $_.Name })
      $log += [pscustomobject]@{ score = $name; suffix = $suffix; exit = $p.ExitCode; files = $files }
      "{0}.{1}: exit {2}, {3}" -f $name, $suffix, $p.ExitCode, ($files -join ' ')
    }
  }
} finally {
  Copy-Item "$outDir\settings.backup.ini" $settings -Force
  $log | ConvertTo-Json -Depth 3 | Set-Content "$outDir\real-export.json" -Encoding utf8
}
