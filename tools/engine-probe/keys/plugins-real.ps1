# Item 2i4 (the Home page's Plugins section, and the Plugins menu): the real app, maximized (125 %), with screenshots in
# <outDir>\<case>. keys/plugins-check.mjs does the same on the web and compares.
#   page     no plugin enabled (no extensions\config.json, as on a first start): Start empty (the Home page), Plugins in the
#            menu (the seven plugins, "Disabled"); the pointer on a plugin; a plugin clicked (its panel: description,
#            version, shortcut, Edit shortcut, Enable); Enable (it goes to "Enabled"); the search "note"; the search
#            cleared; the category list opened, "Lyrics" chosen; the Plugins menu of the menu bar; Esc
#   enable   every plugin enabled one by one from the page (each clicked, then Enable), then the Plugins menu and its
#            submenus; the config.json the app left is extensions-config.after.json
#   run      real-keys.mscz with every plugin enabled (tests/fixtures/plugins/all-enabled.json): Ctrl+A, then each plugin
#            that changes the score without asking (Plugins menu), Ctrl+S; the saved score is the case's real-keys.mscz
#   dialogs  real-keys.mscz with every plugin enabled: each plugin with a dialog opened from the Plugins menu, a
#            screenshot, closed
#   disabled a plugin's action run while it is disabled (its shortcut): the question "The plugin ... is currently disabled"
# Takes the mouse and keyboard for about a minute per case.
# Usage: plugins-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"] [-config <config.json | none>] [-score <file | none>]
param($outDir, [string[]]$cases = @(), [string]$steps = '', [string]$config = '', [string]$score = '')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$keys = "$root\tests\fixtures\editor\real-keys.mscz"
$allEnabled = "$root\tests\fixtures\plugins\all-enabled.json"
$noWelcome = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0', 'startup\modeStart=0')
# Positions in the maximized window (125 %), from the screenshots of an explore run: see $env:PLUGINS_STEPS_<CASE>
$all = [ordered]@{
  'explore' = 'wait:6000 shot:01-home'
}
foreach ($k in @('page', 'enable', 'run', 'dialogs', 'disabled')) {
  $v = [Environment]::GetEnvironmentVariable("PLUGINS_STEPS_$($k.ToUpper())")
  if ($v) { $all[$k] = $v }
}
if (-not $cases.Count) { $cases = @($all.Keys | Where-Object { $_ -ne 'explore' }) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $s = if ($steps) { $steps } else { $all[$c] }
  $cfg = if ($config) { $config } elseif ($c -in @('run', 'dialogs')) { $allEnabled } else { 'none' }
  $sc = if ($score) { $score } elseif ($c -in @('run', 'dialogs', 'disabled')) { $keys } else { 'none' }
  # The case disabled: Ctrl+Alt+K is Note Names' shortcut (its only one; tests/fixtures/plugins/notenames-shortcut.xml)
  $sh = if ($c -eq 'disabled') { "$root\tests\fixtures\plugins\notenames-shortcut.xml" } else { '' }
  if ($sc -eq 'none') {
    & "$PSScriptRoot\play-real.ps1" none $d $s -ini $noWelcome -recentFiles none -extensionsConfig $cfg -shortcuts $sh *> "$d\run.log"
  } else {
    # play-real.ps1 opens a copy of it in $d
    & "$PSScriptRoot\play-real.ps1" $sc $d $s -ini $noWelcome -extensionsConfig $cfg -shortcuts $sh *> "$d\run.log"
  }
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
