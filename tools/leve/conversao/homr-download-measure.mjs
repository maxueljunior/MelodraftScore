// Item L23a5: what the homr files really download from a published address: node tools/leve/conversao/homr-download-measure.mjs <https://address> ["br, gzip"], run from the repo root after build:leve.
import https from 'node:https';
import fs from 'node:fs';
const base = process.argv[2];
const enc = process.argv[3] || 'br, gzip';
const files = JSON.parse(fs.readFileSync('dist-leve/homr/files.json','utf8')).files;
const get = (u) => new Promise((res, rej) => {
  https.get(u, { headers: { 'accept-encoding': enc } }, (r) => {
    let n = 0; r.on('data', (c) => n += c.length);
    r.on('end', () => res({ status: r.statusCode, ce: r.headers['content-encoding'] || '-', ct: r.headers['content-type'], n }));
  }).on('error', rej);
});
let tot = 0, raw = 0;
for (const [name, f] of Object.entries(files)) {
  const r = await get(`${base}/homr/${name}`);
  tot += r.n; raw += f.bytes;
  console.log(r.status, r.ce.padEnd(5), String(r.n).padStart(10), String(f.bytes).padStart(10), (r.n/f.bytes).toFixed(2), r.ct, name.slice(0,60));
}
console.log('TOTAL', tot, (tot/1048576).toFixed(1)+' MiB', (tot/1e6).toFixed(1)+' MB', 'raw', raw, 'ratio', (tot/raw).toFixed(3));
