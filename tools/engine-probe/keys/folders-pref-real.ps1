# Item 2e5b1 (Edit > Preferences > Folders: Templates and Plugins): the real app, maximized (125 %), with the user's
# folders of tests/fixtures/folders-pref given in MuseScore4.ini for the run only ([application] paths\myPlugins and
# paths\myTemplates, the keys the Folders page writes), and screenshots in <outDir>\<case>. keys/folders-pref-check.mjs
# does the same on the web, with the same folders picked through the page, and compares.
#   prefs     Edit > Preferences (Alt+E, P), the Folders page: the paths
#   plugins   Home > Plugins: the seven plugins of the app and "My Note Names" of the user's folder (with its picture),
#             all "Disabled"; the search "My", the card, its panel, Enable; the config.json the app left is
#             extensions-config.after.json
#   run       real-keys.mscz with only My Note Names enabled (that config.json): Ctrl+A, Plugins > Composing/arranging
#             tools > My Note Names, Ctrl+S; the saved score is the case's real-keys.mscz
#   templates File > New, Create from template: the categories with "My templates" last, its template, Done, Ctrl+S to
#             <outDir>\templates\mywizard.mscz
# Takes the mouse and keyboard for about a minute per case. Positions: see plugins-real.ps1 (Home > Plugins 125,278; the
# search 1444,180; the first card 553,460; Enable 1761,956; the Plugins menu 349,28) and templates-real.ps1.
# Usage: folders-pref-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"] [-config <config.json>]
param($outDir, [string[]]$cases = @(), [string]$steps = '', [string]$config = '')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$keys = "$root\tests\fixtures\editor\real-keys.mscz"
$folders = "$root\tests\fixtures\folders-pref"
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=0')
$save = @('[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1')
$all = [ordered]@{
  'explore'   = 'wait:6000 shot:01-home'
  'prefs'     = 'wait:4000 key:alt+e wait:900 key:p wait:3500 shot:01-general'
  'plugins'   = 'wait:5000 click:125,278 wait:3000 shot:01-plugins click:1444,180 wait:400 key:ctrl+a text:My wait:1500 shot:02-search click:553,460 wait:1500 shot:03-panel click:1761,956 wait:1500 shot:04-enabled'
  'run'       = 'wait:4000 key:esc key:ctrl+a wait:500 click:349,28 wait:900 shot:01-menu'
  'templates' = 'wait:4000 key:ctrl+n wait:4000 click:1068,204 wait:2500 shot:01-tab click:420,608 wait:1800 shot:02-mytemplates click:797,366 wait:2500 shot:03-chosen click:1506,880 wait:6000 shot:04-score key:ctrl+s wait:3000 text:{dir}\mywizard.mscz wait:500 key:enter wait:4000 shot:05-saved'
}
# Item 2e5b3a: the cases with the folders of "Instruments and score orders" and "Musical symbol fonts" too
# (paths\userInstruments, paths\myMusicFonts; tests/fixtures/folders-pref/Instruments and MusicFonts)
#   prefs3     the Folders page with the four paths
#   newscore   File > New: the instruments list with "My genre" and "My instruments" (My Whistle), the order list with
#              "My order"; My Whistle added, Done, Ctrl+S to <outDir>\newscore\mywhistle.mscz
#   musicfont  real-keys.mscz, Format > Style > Score: the list of musical symbol fonts with Leipzig; Leipzig, OK, Ctrl+S
# The steps of each are given by $env:FOLDERS_STEPS_<CASE> (the ones used are in docs/EVIDENCE.md)
$third = @('prefs3', 'newscore', 'musicfont', 'explore3')
foreach ($k in $third) { if (-not $all.Contains($k)) { $all[$k] = 'wait:6000 shot:01-start' } }
foreach ($k in @('prefs', 'plugins', 'run', 'templates') + $third) {
  $v = [Environment]::GetEnvironmentVariable("FOLDERS_STEPS_$($k.ToUpper())")
  if ($v) { $all[$k] = $v }
}
if (-not $cases.Count) { $cases = @('prefs', 'plugins', 'run', 'templates') }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  # The folders of the case, copied (the app may write into them)
  Copy-Item -Recurse "$folders\Plugins" "$d\Plugins"
  Copy-Item -Recurse "$folders\Templates" "$d\Templates"
  $ini = $noWelcome + @("paths\myPlugins=$("$d\Plugins" -replace '\\', '/')", "paths\myTemplates=$("$d\Templates" -replace '\\', '/')")
  if ($third -contains $c) {
    Copy-Item -Recurse "$folders\Instruments" "$d\Instruments"
    Copy-Item -Recurse "$folders\MusicFonts" "$d\MusicFonts"
    $ini += @("paths\userInstruments=$("$d\Instruments" -replace '\\', '/')", "paths\myMusicFonts=$("$d\MusicFonts" -replace '\\', '/')")
  }
  $ini += $save
  # This computer's MuseScore4.ini opens New score on its templates tab: the instruments tab, as on a first start
  if ($third -contains $c) { $ini += @('preferredScoreCreationMode=0') }
  $s = if ($steps) { $steps } else { $all[$c] }
  $s = $s -replace '\{dir\}', $d
  $cfg = if ($config) { $config } else { 'none' }
  if ($c -eq 'run' -or $c -eq 'musicfont') {
    & "$PSScriptRoot\play-real.ps1" $keys $d $s -ini $ini -extensionsConfig $cfg *> "$d\run.log"
  } else {
    & "$PSScriptRoot\play-real.ps1" none $d $s -ini $ini -recentFiles none -extensionsConfig $cfg *> "$d\run.log"
  }
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
