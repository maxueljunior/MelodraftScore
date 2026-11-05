# Types tools/engine-probe/keys/scenarios.json into the real MuseScore Studio and saves with Ctrl+S.
# Each scenario gets its own copy of the score and its own run of the app, in its own window.
# Every key checks first that the window is in front, so nothing can be typed into another program.
# A "shot:name" token takes a screenshot instead of pressing a key.
# Usage: run-real.ps1 <base.mscz> <empty scratch dir> [scenario name] [scenarios file]
param($base, $dir, $only, $file = "$PSScriptRoot\scenarios.json")
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Drawing @"
using System;using System.Runtime.InteropServices;using System.Drawing;using System.Drawing.Imaging;
public static class W{
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool BringWindowToTop(IntPtr h);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool f);
 [DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int L,T,R,B;}
 [StructLayout(LayoutKind.Sequential)]public struct KI{public ushort vk,scan;public uint flags,time;public IntPtr extra;}
 [StructLayout(LayoutKind.Explicit,Size=40)]public struct INP{[FieldOffset(0)]public uint type;[FieldOffset(8)]public KI ki;}
 [DllImport("user32.dll")]public static extern uint SendInput(uint n,INP[] i,int s);
 public static void Down(ushort v,bool ext){var a=new INP[1];a[0].type=1;a[0].ki.vk=v;a[0].ki.flags=ext?1u:0u;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static void Up(ushort v,bool ext){var a=new INP[1];a[0].type=1;a[0].ki.vk=v;a[0].ki.flags=(ext?1u:0u)|2u;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static bool Focus(IntPtr h){var fg=GetForegroundWindow();uint p;uint t=GetWindowThreadProcessId(fg,out p);uint me=GetCurrentThreadId();AttachThreadInput(me,t,true);BringWindowToTop(h);SetForegroundWindow(h);AttachThreadInput(me,t,false);return GetForegroundWindow()==h;}
 public static void Shot(IntPtr h,string path){RECT r;GetWindowRect(h,out r);int w=r.R-r.L,ht=r.B-r.T;using(var b=new Bitmap(w,ht)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(r.L,r.T,0,0,new Size(w,ht));b.Save(path,ImageFormat.Png);}}
}
"@
[void][W]::SetProcessDPIAware()

$settings = "$env:APPDATA\MuseScore\MuseScore4.ini"
$recent = "$env:LOCALAPPDATA\MuseScore\MuseScore4\recent_files.json"
Copy-Item $settings "$dir\settings.backup.ini" -Force
$recentExisted = Test-Path $recent
if ($recentExisted) { Copy-Item $recent "$dir\recent.backup.json" -Force }

$userWindow = [W]::GetForegroundWindow()
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; up = 0x26; down = 0x28; left = 0x25; right = 0x27; esc = 0x1B; enter = 0x0D; delete = 0x2E; home = 0x24; end = 0x23 }
$EXTENDED = @(0x26, 0x28, 0x25, 0x27, 0x2E, 0x24, 0x23)

function Press([string]$token) {
  if ([W]::GetForegroundWindow() -ne $window) { throw 'ABORTED: another window took the foreground' }
  $parts = $token -split '\+'
  $mods = @(); $key = $parts[-1]
  if ($parts.Count -gt 1) { $mods = $parts[0..($parts.Count - 2)] }
  $code = if ($VK.ContainsKey($key)) { $VK[$key] } else { [int][char]$key.ToUpper() }
  $ext = $EXTENDED -contains $code
  foreach ($m in $mods) { [W]::Down($VK[$m], $false) }
  [W]::Down($code, $ext); [W]::Up($code, $ext)
  foreach ($m in $mods) { [W]::Up($VK[$m], $false) }
  Start-Sleep -Milliseconds 300
}

$scenarios = Get-Content $file -Raw | ConvertFrom-Json
try {
  foreach ($scenario in $scenarios) {
    if ($only -and $scenario.name -ne $only) { continue }
    $score = "$dir\$($scenario.name).mscz"
    Copy-Item $base $score -Force
    $before = (Get-Item $score).LastWriteTime

    $process = Start-Process 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe' -ArgumentList "`"$score`"" -PassThru
    for ($i = 0; $i -lt 90; $i++) {
      Start-Sleep 1; $process.Refresh()
      if ($process.HasExited) { throw 'The app exited early' }
      if ($process.MainWindowHandle -ne 0 -and $process.MainWindowTitle -match [regex]::Escape($scenario.name)) { break }
    }
    Start-Sleep 5; $process.Refresh(); $window = $process.MainWindowHandle
    if (-not [W]::Focus($window)) { throw 'Could not bring the window to the front' }
    [void][W]::ShowWindow($window, 3); Start-Sleep 2

    foreach ($token in ($scenario.keys -split ' ' | Where-Object { $_ })) {
      if ($token -like 'shot:*') {
        Start-Sleep -Milliseconds 500
        [W]::Shot($window, "$dir\$($token -replace 'shot:', '').png")
      } else {
        Press $token
      }
    }
    [W]::Shot($window, "$dir\$($scenario.name).png")
    Press 'ctrl+s'; Start-Sleep 3
    $saved = (Get-Item $score).LastWriteTime -ne $before
    [W]::Shot($window, "$dir\$($scenario.name).saved.png")
    [void]$process.CloseMainWindow(); Start-Sleep 3; $process.Refresh()
    $closed = $process.HasExited
    if (-not $closed) {
      [W]::Shot($window, "$dir\$($scenario.name).close-prompt.png")
      Stop-Process -Id $process.Id -Force; Start-Sleep 1
    }
    "{0}: saved={1} closedCleanly={2}" -f $scenario.name, $saved, $closed
  }
} finally {
  [void][W]::Focus($userWindow)
  Copy-Item "$dir\settings.backup.ini" $settings -Force
  if ($recentExisted) { Copy-Item "$dir\recent.backup.json" $recent -Force } else { Remove-Item $recent -ErrorAction SilentlyContinue }
  'settings restored'
}
