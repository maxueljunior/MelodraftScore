// Item L9r3 of docs/LEVE.md: an empty piano score for the actions that need two staves of one instrument (move-up and
// move-down), a dynamic (the voice assignment) and a hairpin (flip-horizontally). 12 bars of 4/4, C major; on the
// treble staff an mf at bar 7, a p at bar 9 and a crescendo hairpin over bars 11 and 12. The light engine imports it and
// saves piano-base.mscz (the file both apps open):
//   node tests/fixtures/note-input/generate-piano-base.cjs <out.musicxml>
const fs = require('fs');

const DIV = 480;
const BAR = DIV * 4;
let xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>Piano Base</work-title></work>
<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">`;

const dynamic = (mark) =>
  `<direction placement="below"><direction-type><dynamics><${mark}/></dynamics></direction-type><staff>1</staff></direction>`;
const wedge = (type) => `<direction placement="below"><direction-type><wedge type="${type}"/></direction-type><staff>1</staff></direction>`;
for (let bar = 1; bar <= 12; bar++) {
  let attributes = '';
  if (bar === 1) {
    attributes = `<attributes><divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`;
  }
  let before = '';
  if (bar === 7) before = dynamic('mf');
  if (bar === 9) before = dynamic('p');
  if (bar === 11) before = wedge('crescendo');
  const after = bar === 12 ? wedge('stop') : '';
  const rest = (staff, voice) => `<note><rest measure="yes"/><duration>${BAR}</duration><voice>${voice}</voice><staff>${staff}</staff></note>`;
  xml += `<measure number="${bar}">${attributes}${before}${rest(1, 1)}${after}`;
  xml += `<backup><duration>${BAR}</duration></backup>${rest(2, 5)}</measure>`;
}
fs.writeFileSync(process.argv[2], `${xml}</part></score-partwise>`);
