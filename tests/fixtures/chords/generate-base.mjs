// Item L10f of docs/LEVE.md: the score of check-chords.mjs, base.mscz: a piano and a flute, 20 bars in C major. The
// piano's treble staff has quarters (bars 2, 6 and 10 half notes; 4 and 8 a rest of the whole bar), in 4/4, and in bars
// 17 to 20, in 6/8, eighths. Written as MusicXML, opened and saved by the light engine: the file both apps open.
//   node tests/fixtures/chords/generate-base.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEngine } from '../../../tools/leve/engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DIV = 2;
const TYPES = { 1: 'eighth', 2: 'quarter', 3: 'quarter', 4: 'half' };
const note = (step, octave, length, voice, staff) =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${length}</duration><voice>${voice}</voice>` +
  `<type>${TYPES[length]}</type>${length === 3 ? '<dot/>' : ''}${staff ? `<staff>${staff}</staff>` : ''}</note>`;
const rest = (length) => `<note><rest measure="yes"/><duration>${length}</duration><voice>1</voice><staff>1</staff></note>`;
let piano = '';
let flute = '';
for (let bar = 1; bar <= 20; bar++) {
  const six = bar >= 17;
  const whole = six ? 6 : 8;
  const half = whole / 2;
  const time = `<time><beats>${six ? 6 : 4}</beats><beat-type>${six ? 8 : 4}</beat-type></time>`;
  const start = bar === 1 ? `<divisions>${DIV}</divisions><key><fifths>0</fifths></key>${time}` : '';
  const clef = (number, sign, line) => `<clef${number ? ` number="${number}"` : ''}><sign>${sign}</sign><line>${line}</line></clef>`;
  const first = (clefs) => (bar === 1 ? `<attributes>${start}${clefs}</attributes>` : bar === 17 ? `<attributes>${time}</attributes>` : '');
  const treble =
    bar === 4 || bar === 8 ? rest(whole)
    : six ? ['C', 'D', 'E', 'F', 'G', 'A'].map((step) => note(step, 5, 1, 1, 1)).join('')
    : bar === 2 || bar === 6 || bar === 10 ? note('C', 5, 4, 1, 1) + note('E', 5, 4, 1, 1)
    : ['C', 'D', 'E', 'F'].map((step) => note(step, 5, 2, 1, 1)).join('');
  piano += `<measure number="${bar}">${first(`<staves>2</staves>${clef(1, 'G', 2)}${clef(2, 'F', 4)}`)}${treble}`;
  piano += `<backup><duration>${whole}</duration></backup>${note('C', 3, half, 5, 2)}${note('E', 3, half, 5, 2)}</measure>`;
  flute += `<measure number="${bar}">${first(clef(0, 'G', 2))}${note('G', 5, half, 1)}${note('E', 5, half, 1)}</measure>`;
}
const part = (id, name, sound) =>
  `<score-part id="${id}"><part-name>${name}</part-name><score-instrument id="${id}-I1"><instrument-name>${name}</instrument-name><instrument-sound>${sound}</instrument-sound></score-instrument></score-part>`;
const xml =
  `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Chords</work-title></work><part-list>` +
  `${part('P1', 'Piano', 'keyboard.piano')}${part('P2', 'Flute', 'wind.flutes.flute')}</part-list>` +
  `<part id="P1">${piano}</part><part id="P2">${flute}</part></score-partwise>`;

const { call, engine } = await startEngine({ quiet: true });
engine.FS.writeFile('/work/base.musicxml', xml);
if (call('leve_open', 'number', ['string'], ['/work/base.musicxml']) !== 1) throw new Error('could not open');
if (call('leve_save_mscz', 'number', ['string'], ['/work/base.mscz']) !== 1) throw new Error('could not save');
writeFileSync(join(here, 'base.mscz'), engine.FS.readFile('/work/base.mscz'));
console.log('wrote base.mscz');
