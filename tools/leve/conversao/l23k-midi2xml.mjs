// Item L23k (c): a MIDI to the MusicXML of the score the app opens from it (the engine's MIDI importer, with the app's
// own defaults, then MuseScore's exporter), so evalxml.py can give the note by measure against the app's MusicXML.
//   node tools/leve/conversao/l23k-midi2xml.mjs <in.mid> <out.musicxml> [<in.mid> <out.musicxml> ...]
import { writeFileSync } from 'node:fs';
import { startEngine } from '../engine.mjs';

const args = process.argv.slice(2);
const leve = await startEngine({ quiet: true });
for (let i = 0; i + 1 < args.length; i += 2) {
  leve.open(args[i]);
  writeFileSync(args[i + 1], leve.musicXml());
  console.log(args[i + 1]);
}
process.exit(0);
