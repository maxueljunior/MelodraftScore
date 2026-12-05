// Item L9r6 of docs/LEVE.md: a score with the elements the arrows move when one is selected (NotationActionController::
// move): lyrics (moveLyrics, the verse), a staff text and a dynamic (nudge) and articulations (nudge). One flute staff,
// 12 bars of 4/4, C major; quarter notes C D E F in bars 1, 3, 5, 7 and 9 (rests elsewhere): bar 1 with lyrics (verse
// 1), bar 3 with a staff text "dolce" over its first note, bar 5 with an f under its first note, bar 7 with a staccato
// on each note and an accent on the first, bar 9 with lyrics in verses 1 and 2. Imported from MusicXML by the light
// engine and saved: text-base.mscz, the file both apps open.
//   node tests/fixtures/note-input/generate-text-base.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEngine } from '../../../tools/leve/engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DIV = 480;
const BAR = DIV * 4;
let xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>Text Base</work-title></work>
<part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">`;

const SYLLABLES = ['la', 'li', 'lo', 'lu'];
const VERSE2 = ['ma', 'mi', 'mo', 'mu'];
const note = (step, k, bar) => {
  let lyrics = '';
  if (bar === 1 || bar === 9) lyrics += `<lyric number="1"><syllabic>single</syllabic><text>${SYLLABLES[k]}</text></lyric>`;
  if (bar === 9) lyrics += `<lyric number="2"><syllabic>single</syllabic><text>${VERSE2[k]}</text></lyric>`;
  let notations = '';
  if (bar === 7) notations = `<notations><articulations>${k === 0 ? '<accent/>' : ''}<staccato/></articulations></notations>`;
  return `<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>${DIV}</duration><voice>1</voice><type>quarter</type>${notations}${lyrics}</note>`;
};
for (let bar = 1; bar <= 12; bar++) {
  const attributes =
    bar === 1
      ? `<attributes><divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`
      : '';
  let before = '';
  if (bar === 3) before = '<direction placement="above"><direction-type><words>dolce</words></direction-type></direction>';
  if (bar === 5) before = '<direction placement="below"><direction-type><dynamics><f/></dynamics></direction-type></direction>';
  const body = [1, 3, 5, 7, 9].includes(bar)
    ? ['C', 'D', 'E', 'F'].map((step, k) => note(step, k, bar)).join('')
    : `<note><rest measure="yes"/><duration>${BAR}</duration><voice>1</voice></note>`;
  xml += `<measure number="${bar}">${attributes}${before}${body}</measure>`;
}
xml += '</part></score-partwise>';

const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
engine.FS.writeFile('/work/text-base.musicxml', xml);
if (call('leve_open', 'number', ['string'], ['/work/text-base.musicxml']) !== 1) throw new Error('could not import');
if (call('leve_save_mscz', 'number', ['string'], ['/work/text-base.mscz']) !== 1) throw new Error('could not save text-base.mscz');
writeFileSync(join(here, 'text-base.mscz'), engine.FS.readFile('/work/text-base.mscz'));
console.log('wrote text-base.mscz');
