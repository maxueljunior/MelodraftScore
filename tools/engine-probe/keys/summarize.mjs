// Shows what each saved score contains, to confirm the scenarios really changed the music.
// Usage: node tools/engine-probe/keys/summarize.mjs <dir>
import { strFromU8, unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.argv[2];
const scenarios = JSON.parse(readFileSync(fileURLToPath(new URL('./scenarios.json', import.meta.url)), 'utf8'));

for (const { name } of scenarios) {
  const path = join(dir, `${name}.mscz`);
  if (!existsSync(path)) continue;
  const files = unzipSync(readFileSync(path));
  const mscx = strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx'))]).replace(/<eid>[^<]*<\/eid>/g, '');
  const measures = mscx.split('<Measure>').slice(1, 4);
  const pitches = measures.map((m) => [...m.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((p) => p[1]).join(' ') || '-');
  const hash = createHash('sha1').update(mscx).digest('hex').slice(0, 8);
  console.log(`${name.padEnd(24)} ${hash}  bar1: ${pitches[0].padEnd(14)} bar2: ${pitches[1].padEnd(14)} bar3: ${pitches[2]}`);
}
