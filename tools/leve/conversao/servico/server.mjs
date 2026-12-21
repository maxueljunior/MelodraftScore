// Item L23b: the conversion service of Melodraft (docs/LEVE-REGISTRO.md, L23b). It takes a PDF, images or an audio file,
// converts them one at a time on the VPS (homr or Audiveris to MusicXML, Transkun to MIDI) and gives the result back,
// for the app's File > Convert file... (L23c). It runs in the image of ./Dockerfile, behind Cloudflare and Coolify.
// Item L23h2: MT3 converts audio that is not piano, and a long audio file no longer holds up a photo: the score lane
// and the audio lane run side by side when their memory fits (queue.mjs).
//
//   GET    /                 what this is, its limits, the programs behind it, their licences and code
//   GET    /limits           the limits, and what is left today for the one asking
//   POST   /jobs             multipart/form-data: "file" (one PDF, up to 15 images, or one audio file), "engine" optional
//                            (homr or audiveris for a PDF); 202 with the job, its place in line and the expected wait
//   GET    /jobs/<id>        the job: queued (ahead, wait_s), running (elapsed_s), done, failed (error) or cancelled
//   GET    /jobs/<id>/result the MusicXML (.musicxml, .mxl) or MIDI (.mid); deleted as soon as it is downloaded
//   DELETE /jobs/<id>        cancels it (stops it if running) and deletes its files
//   GET    /health           for Coolify's health check, and each lane's line (the app chooses where to convert by it)
//   POST   /feedback         what went wrong with a converted score, in words (L23g, feedback.mjs)
//   GET    /feedback         the feedback kept, with the token of the service (respostas.mjs)
//
// Errors answer { error: <code>, message, ... } (files.mjs). Nothing is logged about who asked or what was sent: only
// the engine, the result, the time and the memory of each conversion.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addressKeyer, clientAddress } from './address.mjs';
import { ENGINES, SOURCE_URL, settings as readSettings } from './config.mjs';
import { Feedback, MAX_TEXT, feedbackRecord } from './feedback.mjs';
import { ServiceError, checkFiles, chooseEngine, contentDisposition, parseMultipart, resultName } from './files.mjs';
import { Jobs } from './queue.mjs';

const TYPES = { musicxml: 'application/vnd.recordare.musicxml+xml', mxl: 'application/vnd.recordare.musicxml', mid: 'audio/midi' };
const EXT = { pdf: 'pdf', png: 'png', jpeg: 'jpg', wav: 'wav', flac: 'flac', mp3: 'mp3' };

function readBody(req, max) {
    const declared = req.headers['content-length'] === undefined ? NaN : Number(req.headers['content-length']);
    if (declared > max) return Promise.reject(new ServiceError(413, 'body_too_large', 'The files are too large to send.', { max_bytes: max }));
    return new Promise((resolve, reject) => {
        const fixed = Number.isFinite(declared) ? Buffer.allocUnsafe(declared) : null;
        const chunks = [];
        let size = 0;
        let done = false;
        const stop = err => { if (!done) { done = true; reject(err); } };
        req.on('data', c => {
            if (done) return;
            if (size + c.length > (fixed ? declared : max)) return stop(new ServiceError(413, 'body_too_large', 'The files are too large to send.', { max_bytes: max }));
            if (fixed) c.copy(fixed, size); else chunks.push(c);
            size += c.length;
        });
        req.on('end', () => {
            if (done) return;
            done = true;
            if (fixed && size !== declared) reject(new ServiceError(400, 'bad_request', 'The upload was cut.'));
            else resolve(fixed || Buffer.concat(chunks, size));
        });
        req.on('error', stop);
        req.on('close', () => stop(new ServiceError(400, 'bad_request', 'The upload was cut.')));
    });
}

function run(cmd, args, timeoutS) {
    return new Promise(resolve => {
        const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        let err = '';
        p.stdout.on('data', d => { out += d; });
        p.stderr.on('data', d => { err = (err + d).slice(-2000); });
        const t = setTimeout(() => p.kill('SIGKILL'), timeoutS * 1000);
        p.on('error', e => { clearTimeout(t); resolve({ code: -1, out, err: String(e) }); });
        p.on('close', code => { clearTimeout(t); resolve({ code, out, err }); });
    });
}

// What the container and the VPS use while conversions run (item L23h2), from cgroup v2 (or v1) and /proc/meminfo, which
// in a container is the VPS's: the container's memory (MB), its processor time (seconds) and the VPS's available memory.
function readUsage() {
    const num = (file, re) => {
        try {
            const text = fs.readFileSync(file, 'utf8');
            const m = re ? re.exec(text) : [null, text];
            return m ? Number(m[1].trim()) : NaN;
        } catch { return NaN; }
    };
    let memory = num('/sys/fs/cgroup/memory.current');
    if (!Number.isFinite(memory)) memory = num('/sys/fs/cgroup/memory/memory.usage_in_bytes');
    let cpu = num('/sys/fs/cgroup/cpu.stat', /usage_usec\s+(\d+)/) / 1e6;
    if (!Number.isFinite(cpu)) cpu = num('/sys/fs/cgroup/cpuacct/cpuacct.usage') / 1e9;
    const available = num('/proc/meminfo', /MemAvailable:\s+(\d+)/) * 1024;
    return { memory, cpu, available };
}

function kill(p) {
    if (!p || p.exitCode !== null) return;
    try {
        if (process.platform === 'win32') p.kill('SIGKILL');
        else process.kill(-p.pid, 'SIGKILL'); // the whole group: homr, Audiveris' Java, Python
    } catch { /* already gone */ }
}

// "%M %e %U %S" of GNU time (run-engine.sh): peak memory (KB), wall, user and system seconds.
async function readStats(dir) {
    try {
        const line = (await fsp.readFile(path.join(dir, 'stats.txt'), 'utf8')).trim().split('\n').pop();
        const [kb, wall, user, sys] = line.split(/\s+/).map(Number);
        if (![kb, wall, user, sys].every(Number.isFinite)) return undefined;
        return { peak_mb: Math.round(kb / 1024), wall_s: wall, cpu_s: Math.round((user + sys) * 10) / 10 };
    } catch { return undefined; }
}

export function createService(s = readSettings(), { log = (...a) => console.log(new Date().toISOString(), ...a) } = {}) {
    const jobs = new Jobs(s);
    // a waiting job nobody asked about for abandonS is dropped by the line: its files go with it (L23s)
    jobs.onAbandoned = job => { fsp.rm(job.dir, { recursive: true, force: true }).catch(() => {}); };
    const feedback = new Feedback(s);
    const keyOf = addressKeyer();
    const uploading = new Set(); // address keys with a request being read
    const children = new Map(); // job -> its process
    // While something runs, every second: the container's memory and the VPS's available memory, kept for each job
    // running (its stats: container_peak_mb, vps_available_min_mb, container_cpu_pct), and logged with it.
    const sampler = setInterval(() => {
        if (!children.size) return;
        const u = readUsage();
        for (const job of children.keys()) {
            const w = job.watch;
            if (Number.isFinite(u.memory)) w.peak = Math.max(w.peak, u.memory);
            if (Number.isFinite(u.available)) w.available = Math.min(w.available, u.available);
        }
    }, 1000);
    sampler.unref();

    fs.mkdirSync(s.workDir, { recursive: true });
    for (const e of fs.readdirSync(s.workDir)) fs.rmSync(path.join(s.workDir, e), { recursive: true, force: true });

    const headers = (req, extra = {}) => {
        const h = {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
            Vary: 'Origin',
            ...extra,
        };
        const origin = req.headers.origin;
        if (origin && s.origins.includes(origin)) {
            h['Access-Control-Allow-Origin'] = origin;
            h['Access-Control-Expose-Headers'] = 'Content-Disposition';
        }
        return h;
    };
    const json = (req, res, status, body, extra) => {
        const text = JSON.stringify(body);
        res.writeHead(status, headers(req, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), ...extra }));
        res.end(text);
    };

    function limitsBody() {
        const l = s.limits;
        return {
            pdf: { max_files: l.pdfMaxFiles, max_bytes: l.pdfMaxBytes, max_pages: { homr: l.homrMaxPages, audiveris: l.audiverisMaxPages } },
            images: { types: ['png', 'jpg'], max_files: Math.min(l.imagesMaxFiles, l.homrMaxPages), max_bytes: l.imagesMaxBytes, max_pixels: l.imageMaxPixels },
            audio: { types: ['mp3', 'wav', 'flac'], max_files: l.audioMaxFiles, max_bytes: l.audioMaxBytes, max_seconds: l.transkunMaxSeconds },
            per_address: { at_once: l.activePerAddress, jobs_per_day: l.dailyJobs, units_per_day: l.dailyUnits },
            queue_max: l.queueMax,
            feedback: { max_chars: MAX_TEXT, per_day: s.feedback.perAddress },
            seconds: { start: s.speed.startS, homr_page: s.speed.homrPageS, audiveris_page: s.speed.audiverisPageS,
                transkun_per_audio_second: s.speed.transkunFactor, mt3_per_audio_second: s.speed.mt3Factor,
                basicpitch_per_audio_second: s.speed.basicpitchFactor },
        };
    }

    async function probe(category, files) {
        const r = await run(s.probe[0], [...s.probe.slice(1), category, ...files], s.probeTimeoutS);
        let out;
        try { out = JSON.parse(r.out); } catch { out = null; }
        if (r.code !== 0 || !out || out.error) {
            if (out?.error === 'unsupported_format') throw new ServiceError(415, 'unsupported_format', 'Only PDF, PNG, JPG, MP3, WAV and FLAC files can be converted.');
            throw new ServiceError(422, 'invalid_file', 'The file could not be read.');
        }
        return out;
    }

    async function create(req, res, who) {
        const key = keyOf(who.address);
        jobs.admit(key);
        if (uploading.has(key)) throw new ServiceError(429, 'one_at_a_time', 'Wait for your conversion to finish before sending another.');
        if (uploading.size >= s.limits.uploadsAtOnce) throw new ServiceError(503, 'busy', 'The service is receiving other files. Try again in a minute.');
        const disk = fs.statfsSync(s.workDir);
        if (disk.bavail * disk.bsize < s.limits.minFreeDiskBytes) throw new ServiceError(503, 'low_disk', 'The service is full. Try again later.');
        uploading.add(key);
        let dir = null;
        try {
            let body = await readBody(req, s.limits.bodyMaxBytes);
            const parts = parseMultipart(body, req.headers['content-type']);
            const asked = parts.find(p => p.name === 'engine' && p.filename === undefined)?.data.toString('utf8').trim() || undefined;
            const { category, files } = checkFiles(parts, s.limits);
            const engine = chooseEngine(category, asked);
            jobs.admit(key); // again: the line may have grown during the upload
            const id = randomBytes(16).toString('base64url');
            dir = path.join(s.workDir, id);
            await fsp.mkdir(path.join(dir, 'in'), { recursive: true });
            const names = files.map((f, i) => (category === 'image' ? `p${String(i + 1).padStart(2, '0')}` : 'input') + '.' + EXT[f.type]);
            for (let i = 0; i < files.length; i++) await fsp.writeFile(path.join(dir, 'in', names[i]), files[i].data);
            const first = files[0].filename;
            body = null;
            parts.length = 0;
            files.length = 0;

            const p = await probe(category, names.map(n => path.join(dir, 'in', n)));
            const job = { id, key, engine, category, dir, inputs: names, pages: 0, seconds: 0 };
            const l = s.limits;
            if (category === 'audio') {
                job.seconds = Number(p.seconds);
                if (!(job.seconds > 0)) throw new ServiceError(422, 'invalid_file', 'The file could not be read.');
                if (job.seconds > l.transkunMaxSeconds) {
                    throw new ServiceError(422, 'too_long', `The music is longer than ${Math.round(l.transkunMaxSeconds / 60)} minutes.`, { max_seconds: l.transkunMaxSeconds, seconds: Math.round(job.seconds) });
                }
            } else {
                job.pages = category === 'pdf' ? Number(p.pages) : p.images.length;
                if (category === 'image' && p.images.some(im => im.width * im.height > l.imageMaxPixels)) {
                    throw new ServiceError(422, 'image_too_large', 'An image has too many pixels.', { max_pixels: l.imageMaxPixels });
                }
                const max = engine === 'audiveris' ? l.audiverisMaxPages : l.homrMaxPages;
                if (!(job.pages > 0)) throw new ServiceError(422, 'invalid_file', 'The file could not be read.');
                if (job.pages > max) throw new ServiceError(422, 'too_many_pages', `Send up to ${max} pages.`, { max_pages: max, pages: job.pages });
            }
            jobs.checkUnits(key, Jobs.units(job));
            jobs.admit(key);
            job.resultName = resultName(first, ENGINES[engine].gives);
            jobs.add(job);
            dir = null; // the job owns it now
            log(`job ${id.slice(0, 6)} queued: ${engine}, ${job.pages ? job.pages + ' pages' : Math.round(job.seconds) + ' s of audio'}, ${jobs.line.length} waiting`);
            pump();
            json(req, res, 202, jobs.status(job));
        } finally {
            uploading.delete(key);
            if (dir) await fsp.rm(dir, { recursive: true, force: true });
        }
    }

    function pump() {
        for (const job of jobs.takeNext()) startJob(job);
    }

    function startJob(job) {
        const timeoutS = Math.max(s.timeoutMinS, jobs.estimate(job) * s.timeoutFactor);
        const inputs = job.inputs.map(n => path.join(job.dir, 'in', n));
        const p = spawn(s.runner[0], [...s.runner.slice(1), job.engine, job.dir, ...inputs], {
            detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'pipe'],
            // (L23m: the title only when queue.mjs found the memory for it)
            env: job.engine === 'homr' ? { ...process.env, HOMR_TITLE: job.title ? '1' : '0' } : process.env,
        });
        children.set(job, p);
        const began = readUsage();
        job.watch = { peak: began.memory, available: began.available, cpu: began.cpu, at: Date.now() };
        let err = '';
        p.stderr.on('data', d => { err = (err + d).slice(-3000); });
        const timer = setTimeout(() => { job.timedOut = true; kill(p); }, timeoutS * 1000);
        let ended = false;
        const end = async code => {
            if (ended) return;
            ended = true;
            clearTimeout(timer);
            children.delete(job);
            // (whatever goes wrong here, a full disk for one, the lane is freed and the line goes on: L23q)
            try {
                await conclude(code);
            } catch (e) {
                log(`job ${job.id.slice(0, 6)} end: ${e}`);
                jobs.finish(job, job.state === 'cancelled' ? 'cancelled' : 'failed',
                    job.state === 'cancelled' ? {} : { error: { code: 'conversion_failed', message: 'Something went wrong in the conversion.' } });
                await fsp.rm(job.dir, { recursive: true, force: true }).catch(() => {});
            }
            pump();
        };
        const conclude = async code => {
            await fsp.rm(path.join(job.dir, 'in'), { recursive: true, force: true });
            job.stats = await readStats(job.dir);
            const w = job.watch;
            const u = readUsage();
            if (job.stats && w && Number.isFinite(w.peak)) {
                job.stats.container_peak_mb = Math.round(w.peak / 1048576);
                job.stats.vps_available_min_mb = Math.round(w.available / 1048576);
                const wall = (Date.now() - w.at) / 1000;
                if (Number.isFinite(u.cpu) && wall > 0) job.stats.container_cpu_pct = Math.round(((u.cpu - w.cpu) / wall) * 100);
            }
            let result = null;
            let bytes = 0;
            if (code === 0 && job.state !== 'cancelled') {
                const out = await fsp.readdir(path.join(job.dir, 'out')).catch(() => []);
                const pick = out.find(n => /\.(musicxml|mxl|mid)$/.test(n));
                if (pick) {
                    result = path.join(job.dir, 'out', pick);
                    bytes = (await fsp.stat(result)).size;
                }
            }
            if (job.state === 'cancelled') { // (also when it was cancelled while its result was read)
                jobs.finish(job, 'cancelled');
                await fsp.rm(job.dir, { recursive: true, force: true });
            } else {
                if (result) {
                    job.resultPath = result;
                    job.resultBytes = bytes;
                    job.resultType = path.extname(result).slice(1);
                    job.resultName = job.resultName.replace(/\.[^.]+$/, '.' + job.resultType);
                    jobs.finish(job, 'done');
                } else {
                    const error = job.timedOut
                        ? { code: 'timeout', message: 'The conversion took too long and was stopped.' }
                        : code === 0 || code === 2
                            ? { code: 'dont_recognize_notes', message: 'No music was found in the file.' }
                            : { code: 'conversion_failed', message: 'Something went wrong in the conversion.' };
                    jobs.finish(job, 'failed', { error });
                    await fsp.rm(job.dir, { recursive: true, force: true });
                    if (error.code === 'conversion_failed') log(`job ${job.id.slice(0, 6)} exit ${code}: ${err.split('\n').slice(-6).join(' | ')}`);
                }
            }
            const st = job.stats;
            log(`job ${job.id.slice(0, 6)} ${job.state}${job.error ? ' ' + job.error.code : ''}: ${job.engine}` +
                (st ? `, ${st.wall_s} s, cpu ${st.cpu_s} s, peak ${st.peak_mb} MB` : '') +
                (st?.container_peak_mb ? `; container peak ${st.container_peak_mb} MB, cpu ${st.container_cpu_pct}%, VPS available down to ${st.vps_available_min_mb} MB` : ''));
        };
        p.on('error', () => end(-1));
        p.on('close', code => end(code));
        // (a program of its own still holding the pipe must not hold the lane)
        p.on('exit', code => { setTimeout(() => end(code), 5000).unref(); });
    }

    function cancel(job) {
        if (job.state === 'queued') {
            jobs.finish(job, 'cancelled', { reason: 'cancelled' });
            fsp.rm(job.dir, { recursive: true, force: true }).catch(() => {});
            pump(); // (what waited behind it, in its lane, may fit now)
        } else if (job.state === 'running') {
            jobs.stop(job); // (the lane is freed when the program is gone: startJob's end)
            kill(children.get(job));
        } else if (job.resultPath) {
            job.resultPath = null;
            fsp.rm(job.dir, { recursive: true, force: true });
        }
    }

    function download(req, res, job) {
        if (job.state !== 'done' || !job.resultPath) {
            throw new ServiceError(job.state === 'done' ? 410 : 409, job.state === 'done' ? 'gone' : 'not_ready',
                job.state === 'done' ? 'The result was already downloaded or deleted.' : 'The conversion has not finished.');
        }
        const file = job.resultPath;
        res.writeHead(200, headers(req, {
            'Content-Type': TYPES[job.resultType] || 'application/octet-stream',
            'Content-Length': job.resultBytes,
            'Content-Disposition': contentDisposition(job.resultName),
        }));
        const stream = fs.createReadStream(file);
        stream.on('error', () => res.destroy());
        stream.pipe(res);
        res.on('finish', () => {
            if (job.resultPath !== file) return;
            job.resultPath = null;
            fsp.rm(job.dir, { recursive: true, force: true });
        });
    }

    async function handle(req, res) {
        const url = new URL(req.url, 'http://service');
        if (url.pathname === '/health' && req.method === 'GET') {
            return json(req, res, 200, { ok: true, queued: jobs.waiting().length, running: jobs.running.length, ...jobs.lanes() });
        }
        const who = clientAddress(req.socket.remoteAddress, req.headers);
        if (s.requireCloudflare && !who.viaCloudflare) throw new ServiceError(403, 'not_through_cloudflare', 'Use the public address of the service.');
        const origin = req.headers.origin;
        if (origin && !s.origins.includes(origin)) throw new ServiceError(403, 'forbidden_origin', 'This site may not use the service.');
        if (req.method === 'OPTIONS') {
            res.writeHead(204, headers(req, {
                'Access-Control-Allow-Methods': 'GET, POST, DELETE',
                'Access-Control-Allow-Headers': 'Content-Type',
                'Access-Control-Max-Age': '600',
            }));
            return res.end();
        }
        const m = /^\/jobs\/([A-Za-z0-9_-]{22})(\/result)?$/.exec(url.pathname);
        if (url.pathname === '/' && req.method === 'GET') {
            return json(req, res, 200, {
                service: 'Melodraft file conversion: PDF and images to MusicXML, audio to MIDI.',
                source: SOURCE_URL, license: 'GPL-3.0', engines: Object.values(ENGINES), limits: limitsBody(),
            });
        }
        if (url.pathname === '/limits' && req.method === 'GET') {
            return json(req, res, 200, { ...limitsBody(), today: jobs.used(keyOf(who.address)) });
        }
        if (url.pathname === '/jobs' && req.method === 'POST') return create(req, res, who);
        if (url.pathname === '/feedback' && req.method === 'POST') {
            const key = keyOf(who.address);
            feedback.admit(key);
            if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new ServiceError(415, 'bad_request', 'Send the feedback as JSON.');
            await feedback.save(key, feedbackRecord(await readBody(req, s.feedback.bodyMaxBytes)));
            log('feedback kept');
            res.writeHead(204, headers(req));
            return res.end();
        }
        if (url.pathname === '/feedback' && req.method === 'GET') {
            if (!feedback.reader(req.headers.authorization)) throw new ServiceError(404, 'not_found', 'Not found.');
            return json(req, res, 200, await feedback.read());
        }
        if (m) {
            const job = jobs.all.get(m[1]);
            if (!job) throw new ServiceError(404, 'not_found', 'There is no such conversion (or it ended over an hour ago).');
            job.lastSeen = jobs.now();
            if (m[2] && req.method === 'GET') return download(req, res, job);
            if (!m[2] && req.method === 'GET') return json(req, res, 200, jobs.status(job));
            if (!m[2] && req.method === 'DELETE') { cancel(job); return json(req, res, 200, jobs.status(job)); }
        }
        throw new ServiceError(404, 'not_found', 'Not found.');
    }

    const server = http.createServer((req, res) => {
        handle(req, res).catch(e => {
            const known = e instanceof ServiceError;
            if (!known) log('error', e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : String(e));
            if (res.headersSent) return res.destroy();
            const extra = req.complete ? {} : { Connection: 'close' };
            json(req, res, known ? e.status : 500, known ? { error: e.code, message: e.message, ...e.extra } : { error: 'internal', message: 'Something went wrong.' }, extra);
        });
    });
    // An upload of 80 MB on a slow line can take long; the headers may not.
    server.requestTimeout = 30 * 60 * 1000;
    server.headersTimeout = 60 * 1000;

    const sweeper = setInterval(() => {
        const now = jobs.now();
        for (const job of jobs.all.values()) {
            if (job.resultPath && now - job.finished > s.keepResultS * 1000) {
                job.resultPath = null;
                fsp.rm(job.dir, { recursive: true, force: true });
            }
        }
        jobs.sweep();
        feedback.sweep();
    }, s.sweepS * 1000);
    sweeper.unref();

    const close = () => new Promise(resolve => {
        clearInterval(sweeper);
        clearInterval(sampler);
        for (const p of children.values()) kill(p);
        server.close(() => resolve());
        server.closeAllConnections?.();
    });
    return { server, jobs, close };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const s = readSettings();
    const { server, close } = createService(s);
    server.listen(s.port, s.host, () => console.log(`conversion service on ${s.host}:${s.port}`));
    const stop = () => close().then(() => {
        for (const e of fs.readdirSync(s.workDir)) fs.rmSync(path.join(s.workDir, e), { recursive: true, force: true });
        process.exit(0);
    });
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}
