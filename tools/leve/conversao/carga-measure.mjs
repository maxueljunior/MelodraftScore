// Item L28: how many photos the conversion service takes at once, through its public address: it keeps `more` of them
// waiting beyond those that run, for `seconds`, each from a device of its own, and says how many came out, the time and the
// memory of each, and what the container used. With --audio, a long audio file (MT3) converts beside them.
//   node tools/leve/conversao/carga-measure.mjs <site> --at-once N [--seconds 120] [--audio file.wav] [--photos folder]
// The photos: carga_fotos.py. The limits of the service count (config.mjs): 600 files a day from one address.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const site = args[0];
const atOnce = Number(opt('--at-once', 1));
const seconds = Number(opt('--seconds', 120));
const folder = opt('--photos', '.cache/conversao/l28');
const audio = opt('--audio', null);
const photos = fs.readdirSync(folder).filter(n => /\.jpe?g$/i.test(n)).map(n => [n, fs.readFileSync(path.join(folder, n))]);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

async function convert(name, data, engine) {
    const form = new FormData();
    if (engine) form.append('engine', engine);
    form.append('device', randomBytes(16).toString('base64url'));
    form.append('file', new Blob([data]), name);
    const sent = Date.now();
    const r = await fetch(site + '/jobs', { method: 'POST', body: form });
    const job = await r.json();
    if (r.status !== 202) throw new Error(`${r.status} ${JSON.stringify(job)}`);
    const uploaded = Date.now();
    for (;;) {
        await sleep(1500);
        const a = await fetch(`${site}/jobs/${job.id}`).catch(() => null);
        if (!a?.ok) continue;
        const j = await a.json();
        if (j.state === 'queued' || j.state === 'running') continue;
        let notes = 0;
        if (j.state === 'done') notes = ((await (await fetch(`${site}/jobs/${job.id}/result`)).text()).match(/<note[ >]/g) ?? []).length;
        return { name, state: j.state, stats: j.stats, upload_s: (uploaded - sent) / 1000, at: Date.now(), notes };
    }
}

const began = Date.now();
const done = [];
let next = 0;
let stop = false;
const worker = async () => {
    while (!stop) {
        const [name, data] = photos[next++ % photos.length];
        try { done.push(await convert(name, data)); } catch (e) { console.log(`refused: ${e.message}`); await sleep(5000); }
    }
};
const sound = audio ? convert(path.basename(audio), fs.readFileSync(audio), 'mt3') : null;
sound?.catch(() => {});
const workers = Array.from({ length: atOnce + 2 }, worker);
await sleep(seconds * 1000);
stop = true;
await Promise.all(workers);
// The pace: between the first and the last that came out while the line was full
const full = done.filter(d => d.at <= began + seconds * 1000).sort((a, b) => a.at - b.at);
const wall = full.map(d => d.stats.wall_s);
const pace = full.length > atOnce ? ((full.length - atOnce) * 3600) / ((full.at(-1).at - full[atOnce - 1].at) / 1000) : NaN;
console.log(JSON.stringify({ at_once: atOnce, done: full.length, failed: done.filter(d => d.state !== 'done').length, per_hour: Math.round(pace),
    wall_median_s: median(wall), wall_max_s: Math.max(...wall), cpu_median_s: median(full.map(d => d.stats.cpu_s)), photo_peak_mb: Math.max(...full.map(d => d.stats.peak_mb)),
    container_peak_mb: Math.max(...full.map(d => d.stats.container_peak_mb ?? 0)), container_cpu_pct: median(full.map(d => d.stats.container_cpu_pct ?? 0)),
    server_available_min_mb: Math.min(...full.map(d => d.stats.vps_available_min_mb ?? Infinity)), upload_median_s: median(full.map(d => d.upload_s)),
    notes: Object.fromEntries(photos.map(([n]) => [n, [...new Set(done.filter(d => d.name === n).map(d => d.notes))].join('/')])) }));
if (sound) { const s = await sound; console.log(JSON.stringify({ audio: s.name, state: s.state, ...s.stats })); }
