# File > Print in the real MuseScore Studio (item 2d): for each score, Ctrl+P, the system's print dialog
# with its default printer, Print, and the path typed into "Save Print Output As". The printer must be
# "Microsoft Print to PDF", the default on this computer: the script checks, and stops otherwise, so
# nothing goes to a real printer. It changes no printer setting.
# Windows 11 shows the print dialog in explorer ("Printing from Win32 application - Print"); the click on
# Print is at its place on a 1920 x 1080 screen with the app maximized (print-dialog.png).
# The result, <outDir>\<score>.pdf, is what the real app sends to the printer: compare it with
# compare-print.mjs. Screenshots of each dialog go to <outDir>\<score>\.
# Usage: real-print.ps1 <outDir> <score.mscz> [<score.mscz> ...]
param([Parameter(Mandatory)]$outDir, [Parameter(Mandatory, ValueFromRemainingArguments)][string[]]$scores)
$ErrorActionPreference = 'Stop'

$default = Get-CimInstance Win32_Printer | Where-Object Default
if ($default.Name -ne 'Microsoft Print to PDF') { throw "The default printer is '$($default.Name)', not Microsoft Print to PDF: not printing" }

New-Item -ItemType Directory -Force $outDir | Out-Null
$outDir = (Resolve-Path $outDir).Path
foreach ($score in $scores) {
  $name = [IO.Path]::GetFileNameWithoutExtension($score)
  $dir = Join-Path $outDir $name
  New-Item -ItemType Directory -Force $dir | Out-Null
  $pdf = Join-Path $outDir "$name.pdf"
  Remove-Item $pdf -ErrorAction SilentlyContinue
  $steps = "wait:2000 key:ctrl+p wait:5000 screen:print-dialog click:1098,905 wait:5000 screen:save-dialog key:ctrl+a text:$pdf wait:500 screen:save-typed key:enter wait:8000 screen:after"
  & "$PSScriptRoot\play-real.ps1" (Resolve-Path $score).Path $dir $steps -allow explorer, splwow64, PrintIsolationHost, PrintDialog -allowTitle 'Print|Save'
  if (Test-Path $pdf) { "$name.pdf: $((Get-Item $pdf).Length) bytes" } else { "$name.pdf: not written" }
}
