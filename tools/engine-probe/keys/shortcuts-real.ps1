# Item 2e5a (Preferences > Shortcuts): the real app's page, one run per case, each with screenshots; the app starts with
# a given shortcuts.xml (play-real.ps1 -shortcuts; "none" for no file, as on a first start), and what it left is in
# <case>/shortcuts.after.xml, its settings in <case>/settings.after.ini. The app is maximized (125 %); Edit (74,28) and
# Preferences… (145,597) are clicked, the page Shortcuts is at 560,677 (Folders 560,722). On the page: Define… 797,200,
# Clear 933,200, the search field 1380,200, the first row of the list 900,313 (rows 42.5 px apart), Import 797,800,
# Export 934,800, Reset to default 1410,800; OK 1231,901, Cancel 1410,901, Reset preferences 526,901 (its question's
# Reset 1035,637). The dialog "Enter shortcut sequence" is a window of its own: Save 740,676, Clear 920,676, Cancel
# 1247,676 (without a conflict line).
# Cases (the file the app starts with in brackets; defined = tests/fixtures/shortcuts/defined.xml, the real app's file
# of "define": Add accidental: flat on Ctrl+Alt+K):
#   page      [none]    the page, the list scrolled to its end; Cancel
#   ok        [none]    the page, OK: the file the app writes with nothing changed (every action)
#   define    [none]    "accidental: flat" searched, its row, Define…, Ctrl+Alt+K, Save, OK
#   conflict  [none]    "accidental: flat" searched, Define…, Shift+V (Add articulation: accent's), the dialog's warning,
#                       Save, the question "Reassign shortcut" answered OK (990,628), OK
#   clear     [none]    "articulation: accent" searched, its row, Clear, OK
#   reset     [defined] "accidental: flat" searched, its row, Reset to default, OK
#   export    [defined] Export, the path typed into the system's save dialog (<case>/exported.xml), Save; Cancel
#   import    [none]    Import, tests/fixtures/shortcuts/defined.xml typed into the system's open dialog, Open: the list
#                       shows it at once; Cancel (the file is already the user's)
#   resetprefs [defined] Reset preferences, the question answered Reset, the page again; Cancel
#   effect    [defined] real-wizard.mscz: the Flute's first rest, 5 (quarter: note input), C D E, Esc, Ctrl+Alt+K (flat on
#                       the last note), Ctrl+S (<case>/real-wizard.mscz)
# Takes the mouse and keyboard for about a minute per case.
# Usage: shortcuts-real.ps1 <outDir> [-cases a,b] [-steps "<steps>"] (with -steps, one case "explore" with those steps
# after the page is open)
param($outDir, [string[]]$cases = @('page', 'ok', 'define', 'conflict', 'clear', 'reset', 'export', 'import', 'resetprefs', 'effect'),
    [string]$steps = '', [string]$from = 'none')
$ErrorActionPreference = 'Stop'
$root = Resolve-Path "$PSScriptRoot\..\..\.."
$wizard = "$root\tests\fixtures\editor\real-wizard.mscz"
$defined = "$root\tests\fixtures\shortcuts\defined.xml"
$open = 'wait:1500 click:74,28 wait:1000 click:145,597 wait:3000 click:560,677 wait:2000'
$ok = 'click:1231,901 wait:2000'
$cancel = 'click:1410,901 wait:1000'
$search = { param($text) "click:1380,200 wait:500 text:$text wait:1200" }
$table = @{
    'page'       = @('none', "$open shot:page wheel:1100,500:-6000 wait:1500 shot:page-end $cancel")
    'ok'         = @('none', "$open $ok")
    'define'     = @('none', "$open $(& $search 'accidental:%20flat') shot:searched click:900,313 wait:800 click:797,200 wait:1500 shot:dialog key:ctrl+alt+k wait:800 shot:typed click:740,676 wait:1000 shot:defined $ok")
    'conflict'   = @('none', "$open $(& $search 'accidental:%20flat') click:900,313 wait:800 click:797,200 wait:1500 key:shift+v wait:800 shot:typed screen:typed-screen click:740,676 wait:1500 shot:question click:990,628 wait:1000 shot:saved $ok")
    'clear'      = @('none', "$open $(& $search 'articulation:%20accent') click:900,313 wait:800 click:933,200 wait:800 shot:cleared $ok")
    'reset'      = @($defined, "$open $(& $search 'accidental:%20flat') shot:searched click:900,313 wait:800 click:1410,800 wait:800 shot:reset $ok")
    'export'     = @($defined, "$open click:934,800 wait:2500 text:EXPORTPATH wait:500 screen:export-dialog key:enter wait:2500 shot:exported $cancel")
    'import'     = @('none', "$open shot:before click:797,800 wait:2500 text:$($defined.ToString().Replace('/', '\')) wait:500 screen:import-dialog key:enter wait:2500 shot:imported $(& $search 'accidental:%20flat') shot:imported-flat $cancel")
    'resetprefs' = @($defined, "$open $(& $search 'accidental:%20flat') shot:before click:526,901 wait:1500 screen:question click:1035,637 wait:2500 shot:after-reset $cancel")
    'effect'     = @($defined, "wait:1500 click:834,461 wait:300 type:5 type:cde key:esc wait:300 key:ctrl+alt+k wait:500 shot:notes key:ctrl+s wait:3000")
}
if ($steps) { $table['explore'] = @($from, "$open $steps"); $cases = @('explore') }
New-Item -ItemType Directory -Force $outDir | Out-Null
foreach ($case in ($cases -join ',').Split(',')) {
    $dir = "$outDir\$case"
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    New-Item -ItemType Directory -Force $dir | Out-Null
    $file, $s = $table[$case]
    $s = $s.Replace('EXPORTPATH', "$((Resolve-Path $dir).Path)\exported.xml")
    & "$PSScriptRoot\play-real.ps1" $wizard $dir $s -workspacesFrom empty -shortcutsFrom $file *> "$dir\run.log"
    "$case : $((Get-ChildItem $dir -Filter *.png).Count) screenshots, after file: $(Test-Path "$dir\shortcuts.after.xml")"
}
