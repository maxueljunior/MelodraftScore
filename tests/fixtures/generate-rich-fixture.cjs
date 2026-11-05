// Generates a MusicXML score that exercises notation the .mscx converter must handle.
// Import it into the real app to make rich-fixture.mscz, then export rich-fixture.export.musicxml:
//   MuseScore4.exe -o rich-fixture.mscz rich-fixture.source.musicxml
//   MuseScore4.exe -o rich-fixture.export.musicxml rich-fixture.mscz
const fs = require('fs');

const DIV = 12;
const TYPES = { 48: 'whole', 36: ['half', 1], 24: 'half', 18: ['quarter', 1], 12: 'quarter', 9: ['eighth', 1], 6: 'eighth', 4: 'eighth', 3: '16th' };

function n(step, octave, dur, o = {}) {
  const t = TYPES[dur];
  const type = o.type ?? (Array.isArray(t) ? t[0] : t);
  const dots = o.dots ?? (Array.isArray(t) ? t[1] : 0);
  const pitch = step === 'R'
    ? `<rest${o.measure ? ' measure="yes"' : ''}/>`
    : `<pitch><step>${step}</step>${o.alter ? `<alter>${o.alter}</alter>` : ''}<octave>${octave}</octave></pitch>`;
  const ties = [o.tie === 'stop' && '<tie type="stop"/>', o.tie === 'start' && '<tie type="start"/>'].filter(Boolean).join('');
  const notations = [
    o.tie === 'stop' && '<tied type="stop"/>',
    o.tie === 'start' && '<tied type="start"/>',
    o.tuplet && `<tuplet type="${o.tuplet}"/>`,
    o.slur && `<slur type="${o.slur}"/>`,
    o.staccato && '<articulations><staccato/></articulations>',
  ].filter(Boolean).join('');
  return `<note>${o.grace ? '<grace slash="yes"/>' : ''}${o.chord ? '<chord/>' : ''}${pitch}${o.grace ? '' : `<duration>${dur}</duration>`}${ties}` +
    `<voice>${o.voice ?? 1}</voice>${o.measure ? '' : `<type>${type}</type>`}${'<dot/>'.repeat(dots)}` +
    `${o.acc ? `<accidental>${o.acc}</accidental>` : ''}${o.tm ? `<time-modification><actual-notes>${o.tm[0]}</actual-notes><normal-notes>${o.tm[1]}</normal-notes></time-modification>` : ''}` +
    `${o.staff ? `<staff>${o.staff}</staff>` : ''}${notations ? `<notations>${notations}</notations>` : ''}` +
    `${o.lyric ? `<lyric number="1"><syllabic>single</syllabic><text>${o.lyric}</text></lyric>` : ''}</note>`;
}

const backup = (d) => `<backup><duration>${d}</duration></backup>`;
const dir = (inner, staff) => `<direction placement="above"><direction-type>${inner}</direction-type>${staff ? `<staff>${staff}</staff>` : ''}</direction>`;
const attrs = (s) => `<attributes>${s}</attributes>`;
const m = (num, body, extra = '') => `<measure number="${num}"${extra}>${body}</measure>`;

const clarinet = [
  m(0, attrs(`<divisions>${DIV}</divisions><key><fifths>2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose><clef><sign>G</sign><line>2</line></clef>`) +
    n('D', 5, 12, { lyric: 'la' }), ' implicit="yes"'),
  m(1, dir('<rehearsal>Intro</rehearsal>') + dir('<dynamics><mf/></dynamics>') +
    n('E', 5, 4, { tm: [3, 2], tuplet: 'start' }) + n('F', 5, 4, { alter: 1, tm: [3, 2] }) + n('G', 5, 4, { alter: 1, acc: 'sharp', tm: [3, 2], tuplet: 'stop' }) +
    n('A', 5, 18, { slur: 'start' }) + n('B', 5, 6, { slur: 'stop' }) + n('C', 6, 12, { alter: 1, tie: 'start' })),
  m(2, n('C', 6, 12, { alter: 1, tie: 'stop' }) + n('R', 0, 12) + n('D', 5, 24, { staccato: true })),
  m(3, attrs('<key><fifths>-1</fifths></key>') + n('B', 4, 12, { alter: -1 }) + n('B', 4, 12, { acc: 'natural' }) + n('E', 5, 12, { alter: -1, acc: 'flat' }) + n('F', 5, 12)),
  m(4, attrs('<time><beats>6</beats><beat-type>8</beat-type></time>') + n('G', 4, 6) + n('A', 4, 6) + n('B', 4, 6, { alter: -1 }) + n('C', 5, 18)),
  m(5, n('D', 5, 6, { grace: true }) + n('C', 5, 36)),
  m(6, '<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>' + n('R', 0, 36, { measure: true }) +
    '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>'),
  m(7, dir('<rehearsal>End</rehearsal>') + n('F', 4, 36) + '<barline location="right"><bar-style>light-heavy</bar-style></barline>'),
].join('');

const piano = [
  m(0, attrs(`<divisions>${DIV}</divisions><key><fifths>2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>`) +
    n('R', 0, 12, { staff: 1 }) + backup(12) + n('C', 3, 12, { alter: 1, voice: 5, staff: 2 }), ' implicit="yes"'),
  m(1, n('D', 5, 24, { staff: 1 }) + n('F', 5, 24, { alter: 1, chord: true, staff: 1 }) + n('E', 5, 24, { staff: 1 }) + backup(48) +
    n('A', 4, 48, { voice: 2, staff: 1 }) + backup(48) + n('D', 3, 48, { voice: 5, staff: 2 })),
  m(2, n('G', 4, 6, { staff: 1 }) + n('A', 4, 6, { staff: 1 }) + n('B', 4, 6, { staff: 1 }) + n('C', 5, 6, { alter: 1, staff: 1 }) + n('D', 5, 24, { staff: 1 }) + backup(48) +
    n('G', 2, 48, { voice: 5, staff: 2 })),
  m(3, attrs('<key number="1"><fifths>-1</fifths></key><key number="2"><fifths>-1</fifths></key>') + n('F', 4, 12, { staff: 1 }) + n('A', 4, 12, { staff: 1 }) + n('C', 5, 24, { staff: 1 }) + backup(48) +
    attrs('<clef number="2"><sign>G</sign><line>2</line></clef>') + n('F', 4, 48, { voice: 5, staff: 2 })),
  m(4, attrs('<time><beats>6</beats><beat-type>8</beat-type></time>') + n('G', 4, 3, { staff: 1 }) + n('A', 4, 3, { staff: 1 }) + n('B', 4, 6, { alter: -1, staff: 1 }) + n('C', 5, 6, { staff: 1 }) + n('D', 5, 18, { staff: 1 }) + backup(36) +
    n('G', 4, 36, { voice: 5, staff: 2 })),
  m(5, n('E', 5, 36, { alter: -1, staff: 1 }) + backup(36) + n('C', 4, 36, { voice: 5, staff: 2 })),
  m(6, n('R', 0, 36, { measure: true, staff: 1 }) + backup(36) + n('R', 0, 36, { measure: true, voice: 5, staff: 2 })),
  m(7, n('F', 5, 36, { staff: 1 }) + backup(36) + n('F', 3, 36, { voice: 5, staff: 2 })),
].join('');

fs.writeFileSync(process.argv[2], `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>Rich &amp; Fixture</work-title></work>
<part-list><score-part id="P1"><part-name>Clarinet in Bb</part-name></score-part><score-part id="P2"><part-name>Piano</part-name></score-part></part-list>
<part id="P1">${clarinet}</part><part id="P2">${piano}</part></score-partwise>`);
