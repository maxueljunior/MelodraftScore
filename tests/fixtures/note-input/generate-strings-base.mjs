// Item L9r11 of docs/LEVE.md: tab-base.mscz (L9r5: Electric Guitar (Tablature), 12 bars of rests) with a string tunings
// in bar 3, as the Text palette's "String tunings" would put it there (its own strings: the low E down to D, "Drop D"),
// written into the .mscx and opened and saved by the light engine: strings-base.mscz, the file both apps open. Edit
// strings changes the instrument of a string tunings selected (EditStringData::initStringsData).
//   node tests/fixtures/note-input/generate-strings-base.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from '../../../tools/leve/engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const files = unzipSync(readFileSync(join(here, 'tab-base.mscz')));
let mscx = strFromU8(files['tab-base.mscx']);
const STRING_TUNINGS = `<StringTunings>
            <preset>Drop D</preset>
            <visibleStrings>0</visibleStrings>
            <StringData>
              <frets>24</frets>
              <string>38</string>
              <string>45</string>
              <string>50</string>
              <string>55</string>
              <string>59</string>
              <string>64</string>
              </StringData>
            </StringTunings>
          `;
// The third <Measure>'s first <Rest>
let at = -1;
for (let k = 0; k < 3; k += 1) at = mscx.indexOf('<Measure>', at + 1);
const rest = mscx.indexOf('<Rest>', at);
if (at < 0 || rest < 0) throw new Error('no third measure');
mscx = mscx.slice(0, rest) + STRING_TUNINGS + mscx.slice(rest);

const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
engine.FS.writeFile('/work/strings-base.mscx', mscx);
if (call('leve_open', 'number', ['string'], ['/work/strings-base.mscx']) !== 1) throw new Error('could not open');
if (call('leve_save_mscz', 'number', ['string'], ['/work/strings-base.mscz']) !== 1) throw new Error('could not save');
const saved = engine.FS.readFile('/work/strings-base.mscz');
const out = strFromU8(Object.entries(unzipSync(saved)).find(([name]) => name.endsWith('.mscx'))[1]);
if (!out.includes('<StringTunings>')) throw new Error('the string tunings did not stay');
writeFileSync(join(here, 'strings-base.mscz'), saved);
console.log('wrote strings-base.mscz');
