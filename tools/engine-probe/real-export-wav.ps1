# Exports a score's audio with the installed MuseScore Studio, without a window, with some playback
# settings changed for that run only: they go into the [application] section of MuseScore4.ini,
# which is backed up first and put back afterwards. The playback settings are the ones the menu of
# the playback toolbar changes (NotationConfiguration):
#   playback\metronomeEnabled  playback\countInEnabled  playback\playRepeats  playback\playChordSymbols
# A setting written as "[section]key=value" goes into that section instead (item 2e4d: the low-pass filter of
# Preferences > Audio & MIDI is "[synthesizer]useSoundFontLowPassFilter=false").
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
    foreach ($s in $Settings) {
      $section = '[application]'
      if ($s -match '^(\[[^\]]+\])(.*)$') { $section = $Matches[1]; $s = $Matches[2] }
      $at = $lines.IndexOf($section)
      if ($at -lt 0) { $lines.Add(''); $lines.Add($section); $at = $lines.Count - 1 }
      $lines.Insert($at + 1, $s)
    }
    Set-Content $ini $lines -Encoding ascii
  }
  $p = Start-Process -FilePath $exe -ArgumentList @('-o', "`"$Out`"", "`"$Score`"") -PassThru -Wait -WindowStyle Hidden
  "exit=$($p.ExitCode) $Out"
} finally {
  Copy-Item $backup $ini -Force
  Remove-Item $backup
}
