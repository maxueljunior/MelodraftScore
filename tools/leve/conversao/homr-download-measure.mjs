// Item L23a5: what the homr files really download from a published address:
// node tools/leve/conversao/homr-download-measure.mjs <https://address> ["br, gzip"]
// The list of files and their addresses (?v=<hash>) are the ones the address publishes, as the page asks for them.
import https from 'node:https';
const base = process.argv[2];
const enc = process.argv[3] || 'br, gzip';
const get = (u, headers, keep) => new Promise((res, rej) => {
  https.get(u, { headers }, (r) => {
    let n = 0; const body = [];
    r.on('data', (c) => { n += c.length; if (keep) body.push(c); });
    r.on('end', () => res({ status: r.statusCode, ce: r.headers['content-encoding'] || '-', ct: r.headers['content-type'] || '-', n, body: Buffer.concat(body) }));
    r.on('error', rej);
  }).on('error', rej);
});
const list = await get(`${base}/homr/files.json`, {}, true);
const { files } = JSON.parse(list.body.toString('utf8'));
let tot = 0, raw = 0, bad = 0;
for (const [name, f] of Object.entries(files)) {
  const r = await get(`${base}/homr/${name}?v=${f.hash}`, { 'accept-encoding': enc });
  // Cloudflare Pages answers a missing file with the app's page and 200
  const wrong = r.status !== 200 || r.ct.startsWith('text/html');
  if (wrong) bad++;
  tot += r.n; raw += f.bytes;
  console.log(r.status, r.ce.padEnd(5), String(r.n).padStart(10), String(f.bytes).padStart(10), (r.n/f.bytes).toFixed(2), r.ct, name.slice(0,60), wrong ? 'WRONG' : '');
}
console.log('TOTAL', tot, (tot/1048576).toFixed(1)+' MiB', (tot/1e6).toFixed(1)+' MB', 'raw', raw, 'ratio', (tot/raw).toFixed(3));
if (bad) { console.log(bad, 'files did not come'); process.exitCode = 1; }
