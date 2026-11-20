# Files of another format imported by the real app, MuseScore Studio 4.7.6, without a window (item L4b of
# docs/LEVE.md): `MuseScore4.exe -o <outDir>/<file>.musicxml <file>` imports each file with the app's default import
# options and exports it as MusicXML, without saving, as the MIDI references of the item L4a were made. The app's
# MuseScore4.ini is backed up first and put back after (the import adds keys to it), and checked by its hash.
# The references go to tests/fixtures/<format>-import/ for tools/leve/compare-musicxml.mjs (--bb, --musedata, ...).
# With -Force, also -f ("ignore warnings reg. score being corrupted"): the score opens as in the app when the user
# answers "open anyway" to its question about a corrupted file, as the engine always opens it (the converter, without
# -f, gives up with exit code 1320).
# With -Charset <name>, the Overture import's character set of Preferences > Import (item L4m): the key Preferences
# writes, added to MuseScore4.ini for this run only, as tools/engine-probe/keys/import-real.ps1 does for its cases.
# Usage: powershell -File tools/leve/import-real.ps1 [-Force] [-Charset <name>] <outDir> <file> [<file> ...]
param([switch]$Force, [string]$Charset = '', [string]$Out, [Parameter(ValueFromRemainingArguments = $true)][string[]]$Files)
$ErrorActionPreference = 'Stop'
$exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
$ini = "$env:APPDATA\MuseScore\MuseScore4.ini"
New-Item -ItemType Directory -Force $Out | Out-Null
$backup = Join-Path $Out 'MuseScore4.ini.backup'
Copy-Item $ini $backup -Force
$hash = (Get-FileHash $ini).Hash
try {
    if ($Charset) {
        $lines = [Collections.Generic.List[string]](Get-Content $ini)
        $lines.Add('')
        $lines.Add('[import]')
        $lines.Add("overture\charset=$Charset")
        Set-Content $ini $lines -Encoding ascii
    }
    foreach ($file in $Files) {
        # -LiteralPath: names such as "[ove3].bdat - beam.ove" (item L4b4) are not wildcards
        $source = (Resolve-Path -LiteralPath $file).Path
        $target = Join-Path (Resolve-Path -LiteralPath $Out).Path (([IO.Path]::GetFileName($source)) + '.musicxml')
        if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target }
        $arguments = @('-o', "`"$target`"", "`"$source`"")
        if ($Force) { $arguments = @('-f') + $arguments }
        $p = Start-Process -FilePath $exe -ArgumentList $arguments -PassThru -WindowStyle Hidden
        # A file the app crashes on could leave it waiting: stopped after 2 minutes.
        $waited = 0
        while (-not $p.HasExited -and $waited -lt 120) { Start-Sleep 1; $waited += 1 }
        $code = if ($p.HasExited) { $p.ExitCode } else { $p.Kill(); 'stopped' }
        "{0} exit={1} written={2}" -f $file, $code, (Test-Path -LiteralPath $target)
    }
} finally {
    Copy-Item $backup $ini -Force
    Remove-Item $backup
    "MuseScore4.ini restored, same hash: {0}" -f ((Get-FileHash $ini).Hash -eq $hash)
}
