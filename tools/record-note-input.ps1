# Types tests/fixtures/note-input/scenarios.json into the real MuseScore Studio, in its own
# window, on a scratch copy of the score, and saves it. Every key checks first that the
# window is in front, so nothing can be typed into another program.
# Usage: record-note-input.ps1 <project dir> <empty scratch dir with base.mscz> [scenario file]
param($project, $dir, $scenarioFile = "$project\tests\fixtures\note-input\scenarios.json")
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Drawing @"
using System;using System.Runtime.InteropServices;using System.Text;using System.Drawing;using System.Drawing.Imaging;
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
$scenarios = Get-Content $scenarioFile -Raw | ConvertFrom-Json
$process = Start-Process 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe' -ArgumentList "`"$dir\base.mscz`"" -PassThru
for ($i = 0; $i -lt 90; $i++) {
  Start-Sleep 1; $process.Refresh()
  if ($process.HasExited) { throw 'The app exited early' }
  if ($process.MainWindowHandle -ne 0 -and $process.MainWindowTitle -match 'base') { break }
}
Start-Sleep 6; $process.Refresh(); $window = $process.MainWindowHandle
if (-not [W]::Focus($window)) { throw 'Could not bring the window to the front' }
[void][W]::ShowWindow($window, 3); Start-Sleep 2

function Guard { if ([W]::GetForegroundWindow() -ne $window) { throw 'ABORTED: another window took the foreground' } }

$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; up = 0x26; down = 0x28; left = 0x25; right = 0x27; esc = 0x1B; enter = 0x0D; delete = 0x2E
  '.' = 0xBE; 'nat' = 0xBB; 'num+' = 0x6B; 'num-' = 0x6D }
$EXTENDED = @(0x26, 0x28, 0x25, 0x27, 0x2E)

function Press([string]$token) {
  Guard
  $parts = $token -split '\+(?=.)'
  if ($token -eq 'num+') { $parts = @('num+') }
  $mods = @(); $key = $parts[-1]
  if ($parts.Count -gt 1) { $mods = $parts[0..($parts.Count - 2)] }
  $code = if ($VK.ContainsKey($key)) { $VK[$key] } else { [int][char]$key.ToUpper() }
  $ext = $EXTENDED -contains $code
  foreach ($m in $mods) { [W]::Down($VK[$m], $false) }
  [W]::Down($code, $ext); [W]::Up($code, $ext)
  foreach ($m in ($mods | Select-Object -Last 3)) { [W]::Up($VK[$m], $false) }
  Start-Sleep -Milliseconds 220
}

function GoToBar([int]$bar) {
  Press 'esc'; Press 'esc'
  Press 'ctrl+f'; Start-Sleep -Milliseconds 300
  Press 'ctrl+a'
  foreach ($digit in "$bar".ToCharArray()) { Press ([string]$digit) }
  Start-Sleep -Milliseconds 300
  Press 'enter'; Start-Sleep -Milliseconds 500
}

$index = 0
foreach ($scenario in $scenarios) {
  $index++
  GoToBar $scenario.bar
  foreach ($token in ($scenario.keys -split ' ')) {
    if ($token -like 'find:*') { GoToBar ([int]($token -replace 'find:', '')) } else { Press $token }
  }
  Press 'esc'; Start-Sleep -Milliseconds 300
  [W]::Shot($window, ("$dir\shot{0:d2}.png" -f $index))
  "{0:d2} {1}" -f $index, $scenario.name
}

Press 'ctrl+s'; Start-Sleep 3
[W]::Shot($window, "$dir\shot-saved.png")
Guard
[void]$process.CloseMainWindow(); Start-Sleep 3; $process.Refresh()
"closed cleanly=$($process.HasExited)"
if (-not $process.HasExited) { [W]::Shot($window, "$dir\shot-close-prompt.png") }
[void][W]::Focus($userWindow)

if ($process.HasExited) {
  Copy-Item "$dir\settings.backup.ini" $settings -Force
  if ($recentExisted) { Copy-Item "$dir\recent.backup.json" $recent -Force } else { Remove-Item $recent -ErrorAction SilentlyContinue }
  'settings restored'
}
