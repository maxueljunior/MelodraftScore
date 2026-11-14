# Item 2e5b2 (Edit > Preferences > Folders: Scores and Styles): where the real app's file dialogs start, with the user's
# Scores and Styles folders given in MuseScore4.ini for the run only ([application] paths\myScores and paths\myStyles,
# the keys the Folders page writes), each dialog's folder and file name read by dialog-folder.ps1 (<step>.dialog.json)
# and screenshots of the screen, in <outDir>\<case>. keys/folders-start-check.mjs does the same on the web.
#   start   no score: File > Open (Ctrl+O); a new score (General > Treble Clef): its first save (Ctrl+S), Save as;
#           Format > Load style and Save style (an online promotion the app showed once covered these two: see style).
#           Esc closes each dialog.
#   last    as start, with paths\lastOpenedProjectsPath (the folder of the last score opened through File > Open): Ctrl+O
#   opened  a score from a file (Other\base.mscz, copied into the case's folder by play-real.ps1): Save as
#   style   real-keys.mscz: Format > Load style, MuseJazz.mss (copied into the case's Styles folder) typed into the
#           dialog, Ctrl+S (the case's real-keys.mscz); Format > Save style to Styles\saved.mss
# The welcome screen is off and a first save goes straight to the system's file dialog ([project]
# shouldAskSaveLocationType=false), as in templates-real.ps1, whose positions (maximized, 125 %) are used for the
# new score. Takes the mouse and keyboard for about a minute per case.
# Usage: folders-start-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"]
param($outDir, [string[]]$cases = @(), [string]$steps = '')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$keys = "$root\tests\fixtures\editor\real-keys.mscz"
$base = "$root\tests\fixtures\note-input\base.mscz"
$jazz = "$root\tests\fixtures\import-options\MuseJazz.mss"
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=0')
$save = @('[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1')
# A new score: File > New, the tab "Create from template", General > Treble Clef (the first), Done (the window as this
# computer shows it now, maximized at 100 %)
$newScore = 'key:ctrl+n wait:4000 click:1047,272 wait:2500 click:567,355 wait:1500 click:830,401 wait:2500 click:1398,813 wait:6000'
$all = [ordered]@{
  'start'  = "wait:6000 key:ctrl+o wait:3000 dialog:01-open screen:01-open key:esc wait:1500 " +
             "$newScore shot:02-new key:ctrl+s wait:3000 dialog:03-save-new screen:03-save-new key:esc wait:1500 " +
             "key:ctrl+shift+s wait:3000 dialog:04-saveas-new screen:04-saveas-new key:esc wait:1500 " +
             "key:alt+o wait:900 shot:05-format key:l wait:3000 dialog:06-load-style screen:06-load-style key:esc wait:1500 " +
             "key:alt+o wait:900 key:a wait:3000 dialog:07-save-style screen:07-save-style key:esc wait:1500"
  'last'   = "wait:6000 key:ctrl+o wait:3000 dialog:01-open screen:01-open key:esc wait:1500"
  'opened' = "wait:6000 key:esc key:ctrl+shift+s wait:3000 dialog:01-saveas screen:01-saveas key:esc wait:1500"
  'style'  = "wait:6000 key:esc key:alt+o wait:900 key:l wait:3000 dialog:01-load-style text:MuseJazz.mss wait:500 key:enter wait:4000 shot:02-loaded " +
             "key:ctrl+s wait:3000 key:alt+o wait:900 key:a wait:3000 dialog:03-save-style text:saved.mss wait:500 key:enter wait:3000 shot:04-saved"
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d, "$d\Scores", "$d\Styles", "$d\Other" | Out-Null
  Copy-Item $base "$d\Other\base.mscz"
  Copy-Item $jazz "$d\Styles\MuseJazz.mss"
  $paths = @("paths\myScores=$("$d\Scores" -replace '\\', '/')", "paths\myStyles=$("$d\Styles" -replace '\\', '/')")
  # The folder of the last score opened through File > Open, as the app keeps it after one
  if ($c -eq 'last') { $paths += "paths\lastOpenedProjectsPath=$("$d\Other" -replace '\\', '/')" }
  $ini = $noWelcome + $paths + $save
  $s = if ($steps) { $steps } else { $all[$c] }
  $s = $s -replace '\{dir\}', $d
  if ($c -eq 'style') {
    & "$PSScriptRoot\play-real.ps1" $keys $d $s -ini $ini -kill *> "$d\run.log"
  } elseif ($c -eq 'opened') {
    & "$PSScriptRoot\play-real.ps1" "$d\Other\base.mscz" $d $s -ini $ini -kill *> "$d\run.log"
  } else {
    & "$PSScriptRoot\play-real.ps1" none $d $s -ini $ini -recentFiles none -kill *> "$d\run.log"
  }
  foreach ($f in (Get-ChildItem $d -Filter *.dialog.json)) { "$c $($f.BaseName): $(Get-Content $f.FullName -Raw)" }
}
