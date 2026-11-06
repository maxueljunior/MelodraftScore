# Drives playback in the real MuseScore Studio, step by step, and records what happened: each step's
# time and screenshots of the window, on one clock (QPC, 100 ns units). With -record, also what the
# computer played (loopback-record.ps1), on the same clock. Kaspersky on this computer stops the
# recorder with a microphone prompt that only the user can answer, so it is off by default.
# The same steps as probe-playback.mjs, so the two apps can be compared.
# One fresh run of the app on a copy of the score, maximized. Every key and click checks first that
# the app's window is in front, so nothing reaches another program.
#   key:<keys>        as in run-real.ps1: space, shift+space, ctrl+home, right, n, d, f10, tab...
#   type:<text>       types letters, digits, '-' and '.'
# Settings, recent files and workspaces (where open panels are kept) are backed up and put back.
#   click:<x>,<y>     a left click at window coordinates (physical pixels)
#   wait:<ms>  shot:<name>  frames:<name>:<ms>:<every ms>  mark:<label>
# Usage: play-real.ps1 <score.mscz> <empty scratch dir> "<steps separated by spaces>" [-record]
param($score, $dir, $steps, [switch]$record)
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Drawing @"
using System;using System.Runtime.InteropServices;using System.Drawing;using System.Drawing.Imaging;
public static class P{
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);
 [DllImport("user32.dll")]public static extern bool BringWindowToTop(IntPtr h);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool f);
 [DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")]public static extern void SwitchToThisWindow(IntPtr h,bool alt);
 [DllImport("user32.dll")]public static extern void mouse_event(uint f,int x,int y,uint d,IntPtr e);
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int L,T,R,B;}
 [StructLayout(LayoutKind.Sequential)]public struct KI{public ushort vk,scan;public uint flags,time;public IntPtr extra;}
 [StructLayout(LayoutKind.Explicit,Size=40)]public struct INP{[FieldOffset(0)]public uint type;[FieldOffset(8)]public KI ki;}
 [DllImport("user32.dll")]public static extern uint SendInput(uint n,INP[] i,int s);
 public static void Down(ushort v,bool ext){var a=new INP[1];a[0].type=1;a[0].ki.vk=v;a[0].ki.flags=ext?1u:0u;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static void Up(ushort v,bool ext){var a=new INP[1];a[0].type=1;a[0].ki.vk=v;a[0].ki.flags=(ext?1u:0u)|2u;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static bool Focus(IntPtr h){var fg=GetForegroundWindow();uint p;uint t=GetWindowThreadProcessId(fg,out p);uint me=GetCurrentThreadId();AttachThreadInput(me,t,true);BringWindowToTop(h);SetForegroundWindow(h);AttachThreadInput(me,t,false);return GetForegroundWindow()==h;}
 public static void Click(IntPtr h,int x,int y){RECT r;GetWindowRect(h,out r);SetCursorPos(r.L+x,r.T+y);System.Threading.Thread.Sleep(30);mouse_event(2,0,0,0,IntPtr.Zero);mouse_event(4,0,0,0,IntPtr.Zero);}
 public static void Shot(IntPtr h,string path){RECT r;GetWindowRect(h,out r);int w=r.R-r.L,ht=r.B-r.T;using(var b=new Bitmap(w,ht)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(r.L,r.T,0,0,new Size(w,ht));b.Save(path,ImageFormat.Png);}}
}
"@
[void][P]::SetProcessDPIAware()

$settings = "$env:APPDATA\MuseScore\MuseScore4.ini"
$recent = "$env:LOCALAPPDATA\MuseScore\MuseScore4\recent_files.json"
Copy-Item $settings "$dir\settings.backup.ini" -Force
$recentExisted = Test-Path $recent
if ($recentExisted) { Copy-Item $recent "$dir\recent.backup.json" -Force }
# Panels left open (the mixer, for one) are saved in the workspace when the app closes.
$workspaces = "$env:LOCALAPPDATA\MuseScore\MuseScore4\workspaces"
if (Test-Path $workspaces) { Copy-Item $workspaces "$dir\workspaces.backup" -Recurse -Force }

$userWindow = [P]::GetForegroundWindow()
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; space = 0x20; up = 0x26; down = 0x28; left = 0x25; right = 0x27; esc = 0x1B; enter = 0x0D; delete = 0x2E; home = 0x24; end = 0x23 }
for ($f = 1; $f -le 12; $f++) { $VK["f$f"] = 0x6F + $f }
$VK['tab'] = 0x09; $VK['backspace'] = 0x08; $VK['minus'] = 0xBD; $VK['period'] = 0xBE
$EXTENDED = @(0x26, 0x28, 0x25, 0x27, 0x2E, 0x24, 0x23)
$now = { [long]([Diagnostics.Stopwatch]::GetTimestamp() * 1e7 / [Diagnostics.Stopwatch]::Frequency) }
$log = New-Object System.Collections.ArrayList

# The app's own popups (the speed popup of the playback toolbar, for one) are windows of their own,
# so the guard accepts any window of the app's process.
function Guard {
  $fg = [P]::GetForegroundWindow()
  if ($fg -eq $window) { return }
  $fgPid = 0; [void][P]::GetWindowThreadProcessId($fg, [ref]$fgPid)
  if ($fgPid -ne $process.Id) { throw 'ABORTED: another window took the foreground' }
}
function Press([string]$token) {
  Guard
  $parts = $token -split '\+'
  $mods = @(); $key = $parts[-1]
  if ($parts.Count -gt 1) { $mods = $parts[0..($parts.Count - 2)] }
  $code = if ($VK.ContainsKey($key)) { $VK[$key] } else { [int][char]$key.ToUpper() }
  $ext = $EXTENDED -contains $code
  foreach ($m in $mods) { [P]::Down($VK[$m], $false) }
  [P]::Down($code, $ext); [P]::Up($code, $ext)
  foreach ($m in $mods) { [P]::Up($VK[$m], $false) }
}

$name = [IO.Path]::GetFileNameWithoutExtension($score)
$copy = "$dir\$name.mscz"
Copy-Item $score $copy -Force
$recorder = $null
$process = $null
try {
  $process = Start-Process 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe' -ArgumentList "`"$copy`"" -PassThru
  for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep 1; $process.Refresh()
    if ($process.HasExited) { throw 'The app exited early' }
    if ($process.MainWindowHandle -ne 0 -and $process.MainWindowTitle -match [regex]::Escape($name)) { break }
  }
  Start-Sleep 5; $process.Refresh(); $window = $process.MainWindowHandle
  # Windows lets a program take the foreground only in some cases; a key press first is one of them.
  # Minimizing and restoring is another. A system flyout left open (Quick settings, owned by
  # ShellHost) keeps the foreground from every program, so it gets one Esc, which only closes it.
  $fgPid = 0; [void][P]::GetWindowThreadProcessId([P]::GetForegroundWindow(), [ref]$fgPid)
  if ((Get-Process -Id $fgPid -ErrorAction SilentlyContinue).ProcessName -eq 'ShellHost') { [P]::Down(0x1B, $false); [P]::Up(0x1B, $false); Start-Sleep 1 }
  for ($i = 0; $i -lt 5 -and -not [P]::Focus($window); $i++) {
    [P]::Down(0x12, $false); [P]::Up(0x12, $false)
    if ($i -ge 1) { [void][P]::ShowWindow($window, 6); Start-Sleep -Milliseconds 500; [void][P]::ShowWindow($window, 9); [P]::SwitchToThisWindow($window, $true) }
    Start-Sleep 1
  }
  if ([P]::GetForegroundWindow() -ne $window) { throw "Could not bring the window to the front (title: $($process.MainWindowTitle))" }
  [void][P]::ShowWindow($window, 3); Start-Sleep 3

  if ($record) { $recorder = Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\loopback-record.ps1`" `"$dir\record.wav`" 600" -PassThru -WindowStyle Hidden; Start-Sleep 2 }
  if (-not [P]::Focus($window)) { throw 'Could not bring the window back to the front' }

  foreach ($step in ($steps -split ' ' | Where-Object { $_ })) {
    $kind, $arg = $step -split ':', 2
    switch ($kind) {
      'key' { $t = & $now; Press $arg; [void]$log.Add(@{ step = $step; t = $t }); Start-Sleep -Milliseconds 50 }
      'type' {
        $t = & $now
        foreach ($ch in $arg.ToCharArray()) { $k = switch ($ch) { '-' { 'minus' } '.' { 'period' } default { [string]$ch } }; Press $k; Start-Sleep -Milliseconds 30 }
        [void]$log.Add(@{ step = $step; t = $t })
      }
      'click' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::Click($window, [int]$x, [int]$y); [void]$log.Add(@{ step = $step; t = $t }) }
      'wait' { Start-Sleep -Milliseconds ([int]$arg) }
      'shot' { $t = & $now; [P]::Shot($window, "$dir\$arg.png"); [void]$log.Add(@{ step = $step; t = $t; file = "$arg.png" }) }
      'frames' {
        $fname, $ms, $every = $arg -split ':'
        $end = (& $now) + [long]$ms * 10000
        for ($i = 0; (& $now) -lt $end; $i++) {
          $t = & $now; $f = '{0}-{1:000}.png' -f $fname, $i
          [P]::Shot($window, "$dir\$f"); [void]$log.Add(@{ step = "shot:$fname-{0:000}" -f $i; t = $t; file = $f })
          $left = [int]$every - [int](((& $now) - $t) / 10000)
          if ($left -gt 0) { Start-Sleep -Milliseconds $left }
        }
      }
      'mark' { [void]$log.Add(@{ step = $step; t = (& $now) }) }
      default { throw "unknown step $step" }
    }
  }
  Start-Sleep 1
} finally {
  if ($recorder) {
    Set-Content "$dir\record.wav.stop" 'stop'
    $recorder.WaitForExit(20000) | Out-Null
  }
  if ($process -and -not $process.HasExited) {
    [void]$process.CloseMainWindow(); Start-Sleep 3; $process.Refresh()
    if (-not $process.HasExited) {
      # A changed score asks whether to save: don't.
      if ([P]::GetForegroundWindow() -eq $process.MainWindowHandle) { [P]::Shot($process.MainWindowHandle, "$dir\close-prompt.png") }
      Stop-Process -Id $process.Id -Force; Start-Sleep 1
    }
  }
  [void][P]::Focus($userWindow)
  Copy-Item "$dir\settings.backup.ini" $settings -Force
  if ($recentExisted) { Copy-Item "$dir\recent.backup.json" $recent -Force } else { Remove-Item $recent -ErrorAction SilentlyContinue }
  if (Test-Path "$dir\workspaces.backup") { Remove-Item $workspaces -Recurse -Force; Copy-Item "$dir\workspaces.backup" $workspaces -Recurse -Force }
  $log | ConvertTo-Json -Depth 3 | Set-Content "$dir\steps.json" -Encoding utf8
  'settings restored'
}
