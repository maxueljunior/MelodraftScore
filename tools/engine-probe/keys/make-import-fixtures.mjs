// Item 2e3d of docs/PARIDADE.md: the files used to compare Preferences > Import (and the default styles of
// Preferences > Score) with the real app, in tests/fixtures/import-options. Most are MuseScore's own test files at
// the tag, copied as they are; two are made from them here, because no test file of the tag shows the option:
//   mei-breaks.mei   breaks-01.mei with a system break after measure 1 and a page break after measure 2, typed as
//                    MuseScore's own export types them ("mscore-manual"), the only breaks "Import MEI layout" reads
//   mnx-loose.mnx    bcl.mnx with one vendor extension the MNX schema doesn't allow: it fails the exact schema
//                    validation and keeps a valid document root, which is what "Require exact schema validation"
//                    decides on
//   quant.mid        a MIDI file written here: 4/4 at 120, quarter notes on the beats and three that start a 64th,
//                    a 32nd and a dotted 32nd late; "Shortest note" (the quantization) decides where those three go
//                    (the tag's test files are either exact or "human", which quantizes by eighths whatever is set)
// Usage: node tools/engine-probe/keys/make-import-fixtures.mjs <folder of the tag's files, as `git archive` puts them>
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const from = resolve(process.argv[2] ?? '.cache/import-fixtures-src');
const to = resolve('tests/fixtures/import-options');
mkdirSync(to, { recursive: true });

const COPIED = [
  'src/importexport/musicxml/tests/data/testLayout.xml',
  'src/importexport/musicxml/tests/data/testBreaksManual.xml',
  'src/importexport/musicxml/tests/data/testFormattedThings.xml',
  'src/importexport/musicxml/tests/data/testInferredDynamicsExpression.xml',
  'src/importexport/musicxml/tests/data/testInferredTempoText2.xml',
  'src/importexport/midi/tests/midiimport_data/human_tempo.mid',
  'src/importexport/midi/tests/midiimport_data/simplify_32nd_staccato.mid',
  'src/importexport/mnx/tests/data/project_examples/bcl.mnx',
  'src/importexport/ove/tests/data/cond-bar-number.ove',
  'share/styles/MuseJazz.mss',
];
for (const file of COPIED) {
  copyFileSync(join(from, file), join(to, basename(file)));
}

// A system break after measure 1, a page break after measure 2 (between the measures of the section)
const mei = readFileSync(join(from, 'src/importexport/mei/tests/data/breaks-01.mei'), 'utf8');
const ends = [...mei.matchAll(/<\/measure>\r?\n/g)];
if (ends.length < 3) throw new Error('breaks-01.mei: fewer measures than expected');
const indent = '                  ';
const at = (i) => ends[i].index + ends[i][0].length;
const withBreaks = mei.slice(0, at(0)) + `${indent}<sb type="mscore-manual" />\n`
  + mei.slice(at(0), at(1)) + `${indent}<pb type="mscore-manual" />\n` + mei.slice(at(1));
writeFileSync(join(to, 'mei-breaks.mei'), withBreaks);

const mnx = JSON.parse(readFileSync(join(from, 'src/importexport/mnx/tests/data/project_examples/bcl.mnx'), 'utf8'));
// A vendor extension ("_x") must hold objects; a number there breaks the schema and nothing the importer reads
mnx.mnx._x.parity = 1;
writeFileSync(join(to, 'mnx-loose.mnx'), `${JSON.stringify(mnx, null, 4)}\n`);

// quant.mid: format 0, 480 ticks a quarter, tempo 120, 4/4, a piano on channel 1; two bars of quarter notes, the
// three late ones (ticks after the beat) in the second bar, each ending where a quarter on the beat would
const varLen = (n) => {
  const bytes = [n & 0x7f];
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
};
const notes = [];
const pitches = [60, 62, 64, 65, 67, 65, 64, 62];
const late = { 5: 30, 6: 60, 7: 90 };
pitches.forEach((pitch, i) => {
  const on = i * 480 + (late[i] ?? 0);
  notes.push([on, 0x90, pitch, 80], [(i + 1) * 480 - 10, 0x80, pitch, 0]);
});
notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const events = [
  0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // tempo: 500000 µs a quarter
  0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08, // 4/4
  0x00, 0xc0, 0x00, // piano
];
let now = 0;
for (const [tick, status, pitch, velocity] of notes) {
  events.push(...varLen(tick - now), status, pitch, velocity);
  now = tick;
}
events.push(0x00, 0xff, 0x2f, 0x00);
const u32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
writeFileSync(join(to, 'quant.mid'), Buffer.from([
  ...Buffer.from('MThd'), ...u32(6), 0x00, 0x00, 0x00, 0x01, 0x01, 0xe0,
  ...Buffer.from('MTrk'), ...u32(events.length), ...events,
]));

console.log(`written to ${to}`);
