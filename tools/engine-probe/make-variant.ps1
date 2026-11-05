# Copies a score, applying one regular-expression replacement to its .mscx files.
# Each variant tests one suspected cause of a difference between the real app and the web build.
# Usage: powershell -File tools/engine-probe/make-variant.ps1 <in.mscz> <out.mscz> <pattern> [replacement]
param([string]$In, [string]$Out, [string]$Pattern, [string]$Replacement = '')
Add-Type -AssemblyName System.IO.Compression.FileSystem
Copy-Item $In $Out -Force
$zip = [IO.Compression.ZipFile]::Open((Resolve-Path $Out).Path, 'Update')
$utf8 = New-Object Text.UTF8Encoding($false)
$changed = 0
foreach ($entry in @($zip.Entries | Where-Object { $_.FullName -match '\.mscx$' })) {
    $reader = New-Object IO.StreamReader($entry.Open(), $utf8)
    $text = $reader.ReadToEnd()
    $reader.Close()
    $changed += ([regex]::Matches($text, $Pattern)).Count
    $name = $entry.FullName
    $entry.Delete()
    $writer = New-Object IO.StreamWriter($zip.CreateEntry($name).Open(), $utf8)
    $writer.Write([regex]::Replace($text, $Pattern, $Replacement))
    $writer.Close()
}
$zip.Dispose()
"$(Split-Path $Out -Leaf): replaced $changed matches"
