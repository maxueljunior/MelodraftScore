// Item L9r5 of docs/LEVE.md: the two empty scores for the tablature and the percussion input. 12 bars of 4/4 rests, C
// major, imported from MusicXML by the light engine, then the instrument replaced as the Instruments dialog does
// (leve_instrument_replace: MuseScore's own templates, with their strings and their drumset with its shortcuts), and
// saved: tab-base.mscz (Electric Guitar (Tablature), a six-string tablature) and drum-base.mscz (Drum Set). Both apps
// open these files.
//   node tests/fixtures/note-input/generate-tab-drum-base.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEngine } from '../../../tools/leve/engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DIV = 480;
const BAR = DIV * 4;
let xml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0"><work><work-title>Base</work-title></work>
<part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">`;
for (let bar = 1; bar <= 12; bar++) {
  const attributes =
    bar === 1
      ? `<attributes><divisions>${DIV}</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`
      : '';
  xml += `<measure number="${bar}">${attributes}<note><rest measure="yes"/><duration>${BAR}</duration><voice>1</voice></note></measure>`;
}
xml += '</part></score-partwise>';

const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
engine.FS.writeFile('/work/base.musicxml', xml);
for (const [name, id] of [['tab-base.mscz', 'electric-guitar-tablature'], ['drum-base.mscz', 'drumset']]) {
  if (call('leve_open', 'number', ['string'], ['/work/base.musicxml']) !== 1) throw new Error('could not import');
  if (call('leve_instrument_replace', 'number', ['number', 'string'], [0, id]) !== 1) throw new Error(`could not replace with ${id}`);
  if (call('leve_save_mscz', 'number', ['string'], [`/work/${name}`]) !== 1) throw new Error(`could not save ${name}`);
  writeFileSync(join(here, name), engine.FS.readFile(`/work/${name}`));
  console.log(`wrote ${name}`);
}
