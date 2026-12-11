# desktop.ps1 <dir> [seconds]: keys.ps1 on a Windows desktop of its own (record.sh runs it)
param($dir,[int]$max=280)
Add-Type @'
using System;using System.Runtime.InteropServices;
public static class D{
[DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)]public static extern IntPtr CreateDesktop(string n,IntPtr d,IntPtr m,int f,uint a,IntPtr s);
[DllImport("user32.dll")]public static extern bool CloseDesktop(IntPtr h);
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]public struct SI{public int cb;public string r,desk,title;public int x,y,xs,ys,xc,yc,fill,flags;public short sw,r2;public IntPtr r3,i,o,e;}
[StructLayout(LayoutKind.Sequential)]public struct PI{public IntPtr p,t;public int pid,tid;}
[DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)]public static extern bool CreateProcess(string a,string c,IntPtr pa,IntPtr ta,bool inh,uint fl,IntPtr env,string cwd,ref SI si,out PI pi);
public static int Run(string cmd,string desk){var s=new SI();s.cb=Marshal.SizeOf(typeof(SI));s.desk="winsta0\\"+desk;PI p;if(!CreateProcess(null,cmd,IntPtr.Zero,IntPtr.Zero,false,0,IntPtr.Zero,null,ref s,out p))throw new Exception("CreateProcess "+Marshal.GetLastWin32Error());return p.pid;}
}
'@
$h=[D]::CreateDesktop('leve-rec',[IntPtr]::Zero,[IntPtr]::Zero,0,0x10000000,[IntPtr]::Zero)
$p=[D]::Run("powershell -NoProfile -ExecutionPolicy Bypass -Command `"& '$PSScriptRoot\keys.ps1' '$dir' *> '$dir\keys.log'`"",'leve-rec')
$end=(Get-Date).AddSeconds($max)
while((Get-Date) -lt $end -and (Get-Process -Id $p -EA SilentlyContinue)){Start-Sleep 2}
if(Get-Process -Id $p -EA SilentlyContinue){Stop-Process -Id $p -Force; Stop-Process -Id ([int](Get-Content "$dir\pid.txt")) -Force -EA SilentlyContinue}
Start-Sleep 2;[void][D]::CloseDesktop($h)
Get-Content "$dir\keys.log"
