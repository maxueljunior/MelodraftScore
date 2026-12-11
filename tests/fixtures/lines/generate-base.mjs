// Item L10d of docs/LEVE.md: the score of check-lines.mjs, base.mscz: a piano and a flute, 20 bars of 4/4 in C major.
// The piano's treble staff has quarters, and a second voice of half notes in bars 15 to 18, where bars 15 and 17 start
// with a p and bars 16 and 18 with an f (what plays with a hairpin between them: Preferences > Note input > "Dynamics
// and hairpins affect"). Written as MusicXML, opened and saved by the light engine: the file both apps open.
//   node tests/fixtures/lines/generate-base.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEngine } from '../../../tools/leve/engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DIV = 2;
const note = (step, octave, beats, voice, staff) =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${beats * DIV}</duration><voice>${voice}</voice>` +
  `<type>${beats === 1 ? 'quarter' : 'half'}</type>${staff ? `<staff>${staff}</staff>` : ''}</note>`;
const back = `<backup><duration>${4 * DIV}</duration></backup>`;
const dynamic = (mark) => `<direction placement="below"><direction-type><dynamics><${mark}/></dynamics></direction-type><staff>1</staff></direction>`;
const MARKS = { 15: 'p', 16: 'f', 17: 'p', 18: 'f' };
let piano = '';
let flute = '';
for (let bar = 1; bar <= 20; bar++) {
  const start = `<divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>`;
  const clef = (number, sign, line) => `<clef${number ? ` number="${number}"` : ''}><sign>${sign}</sign><line>${line}</line></clef>`;
  piano += `<measure number="${bar}">`;
  if (bar === 1) piano += `<attributes>${start}<staves>2</staves>${clef(1, 'G', 2)}${clef(2, 'F', 4)}</attributes>`;
  if (MARKS[bar]) piano += dynamic(MARKS[bar]);
  piano += ['C', 'D', 'E', 'F'].map((step) => note(step, 5, 1, 1, 1)).join('');
  if (bar >= 15 && bar <= 18) piano += back + note('A', 4, 2, 2, 1) + note('G', 4, 2, 2, 1);
  piano += `${back}${note('C', 3, 2, 5, 2)}${note('E', 3, 2, 5, 2)}</measure>`;
  flute += `<measure number="${bar}">${bar === 1 ? `<attributes>${start}${clef(0, 'G', 2)}</attributes>` : ''}${note('G', 5, 2, 1)}${note('E', 5, 2, 1)}</measure>`;
}
const xml =
  `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Lines</work-title></work><part-list>` +
  `<score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name><instrument-sound>keyboard.piano</instrument-sound></score-instrument></score-part>` +
  `<score-part id="P2"><part-name>Flute</part-name><score-instrument id="P2-I1"><instrument-name>Flute</instrument-name><instrument-sound>wind.flutes.flute</instrument-sound></score-instrument></score-part>` +
  `</part-list><part id="P1">${piano}</part><part id="P2">${flute}</part></score-partwise>`;

const { call, engine } = await startEngine({ quiet: true });
engine.FS.writeFile('/work/base.musicxml', xml);
if (call('leve_open', 'number', ['string'], ['/work/base.musicxml']) !== 1) throw new Error('could not open');
if (call('leve_save_mscz', 'number', ['string'], ['/work/base.mscz']) !== 1) throw new Error('could not save');
writeFileSync(join(here, 'base.mscz'), engine.FS.readFile('/work/base.mscz'));
console.log('wrote base.mscz');
