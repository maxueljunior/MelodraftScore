// Item L23m: the advice of leve/src/photoCheck.ts on the photos and variants that photo_variants.py wrote:
//   node tools/leve/conversao/photo-check-measure.mjs <folder of photo_variants.py>
// One line per photo: what the rules measure and the advice; then, per variant, how many photos got which advice.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { photoAdvice, photoFacts } from '../../../leve/src/photoCheck.ts';

const folder = process.argv[2];
const counts = {};
for (const file of readdirSync(folder).filter((f) => f.endsWith('.gray')).sort()) {
  const bytes = readFileSync(join(folder, file));
  const width = bytes.readUInt16LE(0);
  const height = bytes.readUInt16LE(2);
  const img = { width, height, data: new Uint8Array(bytes.buffer, bytes.byteOffset + 6, width * height) };
  const facts = photoFacts(img);
  const advice = photoAdvice(img);
  const variant = (file.match(/_(dark|cut|far50|far33|far20)\.jpg\.gray$/) ?? [, 'as taken'])[1];
  counts[variant] ??= { photos: 0 };
  counts[variant].photos++;
  for (const a of advice.length ? advice : ['none']) counts[variant][a] = (counts[variant][a] ?? 0) + 1;
  console.log(`${file.replace('.jpg.gray', '').padEnd(58)} paper ${String(facts.paper).padStart(3)} edge ${String(facts.edgeRows).padStart(3)}${facts.edgeTopBottom ? ' tb' : '   '}  ${advice.join(' ') || '-'}`);
}
console.log(JSON.stringify(counts, null, 1));
