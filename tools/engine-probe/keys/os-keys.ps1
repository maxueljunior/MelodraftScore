# Takes a picture of the whole screen and then presses keys through the system, as a user does: for the
# browser's own dialogs, which a page's scripts and Playwright can't reach (print-dialog.mjs).
# Does nothing, and exits 2, if the window in front has a title that doesn't match <titleRegex>.
# Keys: esc, enter, tab, space, home, f1 to f12, ctrl+p and other letters with ctrl/shift/alt, separated by spaces.
# Usage: os-keys.ps1 <titleRegex> <screenshot.png or "none"> "<keys>"
param([Parameter(Mandatory)]$titleRegex, [Parameter(Mandatory)]$shot, [string]$keys = '')
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms @"
using System;using System.Runtime.InteropServices;using System.Drawing;using System.Drawing.Imaging;
public static class K{
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,System.Text.StringBuilder s,int n);
 [DllImport("user32.dll")]public static extern void keybd_event(byte vk,byte scan,uint flags,IntPtr extra);
 public static string Title(){var s=new System.Text.StringBuilder(512);GetWindowText(GetForegroundWindow(),s,512);return s.ToString();}
 public static void Screen(string path){var s=System.Windows.Forms.SystemInformation.VirtualScreen;using(var b=new Bitmap(s.Width,s.Height)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(s.Left,s.Top,0,0,new Size(s.Width,s.Height));b.Save(path,ImageFormat.Png);}}
}
"@
[void][K]::SetProcessDPIAware()
$title = [K]::Title()
"front: $title"
if ($title -notmatch $titleRegex) { 'not the expected window: nothing pressed'; exit 2 }
if ($shot -ne 'none') { [K]::Screen($shot) }
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; esc = 0x1B; enter = 0x0D; tab = 0x09; space = 0x20; home = 0x24 }
for ($f = 1; $f -le 12; $f++) { $VK["f$f"] = 0x6F + $f }
foreach ($token in ($keys -split ' ' | Where-Object { $_ })) {
  if ([K]::Title() -notmatch $titleRegex) { 'the window in front changed: stopped'; exit 2 }
  $parts = $token -split '\+'
  $mods = @(); if ($parts.Count -gt 1) { $mods = $parts[0..($parts.Count - 2)] }
  $key = $parts[-1]
  $code = if ($VK.ContainsKey($key)) { $VK[$key] } else { [int][char]$key.ToUpper() }
  foreach ($m in $mods) { [K]::keybd_event($VK[$m], 0, 0, [IntPtr]::Zero) }
  [K]::keybd_event($code, 0, 0, [IntPtr]::Zero); [K]::keybd_event($code, 0, 2, [IntPtr]::Zero)
  foreach ($m in $mods) { [K]::keybd_event($VK[$m], 0, 2, [IntPtr]::Zero) }
  Start-Sleep -Milliseconds 300
}
'pressed'
