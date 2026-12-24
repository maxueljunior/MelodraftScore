// Item L23t: the edges of what the conversion service takes, with the real programs: silence, a second of audio, headers
// that are wrong, a page with no music, a photo turned by its EXIF, a PDF that is locked, cut or very large... each sent to
// the service in a container with the limits of the one on the VPS (as fila-measure.mjs, never the service people use),
// with what should come back; and that nothing of what was sent, nor a process, is left when each ends.
//
//   docker build -t melodraft-l23t tools/leve/conversao/servico
//   node tools/leve/conversao/bordas-measure.mjs [words in the names...]    only the cases with one of these words
//   --image=NAME   another image (default melodraft-l23t)
//
// Needs .cache/conversao/ref/ (L23a). Writes .cache/conversao/l23t/bordas.jsonl and each result in .cache/conversao/l23t/out/.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const out = path.join(root, '.cache/conversao/l23t');
const files = path.join(out, 'files');
const image = process.argv.find(a => a.startsWith('--image='))?.slice(8) ?? 'melodraft-l23t';
const words = process.argv.slice(2).filter(a => !a.startsWith('--'));
const NAME = 'melodraft-l23t-bordas';
const PORT = 8124;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sh = text => docker('exec', NAME, 'sh', '-c', text);
fs.mkdirSync(path.join(out, 'out'), { recursive: true });
fs.writeFileSync(path.join(out, 'two-cpus'), '0-1\n');

// [file, engine, what should come back]: "done", or the error (of the sending or of the conversion); two when either is right
const NONE = 'dont_recognize_notes';
const CASES = [
    ...['transkun', 'mt3', 'basicpitch'].flatMap(e => [
        ['silence.wav', e, NONE], ['one-second.wav', e, 'done', NONE], ['blink.wav', e, 'done', NONE], ['noise.wav', e, 'done', NONE],
        ['short.wav', e, 'done'], ['mono-8k.wav', e, 'done'], ['stereo-96k.flac', e, 'done'], ['six-channels.flac', e, 'done'],
        ['vbr-no-length.mp3', e, 'done'], ['vbr.mp3', e, 'done'], ['no-size.wav', e, 'done']]),
    ['no-sound.wav', 'mt3', 'invalid_file'], ['long-says-short.flac', 'mt3', 'too_long'], ['long-says-short.mp3', 'mt3', 'too_long'],
    ['text.mp3', 'mt3', 'unsupported_format'],
    ...['page.png', 'page-gray-alpha.png', 'page-palette.png', 'page-cmyk.jpg', 'page-16-bits.png', 'page-exif-turned.jpg', 'page-60-megapixels.jpg'].map(f => [f, 'homr', 'done']),
    ['page-upside-down.png', 'homr', 'done', NONE],
    ...['white.png', 'one-pixel.png', 'no-music.jpg', 'only-words.png', 'ribbon-tall.png', 'ribbon-wide.png'].map(f => [f, 'homr', NONE]),
    ['screens-in-a-strip.png', 'homr', 'done', NONE], ['cut.png', 'homr', 'invalid_file'],
    ['blank.pdf', 'homr', NONE], ['no-pages.pdf', 'homr', 'invalid_file'], ['many-pages.pdf', 'homr', 'too_many_pages'], ['huge-page.pdf', 'homr', NONE],
    ['tiny-page.pdf', 'homr', NONE], ['ribbon.pdf', 'homr', NONE], ['locked.pdf', 'homr', 'invalid_file'], ['cut.pdf', 'homr', 'invalid_file'],
    ['scan-72-dpi.pdf', 'homr', 'done'], ['blank.pdf', 'audiveris', NONE, 'conversion_failed'], ['huge-page.pdf', 'audiveris', NONE, 'conversion_failed'], // (the app never asks for it)
];

const machine = ['possible', 'present', 'online'].flatMap(f => ['-v', `${path.join(out, 'two-cpus')}:/sys/devices/system/cpu/${f}:ro`]);
if (!fs.existsSync(path.join(files, 'page.png'))) {
    docker('run', '--rm', '-u', 'root', '-v', `${path.join(root, '.cache/conversao/ref')}:/ref:ro`, '-v', `${out}:/out`, '-v', `${here}:/tools:ro`,
        '--entrypoint', '/opt/homr/bin/python', image, '-I', '/tools/bordas_make.py', '/ref', '/out/files');
}
spawnSync('docker', ['rm', '-f', NAME]);
docker('run', '-d', '--name', NAME, '--cpus', '1.5', '--cpuset-cpus', '0,1', '--memory', '3g', '--memory-swap', '3g', '-p', `127.0.0.1:${PORT}:8000`,
    '-e', 'DAILY_JOBS=1000', '-e', 'DAILY_UNITS=10000', ...machine, image);
for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { await sleep(500); }
}
const call = (p, init = {}) => fetch(`http://127.0.0.1:${PORT}${p}`, { ...init, headers: { 'x-forwarded-for': '173.245.48.1', 'cf-connecting-ip': '203.0.113.1' } });

// what is in the folders where a program may leave something, and the processes that ended and nobody cleared away
const there = () => sh('ls -A /work /tmp; ps -eo stat,comm | grep "^Z"; true').split('\n').map(l => l.trim()).filter(Boolean);
const before = there();
// a WAV of silence, 8 kHz in 8 bits
function silence(seconds) {
    const h = Buffer.alloc(44 + seconds * 8000, 128);
    h.write('RIFF', 0); h.writeUInt32LE(h.length - 8, 4); h.write('WAVEfmt ', 8);
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(8000, 24); h.writeUInt32LE(8000, 28); h.writeUInt16LE(1, 32); h.writeUInt16LE(8, 34);
    h.write('data', 36); h.writeUInt32LE(h.length - 44, 40);
    return h;
}
let bad = 0;
try {
    for (const [file, engine, ...want] of CASES) {
        if (words.length && !words.some(w => `${engine} ${file}`.includes(w))) continue;
        const form = new FormData();
        form.append('file', new Blob([fs.readFileSync(path.join(files, file))]), file);
        form.append('engine', engine);
        const began = Date.now();
        const sent = await (await call('/jobs', { method: 'POST', body: form })).json();
        const sent_s = (Date.now() - began) / 1000;
        let job = sent;
        while (['queued', 'running'].includes(job.state)) { await sleep(500); job = await (await call(`/jobs/${sent.id}`)).json(); }
        const got = job.state === 'done' ? 'done' : job.error?.code ?? job.error;
        let bytes;
        if (got === 'done') {
            const result = Buffer.from(await (await call(`/jobs/${sent.id}/result`)).arrayBuffer());
            bytes = result.length;
            fs.writeFileSync(path.join(out, 'out', `${engine}-${file}${path.extname(job.result.name)}`), result);
        }
        await sleep(700);
        const left = [...new Set(there().filter(n => !before.includes(n)))].join(' ');
        const ok = want.includes(got) && !left;
        if (!ok) bad++;
        const row = { file, engine, got, want, ok, left, bytes, audio_s: job.seconds, sent_s, took_s: Math.round((Date.now() - began) / 100) / 10, peak_mb: job.stats?.peak_mb };
        console.log(`${ok ? 'ok  ' : 'FAIL'} ${engine} ${file}: ${got}${left ? `; left: ${left}` : ''} (${row.took_s} s${row.peak_mb ? `, ${row.peak_mb} MB` : ''}${job.seconds ? `, ${job.seconds} s of audio` : ''})`);
        fs.appendFileSync(path.join(out, 'bordas.jsonl'), JSON.stringify({ when: new Date().toISOString(), image, ...row }) + '\n');
    }
    // a conversion cancelled while its program runs: neither the program, nor a file of the person's, nor a zombie stays
    for (const [file, engine, after] of [['silence.wav', 'transkun', 6], ['long-10-min.wav', 'mt3', 12], ['long-10-min.wav', 'basicpitch', 4], ['page.png', 'homr', 8], ['coral.pdf', 'audiveris', 6]]) {
        if (words.length && !words.some(w => `cancel ${engine}`.includes(w))) continue;
        const form = new FormData();
        const body = file.startsWith('long') ? silence(590) : fs.readFileSync(path.join(file === 'coral.pdf' ? path.join(root, '.cache/conversao/ref') : files, file));
        form.append('file', new Blob([body]), file);
        form.append('engine', engine);
        const { id, error } = await (await call('/jobs', { method: 'POST', body: form })).json();
        if (!id) throw new Error(`${engine}: ${error}`);
        while ((await (await call(`/jobs/${id}`)).json()).state !== 'running') await sleep(200);
        await sleep(after * 1000);
        const state = (await (await call(`/jobs/${id}`)).json()).state;
        await call(`/jobs/${id}`, { method: 'DELETE' });
        await sleep(2000);
        const left = [...new Set(there().filter(n => !before.includes(n)))].join(' ');
        const running = sh('ps -eo args | grep -e run-engine -e _run.py -e bin/homr -e java | grep -v grep; true');
        const ok = state === 'running' && !left && !running;
        if (!ok) bad++;
        console.log(`${ok ? 'ok  ' : 'FAIL'} cancel ${engine} (${state})${left ? `; left: ${left}` : ''}${running ? `; still running: ${running}` : ''}`);
    }
    console.log(`memory: ${sh('cat /sys/fs/cgroup/memory.peak')} bytes at most; ${sh('grep oom_kill /sys/fs/cgroup/memory.events | head -1')}; ${bad} not as they should be`);
} finally {
    fs.writeFileSync(path.join(out, 'bordas-service.log'), spawnSync('docker', ['logs', NAME], { encoding: 'utf8' }).stdout ?? '');
    spawnSync('docker', ['rm', '-f', NAME]);
}
process.exitCode = bad ? 1 : 0;
