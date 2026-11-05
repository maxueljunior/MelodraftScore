// Empty score for recording note input in the real app. Meter and key change along the way,
// so a single file covers them all. See scenarios.json for what is typed where.
//   bars 1-60  4/4, C major, treble     bars 61-68  4/4, G major, treble
//   bars 69-76 3/4, C major             bars 77-84  6/8
//   bars 85-92 2/4                      bars 93-100 4/4, bass clef
const fs = require('fs');

const DIV = 480;
let xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>Note Input Base</work-title></work>
<part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">`;

const beats = (bar) => (bar >= 69 && bar <= 76 ? [3, 4] : bar >= 77 && bar <= 84 ? [6, 8] : bar >= 85 && bar <= 92 ? [2, 4] : [4, 4]);
for (let bar = 1; bar <= 100; bar++) {
  const [n, d] = beats(bar);
  let attributes = '';
  if (bar === 1) attributes += `<divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>`;
  if (bar === 61) attributes += '<key><fifths>1</fifths></key>';
  if (bar === 69) attributes += '<key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time>';
  if (bar === 77) attributes += '<time><beats>6</beats><beat-type>8</beat-type></time>';
  if (bar === 85) attributes += '<time><beats>2</beats><beat-type>4</beat-type></time>';
  if (bar === 93) attributes += '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef>';
  const duration = (DIV * 4 * n) / d;
  xml += `<measure number="${bar}">${attributes ? `<attributes>${attributes}</attributes>` : ''}<note><rest measure="yes"/><duration>${duration}</duration><voice>1</voice></note></measure>`;
}
fs.writeFileSync(process.argv[2], `${xml}</part></score-partwise>`);
