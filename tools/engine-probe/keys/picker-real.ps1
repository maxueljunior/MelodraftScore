# Drives a native Windows file dialog opened by Chrome (showOpenFilePicker, showSaveFilePicker), as a
# person would: it waits for the dialog, takes screenshots and types into it. real-picker.mjs runs it.
# Every key first checks that the dialog is in front, so nothing can be typed into another program.
# The steps file has one step per line:
#   wait           wait up to 30 s for a Chrome dialog (window class #32770) and bring it to the front
#   shot:<name>    screenshot of the dialog and the space below it (where a list opens), <dir>\<name>.png
#   chrome         brings the Chrome window of the page (title "... Notavia") to the front
#   winshot:<name> screenshot of that Chrome window, with the browser's own bars and prompts
#   text:<text>    types the text, character by character
#   gone           waits up to 30 s for the dialog to close
#   where:<name>   the folder the dialog shows and its File name box (dialog-folder.ps1), <dir>\<name>.dialog.json
#   anything else  a key, such as tab, shift+tab, alt+down, esc, enter, alt+n
# Usage: picker-real.ps1 <steps file> <screenshot dir>
param($StepsFile, $Dir)
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Drawing @"
using System;using System.Text;using System.Runtime.InteropServices;using System.Drawing;using System.Drawing.Imaging;
public static class P{
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern bool BringWindowToTop(IntPtr h);
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")]public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern IntPtr GetWindow(IntPtr h,uint cmd);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool f);
 [DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
 public delegate bool EnumProc(IntPtr h,IntPtr l);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc f,IntPtr l);
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int L,T,R,B;}
 [StructLayout(LayoutKind.Sequential)]public struct KI{public ushort vk,scan;public uint flags,time;public IntPtr extra;}
 [StructLayout(LayoutKind.Explicit,Size=40)]public struct INP{[FieldOffset(0)]public uint type;[FieldOffset(8)]public KI ki;}
 [DllImport("user32.dll")]public static extern uint SendInput(uint n,INP[] i,int s);
 static void Send(ushort vk,ushort scan,uint flags){var a=new INP[1];a[0].type=1;a[0].ki.vk=vk;a[0].ki.scan=scan;a[0].ki.flags=flags;SendInput(1,a,Marshal.SizeOf(typeof(INP)));}
 public static void Down(ushort v,bool ext){Send(v,0,ext?1u:0u);}
 public static void Up(ushort v,bool ext){Send(v,0,(ext?1u:0u)|2u);}
 public static void Char(char c){Send(0,(ushort)c,4u);Send(0,(ushort)c,4u|2u);}
 public static string Class(IntPtr h){var s=new StringBuilder(256);GetClassName(h,s,256);return s.ToString();}
 public static string Title(IntPtr h){var s=new StringBuilder(512);GetWindowText(h,s,512);return s.ToString();}
 public static bool Focus(IntPtr h){var fg=GetForegroundWindow();uint p;uint t=GetWindowThreadProcessId(fg,out p);uint me=GetCurrentThreadId();AttachThreadInput(me,t,true);BringWindowToTop(h);SetForegroundWindow(h);AttachThreadInput(me,t,false);return GetForegroundWindow()==h;}
 public static void Shot(int l,int t,int w,int ht,string path){using(var b=new Bitmap(w,ht)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(l,t,0,0,new Size(w,ht));b.Save(path,ImageFormat.Png);}}
 public static IntPtr FindChrome(uint[] pids,string title){IntPtr found=IntPtr.Zero;EnumWindows((h,l)=>{if(!IsWindowVisible(h)||Class(h)!="Chrome_WidgetWin_1"||!Title(h).Contains(title))return true;uint p;GetWindowThreadProcessId(h,out p);if(Array.IndexOf(pids,p)<0)return true;found=h;return false;},IntPtr.Zero);return found;}
 public static IntPtr FindDialog(uint[] pids){IntPtr found=IntPtr.Zero;EnumWindows((h,l)=>{if(!IsWindowVisible(h)||Class(h)!="#32770")return true;uint p;GetWindowThreadProcessId(h,out p);if(Array.IndexOf(pids,p)<0)return true;found=h;return false;},IntPtr.Zero);return found;}
}
"@
[void][P]::SetProcessDPIAware()

$userWindow = [P]::GetForegroundWindow()
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; up = 0x26; down = 0x28; left = 0x25; right = 0x27; esc = 0x1B; enter = 0x0D; tab = 0x09; delete = 0x2E; home = 0x24; end = 0x23; f4 = 0x73 }
$EXTENDED = @(0x26, 0x28, 0x25, 0x27, 0x2E, 0x24, 0x23)
$dialog = [IntPtr]::Zero
$chromeWindow = [IntPtr]::Zero

function ChromeIds { [uint32[]]@(Get-Process chrome -ErrorAction SilentlyContinue | ForEach-Object { [uint32]$_.Id }) }

function InFront {
  if ($dialog -eq [IntPtr]::Zero -or [P]::GetForegroundWindow() -ne $dialog) {
    $fg = [P]::GetForegroundWindow()
    throw "ABORTED: the dialog is not in front (front: '$([P]::Title($fg))', class $([P]::Class($fg)))"
  }
}

function Press([string]$token) {
  InFront
  $parts = $token -split '\+'
  $mods = @(); $key = $parts[-1]
  if ($parts.Count -gt 1) { $mods = $parts[0..($parts.Count - 2)] }
  $code = if ($VK.ContainsKey($key)) { $VK[$key] } else { [int][char]$key.ToUpper() }
  $ext = $EXTENDED -contains $code
  foreach ($m in $mods) { [P]::Down($VK[$m], $false) }
  [P]::Down($code, $ext); [P]::Up($code, $ext)
  foreach ($m in $mods) { [P]::Up($VK[$m], $false) }
  Start-Sleep -Milliseconds 400
}

try {
  foreach ($step in (Get-Content $StepsFile -Encoding UTF8 | Where-Object { $_ })) {
    if ($step -eq 'wait') {
      for ($i = 0; $i -lt 60 -and $dialog -eq [IntPtr]::Zero; $i++) {
        Start-Sleep -Milliseconds 500
        $dialog = [P]::FindDialog((ChromeIds))
      }
      if ($dialog -eq [IntPtr]::Zero) { throw 'No Chrome file dialog appeared' }
      Start-Sleep 1
      $fg = [P]::GetForegroundWindow()
      if ($fg -ne $dialog) {
        # Say what was in front before taking it; the user's window comes back to the front at the end.
        [uint32]$fgPid = 0; [void][P]::GetWindowThreadProcessId($fg, [ref]$fgPid)
        $fgName = (Get-Process -Id $fgPid -ErrorAction SilentlyContinue).ProcessName
        "front before: '$([P]::Title($fg))' ($fgName)"
        if (-not [P]::Focus($dialog)) { throw "Could not bring the dialog to the front (front: '$([P]::Title($fg))', $fgName)" }
      }
      "dialog: '$([P]::Title($dialog))'"
    } elseif ($step -like 'shot:*') {
      Start-Sleep -Milliseconds 500
      $r = New-Object P+RECT; [void][P]::GetWindowRect($dialog, [ref]$r)
      [P]::Shot($r.L, $r.T, $r.R - $r.L, $r.B - $r.T + 420, "$Dir\$($step.Substring(5)).png")
    } elseif ($step -eq 'chrome') {
      $chromeWindow = [P]::FindChrome((ChromeIds), 'Notavia')
      if ($chromeWindow -eq [IntPtr]::Zero) { throw 'No Chrome window with the page' }
      $fg = [P]::GetForegroundWindow()
      if ($fg -ne $chromeWindow) {
        [uint32]$fgPid = 0; [void][P]::GetWindowThreadProcessId($fg, [ref]$fgPid)
        "front before: '$([P]::Title($fg))' ($((Get-Process -Id $fgPid -ErrorAction SilentlyContinue).ProcessName))"
        if (-not [P]::Focus($chromeWindow)) { throw 'Could not bring Chrome to the front' }
      }
      $dialog = $chromeWindow
      Start-Sleep -Milliseconds 500
    } elseif ($step -like 'winshot:*') {
      Start-Sleep -Milliseconds 500
      $r = New-Object P+RECT; [void][P]::GetWindowRect($chromeWindow, [ref]$r)
      [P]::Shot($r.L, $r.T, $r.R - $r.L, $r.B - $r.T, "$Dir\$($step.Substring(8)).png")
    } elseif ($step -like 'text:*') {
      foreach ($c in $step.Substring(5).ToCharArray()) { InFront; [P]::Char($c); Start-Sleep -Milliseconds 15 }
      Start-Sleep -Milliseconds 300
    } elseif ($step -like 'screen:*') {
      # Item 2e5b2: the whole screen (Chrome's own prompts, which a window's screenshot may miss)
      Start-Sleep -Milliseconds 500
      Add-Type -AssemblyName System.Windows.Forms
      $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
      [P]::Shot($vs.Left, $vs.Top, $vs.Width, $vs.Height, "$Dir\$($step.Substring(7)).png")
    } elseif ($step -like 'wait:*') {
      Start-Sleep -Milliseconds ([int]$step.Substring(5))
    } elseif ($step -like 'where:*') {
      # Item 2e5b2: the folder the dialog shows and its File name box (dialog-folder.ps1), as a line of the output
      $w = & "$PSScriptRoot\dialog-folder.ps1" ((ChromeIds) -join ',') "$Dir\$($step.Substring(6)).dialog.json"
      "where $($step.Substring(6)): $w"
    } elseif ($step -eq 'gone') {
      for ($i = 0; $i -lt 60 -and [P]::IsWindow($dialog) -and [P]::IsWindowVisible($dialog); $i++) { Start-Sleep -Milliseconds 500 }
      if ([P]::IsWindow($dialog) -and [P]::IsWindowVisible($dialog)) { throw 'The dialog did not close' }
      $dialog = [IntPtr]::Zero
      'dialog closed'
    } else {
      Press $step
    }
  }
} finally {
  if ($userWindow -ne [IntPtr]::Zero -and [P]::IsWindow($userWindow)) { [void][P]::Focus($userWindow) }
}
