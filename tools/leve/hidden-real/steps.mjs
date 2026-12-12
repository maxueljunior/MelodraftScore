// node steps.mjs <dir> <prefix> <score.mscz> <steps.json>: <dir> with the score and run.txt, the steps' keys for keys.ps1
import fs from 'fs';
const [dir,prefix,score,file]=process.argv.slice(2);const steps=JSON.parse(fs.readFileSync(file));
fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});fs.copyFileSync(score,dir+'/base.mscz');
let o='';steps.forEach((s,i)=>{const n=i+1;const nm=prefix+String(n).padStart(2,'0');for(const t of s.keys){const [k,w,x,y]=t.split(':');
 // (item L10e: a text put on the clipboard; a paste and Copy lyrics to clipboard, the clipboard saved after: <name>.clip.txt, or
 // <name>-<n>.clip.txt after "paste:<n>"; a step's save ends a text's editing in the app)
 if(k==='clip')o+=`clip:${w} wait:300 `;else if(k==='paste')o+=`key:ctrl+v wait:1500 clipget:${nm}${w?'-'+w:''} `;
 else if(t==='copylyrics')o+=`key:ctrl+alt+shift+f8 wait:1200 clipget:${nm} `;else
 if(k==='find')o+=`key:esc key:esc key:ctrl+f wait:600 key:ctrl+a text:${w} wait:400 key:enter wait:900 `;
 else if(k==='sel')o+=`key:${x} wait:700 `;else if(k==='act')o+=`key:${x} wait:1200 `;
 else if(k==='pal')o+=`key:ctrl+f9 wait:1500 text:${w} wait:1500 key:enter wait:1500 key:esc wait:800 `;
 else if(k==='type')o+=`text:${w} wait:600 `;else if(k==='tk')o+=`key:${x} wait:500 `;else if(t==='esc')o+='key:esc wait:900 ';
 else if(k==='dlg')o+=`key:${x} wait:2500 `+y.split(',').map(d=>`key:${d} wait:500 `).join('')+'wait:1500 ';
 else if(k==='app')o+=t.slice(4)+' ';else if(t==='undo')o+='key:ctrl+z wait:1200 ';
 // (item L10i4: the score's clipboard: Ctrl+C, Ctrl+V and Del on a selection)
 else if(t==='copy')o+='key:ctrl+c wait:1200 ';else if(t==='pastescore')o+='key:ctrl+v wait:1500 ';else if(t==='del')o+='key:delete wait:1200 ';
 else if(k!=='eng')throw t}
 o+=`shot:${nm} save:${nm} `});fs.writeFileSync(dir+'/run.txt',o);
