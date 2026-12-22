// Item L23q: the line of the conversion service with homr, Transkun and MT3 asked for together, in a container with the
// limits of the one on the VPS (1.5 processors, 3 GB, no swap), on this computer: never on the service people use. It is
// told that the machine has two processors, as there (TWO): onnxruntime counts the machine's, not the container's, and
// with 16 threads on 1.5 processors homr took 204 s for 2 pages here, against about 41 with two.
//
//   docker build -t melodraft-l23q tools/leve/conversao/servico
//   node tools/leve/conversao/fila-measure.mjs sozinhos           each program alone: seconds and memory
//   node tools/leve/conversao/fila-measure.mjs juntos [order]...  the three sent together, by three people, in each order
//                                                                 (hta: homr, Transkun, MT3 = a); what each was told of
//                                                                 its wait against when it did start
//   node tools/leve/conversao/fila-measure.mjs livre              cancelled while running, and failing: who is next starts
//   node tools/leve/conversao/fila-measure.mjs pior               10 pages beside 10 minutes of MT3, 10 minutes of
//                                                                 Transkun, and uploads of 75 MB meanwhile: the peak
//   --image=NAME  another image (default melodraft-l23q)
//   --env K=V    a setting of config.mjs (more than one may be given); --imagem: the code of the image, not of this folder
//
// Needs .cache/conversao/ref/ (L23a). Writes .cache/conversao/l23q/. The container is taken away at the end.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const ref = path.join(root, '.cache/conversao/ref');
const out = path.join(root, '.cache/conversao/l23q');
const NAME = 'melodraft-l23q-fila';
const PORT = 8123;
const args = process.argv.slice(2);
const IMAGE = args.find(a => a.startsWith('--image='))?.slice(8) ?? 'melodraft-l23q';
const envs = args.filter((a, i) => args[i - 1] === '--env');
const words = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--env');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
fs.mkdirSync(out, { recursive: true });

const TWO = path.join(out, 'two-cpus');
fs.writeFileSync(TWO, '0-1\n');
const machine = ['possible', 'present', 'online'].flatMap(f => ['-v', `${TWO}:/sys/devices/system/cpu/${f}:ro`]);

let sampler = null;
let samples = [];
async function up() {
    spawnSync('docker', ['rm', '-f', NAME]);
    const code = args.includes('--imagem') ? [] : ['server.mjs', 'queue.mjs', 'config.mjs', 'run-engine.sh', 'files.mjs', 'feedback.mjs']
        .flatMap(f => ['-v', `${path.join(here, 'servico', f)}:/app/${f}:ro`]);
    docker('run', '-d', '--name', NAME, '--cpus', '1.5', '--cpuset-cpus', '0,1', '--memory', '3g', '--memory-swap', '3g', '-p', `127.0.0.1:${PORT}:8000`,
        '-v', `${out}:/prova:ro`, ...['DAILY_JOBS=1000', 'DAILY_UNITS=10000', ...envs].flatMap(e => ['-e', e]), ...machine, ...code, IMAGE);
    for (let i = 0; i < 60; i++) {
        try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* starting */ }
        await sleep(500);
    }
    samples = [];
    // The memory that cannot be given back (anon) and all of it, each second
    sampler = spawn('docker', ['exec', NAME, 'sh', '-c',
        'while :; do echo "$(cat /sys/fs/cgroup/memory.current) $(grep "^anon " /sys/fs/cgroup/memory.stat | cut -d" " -f2)"; sleep 1; done']);
    sampler.stdout.on('data', d => { for (const l of String(d).trim().split('\n')) { const [all, anon] = l.split(' ').map(Number); if (anon) samples.push({ at: Date.now(), all, anon }); } });
}
const MB = n => Math.round(n / 1048576);
function down() {
    const events = docker('exec', NAME, 'cat', '/sys/fs/cgroup/memory.events');
    const seen = { anon_peak_mb: MB(Math.max(0, ...samples.map(s => s.anon))), peak_mb: MB(Number(docker('exec', NAME, 'cat', '/sys/fs/cgroup/memory.peak'))),
        oom_kill: Number(/oom_kill (\d+)/.exec(events)[1]), left_in_work: docker('exec', NAME, 'ls', '/work').split('\n').filter(Boolean).length };
    sampler?.kill();
    fs.writeFileSync(path.join(out, 'service.log'), spawnSync('docker', ['logs', NAME], { encoding: 'utf8' }).stdout);
    docker('rm', '-f', NAME);
    return seen;
}

const call = (p, person, init = {}) => fetch(`http://127.0.0.1:${PORT}${p}`, { ...init, headers: { 'x-forwarded-for': '173.245.48.1', 'cf-connecting-ip': `203.0.113.${person}` } });
async function send(file, person, engine) {
    const form = new FormData();
    form.append('file', new Blob([Buffer.isBuffer(file) ? file : fs.readFileSync(file)]), Buffer.isBuffer(file) ? 'a.pdf' : path.basename(file));
    if (engine) form.append('engine', engine);
    const r = await call('/jobs', person, { method: 'POST', body: form });
    const body = await r.json();
    if (r.status !== 202) throw new Error(`${r.status} ${JSON.stringify(body)}`);
    return { id: body.id, person, engine: body.engine, sent: Date.now(), first: body, told: [] };
}
/** Asks about the job each second, as the app does, until it ends. */
async function follow(job) {
    let state = '';
    for (;;) {
        const b = await (await call(`/jobs/${job.id}`, job.person)).json();
        const at = Date.now();
        if (b.state === 'queued') job.told.push({ at, ahead: b.ahead, wait_s: b.wait_s });
        if (b.state !== 'queued' && !job.started) job.started = at;
        if (b.state !== state) { console.log(`  ${((at - job.sent) / 1000).toFixed(0)} s: ${job.engine} ${b.state}${b.ahead !== undefined ? `, ahead ${b.ahead}, wait ${b.wait_s} s` : ''}`); state = b.state; }
        if (['done', 'failed', 'cancelled'].includes(b.state)) {
            const wait = (job.started - job.sent) / 1000;
            const errors = job.told.map(t => t.wait_s - (job.started - t.at) / 1000);
            return { engine: job.engine, state: b.state, error: b.error?.code, waited_s: Math.round(wait), told_first: job.told[0] && { ahead: job.told[0].ahead, wait_s: job.told[0].wait_s },
                told_error_s: errors.length ? { first: Math.round(errors[0]), min: Math.round(Math.min(...errors)), max: Math.round(Math.max(...errors)) } : undefined,
                took_s: Math.round((at - job.started) / 1000), estimate_s: b.estimate_s, stats: b.stats };
        }
        await sleep(1000);
    }
}

const FILES = { h: [path.join(ref, 'piano.pdf')], t: [path.join(ref, 'piano.wav')], a: [path.join(ref, 'cordas.wav'), 'mt3'], b: [path.join(ref, 'coral.wav'), 'basicpitch'] };
const report = (what, value) => { console.log(JSON.stringify(value)); fs.appendFileSync(path.join(out, 'fila.jsonl'), JSON.stringify({ when: new Date().toISOString(), what, envs, image: args.includes('--imagem'), ...value }) + '\n'); };

async function sozinhos() {
    for (const k of ['h', 't', 'a', 'b']) {
        await up();
        const r = await follow(await send(FILES[k][0], 1, FILES[k][1]));
        report('sozinho', { ...r, container: down() });
    }
}

async function juntos(orders) {
    for (const order of orders.length ? orders : ['hta', 'aht', 'tah', 'hat']) {
        console.log(order);
        await up();
        const t = Date.now();
        const jobs = [];
        for (const [i, k] of [...order].entries()) jobs.push(await send(FILES[k][0], i + 1, FILES[k][1]));
        const rows = await Promise.all(jobs.map(follow));
        report('juntos', { order, total_s: Math.round((Date.now() - t) / 1000), rows, container: down() });
    }
}

const blank = (padding = 0) => Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\ntrailer\n<< /Size 4 /Root 1 0 R >>\n%%EOF\n'), Buffer.alloc(padding, 0x20)]);

async function livre() {
    await up();
    // Transkun runs, MT3 and a page wait for it; it is cancelled: both start
    const piano = await send(FILES.t[0], 1);
    const [strings, page] = [await send(FILES.a[0], 2, 'mt3'), await send(FILES.h[0], 3)];
    await sleep(15000);
    const before = samples.at(-1);
    const t = Date.now();
    const said = await (await call(`/jobs/${piano.id}`, 1, { method: 'DELETE' })).json();
    const started = {};
    let again = null;
    while (Object.keys(started).length < 2) {
        for (const j of [strings, page]) if (!started[j.engine] && (await (await call(`/jobs/${j.id}`, j.person)).json()).state === 'running') started[j.engine] = Date.now() - t;
        again ??= await send(FILES.b[0], 1, 'basicpitch'); // (who cancelled may send another one right away)
        await sleep(20);
    }
    const peak = MB(Math.max(...samples.slice(-3).map(s => s.anon)));
    // The page is cancelled too, and one with no music (it fails) and another page follow
    await call(`/jobs/${page.id}`, 3, { method: 'DELETE' });
    const nothing = await follow(await send(blank(), 4));
    const last = await follow(await send(FILES.h[0], 5));
    await call(`/jobs/${strings.id}`, 2, { method: 'DELETE' });
    const voice = await follow(again);
    await sleep(1500);
    report('livre', { cancelled: said.state, mb_before: MB(before.anon), started_after_ms: started, mb_after: peak, nothing, last, voice, container: down() });
}

// 75 MB sent again and again (item L23t): one buffer for all, by http. With fetch, Node kept each one: 11 GB at the end,
// this computer's page file grown over what was left of its disk, and the times of the containers 25% longer.
const HEAVY = Buffer.concat([Buffer.from('--b\r\ncontent-disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n'), blank(74 * 1048576), Buffer.from('\r\n--b--\r\n')]);
const heavy = person => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/jobs', method: 'POST', headers: { 'x-forwarded-for': '173.245.48.1',
        'cf-connecting-ip': `203.0.113.${person}`, 'content-type': 'multipart/form-data; boundary=b', 'content-length': HEAVY.length } }, res => {
        let text = '';
        res.on('data', d => { text += d; });
        res.on('end', () => { const b = JSON.parse(text); if (res.statusCode === 202) resolve(b); else reject(new Error(`${res.statusCode} ${b.error}`)); });
    });
    req.on('error', reject);
    req.end(HEAVY);
});

async function pior() {
    // 10 pages (the piano's 4 pages and others', joined) and 10 minutes of music, made with the image's own tools
    if (!fs.existsSync(path.join(out, 'dez-cordas.mp3'))) {
        docker('run', '--rm', '-v', `${ref}:/ref:ro`, '-v', `${out}:/out`, '-u', 'root', '--entrypoint', 'sh', IMAGE, '-c',
            'for n in piano cordas; do ffmpeg -loglevel error -y -stream_loop 20 -i /ref/$n.wav -t 599 -b:a 192k /out/dez-$n.mp3; done; ' +
            '/opt/homr/bin/python -I -c "import pypdfium2 as p; o=p.PdfDocument.new(); [o.import_pages(p.PdfDocument(f\'/ref/{n}.pdf\')) for n in (\'cordas\',\'piano\',\'metais\',\'coral\',\'cordas\',\'piano\')]; [o.__delitem__(10) for _ in range(len(o)-10)]; o.save(\'/out/dez.pdf\')"');
    }
    await up();
    const jobs = [await send(path.join(out, 'dez-cordas.mp3'), 1, 'mt3'), await send(path.join(out, 'dez.pdf'), 2), await send(path.join(out, 'dez-piano.mp3'), 3)];
    // (each 20 s two people send 75 MB at once, and give up)
    let busy = true;
    const uploads = (async () => {
        let n = 0;
        while (busy) {
            await Promise.all([10, 11].map(async p => { try { const j = await heavy(p); await call(`/jobs/${j.id}`, p, { method: 'DELETE' }); n++; } catch (e) { console.log('  upload', e.message); } }));
            await sleep(20000);
        }
        return n;
    })();
    const rows = await Promise.all(jobs.map(follow));
    busy = false;
    report('pior', { rows, uploads: await uploads, container: down() });
}

const run = { sozinhos, juntos: () => juntos(words.slice(1)), livre, pior }[words[0]];
if (!run) { console.error('fila-measure.mjs sozinhos|juntos|livre|pior'); process.exit(2); }
try { await run(); } catch (e) {
    // (why the service went away, if it did, before its container goes too)
    console.error(e, spawnSync('docker', ['inspect', NAME, '--format', '{{json .State}}'], { encoding: 'utf8' }).stdout, spawnSync('docker', ['logs', '--tail', '40', NAME], { encoding: 'utf8' }));
    process.exitCode = 1;
} finally { sampler?.kill(); spawnSync('docker', ['rm', '-f', NAME]); }
