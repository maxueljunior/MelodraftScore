# Item 2e2b (Preferences > Appearance): the real app opened on the same score with each Appearance option set in
# MuseScore4.ini for that run only (play-real.ps1 -ini, the keys the web writes from its dialog), with screenshots
# of the score and of Edit > Preferences > Appearance. One run per case, in <outDir>\<case>. keys/appearance-check.mjs
# does the same on the web and compares the colors.
# Takes the mouse and keyboard for a few minutes. Usage: appearance-real.ps1 <outDir> [-cases a,b] [-extra <file>]
# -extra: a file of "<case> <ini line> ..." lines (the lines the web's dialog wrote, such as a color, which the
# real app is given as they are: what it shows from them shows that it reads what the web writes).
param($outDir, [string[]]$cases = @(), [string]$extra = '')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$score = "$root\tests\fixtures\canvas\triumph.mscz"
# The score, then Edit > Preferences… (Alt+E, P) and its Appearance page (the second in the list), the page
# scrolled to its end (Reset theme to default), then Cancel
$prefs = 'wait:2500 shot:01-score key:alt+e wait:900 key:p wait:3500 click:560,227 wait:1500 shot:02-appearance wheel:1100,700:-1200 wait:1000 shot:03-appearance-end click:1410,901 wait:1200'
$all = [ordered]@{
  'light'      = @()
  'dark'       = @('[ui]', 'application\currentThemeCode=dark')
  'hcwhite'    = @('[ui]', 'application\currentThemeCode=high_contrast_white')
  'hcblack'    = @('[ui]', 'application\currentThemeCode=high_contrast_black')
  'fontsize'   = @('[ui]', 'theme\fontSize=16')
  'invert'     = @('[engraving]', 'scoreColorInversion=true')
  'invertonlydark' = @('[engraving]', 'scoreColorInversion=true', '[ui]', 'canvas\onlyInvertInDarkTheme=true')
  'invertdark' = @('[engraving]', 'scoreColorInversion=true', '[ui]', 'application\currentThemeCode=dark', 'canvas\onlyInvertInDarkTheme=true')
  # The system's theme (this computer's Windows is in dark mode: AppsUseLightTheme=0), with the light theme chosen
  'follow'     = @('[ui]', 'application\followSystemTheme=true', 'application\currentThemeCode=light')
  # "Reset appearance to default" from the dark theme and inverted colors, then OK: what it writes is in
  # settings.after.ini (not with a larger text: the button would be elsewhere)
  'reset'      = @('[engraving]', 'scoreColorInversion=true', '[ui]', 'application\currentThemeCode=dark')
}
# Steps other than $prefs: Reset appearance to default (at the page's end) and OK
$stepsOf = @{
  'reset' = 'wait:2500 shot:01-score key:alt+e wait:900 key:p wait:3500 click:560,227 wait:1500 wheel:1100,700:-1200 wait:1000 shot:03-appearance-end click:843,800 wait:1500 shot:04-reset click:1231,901 wait:2000 shot:05-after'
}
if ($extra) {
  foreach ($line in Get-Content $extra) {
    if (-not $line.Trim()) { continue }
    $parts = $line -split "`t"
    $all[$parts[0]] = @($parts[1..($parts.Count - 1)])
  }
}
if (-not $cases.Count) { $cases = @($all.Keys) }
foreach ($c in $cases) {
  $d = Join-Path $outDir $c
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  New-Item -ItemType Directory -Force $d | Out-Null
  $steps = if ($stepsOf.ContainsKey($c)) { $stepsOf[$c] } else { $prefs }
  & "$PSScriptRoot\play-real.ps1" $score $d $steps -ini $all[$c] *> "$d\run.log"
  "$c : $((Get-ChildItem $d -Filter *.png).Count) screenshots"
}
