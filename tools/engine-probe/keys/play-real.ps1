# Drives playback in the real MuseScore Studio, step by step, and records what happened: each step's
# time and screenshots of the window, on one clock (QPC, 100 ns units). With -record, also what the
# computer played (loopback-record.ps1), on the same clock. Kaspersky on this computer stops the
# recorder with a microphone prompt that only the user can answer, so it is off by default.
# The same steps as probe-playback.mjs, so the two apps can be compared.
# One fresh run of the app on a copy of the score, maximized. Every key and click checks first that
# the app's window is in front, so nothing reaches another program.
#   key:<keys>        as in run-real.ps1: space, shift+space, ctrl+home, right, n, d, f10, tab...
#   type:<text>       types letters, digits, '-' and '.'
#   text:<text>       types any characters, as characters (a path into a save dialog); %20 is a space
# Settings, recent files and workspaces (where open panels are kept) are backed up and put back.
#   click:<x>,<y>     a left click at window coordinates (physical pixels); sclick:<x>,<y> with Shift held
#   dblclick:<x>,<y>  a double click; rclick:<x>,<y> a right click; move:<x>,<y> the pointer only (to open a submenu)
#   wheel:<x>,<y>:<delta>[:ctrl|shift]  the mouse wheel turned there (120 is one notch away from the user), with a key held
#   pen:<x>,<y>  penhold:<x>,<y>[,<ms>]  penright:<x>,<y> (the side button held)  pendrag:<x1>,<y1>:<x2>,<y2>  penhover:<x>,<y>
#   penaway:<x>,<y>  a pen (item 7c), through the system's pen injection (InjectSyntheticPointerInput), as a tablet's pen
#   wait:<ms>  shot:<name>  frames:<name>:<ms>:<every ms>  mark:<label>
#   screen:<name>     a picture of the whole screen, and the window in front (for dialogs of the system)
#   uia:<name>        the texts of the app's text fields as UI Automation gives them (uia-text.ps1), in <name>.uia.txt
#   dialog:<name>     the folder and the file name of the app's file dialog open now (dialog-folder.ps1), <name>.dialog.json
# -allow: names of other processes whose windows may be in front, such as the system's print dialog
# (Windows 11 shows it in explorer), and only with a title that matches -allowTitle.
# <score.mscz> "none" starts the app with no score, on its Home page (for File > New, item 5).
# -ini: lines added to MuseScore4.ini for this run only, after the backup (such as
# "[project]","shouldAskSaveLocationType=false"), so that a first save goes straight to the file dialog.
# -workspaces (item 2f6): the app starts with these workspaces instead of the user's (a folder of .mws
# files; "empty" for none, as on a first start), and what it saved there is copied to workspaces.after.
# -sessionFrom (item 2e3, autosave): the app starts with this session.json (the scores that were open when
# an earlier run was stopped by force), so that it asks "The previous session quit unexpectedly"; and what
# the app left in session.json at the end of every run is copied to session.after.json. -kill ends the app
# by force at the end without asking it to close first, as a crash does.
# -recentFiles (item 2e2c, Program start): the app starts with these files in File > Open recent (recent_files.json),
# the most recent first; "none" for an empty list.
# -midiMappings (item 2e4c, Preferences > MIDI mappings): the app starts with this midi_mappings.xml ("none" for no
# file, as on a first start); the user's file is backed up and put back, and what the app left is copied to
# midi_mappings.after.xml (no such file when the app left none).
# -shortcuts (item 2e5a, Preferences > Shortcuts): the app starts with this shortcuts.xml ("none" for no file, as on a
# first start); the user's file is backed up and put back, and what the app left is copied to shortcuts.after.xml.
# -extensionsConfig (item 2i4, Home > Plugins): the app starts with this extensions\config.json, which plugins are enabled
# ("none" for no file, as on a first start); the user's file is backed up and put back, and what the app left is copied
# to extensions-config.after.json.
# Usage: play-real.ps1 <score.mscz | none> <empty scratch dir> "<steps separated by spaces>" [-record] [-allow a,b] [-allowTitle <regex>] [-ini a,b] [-workspaces <dir | empty>] [-sessionFrom <session.json>] [-recentFiles a,b] [-midiMappings <file | none>] [-shortcuts <file | none>] [-extensionsConfig <file | none>] [-kill]
param($score, $dir, $steps, [switch]$record, [string[]]$allow = @(), [string]$allowTitle = '.', [string[]]$ini = @(), [string]$workspacesFrom = '', [string]$sessionFrom = '', [string[]]$recentFiles = @(), [string]$midiMappings = '', [string]$shortcutsFrom = '', [string]$extensionsConfig = '', [switch]$kill)
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms @"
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
 [DllImport("user32.dll")]public static extern IntPtr GetKeyboardLayout(uint thread);
 public static string Layout(IntPtr h){uint p;uint t=GetWindowThreadProcessId(h,out p);return ((long)GetKeyboardLayout(t)).ToString("X8");}
 public static void Down(ushort v,bool ext){var a=new INP[1];a[0].type=1;a[0].ki.vk=v;a[0].ki.flags=ext?1u:0u;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static void Up(ushort v,bool ext){var a=new INP[1];a[0].type=1;a[0].ki.vk=v;a[0].ki.flags=(ext?1u:0u)|2u;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static void Char(char c){var a=new INP[2];a[0].type=1;a[0].ki.scan=c;a[0].ki.flags=4u;a[1].type=1;a[1].ki.scan=c;a[1].ki.flags=6u;SendInput(2,a,Marshal.SizeOf(typeof(INP)));}
 public static void Screen(string path){var s=System.Windows.Forms.SystemInformation.VirtualScreen;using(var b=new Bitmap(s.Width,s.Height)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(s.Left,s.Top,0,0,new Size(s.Width,s.Height));b.Save(path,ImageFormat.Png);}}
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,System.Text.StringBuilder s,int n);
 public static string Title(IntPtr h){var s=new System.Text.StringBuilder(512);GetWindowText(h,s,512);return s.ToString();}
 public static bool Focus(IntPtr h){var fg=GetForegroundWindow();uint p;uint t=GetWindowThreadProcessId(fg,out p);uint me=GetCurrentThreadId();AttachThreadInput(me,t,true);BringWindowToTop(h);SetForegroundWindow(h);AttachThreadInput(me,t,false);return GetForegroundWindow()==h;}
 public static void Click(IntPtr h,int x,int y){RECT r;GetWindowRect(h,out r);SetCursorPos(r.L+x,r.T+y);System.Threading.Thread.Sleep(30);mouse_event(2,0,0,0,IntPtr.Zero);mouse_event(4,0,0,0,IntPtr.Zero);}
 public static void RClick(IntPtr h,int x,int y){RECT r;GetWindowRect(h,out r);SetCursorPos(r.L+x,r.T+y);System.Threading.Thread.Sleep(30);mouse_event(8,0,0,0,IntPtr.Zero);mouse_event(16,0,0,0,IntPtr.Zero);}
 public static void Move(IntPtr h,int x,int y){RECT r;GetWindowRect(h,out r);SetCursorPos(r.L+x,r.T+y);}
 public static void Wheel(IntPtr h,int x,int y,int d){RECT r;GetWindowRect(h,out r);SetCursorPos(r.L+x,r.T+y);System.Threading.Thread.Sleep(80);mouse_event(0x800u,0,0,unchecked((uint)d),IntPtr.Zero);}
 [DllImport("user32.dll",SetLastError=true)]public static extern IntPtr CreateSyntheticPointerDevice(uint type,uint max,uint mode);
 [DllImport("user32.dll",SetLastError=true)]public static extern bool InjectSyntheticPointerInput(IntPtr dev,byte[] info,uint count);
 static IntPtr pen=IntPtr.Zero;
 // Item 7c: a pen through the system's pointer injection (a synthetic pen device, as a tablet's pen sends
 // WM_POINTER messages). POINTER_TYPE_INFO with a POINTER_PEN_INFO, laid out by hand (x64: 152 bytes).
 // flags: POINTER_FLAG_INRANGE 0x2, INCONTACT 0x4, FIRSTBUTTON 0x10, SECONDBUTTON 0x20, DOWN 0x10000, UPDATE 0x20000, UP 0x40000
 public static void PenAt(IntPtr h,int x,int y,uint flags,uint penFlags,int change){
  if(pen==IntPtr.Zero){pen=CreateSyntheticPointerDevice(3,1,1);if(pen==IntPtr.Zero)throw new Exception("CreateSyntheticPointerDevice failed: "+Marshal.GetLastWin32Error());}
  RECT r;GetWindowRect(h,out r);
  var b=new byte[152];
  Action<int,uint> u=(o,v)=>BitConverter.GetBytes(v).CopyTo(b,o);
  u(0,3);u(8,3);u(8+12,flags);u(8+32,(uint)(r.L+x));u(8+36,(uint)(r.T+y));u(8+88,(uint)change);
  u(8+96,penFlags);u(8+100,1u);u(8+104,(flags&0x4)!=0?512u:0u);
  if(!InjectSyntheticPointerInput(pen,b,1))throw new Exception("InjectSyntheticPointerInput failed: "+Marshal.GetLastWin32Error());
 }
 public static void PenTap(IntPtr h,int x,int y,int holdMs,bool barrel){
  uint pf=barrel?1u:0u;uint btn=barrel?0x20u:0x10u;
  for(int i=0;i<3;i++){PenAt(h,x,y,0x2|0x20000,pf,0);System.Threading.Thread.Sleep(16);}
  PenAt(h,x,y,0x2|0x4|btn|0x10000,pf,barrel?3:1);
  for(int t=0;t<holdMs;t+=16){System.Threading.Thread.Sleep(16);PenAt(h,x,y,0x2|0x4|btn|0x20000,pf,0);}
  PenAt(h,x,y,0x2|0x40000,pf,barrel?4:2);System.Threading.Thread.Sleep(16);
  PenAt(h,x,y,0x2|0x20000,0,0);
 }
 public static void PenDrag(IntPtr h,int x1,int y1,int x2,int y2){
  for(int i=0;i<3;i++){PenAt(h,x1,y1,0x2|0x20000,0,0);System.Threading.Thread.Sleep(16);}
  PenAt(h,x1,y1,0x2|0x4|0x10|0x10000,0,1);
  for(int i=1;i<=20;i++){System.Threading.Thread.Sleep(16);PenAt(h,x1+(x2-x1)*i/20,y1+(y2-y1)*i/20,0x2|0x4|0x10|0x20000,0,0);}
  PenAt(h,x2,y2,0x2|0x40000,0,2);System.Threading.Thread.Sleep(16);PenAt(h,x2,y2,0x2|0x20000,0,0);
 }
 public static void PenHover(IntPtr h,int x,int y){for(int i=0;i<4;i++){PenAt(h,x,y+i,0x2|0x20000,0,0);System.Threading.Thread.Sleep(16);}}
 public static void PenAway(IntPtr h,int x,int y){PenAt(h,x,y,0x20000,0,0);}
 public static void Shot(IntPtr h,string path){RECT r;GetWindowRect(h,out r);int w=r.R-r.L,ht=r.B-r.T;using(var b=new Bitmap(w,ht)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(r.L,r.T,0,0,new Size(w,ht));b.Save(path,ImageFormat.Png);}}
}
"@
[void][P]::SetProcessDPIAware()

$settings = "$env:APPDATA\MuseScore\MuseScore4.ini"
$recent = "$env:LOCALAPPDATA\MuseScore\MuseScore4\recent_files.json"
Copy-Item $settings "$dir\settings.backup.ini" -Force
$recentExisted = Test-Path $recent
if ($recentExisted) { Copy-Item $recent "$dir\recent.backup.json" -Force }
# The scores open when the app is stopped by force (a dialog left in front at the end, item 2f7d) stay in
# session.json, and the next start asks "The previous session quit unexpectedly" and opens no score.
$session = "$env:LOCALAPPDATA\MuseScore\MuseScore4\session\session.json"
$sessionExisted = Test-Path $session
if ($sessionExisted) { Copy-Item $session "$dir\session.backup.json" -Force }
if ($sessionFrom) {
  New-Item -ItemType Directory (Split-Path $session) -Force | Out-Null
  Copy-Item $sessionFrom $session -Force
}
# Panels left open (the mixer, for one) are saved in the workspace when the app closes.
$workspaces = "$env:LOCALAPPDATA\MuseScore\MuseScore4\workspaces"
if (Test-Path $workspaces) { Copy-Item $workspaces "$dir\workspaces.backup" -Recurse -Force }
if ($workspacesFrom) {
  if (Test-Path $workspaces) { Remove-Item $workspaces -Recurse -Force }
  New-Item -ItemType Directory $workspaces | Out-Null
  if ($workspacesFrom -ne 'empty') { Copy-Item "$workspacesFrom\*" $workspaces -Recurse -Force }
}
$mappings = "$env:LOCALAPPDATA\MuseScore\MuseScore4\midi_mappings.xml"
$mappingsExisted = Test-Path $mappings
if ($mappingsExisted) { Copy-Item $mappings "$dir\midi_mappings.backup.xml" -Force }
# Reset preferences deletes the user's shortcuts.xml too ("delete all custom shortcuts"; item 2e4c found it gone)
$shortcuts = "$env:LOCALAPPDATA\MuseScore\MuseScore4\shortcuts.xml"
$shortcutsExisted = Test-Path $shortcuts
if ($shortcutsExisted) { Copy-Item $shortcuts "$dir\shortcuts.backup.xml" -Force }
if ($midiMappings) {
  if ($midiMappings -eq 'none') { Remove-Item $mappings -ErrorAction SilentlyContinue } else { Copy-Item $midiMappings $mappings -Force }
}
if ($shortcutsFrom) {
  if ($shortcutsFrom -eq 'none') { Remove-Item $shortcuts -ErrorAction SilentlyContinue } else { Copy-Item $shortcutsFrom $shortcuts -Force }
}
# Item 2i4: which plugins are enabled (Home > Plugins); enabling one there writes this file
$extConfig = "$env:LOCALAPPDATA\MuseScore\MuseScore4\extensions\config.json"
$extConfigExisted = Test-Path $extConfig
if ($extConfigExisted) { Copy-Item $extConfig "$dir\extensions-config.backup.json" -Force }
if ($extensionsConfig) {
  New-Item -ItemType Directory (Split-Path $extConfig) -Force | Out-Null
  if ($extensionsConfig -eq 'none') { Remove-Item $extConfig -ErrorAction SilentlyContinue } else { Copy-Item $extensionsConfig $extConfig -Force }
}
if ($ini.Count) { Add-Content $settings ("`r`n" + ($ini -join "`r`n")) }
if ($recentFiles.Count) {
  $list = @($recentFiles | Where-Object { $_ -ne 'none' } | ForEach-Object { $_.Replace([char]92, [char]47) })
  New-Item -ItemType Directory (Split-Path $recent) -Force | Out-Null
  [IO.File]::WriteAllText($recent, (ConvertTo-Json -InputObject $list), (New-Object Text.UTF8Encoding $false))
}

$userWindow = [P]::GetForegroundWindow()
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; space = 0x20; up = 0x26; down = 0x28; left = 0x25; right = 0x27; esc = 0x1B; enter = 0x0D; delete = 0x2E; home = 0x24; end = 0x23 }
for ($f = 1; $f -le 12; $f++) { $VK["f$f"] = 0x6F + $f }
$VK['tab'] = 0x09; $VK['backspace'] = 0x08; $VK['minus'] = 0xBD; $VK['period'] = 0xBE
# Keys by position on a US keyboard; the layout of the app's window is written to steps.json ("layout").
$VK['comma'] = 0xBC; $VK['semicolon'] = 0xBA; $VK['slash'] = 0xBF
$EXTENDED = @(0x26, 0x28, 0x25, 0x27, 0x2E, 0x24, 0x23)
$now = { [long]([Diagnostics.Stopwatch]::GetTimestamp() * 1e7 / [Diagnostics.Stopwatch]::Frequency) }
$log = New-Object System.Collections.ArrayList

# The app's own popups (the speed popup of the playback toolbar, for one) are windows of their own,
# so the guard accepts any window of the app's process.
function Guard {
  $fg = [P]::GetForegroundWindow()
  if ($fg -eq $window) { return }
  $fgPid = 0; [void][P]::GetWindowThreadProcessId($fg, [ref]$fgPid)
  if ($fgPid -eq $process.Id) { return }
  $fgName = (Get-Process -Id $fgPid -ErrorAction SilentlyContinue).ProcessName
  if (($allow -contains $fgName) -and ([P]::Title($fg) -match $allowTitle)) { return }
  throw "ABORTED: another window took the foreground ($fgName)"
}
function Front {
  $fg = [P]::GetForegroundWindow()
  $fgPid = 0; [void][P]::GetWindowThreadProcessId($fg, [ref]$fgPid)
  return "$((Get-Process -Id $fgPid -ErrorAction SilentlyContinue).ProcessName): $([P]::Title($fg))"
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

$noScore = $score -eq 'none'
$name = if ($noScore) { 'MuseScore Studio' } else { [IO.Path]::GetFileNameWithoutExtension($score) }
$copy = "$dir\$name.mscz"
# Item 2g: an uncompressed score folder (<folder>\<name>.mscx): the folder is copied, and its main file opened
if (-not $noScore -and $score -like '*.mscx') {
  $folder = Split-Path -Parent (Resolve-Path $score)
  $copy = "$dir\$(Split-Path -Leaf $folder)\$name.mscx"
  Copy-Item $folder "$dir\$(Split-Path -Leaf $folder)" -Recurse -Force
} elseif (-not $noScore) { Copy-Item $score $copy -Force }
$recorder = $null
$process = $null
try {
  $exe = 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
  $process = if ($noScore) { Start-Process $exe -PassThru } else { Start-Process $exe -ArgumentList "`"$copy`"" -PassThru }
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
  # A window of the app's own in front (the question "The previous session quit unexpectedly", item 2e3, is a
  # window of its own over the main one, which then can't be brought in front of it) counts as the app's.
  $appInFront = { $fgPid = 0; [void][P]::GetWindowThreadProcessId([P]::GetForegroundWindow(), [ref]$fgPid); $fgPid -eq $process.Id }
  for ($i = 0; $i -lt 5 -and -not [P]::Focus($window) -and -not (& $appInFront); $i++) {
    [P]::Down(0x12, $false); [P]::Up(0x12, $false)
    if ($i -ge 1) { [void][P]::ShowWindow($window, 6); Start-Sleep -Milliseconds 500; [void][P]::ShowWindow($window, 9); [P]::SwitchToThisWindow($window, $true) }
    Start-Sleep 1
  }
  if (-not (& $appInFront)) { throw "Could not bring the window to the front (title: $($process.MainWindowTitle))" }
  [void][P]::ShowWindow($window, 3); Start-Sleep 3
  [void]$log.Add(@{ step = 'layout'; layout = [P]::Layout($window) })

  if ($record) { $recorder = Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\loopback-record.ps1`" `"$dir\record.wav`" 600" -PassThru -WindowStyle Hidden; Start-Sleep 2 }
  if (-not [P]::Focus($window) -and -not (& $appInFront)) { throw 'Could not bring the window back to the front' }

  foreach ($step in ($steps -split ' ' | Where-Object { $_ })) {
    $kind, $arg = $step -split ':', 2
    switch ($kind) {
      'key' { $t = & $now; Press $arg; [void]$log.Add(@{ step = $step; t = $t }); Start-Sleep -Milliseconds 50 }
      'type' {
        $t = & $now
        foreach ($ch in $arg.ToCharArray()) { $k = switch ($ch) { '-' { 'minus' } '.' { 'period' } default { [string]$ch } }; Press $k; Start-Sleep -Milliseconds 30 }
        [void]$log.Add(@{ step = $step; t = $t })
      }
      'text' {
        $t = & $now
        foreach ($ch in $arg.Replace('%20', ' ').ToCharArray()) { Guard; [P]::Char($ch); Start-Sleep -Milliseconds 20 }
        [void]$log.Add(@{ step = $step; t = $t })
      }
      'screen' { $t = & $now; [P]::Screen("$dir\$arg.png"); [void]$log.Add(@{ step = $step; t = $t; file = "$arg.png"; front = (Front) }) }
      'click' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::Click($window, [int]$x, [int]$y); [void]$log.Add(@{ step = $step; t = $t }) }
      'dblclick' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::Click($window, [int]$x, [int]$y); Start-Sleep -Milliseconds 60; [P]::Click($window, [int]$x, [int]$y); [void]$log.Add(@{ step = $step; t = $t }) }
      'rclick' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::RClick($window, [int]$x, [int]$y); [void]$log.Add(@{ step = $step; t = $t }) }
      'move' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::Move($window, [int]$x, [int]$y); [void]$log.Add(@{ step = $step; t = $t }) }
      'wheel' {
        # wheel:<x>,<y>:<delta>[:ctrl|shift] - a turn of the mouse wheel there (120 is one notch, away from the user)
        Guard; $w = $arg -split ':'; $x, $y = $w[0] -split ','; $mod = if ($w.Count -gt 2) { $VK[$w[2]] } else { 0 }
        $t = & $now
        if ($mod) { [P]::Down($mod, $false); Start-Sleep -Milliseconds 50 }
        [P]::Wheel($window, [int]$x, [int]$y, [int]$w[1])
        if ($mod) { Start-Sleep -Milliseconds 50; [P]::Up($mod, $false) }
        [void]$log.Add(@{ step = $step; t = $t }); Start-Sleep -Milliseconds 300
      }
      'sclick' {
        Guard; $x, $y = $arg -split ','; $t = & $now
        [P]::Down(0x10, $false); [P]::Click($window, [int]$x, [int]$y); Start-Sleep -Milliseconds 30; [P]::Up(0x10, $false)
        [void]$log.Add(@{ step = $step; t = $t })
      }
      # Item 7c: a pen, through the system's pen injection (window coordinates, physical pixels)
      'pen' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::PenTap($window, [int]$x, [int]$y, 60, $false); [void]$log.Add(@{ step = $step; t = $t }) }
      'penhold' { Guard; $x, $y, $ms = $arg -split ','; if (-not $ms) { $ms = 1500 }; $t = & $now; [P]::PenTap($window, [int]$x, [int]$y, [int]$ms, $false); [void]$log.Add(@{ step = $step; t = $t }) }
      'penright' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::PenTap($window, [int]$x, [int]$y, 60, $true); [void]$log.Add(@{ step = $step; t = $t }) }
      'pendrag' { Guard; $a, $b = $arg -split ':'; $x1, $y1 = $a -split ','; $x2, $y2 = $b -split ','; $t = & $now; [P]::PenDrag($window, [int]$x1, [int]$y1, [int]$x2, [int]$y2); [void]$log.Add(@{ step = $step; t = $t }) }
      'penhover' { Guard; $x, $y = $arg -split ','; $t = & $now; [P]::PenHover($window, [int]$x, [int]$y); [void]$log.Add(@{ step = $step; t = $t }) }
      'penaway' { $x, $y = $arg -split ','; [P]::PenAway($window, [int]$x, [int]$y) }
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
      # uia:<name> (item 2e3e): the texts the app shows to UI Automation (uia-text.ps1), in <name>.uia.txt
      'uia' {
        $t = & $now
        try { $r = & "$PSScriptRoot\uia-text.ps1" $process.Id "$dir\$arg.uia.txt" } catch { $r = "failed: $_" }
        [void]$log.Add(@{ step = $step; t = $t; file = "$arg.uia.txt"; result = "$r" })
      }
      # dialog:<name> (item 2e5b2): the folder and the file name of the app's file dialog open now (dialog-folder.ps1),
      # in <name>.dialog.json
      'dialog' {
        $t = & $now
        try { $r = & "$PSScriptRoot\dialog-folder.ps1" "$($process.Id)" "$dir\$arg.dialog.json" } catch { $r = "failed: $_" }
        [void]$log.Add(@{ step = $step; t = $t; file = "$arg.dialog.json"; result = "$r" })
      }
      default { throw "unknown step $step" }
    }
  }
  Start-Sleep 1
} finally {
  if ($recorder) {
    Set-Content "$dir\record.wav.stop" 'stop'
    $recorder.WaitForExit(20000) | Out-Null
  }
  if ($kill -and $process -and -not $process.HasExited) { Stop-Process -Id $process.Id -Force; Start-Sleep 2; $process.Refresh() }
  if ($process -and -not $process.HasExited) {
    [void]$process.CloseMainWindow(); Start-Sleep 3; $process.Refresh()
    if (-not $process.HasExited) {
      # A changed score asks whether to save: don't.
      if ([P]::GetForegroundWindow() -eq $process.MainWindowHandle) { [P]::Shot($process.MainWindowHandle, "$dir\close-prompt.png") }
      Stop-Process -Id $process.Id -Force; Start-Sleep 1
    }
  }
  [void][P]::Focus($userWindow)
  # What the app wrote to its settings in this run (item 2e: Preferences), before the backup goes back.
  Copy-Item $settings "$dir\settings.after.ini" -Force -ErrorAction SilentlyContinue
  Copy-Item "$dir\settings.backup.ini" $settings -Force
  if ($workspacesFrom -and (Test-Path $workspaces)) { Copy-Item $workspaces "$dir\workspaces.after" -Recurse -Force }
  # Item 2i1 (the Home page): the list of Open recent the app left (Remove from recent files list)
  if (Test-Path $recent) { Copy-Item $recent "$dir\recent.after.json" -Force }
  if ($recentExisted) { Copy-Item "$dir\recent.backup.json" $recent -Force } else { Remove-Item $recent -ErrorAction SilentlyContinue }
  if (Test-Path $mappings) { Copy-Item $mappings "$dir\midi_mappings.after.xml" -Force }
  if ($mappingsExisted) { Copy-Item "$dir\midi_mappings.backup.xml" $mappings -Force } else { Remove-Item $mappings -ErrorAction SilentlyContinue }
  if (Test-Path $shortcuts) { Copy-Item $shortcuts "$dir\shortcuts.after.xml" -Force }
  if ($shortcutsExisted) { Copy-Item "$dir\shortcuts.backup.xml" $shortcuts -Force } else { Remove-Item $shortcuts -ErrorAction SilentlyContinue }
  if (Test-Path $extConfig) { Copy-Item $extConfig "$dir\extensions-config.after.json" -Force }
  if ($extConfigExisted) { Copy-Item "$dir\extensions-config.backup.json" $extConfig -Force } else { Remove-Item $extConfig -ErrorAction SilentlyContinue }
  if (Test-Path $session) { Copy-Item $session "$dir\session.after.json" -Force }
  if ($sessionExisted) { Copy-Item "$dir\session.backup.json" $session -Force } else { Remove-Item $session -ErrorAction SilentlyContinue }
  if (Test-Path "$dir\workspaces.backup") { Remove-Item $workspaces -Recurse -Force; Copy-Item "$dir\workspaces.backup" $workspaces -Recurse -Force }
  elseif ($workspacesFrom) { Remove-Item $workspaces -Recurse -Force -ErrorAction SilentlyContinue }
  $log | ConvertTo-Json -Depth 3 | Set-Content "$dir\steps.json" -Encoding utf8
  'settings restored'
}
