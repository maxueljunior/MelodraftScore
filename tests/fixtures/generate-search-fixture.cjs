// Fixture: pickup bar, frames, 2 parts, rehearsal-mark traps, explicit page/system breaks.
const fs=require('fs');const N=40;
const marks={6:'A',12:'B',18:'Bridge',24:'Refrain',28:'5',34:'Coda',36:'r2'};  // index = physical measure (1-based; 1 is the pickup)
const P=[ 'C','D','E','F','G','A','B'];
function note(step,oct,dur,type){return `<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration><voice>1</voice><type>${type}</type></note>`}
function part(id,oct,withMarks){let s=`<part id="${id}">`;
 for(let i=1;i<=N;i++){const pick=i===1; const num=pick?0:i-1;
  s+=`<measure number="${num}"${pick?' implicit="yes"':''}>`;
  if(withMarks&&i>1){ if((i-2)%4===0) s+= ((i-2)%12===0&&i>2)?'<print new-page="yes"/>':(i>2?'<print new-system="yes"/>':''); }
  else if(!withMarks&&i>1&&(i-2)%4===0&&i>2) s+=((i-2)%12===0)?'<print new-page="yes"/>':'<print new-system="yes"/>';
  if(pick) s+=`<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>${oct>=4?'G':'F'}</sign><line>${oct>=4?2:4}</line></clef></attributes>`;
  if(withMarks&&marks[i]) s+=`<direction placement="above"><direction-type><rehearsal>${marks[i]}</rehearsal></direction-type></direction>`;
  if(pick) s+=note('G',oct,2,'quarter');
  else for(let b=0;b<4;b++) s+=note(P[(i+b)%7],oct,2,'quarter');
  s+='</measure>'}
 return s+'</part>'}
const xml=`<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>Search Fixture</work-title></work>
<identification><creator type="composer">Test</creator></identification>
<part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Cello</part-name></score-part></part-list>
${part('P1',5,true)}${part('P2',3,false)}</score-partwise>`;
fs.writeFileSync(process.argv[2],xml);console.log('wrote',process.argv[2],xml.length);
