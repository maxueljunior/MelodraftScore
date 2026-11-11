# Takes a picture of the whole screen and then presses keys through the system, as a user does: for the
# browser's own dialogs, which a page's scripts and Playwright can't reach (print-dialog.mjs).
# Does nothing, and exits 2, if the window in front has a title that doesn't match <titleRegex>.
# Keys: esc, enter, tab, space, home, f1 to f12, ctrl+p and other letters with ctrl/shift/alt, separated by spaces.
# Also, for typing text (item 5c): minus, equal, comma, period, semicolon, backspace, left, right, up, down and the
# keys by their Windows names oem1, oem4 and oem7 (on a Brazilian ABNT2 keyboard: ç, the acute and the tilde,
# both dead keys); char:<c> types one character as itself, whatever the layout (SendInput with
# KEYEVENTF_UNICODE); layout:<KLID> switches the keyboard layout of the window in front, such as
# layout:00000416 (Portuguese, Brazil ABNT) and layout:00000409 (US) to go back.
# Item 2f2: pgup and pgdown, and hold:<key>:<ms> holds a key down (Esc held leaves the browser's full screen).
# The mouse wheel (2026-11-11): wheel:<x>,<y>:<delta>[:ctrl|shift] turns the mouse wheel at <x>,<y> of the window in
# front (physical pixels; 120 is one notch away from the user, -120 towards), with that key held.
# -focus <titleRegex>: first bring to the front the window with a title that matches (item 2f2: Windows keeps
# a window that Playwright opened behind the one the user was in, and then nothing is pressed).
# Usage: os-keys.ps1 <titleRegex> <screenshot.png or "none"> "<keys>" [-focus <titleRegex>]
param([Parameter(Mandatory)]$titleRegex, [Parameter(Mandatory)]$shot, [string]$keys = '', [string]$focus = '')
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms @"
using System;using System.Runtime.InteropServices;using System.Drawing;using System.Drawing.Imaging;
public static class K{
 [DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern bool BringWindowToTop(IntPtr h);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll")]public static extern bool AttachThreadInput(uint a,uint b,bool f);
 [DllImport("kernel32.dll")]public static extern uint GetCurrentThreadId();
 public static bool Focus(IntPtr h){var fg=GetForegroundWindow();uint p;uint t=GetWindowThreadProcessId(fg,out p);uint me=GetCurrentThreadId();AttachThreadInput(me,t,true);BringWindowToTop(h);SetForegroundWindow(h);AttachThreadInput(me,t,false);return GetForegroundWindow()==h;}
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetWindowText(IntPtr h,System.Text.StringBuilder s,int n);
 [DllImport("user32.dll")]public static extern void keybd_event(byte vk,byte scan,uint flags,IntPtr extra);
 [StructLayout(LayoutKind.Sequential)]public struct KI{public ushort vk,scan;public uint flags,time;public IntPtr extra;}
 [StructLayout(LayoutKind.Explicit,Size=40)]public struct INP{[FieldOffset(0)]public uint type;[FieldOffset(8)]public KI ki;}
 [DllImport("user32.dll")]public static extern uint SendInput(uint n,INP[] i,int s);
 public static void Char(char c){var a=new INP[2];a[0].type=1;a[0].ki.scan=c;a[0].ki.flags=4u;a[1].type=1;a[1].ki.scan=c;a[1].ki.flags=6u;SendInput(2,a,Marshal.SizeOf(typeof(INP)));}
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr LoadKeyboardLayout(string id,uint flags);
 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
 public static void Layout(string id){var hkl=LoadKeyboardLayout(id,1);PostMessage(GetForegroundWindow(),0x50,IntPtr.Zero,hkl);}
 public static string Title(){var s=new System.Text.StringBuilder(512);GetWindowText(GetForegroundWindow(),s,512);return s.ToString();}
 public static void Screen(string path){var s=System.Windows.Forms.SystemInformation.VirtualScreen;using(var b=new Bitmap(s.Width,s.Height)){using(var g=Graphics.FromImage(b))g.CopyFromScreen(s.Left,s.Top,0,0,new Size(s.Width,s.Height));b.Save(path,ImageFormat.Png);}}
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int L,T,R,B;}
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")]public static extern void mouse_event(uint f,int x,int y,uint d,IntPtr e);
 public static void Wheel(int x,int y,int d){RECT r;GetWindowRect(GetForegroundWindow(),out r);SetCursorPos(r.L+x,r.T+y);System.Threading.Thread.Sleep(80);mouse_event(0x800u,0,0,unchecked((uint)d),IntPtr.Zero);}
}
"@
[void][K]::SetProcessDPIAware()
if ($focus -and ([K]::Title() -notmatch $focus)) {
  $target = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match $focus } | Select-Object -First 1
  if ($target) { [void][K]::Focus($target.MainWindowHandle); Start-Sleep -Milliseconds 300 }
}
$title = [K]::Title()
"front: $title"
if ($title -notmatch $titleRegex) { 'not the expected window: nothing pressed'; exit 2 }
if ($shot -ne 'none') { [K]::Screen($shot) }
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; esc = 0x1B; enter = 0x0D; tab = 0x09; space = 0x20; home = 0x24
  minus = 0xBD; equal = 0xBB; comma = 0xBC; period = 0xBE; semicolon = 0xBA; oem1 = 0xBA; oem4 = 0xDB; oem7 = 0xDE
  backspace = 0x08; left = 0x25; up = 0x26; right = 0x27; down = 0x28; pgup = 0x21; pgdown = 0x22 }
for ($f = 1; $f -le 12; $f++) { $VK["f$f"] = 0x6F + $f }
foreach ($token in ($keys -split ' ' | Where-Object { $_ })) {
  if ([K]::Title() -notmatch $titleRegex) { 'the window in front changed: stopped'; exit 2 }
  if ($token -like 'char:*') { [K]::Char($token.Substring(5)[0]); Start-Sleep -Milliseconds 150; continue }
  if ($token -like 'hold:*') {
    $h = $token -split ':'; $code = $VK[$h[1]]
    [K]::keybd_event($code, 0, 0, [IntPtr]::Zero); Start-Sleep -Milliseconds ([int]$h[2]); [K]::keybd_event($code, 0, 2, [IntPtr]::Zero)
    Start-Sleep -Milliseconds 300; continue
  }
  if ($token -like 'layout:*') { [K]::Layout($token.Substring(7)); Start-Sleep -Milliseconds 800; continue }
  if ($token -like 'wheel:*') {
    # wheel:<x>,<y>:<delta>[:ctrl|shift] - one turn of a mouse wheel (120 is one notch, up), as the system sends it
    $w = $token -split ':'; $x, $y = $w[1] -split ','; $mod = if ($w.Count -gt 3) { $VK[$w[3]] } else { 0 }
    if ($mod) { [K]::keybd_event($mod, 0, 0, [IntPtr]::Zero); Start-Sleep -Milliseconds 50 }
    [K]::Wheel([int]$x, [int]$y, [int]$w[2])
    if ($mod) { Start-Sleep -Milliseconds 50; [K]::keybd_event($mod, 0, 2, [IntPtr]::Zero) }
    Start-Sleep -Milliseconds 400; continue
  }
  $parts = $token -split '\+'
  $mods = @(); if ($parts.Count -gt 1) { $mods = $parts[0..($parts.Count - 2)] }
  $key = $parts[-1]
  $code = if ($VK.ContainsKey($key)) { $VK[$key] } else { [int][char]$key.ToUpper() }
  foreach ($m in $mods) { [K]::keybd_event($VK[$m], 0, 0, [IntPtr]::Zero) }
  # PgUp and PgDn are extended keys: without the flag, the browser sees the keypad's 9 and 3 (code Numpad9)
  $ext = if (@(0x21, 0x22) -contains $code) { 1 } else { 0 }
  [K]::keybd_event($code, 0, $ext, [IntPtr]::Zero); [K]::keybd_event($code, 0, 2 -bor $ext, [IntPtr]::Zero)
  foreach ($m in $mods) { [K]::keybd_event($VK[$m], 0, 2, [IntPtr]::Zero) }
  Start-Sleep -Milliseconds 300
}
'pressed'
