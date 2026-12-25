// Item L23b: the proofs of the conversion service on the VPS, through its public address (Cloudflare), as anyone uses it.
//   node tools/leve/conversao/servico/prova.mjs demos [homr|audiveris|transkun]...
//       L23a's four demos (MuseScore's PDFs and the piano's WAV), one after the other: the time of each, and its note
//       with the scripts of the analysis (evalxml.py, evalnotes.py) against the app's MusicXML and MIDI, and against
//       L23a's run outside the service (the same notes?).
//   node tools/leve/conversao/servico/prova.mjs limites
//       what the service refuses, through Cloudflare: a file that is not PDF, image or audio, more pages, longer music,
//       a larger file, another site, the VPS reached without Cloudflare; and one conversion at a time per address.
//   node tools/leve/conversao/servico/prova.mjs diario
//       sends and cancels a one-page PDF until the day's limit answers (spends the day of this address).
//   node tools/leve/conversao/servico/prova.mjs vizinhos
//       the other sites of the VPS (the list comes from Coolify): status and time, to run before, during and after.
//   node tools/leve/conversao/servico/prova.mjs foto <image> <reference.musicxml>
//       one image (a real photo, L23d) through homr, with its note against the reference.
//   node tools/leve/conversao/servico/prova.mjs mt3 [names...]
//       L23h2: the four demos' WAV and L23h's mix through MT3, one after the other: the time of each, the container's
//       peak, its note (mt3_compare.py's, evalnotes.py), and the same notes as MT3 here with the same log-mel
//       (.cache/conversao/mt3/l23h2/merged, written from mt3_logmel_compare.py's MIDI with the service's merge).
//       Since L23k the service puts the notes on the beats of the audio, in one tempo, so their seconds move: the note in
//       seconds and "the same notes" no longer say much; l23k-midi2xml.mjs and evalxml.py give the note by measure.
//   node tools/leve/conversao/servico/prova.mjs junto [audio]
//       L23h2: a photo through homr alone, then the same photo while MT3 converts a long audio file (the cordas demo by
//       default): the photo's time each way, and the container's peak with both running.
//   node tools/leve/conversao/servico/prova.mjs voz [--basicpitch] [numbers or audio files...]
//       L23k2, L40b: tracks of vocadito (.cache/conversao/l23k/vocadito-dl, L23k), or any audio, as a voice, one after the
//       other: the time of each, the container's peak, and for vocadito's the same notes as measured here, by GAME
//       (.cache/leve/l40b/beats: the MIDI files this gave of the service on this computer) or, with --basicpitch, by Basic
//       Pitch (.cache/conversao/l23k2/svc/beats, from Dockerfile.l23k2). Who writes down the voice now is said first.
// Item L23t: the same against a container on this computer (fila-measure.mjs has how to start one with the VPS's limits),
// which answers as if Cloudflare had brought the request: PROVA_SITE=http://127.0.0.1:8124 node .../prova.mjs demos
// Needs .cache/conversao/ from L23a (ref/, homr-rec/, transkun-rec/, the Python of pyt/). Writes .cache/conversao/servico/.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dns from 'node:dns/promises';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const cache = path.join(root, '.cache/conversao');
const out = path.join(cache, 'servico');
const python = path.join(cache, 'pyt', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const DEMOS = ['coral', 'piano', 'cordas', 'metais'];
// The VPS's own address, from Coolify's name (which does not go through Cloudflare), read from the file outside the repository.
const coolify = () => Object.fromEntries(fs.readFileSync(path.join(os.homedir(), '.config/notavia/coolify-landing.env'), 'utf8')
    .split(/\r?\n/).filter(l => l.includes('=') && !l.startsWith('#')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const vpsAddress = async () => (await dns.lookup(new URL(coolify().COOLIFY_URL).hostname, { family: 4 })).address;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PUBLIC = 'https://converter.melodraft.com'; // the one on the VPS, in reserve (docs/CONVERSOR.md)
const SITE = process.env.PROVA_SITE || PUBLIC;
const local = !SITE.startsWith('https://'); // (a real address goes through Cloudflare, which refuses these headers from outside)
const UA = { ...(local ? { 'x-forwarded-for': '173.245.48.1', 'cf-connecting-ip': '203.0.113.1' } : {}), 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0 Safari/537.36' };

async function send(files, engine, extra = {}) {
    const form = new FormData();
    for (const [data, name] of files) form.append('file', new Blob([data]), name);
    if (engine) form.append('engine', engine);
    const t = Date.now();
    const r = await fetch(SITE + '/jobs', { method: 'POST', body: form, headers: { ...UA, ...extra } });
    return { status: r.status, body: await r.json().catch(() => null), upload_s: (Date.now() - t) / 1000 };
}
const get = async p => { const r = await fetch(SITE + p, { headers: UA }); return { status: r.status, body: await r.json().catch(() => null), headers: r.headers }; };

async function wait(id, onChange) {
    let last = '';
    for (;;) {
        const { body } = await get(`/jobs/${id}`);
        const line = `${body.state}${body.ahead !== undefined ? ' ahead ' + body.ahead : ''}`;
        if (line !== last) { onChange?.(body); last = line; }
        if (['done', 'failed', 'cancelled'].includes(body.state)) return body;
        await sleep(5000);
    }
}

const py = (script, ...args) => JSON.parse(execFileSync(python, [script, ...args], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' } }).trim().split('\n').pop());

async function demos(engines) {
    fs.mkdirSync(out, { recursive: true });
    const log = path.join(out, 'demos.json');
    const results = fs.existsSync(log) ? JSON.parse(fs.readFileSync(log, 'utf8')) : [];
    for (const engine of engines) {
        for (const name of engine === 'transkun' ? ['piano'] : DEMOS) {
            const file = path.join(cache, 'ref', `${name}.${engine === 'transkun' ? 'wav' : 'pdf'}`);
            const data = fs.readFileSync(file);
            const t = Date.now();
            const sent = await send([[data, path.basename(file)]], engine === 'homr' ? undefined : engine);
            console.log(`${engine} ${name}: ${sent.status} in ${sent.upload_s} s (${(data.length / 1048576).toFixed(1)} MB)`, sent.body?.error || '');
            if (sent.status !== 202) { results.push({ engine, name, refused: sent.body }); continue; }
            const job = await wait(sent.body.id, b => console.log(`  ${b.state}${b.ahead !== undefined ? ', ahead ' + b.ahead + ', wait ' + b.wait_s + ' s' : ''}`));
            const entry = { engine, name, when: new Date().toISOString(), bytes: data.length, upload_s: sent.upload_s,
                total_s: (Date.now() - t) / 1000, pages: job.pages, seconds: job.seconds, state: job.state, error: job.error, stats: job.stats };
            if (job.state === 'done') {
                const r = await fetch(`${SITE}/jobs/${job.id}/result`, { headers: UA });
                const ext = job.result.name.split('.').pop();
                const target = path.join(out, engine, `${name}.${ext}`);
                fs.mkdirSync(path.dirname(target), { recursive: true });
                fs.writeFileSync(target, Buffer.from(await r.arrayBuffer()));
                entry.result = { file: path.relative(root, target), name: job.result.name, type: r.headers.get('content-type') };
                entry.gone_after = (await get(`/jobs/${job.id}/result`)).status;
                if (engine === 'transkun') {
                    entry.note = py(path.join(root, 'tools/leve/conversao/evalnotes.py'), path.join(cache, 'ref/piano.mid'), target);
                    entry.same_as_l23a = py(path.join(here, 'compare_midi.py'), target, path.join(cache, 'transkun-rec/data/piano.json'));
                } else {
                    entry.note = py(path.join(root, 'tools/leve/conversao/evalxml.py'), path.join(cache, `ref/${name}.musicxml`), target);
                    const outside = path.join(cache, `homr-rec/${name}/${name}.musicxml`);
                    if (engine === 'homr' && fs.existsSync(outside)) entry.same_as_l23a = py(path.join(root, 'tools/leve/conversao/evalxml.py'), outside, target);
                }
            }
            console.log(JSON.stringify(entry));
            results.push(entry);
            fs.writeFileSync(log, JSON.stringify(results, null, 1));
        }
    }
}

// A PDF of n empty pages, and a WAV of s seconds of silence (8 kHz, 8 bits).
function pdfPages(n, padding = 0) {
    const objects = ['<< /Type /Catalog /Pages 2 0 R >>',
        `<< /Type /Pages /Kids [${Array.from({ length: n }, (_, i) => `${i + 3} 0 R`).join(' ')}] /Count ${n} >>`,
        ...Array.from({ length: n }, () => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>')];
    let text = '%PDF-1.4\n';
    const offsets = objects.map((o, i) => { const at = text.length; text += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = text.length;
    text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
    text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.concat([Buffer.from(text, 'latin1'), Buffer.alloc(padding, 0x20)]);
}
function wavSeconds(s) {
    const n = s * 8000;
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(8000, 24); h.writeUInt32LE(8000, 28); h.writeUInt16LE(1, 32);
    h.writeUInt16LE(8, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
    return Buffer.concat([h, Buffer.alloc(n, 128)]);
}

async function limites() {
    const checks = [];
    const check = (what, got, want) => { const ok = got === want; checks.push({ what, got, want, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${got}`); };
    let r = await send([[Buffer.from('<?xml version="1.0"?><score-partwise/>'), 'a.musicxml']]);
    check('a MusicXML file', `${r.status} ${r.body?.error}`, '415 unsupported_format');
    r = await send([[Buffer.from('PK\x03\x04 not a score'), 'a.mscz']]);
    check('a .mscz (zip)', `${r.status} ${r.body?.error}`, '415 unsupported_format');
    r = await send([[pdfPages(11), 'onze.pdf']]);
    check('a PDF of 11 pages (homr)', `${r.status} ${r.body?.error} ${r.body?.pages}/${r.body?.max_pages}`, '422 too_many_pages 11/10');
    r = await send([[pdfPages(51), 'cinquenta.pdf']], 'audiveris');
    check('a PDF of 51 pages (Audiveris)', `${r.status} ${r.body?.error} ${r.body?.pages}/${r.body?.max_pages}`, '422 too_many_pages 51/50');
    r = await send([[wavSeconds(601), 'longo.wav']]);
    check('a WAV of 10 min 1 s', `${r.status} ${r.body?.error} ${r.body?.max_seconds}`, '422 too_long 600');
    r = await send(Array.from({ length: 16 }, (_, i) => [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, i]), `${i}.png`]));
    check('16 images', `${r.status} ${r.body?.error}`, '422 too_many_images');
    r = await send([[pdfPages(1), 'a.pdf'], [wavSeconds(1), 'b.wav']]);
    check('a PDF and a WAV together', `${r.status} ${r.body?.error}`, '415 mixed_file_types');
    r = await send([[pdfPages(1, 76 * 1048576), 'grande.pdf']]);
    check(`a PDF of 76 MiB (sent in ${r.upload_s} s)`, `${r.status} ${r.body?.error}`, '413 file_too_large');
    r = await send([[wavSeconds(10), 'curto.wav']], undefined, { Origin: 'https://example.com' });
    check('from another site', `${r.status} ${r.body?.error}`, '403 forbidden_origin');
    const app = await fetch(SITE + '/limits', { headers: { ...UA, Origin: 'https://app.melodraft.com' } });
    check('from the app: CORS', app.headers.get('access-control-allow-origin'), 'https://app.melodraft.com');
    // The VPS reached directly, without Cloudflare (as the address of the DNS would allow)
    const direct = spawnSync('curl', ['-sk', '--max-time', '20', ...(local ? [] : ['--resolve', `converter.melodraft.com:443:${await vpsAddress()}`]), SITE + '/limits'], { encoding: 'utf8' });
    check('the VPS without Cloudflare', (/"error":"(\w+)"/.exec(direct.stdout) || [])[1], 'not_through_cloudflare');
    // One at a time per address: a real conversion, then another while it waits or runs.
    const first = await send([[fs.readFileSync(path.join(cache, 'ref/coral.pdf')), 'coral.pdf']]);
    check('the first conversion', String(first.status), '202');
    r = await send([[pdfPages(1), 'b.pdf']]);
    check('a second one from the same address', `${r.status} ${r.body?.error}`, '429 one_at_a_time');
    if (first.body?.id) {
        const c = await fetch(`${SITE}/jobs/${first.body.id}`, { method: 'DELETE', headers: UA });
        check('cancelled', (await c.json()).state, 'cancelled');
    }
    const limits = await get('/limits');
    console.log('today', JSON.stringify(limits.body?.today));
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'limites.json'), JSON.stringify({ when: new Date().toISOString(), checks, today: limits.body?.today }, null, 1));
    if (checks.some(c => !c.ok)) process.exitCode = 1;
}

async function diario() {
    for (let i = 1; i <= 40; i++) {
        const r = await send([[pdfPages(1), 'a.pdf']]);
        if (r.status !== 202) { console.log(`#${i}: ${r.status} ${JSON.stringify(r.body)}`); return; }
        await fetch(`${SITE}/jobs/${r.body.id}`, { method: 'DELETE', headers: UA });
        console.log(`#${i}: accepted and cancelled`);
    }
}

async function vizinhos() {
    const env = coolify();
    const vps = await vpsAddress();
    const apps = await (await fetch(env.COOLIFY_URL + '/api/v1/applications', { headers: { Authorization: 'Bearer ' + env.COOLIFY_TOKEN } })).json();
    const sites = [];
    for (const a of apps) {
        if (!a.fqdn || !a.status.startsWith('running')) continue;
        const first = a.fqdn.split(',')[0];
        // The landing kept in reserve: its name points to Cloudflare Pages now, so it is asked at the VPS's address.
        sites.push({ name: a.name, url: first, resolve: /\/\/(www\.)?melodraft\.com/.test(first) });
    }
    sites.push({ name: 'Coolify', url: env.COOLIFY_URL + '/api/health' });
    const rows = [];
    for (const s of sites) {
        const host = new URL(s.url).host;
        const args = ['-s', '-o', process.platform === 'win32' ? 'NUL' : '/dev/null', '-w', '%{http_code} %{time_total}', '--max-time', '20', ...(s.resolve ? ['--resolve', `${host}:443:${vps}`] : []), s.url];
        const [code, time] = spawnSync('curl', args, { encoding: 'utf8' }).stdout.split(' ');
        rows.push({ name: s.name, code, s: Number(time) });
        console.log(`${code} ${Number(time).toFixed(2)} s  ${s.name}`);
    }
    fs.mkdirSync(out, { recursive: true });
    fs.appendFileSync(path.join(out, 'vizinhos.jsonl'), JSON.stringify({ when: new Date().toISOString(), rows }) + '\n');
}

// L23d: a photo (or any image or PDF) through the service by homr, scored against its MusicXML, e.g. a page of
// sheet-music-photos (https://github.com/liebharc/sheet-music-photos, cloned to .cache/conversao/photos):
//   prova.mjs foto .cache/conversao/photos/scans/<id>/photos/01.jpg .cache/conversao/photos/scans/<id>/page.musicxml
// L23d2: pages 2 and 3 of "Mister Gallagher" have a measure in the wrong transcription; score them against
// .cache/conversao/photos-ref/<id>/page.musicxml, written by tools/leve/conversao/fotos_ref.py.
async function foto([image, reference]) {
    if (!image || !reference) throw new Error('prova.mjs foto <image> <reference.musicxml>');
    const data = fs.readFileSync(image);
    const sent = await send([[data, path.basename(image)]]);
    console.log(`${path.basename(image)}: ${sent.status} in ${sent.upload_s} s (${(data.length / 1048576).toFixed(1)} MB)`, sent.body?.error || '');
    if (sent.status !== 202) { process.exitCode = 1; return; }
    const job = await wait(sent.body.id, b => console.log(`  ${b.state}`));
    const entry = { image, when: new Date().toISOString(), state: job.state, error: job.error, stats: job.stats };
    if (job.state === 'done') {
        const r = await fetch(`${SITE}/jobs/${job.id}/result`, { headers: UA });
        const target = path.join(out, 'fotos', path.basename(path.dirname(path.dirname(image))) + '-' + job.result.name);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, Buffer.from(await r.arrayBuffer()));
        entry.note = py(path.join(root, 'tools/leve/conversao/evalxml.py'), reference, target);
    } else process.exitCode = 1;
    console.log(JSON.stringify(entry));
    fs.appendFileSync(path.join(out, 'fotos.jsonl'), JSON.stringify(entry) + '\n');
}

// L23h2: MT3 on the service.
const MT3_AUDIOS = { piano: 'ref/piano.wav', coral: 'ref/coral.wav', cordas: 'ref/cordas.wav', metais: 'ref/metais.wav', mix: 'mt3/data/mix.wav' };
const MT3_REFS = { piano: 'ref/piano.mid', coral: 'ref/coral.mid', cordas: 'ref/cordas.mid', metais: 'ref/metais.mid', mix: 'mt3/data/mix_ref.mid' };

async function convert(file, engine, label) {
    const data = fs.readFileSync(file);
    const t = Date.now();
    const sent = await send([[data, path.basename(file)]], engine);
    console.log(`${label}: ${sent.status} in ${sent.upload_s} s`, sent.body?.error || '');
    if (sent.status !== 202) return { refused: sent.body };
    let started = null;
    const job = await wait(sent.body.id, b => {
        if (b.state === 'running' && started === null) started = (Date.now() - t) / 1000;
        console.log(`  ${label} ${b.state}${b.ahead !== undefined ? ', ahead ' + b.ahead + ', wait ' + b.wait_s + ' s' : ''}${b.estimate_s ? ', estimate ' + b.estimate_s + ' s' : ''}`);
    });
    const entry = { label, engine, when: new Date().toISOString(), upload_s: sent.upload_s, started_after_s: started,
        total_s: (Date.now() - t) / 1000, seconds: job.seconds, pages: job.pages, estimate_s: job.estimate_s, state: job.state, error: job.error, stats: job.stats };
    if (job.state === 'done') {
        const r = await fetch(`${SITE}/jobs/${job.id}/result`, { headers: UA });
        entry.data = Buffer.from(await r.arrayBuffer());
        entry.result = job.result.name;
    }
    return entry;
}

async function mt3(names) {
    const dir = path.join(out, 'mt3');
    fs.mkdirSync(dir, { recursive: true });
    const rows = [];
    for (const name of names.length ? names : Object.keys(MT3_AUDIOS)) {
        const entry = await convert(path.join(cache, MT3_AUDIOS[name]), 'mt3', `mt3 ${name}`);
        if (entry.data) {
            const target = path.join(dir, `${name}.mid`);
            fs.writeFileSync(target, entry.data);
            delete entry.data;
            entry.note = py(path.join(root, 'tools/leve/conversao/evalnotes.py'), path.join(cache, MT3_REFS[name]), target);
            entry.same_as_here = py(path.join(here, 'compare_midi.py'), target, path.join(cache, 'mt3/l23h2/merged', `${name}.mid`));
        }
        console.log(JSON.stringify(entry));
        rows.push(entry);
        fs.writeFileSync(path.join(dir, 'mt3.json'), JSON.stringify(rows, null, 1));
    }
}

async function voz(args) {
    const dir = path.join(out, 'voz');
    fs.mkdirSync(dir, { recursive: true });
    const measured = args.includes('--basicpitch') ? path.join(cache, 'l23k2/svc/beats') : path.join(root, '.cache/leve/l40b/beats');
    const names = args.filter(a => a !== '--basicpitch');
    console.log('the voice is written down by', JSON.stringify((await get('/health')).body?.voice ?? 'Basic Pitch (the service before L40b)'));
    const rows = [];
    for (const n of names.length ? names : ['1', '10', '20', '30', '40']) {
        const file = /^\d+$/.test(n) ? path.join(cache, 'l23k/vocadito-dl/Audio', `vocadito_${n}.wav`) : n;
        const name = path.basename(file).replace(/\.(\w+)$/, (_, ext) => (ext === 'wav' ? '' : '-' + ext));
        const entry = await convert(file, 'basicpitch', `voz ${name}`);
        if (entry.data) {
            const target = path.join(dir, `${name}.mid`);
            fs.writeFileSync(target, entry.data);
            delete entry.data;
            const same = path.join(measured, `${name}.mid`);
            if (fs.existsSync(same)) entry.same_as_here = py(path.join(here, 'compare_midi.py'), target, same);
        }
        console.log(JSON.stringify(entry));
        rows.push(entry);
        fs.writeFileSync(path.join(dir, 'voz.json'), JSON.stringify(rows, null, 1));
    }
}

async function junto([audio]) {
    const photo = path.join(cache, 'photos/scans/own-taint-so-honey-taint-so-p2/photos/01.jpg');
    const long = path.join(cache, audio ? MT3_AUDIOS[audio] : MT3_AUDIOS.cordas);
    const alone = await convert(photo, undefined, 'photo alone');
    delete alone.data;
    console.log(JSON.stringify(alone));
    const sound = convert(long, 'mt3', 'mt3 beside');
    // (the photo goes once MT3 runs)
    for (let i = 0; i < 120; i++) {
        await sleep(5000);
        const h = await get('/health');
        if (h.body?.audio?.running) break;
    }
    await sleep(10000);
    const beside = await convert(photo, undefined, 'photo beside MT3');
    delete beside.data;
    console.log(JSON.stringify(beside));
    const music = await sound;
    delete music.data;
    console.log(JSON.stringify(music));
    fs.mkdirSync(out, { recursive: true });
    fs.appendFileSync(path.join(out, 'junto.jsonl'), JSON.stringify({ when: new Date().toISOString(), alone, beside, music }) + '\n');
}

const [what, ...rest] = process.argv.slice(2);
const run = { demos: () => demos(rest.length ? rest : ['homr', 'transkun']), limites, diario, vizinhos, foto: () => foto(rest), mt3: () => mt3(rest), voz: () => voz(rest), junto: () => junto(rest) }[what];
if (!run) { console.error('prova.mjs demos|limites|diario|vizinhos|foto|mt3|voz|junto'); process.exit(2); }
await run();
