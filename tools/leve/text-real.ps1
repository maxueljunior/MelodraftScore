# Item L10c (the text editing and Add > Text): the real MuseScore Studio 4.7.6 does the steps of
# tests/fixtures/text/steps.json (or of -steps) on tests/fixtures/note-input/recorded.mscz in one run, and saves the score
# after each step with File > Save as to <outDir>\<prefix>NN.mscz. The app starts with tests/fixtures/text/shortcuts.xml
# (the default keys, plus Ctrl+Alt+Shift and a letter for the frame's texts and, item L10c2, text-s, text-sub and
# text-sup, which have none). Before the run the system clipboard gets "colado de fora" (a text copied in another
# program). "find:N" selects measure N (Esc, Esc, Ctrl+F, the number, Enter); "type:" and "text:" type
# (play-real.ps1); a code of $keys is its key; "real:<step>" is a step of play-real.ps1 for this app only (item L10c4:
# the clicks in Insert special characters), and "ins:" is the engine's only (check-text.mjs); anything else a key.
# Item L10g4: -score starts from another score (a step's .mscz, to do the steps after it again), and -first numbers the
# saved scores from there. Item L10g3: -shortcuts starts the app with another shortcuts file
# (tests/fixtures/cell-actions/shortcuts.xml), and "act:<code>:<keys>" is an action by its key (check-cell-actions.mjs
# runs the code).
# Item L10h5: "real:uidump:<name>" and "real:uiclick:<id>" are the controls of a widget dialog, by name (uia-find.ps1).
# Item L10j2: "real:uiat:<x>,<y>" (uidbl: twice; uiwheel:<x>,<y>,<delta>: the wheel turned there) is a click at a point of the screen, for what UI Automation does not see
# (the Style dialog's pages in QML), and only where nothing covers the app's window.
#   text-real.ps1 <outDir> [-steps <steps.json>] [-prefix s] [-ini <extra ini lines>] [-score <file.mscz>] [-first 1]
#                 [-shortcuts <shortcuts.xml>]
param($outDir, $steps = $null, $prefix = 's', [string[]]$ini = @(), $score = $null, [int]$first = 1, $shortcuts = $null)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\.."
$play = "$root\tools\engine-probe\keys\play-real.ps1"
$iniLines = @('[application]', 'welcomeDialogShowOnStartup=false', 'welcomeDialogLastShownVersion=99.0.0',
  '[project]', 'shouldAskSaveLocationType=false', 'lastUsedSaveLocationType=1') + $ini
$keys = @{
  'staff-text' = 'ctrl+t'; 'system-text' = 'ctrl+shift+t'; 'expression-text' = 'ctrl+e'; 'rehearsalmark-text' = 'ctrl+m'
  'tempo' = 'alt+shift+t'; 'add-dynamic' = 'ctrl+d'; 'title-text' = 'ctrl+alt+shift+w'; 'subtitle-text' = 'ctrl+alt+shift+y'
  'composer-text' = 'ctrl+alt+shift+u'; 'poet-text' = 'ctrl+alt+shift+o'; 'part-text' = 'ctrl+alt+shift+r'
  'notation-move-right' = 'right'
  # Item L10c2: the formatting (Ctrl+B, Ctrl+I, Ctrl+U; the others have Ctrl+Alt+Shift and a letter in shortcuts.xml)
  'text-b' = 'ctrl+b'; 'text-i' = 'ctrl+i'; 'text-u' = 'ctrl+u'; 'text-s' = 'ctrl+alt+shift+c'; 'text-sub' = 'ctrl+alt+shift+e'
  'text-sup' = 'ctrl+alt+shift+l'
  # Item L10c4: Insert special characters (its own key)
  'show-keys' = 'shift+f2'
  # Item L10g7: Undo
  'undo' = 'ctrl+z'
  # Item L10h3: Redo
  'redo' = 'ctrl+shift+z'
}
if (-not $shortcuts) { $shortcuts = "$root\tests\fixtures\text\shortcuts.xml" }
$shortcuts = (Resolve-Path $shortcuts).Path
if (-not $steps) { $steps = "$root\tests\fixtures\text\steps.json" }
$list = (Get-Content $steps -Raw | ConvertFrom-Json)
if (Test-Path $outDir) { Remove-Item -Recurse -Force $outDir }
New-Item -ItemType Directory -Force $outDir | Out-Null
$out = (Resolve-Path $outDir).Path
Set-Clipboard -Value 'colado de fora'
$run = 'wait:4000 shot:00-opened'
$n = $first - 1
if (-not $score) { $score = "$root\tests\fixtures\note-input\recorded.mscz" }
$score = (Resolve-Path $score).Path
foreach ($step in $list) {
  $n++
  $name = "$prefix{0:d2}" -f $n
  foreach ($token in $step.keys) {
    if ($token -like 'find:*') {
      $run += " key:esc key:esc key:ctrl+f wait:400 key:ctrl+a type:$($token -replace 'find:', '') wait:400 key:enter wait:700"
    } elseif ($token -like 'ins:*' -or $token -like 'spc:*' -or $token -like 'msym:*' -or $token -like 'grp:*') {
      # Item L10c4: the engine's text-insert (check-text.mjs), and item L10g2's palette-apply of the dialog's cell with no
      # text edited; item L10g9: a cell of the Master palette's Symbols (check-palettes.mjs); item L10g10: the beam groups
      # of Create time signature (check-palettes.mjs); here the clicks (real:) do it
    } elseif ($token -like 'pal:*') {
      # Item L10g: a palette's cell by its name (check-palettes.mjs): the palettes' search (Ctrl+F9) with the name typed,
      # and Enter, which applies the first cell found (PaletteTree's applyCurrentElement); Esc ends the search
      $run += " key:ctrl+f9 wait:1500 text:$($token -replace '^pal:', '') wait:1500 key:enter wait:1500 key:esc wait:800"
    } elseif ($token -like 'at:*') {
      # Item L10h2: a click on the score at a point of the window (check-properties.mjs finds it in the page)
      $run += " click:$($token -replace '^at:', '') wait:900"
    } elseif ($token -like 'nav:*') {
      # Item L10h2: the Nth element after the score's first (Ctrl+Home, Alt+Right)
      $run += ' key:ctrl+home wait:500' + (' key:alt+right' * [int]($token -replace '^nav:', '')) + ' wait:700'
    } elseif ($token -like 'set:*' -or $token -like 'do:*' -or $token -like 'eng:*') {
      # Item L10h2: the engine's change (check-properties.mjs); here the clicks (real:) do it; item L10h4: do: and eng:
    } elseif ($token -like 'sel:*') {
      # Item L10h4: an action of the selection ("sel:<code>:<keys>"), which the engine runs by its code
      $run += " key:$(($token -split ':')[2]) wait:700"
    } elseif ($token -like 'act:*') {
      $run += " key:$(($token -split ':')[2]) wait:1200"
    } elseif ($token -like 'real:*') {
      $run += " $($token -replace '^real:', '') wait:800"
    } elseif ($token -like 'type:*' -or $token -like 'text:*') {
      $run += " $token wait:300"
    } elseif ($keys.ContainsKey($token)) {
      $run += " key:$($keys[$token]) wait:1200"
    } else {
      $run += " key:$token wait:400"
    }
  }
  $run += " shot:$name key:ctrl+shift+s wait:2500 text:$out\$name.mscz wait:500 key:enter wait:3500"
}
# Item L10h5: uidump and uiclick (uia-find.ps1), steps of this script only: play-real.ps1 runs as a copy that has them
if ($run -match ' ui(dump|click|at|dbl|wheel):') {
  $own = @'
      'uidump' { Guard; . "FIND"; Save-UiControls ([P]::GetForegroundWindow()) "$dir\$arg.ui.txt" }
      'uiclick' {
        Guard; . "FIND"
        $id, $end = $arg -split ':'
        $c = Find-UiControl ([P]::GetForegroundWindow()) $id
        if (-not $c) { Save-UiControls ([P]::GetForegroundWindow()) "$dir\missing.ui.txt"; throw "no control $id" }
        # (item L10j: a group's check box is at its top)
        $down = if ($c.type -eq 'CheckBox' -and $c.h -gt 60) { 14 } else { $c.h / 2 }
        $x = if ($end -eq 'right') { $c.x + $c.w - 12 } elseif ($c.type -eq 'Button') { $c.x + $c.w / 2 } else { $c.x + 12 }
        if (-not [Under]::Same([P]::GetForegroundWindow(), [int]$x, [int]($c.y + $down))) { throw "another program's window is over $id" }
        Guard; $t = & $now; [P]::Click([IntPtr]::Zero, [int]$x, [int]($c.y + $down)); [void]$log.Add(@{ step = $step; t = $t })
      }
      { $_ -in 'uiat', 'uidbl', 'uiwheel' } {
        Guard; . "FIND"
        $x, $y, $delta = $arg -split ','
        if (-not [Under]::Same([P]::GetForegroundWindow(), [int]$x, [int]$y)) { throw "another program's window is over $arg" }
        Guard; $t = & $now
        if ($kind -eq 'uiwheel') { [P]::Wheel([IntPtr]::Zero, [int]$x, [int]$y, [int]$delta) } else { [P]::Click([IntPtr]::Zero, [int]$x, [int]$y) }
        if ($kind -eq 'uidbl') { Start-Sleep -Milliseconds 60; [P]::Click([IntPtr]::Zero, [int]$x, [int]$y) }
        [void]$log.Add(@{ step = $step; t = $t })
      }
      default {
'@.Replace('FIND', "$PSScriptRoot\uia-find.ps1")
  $text = [IO.File]::ReadAllText($play)
  $at = $text.LastIndexOf('      default {')
  [IO.File]::WriteAllText("$out\play.ps1", $text.Substring(0, $at) + $own.TrimEnd() + $text.Substring($at + 15), (New-Object Text.UTF8Encoding $true))
  $play = "$out\play.ps1"
}
& $play $score $out $run -ini $iniLines -shortcuts $shortcuts *> "$out\run.log"
"$((Get-ChildItem $out -Filter "$prefix*.mscz").Count) scores saved, of $($list.Count)"
