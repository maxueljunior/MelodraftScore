# Item 2e5b2 (Preferences > Folders: Scores and Styles): the folder a Windows file dialog shows, and what it has in its
# "File name" box. Used for the real app's dialogs (play-real.ps1, step dialog:<name>) and for Chrome's (picker-real.ps1,
# step where:<name>): the dialog (window class #32770, visible) of one of the processes given; its address bar is a
# ToolbarWindow32 whose text is "<Address>: <folder>" in the system's language ("Endereço: C:\..."), and the File name
# box an Edit inside a ComboBoxEx32. Texts are read with WM_GETTEXT, which works across processes.
# Writes one line of JSON: {"title":…,"address":…,"folder":…,"fileName":…,"texts":[…]} (folder: the address without its
# label). Usage: dialog-folder.ps1 <process id[,id...]> [out file]
param([string]$pids, [string]$out = '')
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class DF{
 [DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,StringBuilder l,uint f,uint t,out IntPtr r);
 public delegate bool EnumProc(IntPtr h,IntPtr l);
 [DllImport("user32.dll")]public static extern bool EnumWindows(EnumProc f,IntPtr l);
 [DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr p,EnumProc f,IntPtr l);
 [DllImport("user32.dll")]public static extern IntPtr GetParent(IntPtr h);
 public static string Class(IntPtr h){var s=new StringBuilder(256);GetClassName(h,s,256);return s.ToString();}
 public static string Text(IntPtr h){var s=new StringBuilder(2048);IntPtr r;SendMessageTimeout(h,0x000D,(IntPtr)2048,s,2,1000,out r);return s.ToString();}
 public static IntPtr Dialog(uint[] pids){IntPtr found=IntPtr.Zero;EnumWindows((h,l)=>{if(!IsWindowVisible(h)||Class(h)!="#32770")return true;uint p;GetWindowThreadProcessId(h,out p);if(Array.IndexOf(pids,p)<0)return true;found=h;return false;},IntPtr.Zero);return found;}
 public static List<string[]> Children(IntPtr d){var list=new List<string[]>();EnumChildWindows(d,(h,l)=>{list.Add(new string[]{Class(h),Text(h),Class(GetParent(h)),IsWindowVisible(h)?"1":"0"});return true;},IntPtr.Zero);return list;}
}
"@
$ids = [uint32[]]@($pids -split ',' | Where-Object { $_ } | ForEach-Object { [uint32]$_ })
$d = [IntPtr]::Zero
for ($i = 0; $i -lt 20 -and $d -eq [IntPtr]::Zero; $i++) {
  $d = [DF]::Dialog($ids)
  if ($d -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 300 }
}
if ($d -eq [IntPtr]::Zero) { $r = @{ error = 'no dialog' } } else {
  $kids = [DF]::Children($d)
  $address = ($kids | Where-Object { $_[0] -eq 'ToolbarWindow32' -and $_[1] -match '^[^:]+: .' } | Select-Object -First 1)
  $addressText = if ($address) { $address[1] } else { '' }
  $folder = if ($addressText) { $addressText -replace '^[^:]+: ', '' } else { '' }
  $name = ($kids | Where-Object { $_[0] -eq 'Edit' -and $_[3] -eq '1' -and ($_[2] -eq 'ComboBox' -or $_[2] -eq 'ComboBoxEx32') } | Select-Object -First 1)
  $r = @{
    title = [DF]::Text($d)
    address = $addressText
    folder = $folder
    fileName = if ($name) { $name[1] } else { $null }
    texts = @($kids | Where-Object { $_[1] } | ForEach-Object { "$($_[0]): $($_[1])" })
  }
}
$json = $r | ConvertTo-Json -Compress
if ($out) { [IO.File]::WriteAllText($out, $json, (New-Object Text.UTF8Encoding $false)) }
$json
