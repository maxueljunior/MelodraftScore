// Writes the score the landing's proof captures open in the app: "Ode to Joy" (Beethoven, Symphony No. 9,
// public domain), the melody as it is usually written for piano in C, over a plain broken-chord left hand
// written for these captures. MusicXML, so the app itself lays it out and engraves it.
// Usage: node landing/scripts/proof/make-score.mjs  (writes ode-to-joy.musicxml next to this file)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIV = 2; // divisions per quarter: an eighth is 1
const TYPES = { 1: 'eighth', 2: 'quarter', 3: 'quarter', 4: 'half', 8: 'whole' };

// A note is "E5:2" (pitch:duration in eighths), "E5:3" a dotted quarter; a chord is "C3+E3+G3:4".
function pitchXml(p) {
  const [, step, alter, octave] = p.match(/^([A-G])(#|b)?(\d)$/);
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter === '#' ? 1 : -1}</alter>` : ''}<octave>${octave}</octave></pitch>`;
}
function noteXml(token, { staff, voice, beam, extra = '' }) {
  const [pitches, d] = token.split(':');
  const dur = Number(d);
  return pitches.split('+').map((p, i) => `<note>${i ? '<chord/>' : ''}${pitchXml(p)}<duration>${dur}</duration><voice>${voice}</voice><type>${TYPES[dur]}</type>${dur === 3 ? '<dot/>' : ''}<staff>${staff}</staff>${!i && beam ? `<beam number="1">${beam}</beam>` : ''}${!i ? extra : ''}</note>`).join('');
}

const A = (x, y, z) => `${x}:1 ${y}:1 ${z}:1 ${y}:1`; // a broken chord in four eighths
const C = A('C3', 'G3', 'E3');
const G = A('B2', 'G3', 'D3');
const G2 = A('G2', 'D3', 'B2');

const right = [
  'E5:2 E5:2 F5:2 G5:2', 'G5:2 F5:2 E5:2 D5:2', 'C5:2 C5:2 D5:2 E5:2', 'E5:3 D5:1 D5:4',
  'E5:2 E5:2 F5:2 G5:2', 'G5:2 F5:2 E5:2 D5:2', 'C5:2 C5:2 D5:2 E5:2', 'D5:3 C5:1 C5:4',
  'D5:2 D5:2 E5:2 C5:2', 'D5:2 E5:1 F5:1 E5:2 C5:2', 'D5:2 E5:1 F5:1 E5:2 D5:2', 'C5:2 D5:2 G4:4',
  'E5:2 E5:2 F5:2 G5:2', 'G5:2 F5:2 E5:2 D5:2', 'C5:2 C5:2 D5:2 E5:2', 'D5:3 C5:1 C5:4',
];
const left = [
  `${C} ${C}`, `${G} ${G}`, `${C} ${C}`, `${C} ${G}`,
  `${C} ${C}`, `${G} ${G}`, `${C} ${C}`, `${G} C3+E3+G3:4`,
  `${G} ${C}`, `${G} ${C}`, `${G} ${G}`, `${C} ${G2}`,
  `${C} ${C}`, `${G} ${G}`, `${C} ${C}`, `${G} C3+E3+G3:4`,
];

// Beams: each run of eighths inside a half bar (4 eighths) is one beam group
function voiceXml(bar, staff, voice, marks = {}) {
  const tokens = bar.split(' ');
  let pos = 0;
  const groups = tokens.map((t) => {
    const d = Number(t.split(':')[1]);
    const g = d === 1 ? Math.floor(pos / 4) : null;
    pos += d;
    return g;
  });
  return tokens.map((t, i) => {
    let beam = null;
    if (groups[i] !== null) {
      const prev = i > 0 && groups[i - 1] === groups[i];
      const next = i < tokens.length - 1 && groups[i + 1] === groups[i];
      if (prev || next) beam = !prev ? 'begin' : !next ? 'end' : 'continue';
    }
    return noteXml(t, { staff, voice, beam, extra: marks[i] ?? '' });
  }).join('');
}

const slur = (type) => `<notations><slur type="${type}" number="1"${type === 'start' ? ' placement="above"' : ''}/></notations>`;
const dynamic = (d) => `<direction placement="below"><direction-type><dynamics><${d}/></dynamics></direction-type><staff>1</staff></direction>`;
const wedge = (type) => `<direction placement="below"><direction-type><wedge type="${type}"/></direction-type><staff>1</staff></direction>`;

const measures = right.map((r, m) => {
  const n = m + 1;
  const last = r.split(' ').length - 1;
  const marks = {};
  if (n % 4 === 1) marks[0] = slur('start');
  if (n % 4 === 0) marks[last] = slur('stop');
  let head = '';
  if (n === 1) {
    head += `<attributes><divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`;
    head += '<direction placement="above"><direction-type><words font-weight="bold">Allegro assai</words></direction-type><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>116</per-minute></metronome></direction-type><staff>1</staff><sound tempo="116"/></direction>';
    head += dynamic('p');
  }
  if (n === 9) head += dynamic('mf');
  if (n === 11) head += wedge('crescendo');
  if (n === 13) head += dynamic('f');
  let tail = '';
  if (n === 12) tail += wedge('stop');
  if (n === right.length) tail += '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
  return `<measure number="${n}">${head}${voiceXml(r, 1, 1, marks)}<backup><duration>${4 * DIV}</duration></backup>${voiceXml(left[m], 2, 5)}${tail}</measure>`;
});

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>Ode to Joy</work-title></work>
<identification><creator type="composer">Ludwig van Beethoven</creator><rights>Public domain</rights></identification>
<defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><page-layout><page-height>1697</page-height><page-width>1200</page-width><page-margins type="both"><left-margin>86</left-margin><right-margin>86</right-margin><top-margin>86</top-margin><bottom-margin>86</bottom-margin></page-margins></page-layout></defaults>
<credit page="1"><credit-type>title</credit-type><credit-words default-x="600" default-y="1611" justify="center" valign="top" font-size="22">Ode to Joy</credit-words></credit>
<credit page="1"><credit-type>subtitle</credit-type><credit-words default-x="600" default-y="1560" justify="center" valign="top" font-size="14">from Symphony No. 9</credit-words></credit>
<credit page="1"><credit-type>composer</credit-type><credit-words default-x="1114" default-y="1500" justify="right" valign="bottom" font-size="11">Ludwig van Beethoven</credit-words></credit>
<part-list><score-part id="P1"><part-name>Piano</part-name><part-abbreviation>Pno.</part-abbreviation><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument></score-part></part-list>
<part id="P1">
${measures.join('\n')}
</part>
</score-partwise>
`;

writeFileSync(fileURLToPath(new URL('./ode-to-joy.musicxml', import.meta.url)), xml);
console.log('wrote ode-to-joy.musicxml');
