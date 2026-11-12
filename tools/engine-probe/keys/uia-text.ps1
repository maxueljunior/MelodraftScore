# Item 2e3e: the texts a window of a process shows to assistive technology (UI Automation): every Edit or Document
# element, with its name, its Value pattern's value and its Text pattern's text. Used for the real app's Braille panel,
# a text area whose keys the panel takes (Ctrl+A and Ctrl+C don't copy it), which Qt exposes as an editable text.
# The tree is walked one element at a time (FindAll over the descendants of Qt's window failed with E_FAIL), and an
# element that fails is skipped. Writes JSON lines: {"name":…,"type":…,"value":…,"text":…}.
# Usage: uia-text.ps1 <process id> <out file>
param([int]$processId, [string]$out)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]
$walker = [System.Windows.Automation.TreeWalker]::RawViewWalker
$lines = New-Object System.Collections.ArrayList
$visited = 0
function Visit($el, [int]$depth) {
    if ($depth -gt 40 -or $script:visited -gt 20000) { return }
    $script:visited++
    try {
        $type = $el.Current.ControlType.ProgrammaticName
        if ($type -eq 'ControlType.Edit' -or $type -eq 'ControlType.Document') {
            $value = $null; $text = $null
            try { $value = $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { }
            try { $text = $el.GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern).DocumentRange.GetText(-1) } catch { }
            [void]$script:lines.Add((@{ name = $el.Current.Name; type = $type; value = $value; text = $text } | ConvertTo-Json -Compress))
        }
    } catch { }
    $child = $null
    try { $child = $walker.GetFirstChild($el) } catch { }
    while ($child) {
        Visit $child ($depth + 1)
        $next = $null
        try { $next = $walker.GetNextSibling($child) } catch { }
        $child = $next
    }
}
# The element with the keyboard focus first (Qt tells UI Automation about it even when the walk doesn't reach it)
try {
    $focused = $A::FocusedElement
    if ($focused -and $focused.Current.ProcessId -eq $processId) {
        $value = $null; $text = $null
        try { $value = $focused.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { }
        try { $text = $focused.GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern).DocumentRange.GetText(-1) } catch { }
        [void]$lines.Add((@{ focused = $true; name = $focused.Current.Name; type = $focused.Current.ControlType.ProgrammaticName; value = $value; text = $text } | ConvertTo-Json -Compress))
    }
} catch { }
$condition = New-Object System.Windows.Automation.PropertyCondition($A::ProcessIdProperty, $processId)
foreach ($root in $A::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $condition)) { Visit $root 0 }
[IO.File]::WriteAllLines($out, [string[]]$lines, (New-Object System.Text.UTF8Encoding($false)))
"$($lines.Count) text elements of $visited"
