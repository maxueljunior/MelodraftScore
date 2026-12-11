# Item L10h5: the controls of the real app's window in front, as UI Automation gives them (the widget dialogs: their Qt
# object names are the automation ids), for text-real.ps1's steps "uidump:<name>" (all of them, in <name>.ui.txt) and
# "uiclick:<id>[:right]" (a click on one, by its id or by its name with _ for the spaces: a button in the middle, anything
# else near its left end, or the right one). Clicking a control by its name needs no picture of the screen.
# Dot-sourced: Find-UiControl <id or name> gives its rectangle, or $null; Save-UiControls <file> writes all of them, one
# JSON line each.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
# Item L10j: a click only where nothing covers the app's window: a notification (its window is another program's) came over
# a button once, and took the click.
if (-not ('Under' -as [type])) {
  Add-Type @"
using System;using System.Runtime.InteropServices;
public static class Under{
 [StructLayout(LayoutKind.Sequential)]public struct PT{public int X,Y;}
 [DllImport("user32.dll")]static extern IntPtr WindowFromPoint(PT p);
 [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 public static bool Same(IntPtr front,int x,int y){PT p;p.X=x;p.Y=y;uint a,b;GetWindowThreadProcessId(front,out a);GetWindowThreadProcessId(WindowFromPoint(p),out b);return a==b;}
}
"@
}
# (Item L10j2: a window of QML inside a widget dialog has the desktop's other windows as its siblings there: what is not
# the app's own is left out.)
function Get-UiControls([IntPtr]$handle) {
  $walker = [System.Windows.Automation.TreeWalker]::RawViewWalker
  $stack = New-Object System.Collections.Stack
  $stack.Push([System.Windows.Automation.AutomationElement]::FromHandle($handle))
  $n = 0
  $own = $stack.Peek().Current.ProcessId
  while ($stack.Count -and $n -lt 3000) {
    $el = $stack.Pop(); $n++
    try { if ($el.Current.ProcessId -ne $own) { continue } } catch { continue }
    $next = $null; $child = $null
    if ($n -gt 1) { try { $next = $walker.GetNextSibling($el) } catch { } }
    try { $child = $walker.GetFirstChild($el) } catch { }
    if ($next) { $stack.Push($next) }
    if ($child) { $stack.Push($child) }
    try {
      $c = $el.Current; $value = $null
      try { $value = $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { }
      if ($null -eq $value) { try { $value = "$($el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Current.ToggleState)" } catch { } }
      if ($null -eq $value) { try { $value = "$($el.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Current.IsSelected)" } catch { } }
      $r = $c.BoundingRectangle
      [pscustomobject]@{ id = $c.AutomationId; name = $c.Name; type = $c.ControlType.ProgrammaticName -replace 'ControlType\.', ''; value = $value; enabled = $c.IsEnabled; off = $c.IsOffscreen; x = $r.X; y = $r.Y; w = $r.Width; h = $r.Height }
    } catch { }
  }
}
function Save-UiControls([IntPtr]$handle, [string]$file) {
  [IO.File]::WriteAllLines($file, [string[]]@(Get-UiControls $handle | ForEach-Object { $_ | ConvertTo-Json -Compress }), (New-Object System.Text.UTF8Encoding($false)))
}
function Find-UiControl([IntPtr]$handle, [string]$what) {
  $shown = @(Get-UiControls $handle | Where-Object { -not $_.off -and $_.w -gt 0 })
  $found = @($shown | Where-Object { $_.id -eq $what -or $_.id -like "*.$what" })
  if (-not $found.Count) { $found = @($shown | Where-Object { $_.name -eq $what.Replace('_', ' ') }) }
  return $found | Select-Object -First 1
}
