# keys.ps1 <dir>: run on the hidden desktop by desktop.ps1. Opens <dir>\base.mscz in the installed app and posts the keys of
# <dir>\run.txt to that app's window and no other; "save:<name>" is Ctrl+S and a copy of the file.
param($dir)
$ErrorActionPreference='Stop'
try {
Add-Type -ReferencedAssemblies System.Drawing @'
using System;using System.Drawing;using System.Runtime.InteropServices;using System.Threading;
public static class K{
public delegate bool E(IntPtr h,IntPtr l);
// (item L10i: this process sees the windows in the screen's own pixels, as the app does, whatever the scale of the display)
[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")]static extern bool EnumWindows(E e,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out RECT r);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,System.Text.StringBuilder s,int n);
[DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")]static extern IntPtr SetFocus(IntPtr h);
[DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
[DllImport("user32.dll")]static extern bool AttachThreadInput(uint a,uint b,bool f);
[DllImport("kernel32.dll")]static extern uint GetCurrentThreadId();
[DllImport("user32.dll")]static extern bool SetKeyboardState(byte[] s);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern short VkKeyScan(char c);
public static int Vk(char c){return VkKeyScan(c)&0xFF;}
[DllImport("user32.dll")]static extern uint MapVirtualKey(uint c,uint t);
[DllImport("user32.dll")]static extern bool PrintWindow(IntPtr h,IntPtr dc,uint f);
[DllImport("user32.dll")]static extern bool GetGUIThreadInfo(uint t,ref GTI g);
[DllImport("user32.dll")]static extern bool ShowWindow(IntPtr h,int c);
[StructLayout(LayoutKind.Sequential)]public struct RECT{public int L,T,R,B;}
[StructLayout(LayoutKind.Sequential)]struct GTI{public int cb,fl;public IntPtr act,foc,cap,mo,ms,car;public RECT rc;}
public static IntPtr Top(uint pid,out string all){IntPtr best=IntPtr.Zero;long a=0;string s="";EnumWindows((h,l)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==pid&&IsWindowVisible(h)){RECT r;GetWindowRect(h,out r);long x=(long)(r.R-r.L)*(r.B-r.T);var t=new System.Text.StringBuilder(300);GetWindowText(h,t,300);s+=t+" "+x+"; ";if(x>a){a=x;best=h;}}return true;},IntPtr.Zero);all=s;return best;}
static uint tid;
public static bool Front(IntPtr h){uint p;tid=GetWindowThreadProcessId(h,out p);bool ok=AttachThreadInput(GetCurrentThreadId(),tid,true);ShowWindow(h,3);SetForegroundWindow(h);SetFocus(h);return ok;}
public static void Key(IntPtr main,uint pid,byte vk,byte[] mods,bool ext){
 var g=new GTI();g.cb=Marshal.SizeOf(typeof(GTI));GetGUIThreadInfo(tid,ref g);IntPtr h=g.foc!=IntPtr.Zero?g.foc:main;uint p;GetWindowThreadProcessId(h,out p);if(p!=pid)throw new Exception("not the app's");
 var st=new byte[256];foreach(var m in mods){st[m]=0x80;if(m==0x10)st[0xA0]=0x80;if(m==0x11)st[0xA2]=0x80;if(m==0x12)st[0xA4]=0x80;}
 SetKeyboardState(st);bool alt=Array.IndexOf(mods,(byte)0x12)>=0&&Array.IndexOf(mods,(byte)0x11)<0;
 long sc=MapVirtualKey(vk,0);long l=1|(sc<<16)|(ext?1L<<24:0)|(alt?1L<<29:0);
 st[vk]=0x80;SetKeyboardState(st);
 PostMessage(h,alt?0x104u:0x100u,(IntPtr)vk,(IntPtr)l);Thread.Sleep(120);
 PostMessage(h,alt?0x105u:0x101u,(IntPtr)vk,(IntPtr)(l|(1L<<30)|(1L<<31)));Thread.Sleep(80);
 SetKeyboardState(new byte[256]);}
[DllImport("user32.dll")]static extern bool ScreenToClient(IntPtr h,ref PT p);
[StructLayout(LayoutKind.Sequential)]struct PT{public int X,Y;}
// (a click at a point of the window as shot.png shows it, posted as its mouse messages)
public static void Click(IntPtr w,int x,int y,byte[] mods){RECT r;GetWindowRect(w,out r);var p=new PT{X=r.L+x,Y=r.T+y};ScreenToClient(w,ref p);IntPtr l=(IntPtr)((p.Y<<16)|(p.X&0xFFFF));
 var st=new byte[256];int k=0;foreach(var m in mods){st[m]=0x80;if(m==0x10){k|=4;st[0xA0]=0x80;}if(m==0x11){k|=8;st[0xA2]=0x80;}}SetKeyboardState(st);
 PostMessage(w,0x200,(IntPtr)k,l);Thread.Sleep(150);st[1]=0x80;SetKeyboardState(st);PostMessage(w,0x201,(IntPtr)(k|1),l);Thread.Sleep(120);st[1]=0;SetKeyboardState(st);PostMessage(w,0x202,(IntPtr)k,l);Thread.Sleep(120);SetKeyboardState(new byte[256]);}
// (item L10i: the right button's click, which opens the score's context menu)
public static void RClick(IntPtr w,int x,int y){RECT r;GetWindowRect(w,out r);var p=new PT{X=r.L+x,Y=r.T+y};ScreenToClient(w,ref p);IntPtr l=(IntPtr)((p.Y<<16)|(p.X&0xFFFF));
 PostMessage(w,0x200,IntPtr.Zero,l);Thread.Sleep(150);var st=new byte[256];st[2]=0x80;SetKeyboardState(st);PostMessage(w,0x204,(IntPtr)2,l);Thread.Sleep(120);st[2]=0;SetKeyboardState(st);PostMessage(w,0x205,IntPtr.Zero,l);Thread.Sleep(120);SetKeyboardState(new byte[256]);}
// (item L10c5: a press at one point of the window, the mouse moved in steps to another and let go there)
public static void Drag(IntPtr w,int x1,int y1,int x2,int y2){RECT r;GetWindowRect(w,out r);Func<int,int,IntPtr> at=(x,y)=>{var p=new PT{X=r.L+x,Y=r.T+y};ScreenToClient(w,ref p);return (IntPtr)((p.Y<<16)|(p.X&0xFFFF));};
 PostMessage(w,0x200,IntPtr.Zero,at(x1,y1));Thread.Sleep(150);var st=new byte[256];st[1]=0x80;SetKeyboardState(st);PostMessage(w,0x201,(IntPtr)1,at(x1,y1));Thread.Sleep(200);
 for(int i=1;i<=10;i++){PostMessage(w,0x200,(IntPtr)1,at(x1+(x2-x1)*i/10,y1+(y2-y1)*i/10));Thread.Sleep(60);}
 Thread.Sleep(200);st[1]=0;SetKeyboardState(st);PostMessage(w,0x202,IntPtr.Zero,at(x2,y2));Thread.Sleep(150);SetKeyboardState(new byte[256]);}
// (item L10c5: every visible window of the app, however small, with its rectangle; the smallest one but the main window)
public static string Rects(uint pid){string s="";EnumWindows((h,x)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==pid&&IsWindowVisible(h)){RECT r;GetWindowRect(h,out r);var t=new System.Text.StringBuilder(300);GetWindowText(h,t,300);s+="["+t+"] "+r.L+","+r.T+" "+(r.R-r.L)+"x"+(r.B-r.T)+"; ";}return true;},IntPtr.Zero);return s;}
public static IntPtr Smallest(uint pid,IntPtr main){IntPtr best=IntPtr.Zero;long a=long.MaxValue;EnumWindows((h,x)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==pid&&h!=main&&IsWindowVisible(h)){RECT r;GetWindowRect(h,out r);long s=(long)(r.R-r.L)*(r.B-r.T);if(s>2500&&s<a){a=s;best=h;}}return true;},IntPtr.Zero);return best;}
public static void Char(IntPtr main,char c){var g=new GTI();g.cb=Marshal.SizeOf(typeof(GTI));GetGUIThreadInfo(tid,ref g);PostMessage(g.foc!=IntPtr.Zero?g.foc:main,0x102,(IntPtr)c,(IntPtr)1);Thread.Sleep(30);}
public static System.Collections.Generic.List<IntPtr> All(uint pid){var l=new System.Collections.Generic.List<IntPtr>();EnumWindows((h,x)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==pid&&IsWindowVisible(h)){RECT r;GetWindowRect(h,out r);if((r.R-r.L)*(r.B-r.T)>10000)l.Add(h);}return true;},IntPtr.Zero);return l;}
public static void Shot(IntPtr h,string f){RECT r;GetWindowRect(h,out r);using(var b=new Bitmap(r.R-r.L,r.B-r.T)){using(var g=Graphics.FromImage(b)){var d=g.GetHdc();PrintWindow(h,d,2);g.ReleaseHdc(d);}b.Save(f);}}
}
'@
[void][K]::SetProcessDPIAware()
$p=Start-Process 'C:\Program Files\MuseScore 4\bin\MuseScore4.exe' -ArgumentList "`"$dir\base.mscz`"" -PassThru
$all=""; $p.Id | Set-Content "$dir\pid.txt"
for($i=0;$i -lt 60;$i++){Start-Sleep 1; $w=[K]::Top($p.Id,[ref]$all); if($all -match 'base'){break}}
"windows: $all"
Start-Sleep 5; $w=[K]::Top($p.Id,[ref]$all)
"front: $([K]::Front($w))"; Start-Sleep 3
[K]::Shot($w,"$dir\opened.png")
$VK=@{esc=0x1B;enter=0x0D;right=0x27;left=0x25;up=0x26;down=0x28;home=0x24;tab=0x09;comma=0xBC;period=0xBE;f1=0x70;f2=0x71;f3=0x72;f4=0x73;f5=0x74;f6=0x75;f7=0x76;f8=0x77;f9=0x78;f10=0x79;f11=0x7A;f12=0x7B;delete=0x2E;space=0x20;backspace=0x08;end=0x23}
$MOD=@{ctrl=0x11;shift=0x10;alt=0x12}
foreach($t in ((Get-Content "$dir\run.txt" -Raw) -split '\s+' | ? {$_})){
  if($p.HasExited){throw "the app ended at $t"}
  $k,$a=$t -split ':',2
  switch($k){
    'wait'{Start-Sleep -Milliseconds ([int]$a)}
    'key'{$parts=$a -split '\+';$n=$parts[-1];$m=@($parts|select -SkipLast 1|%{[byte]$MOD[$_]});$v=if($VK.ContainsKey($n)){$VK[$n]}else{if($n -match '^[a-z0-9]$'){[int][char]$n.ToUpper()}else{[K]::Vk([char]$n)}};[K]::Key($w,$p.Id,[byte]$v,[byte[]]$m,(@(0x23,0x24,0x25,0x26,0x27,0x28) -contains $v))}
    'click'{$n=$a -split ',';[K]::Click($w,[int]$n[0],[int]$n[1],[byte[]]@($n|select -Skip 2|%{[byte]$MOD[$_]}))}
    'text'{foreach($c in $a.Replace('%20',' ').ToCharArray()){[K]::Char($w,$c)}}
    'shot'{[K]::Shot($w,"$dir\$a.png")}
    # (item L10c3: every window of the app, its dialogs too: <name>-<n>.png)
    # (item L10c3: a click on the app's dialog open, at a point of it as shotall's picture of it shows it)
    'clickdlg'{$n=$a -split ',';$d=[K]::All($p.Id)|?{$_ -ne $w}|select -First 1;if(-not $d){throw "no dialog"};[K]::Click($d,[int]$n[0],[int]$n[1],[byte[]]@())}
    # (item L10c5: a drag on the main window, "x1,y1,x2,y2" as shot.png shows it; the windows' rectangles in the log;
    # a click on the smallest window of the app, a popup, at a point of it as shotall's picture of it shows it)
    'drag'{$n=$a -split ',';[K]::Drag($w,[int]$n[0],[int]$n[1],[int]$n[2],[int]$n[3])}
    'rclick'{$n=$a -split ',';[K]::RClick($w,[int]$n[0],[int]$n[1])}
    'wins'{"wins: $([K]::Rects($p.Id))"}
    'clickpop'{$n=$a -split ',';$d=[K]::Smallest($p.Id,$w);if($d -eq [IntPtr]::Zero){throw "no popup"};[K]::Click($d,[int]$n[0],[int]$n[1],[byte[]]@())}
    'shotpop'{$d=[K]::Smallest($p.Id,$w);if($d -ne [IntPtr]::Zero){[K]::Shot($d,"$dir\$a.png")}}
    # (item L10e: a text put on the clipboard, %20 its spaces; the clipboard's text saved as <name>.clip.txt)
    'clip'{Set-Clipboard -Value $a.Replace('%20',' ')}
    'clipget'{$c=Get-Clipboard -Raw;if($null -eq $c){$c=''};[IO.File]::WriteAllText("$dir\$a.clip.txt",$c)}
    'shotall'{$n=0;foreach($h in [K]::All($p.Id)){$n++;[K]::Shot($h,"$dir\$a-$n.png")}}
    'save'{$before=(Get-Item "$dir\base.mscz").LastWriteTime;[K]::Key($w,$p.Id,[byte]0x53,[byte[]]@(0x11),$false);for($i=0;$i -lt 24;$i++){Start-Sleep -Milliseconds 250;if((Get-Item "$dir\base.mscz").LastWriteTime -ne $before){break}};Start-Sleep -Milliseconds 800;if((Get-Item "$dir\base.mscz").LastWriteTime -eq $before){"$a not saved"}else{Copy-Item "$dir\base.mscz" "$dir\$a.mscz"}}
  }
}
[void][K]::Top($p.Id,[ref]$all); "end: $all"
} catch {"error: $_"} finally { if($p -and -not $p.HasExited){[void]$p.CloseMainWindow();Start-Sleep 3;if(-not $p.HasExited){Stop-Process -Id $p.Id -Force}} "done" }
