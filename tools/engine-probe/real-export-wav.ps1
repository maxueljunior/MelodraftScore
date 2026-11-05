# Exports a score's audio with the installed MuseScore Studio, without a window, with some playback
# settings changed for that run only: they go into the [application] section of MuseScore4.ini,
# which is backed up first and put back afterwards. The playback settings are the ones the menu of
# the playback toolbar changes (NotationConfiguration):
#   playback\metronomeEnabled  playback\countInEnabled  playback\playRepeats  playback\playChordSymbols
# Usage: real-export-wav.ps1 <score.mscz> <out.wav> ["playback\metronomeEnabled=true" ...]
param([string]$Score, [string]$Out, [Parameter(ValueFromRemainingArguments = $true)][string[]]$Settings)
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
$ini = "$env:APPDATA\MuseScore\MuseScore4.ini"
$backup = "$Out.ini-backup"
Copy-Item $ini $backup -Force
try {
  if ($Settings) {
    $lines = [Collections.Generic.List[string]](Get-Content $ini)
    $at = $lines.IndexOf('[application]')
    if ($at -lt 0) { $lines.Add(''); $lines.Add('[application]'); $at = $lines.Count - 1 }
    foreach ($s in $Settings) { $lines.Insert(++$at, $s) }
    Set-Content $ini $lines -Encoding ascii
  }
  $p = Start-Process -FilePath $exe -ArgumentList @('-o', "`"$Out`"", "`"$Score`"") -PassThru -Wait -WindowStyle Hidden
  "exit=$($p.ExitCode) $Out"
} finally {
  Copy-Item $backup $ini -Force
  Remove-Item $backup
}
