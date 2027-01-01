// Item L23b: the conversion service of Melodraft (docs/LEVE-REGISTRO.md, L23b). It takes a PDF, images or an audio file,
// converts them one at a time on the VPS (homr or Audiveris to MusicXML, Transkun to MIDI) and gives the result back,
// for the app's File > Convert file... (L23c). It runs in the image of ./Dockerfile, behind Cloudflare and Coolify.
// Item L23h2: MT3 converts audio that is not piano, and a long audio file no longer holds up a photo: the score lane
// and the audio lane run side by side when their memory fits (queue.mjs).
// Item L28: several conversions at once in each lane, limits by device and by address, and fair turns (queue.mjs); on the
// larger server it runs behind a Cloudflare Tunnel, from the image image.mjs publishes (compose.yml, docs/CONVERSOR.md).
//
//   GET    /                 what this is, its limits, the programs behind it, their licences and code
//   GET    /limits           the limits, and what is left today for the one asking
//   POST   /jobs             multipart/form-data: "file" (one PDF, up to 15 images, or one audio file), "engine" optional
//                            (homr or audiveris for a PDF), "device" optional (L28: the app's number for the device, for
//                            the limits), "instruments" optional (L41b: with engine mt3, the ones that play in the
//                            audio, "violin,cello", of the list in instruments.mjs); 202 with the job, its place in line
//                            and the expected wait. "bytes" optional (L43d: the size of each file, "1234,567"): one that came
//                            with another is a bad_request, as a form that came empty or cut. /jobs?again=1: the same once
//                            more, after one the app does not know the end of; when that one did come, its job is the answer
//   GET    /jobs/<id>        the job: queued (ahead, wait_s), running (elapsed_s, and since L27 progress: progress.mjs),
//                            done, failed (error) or cancelled; with "instruments", what came of the choice (L41b)
//   GET    /jobs/<id>/result the MusicXML (.musicxml, .mxl) or MIDI (.mid); deleted as soon as it is downloaded
//   DELETE /jobs/<id>        cancels it (stops it if running) and deletes its files
//   GET    /health           for Coolify's health check, and each lane's line (the app chooses where to convert by it); and
//                            who writes down a voice: GAME, or Basic Pitch and why (L40b, game.mjs); and
//                            the other instruments: MT3 and YourMT3+, or MT3 alone and why (L41, ymt3.mjs)
//   GET    /totals           the sums of each day, for who has the token (L28b, totals.mjs)
//   POST   /refused          { code, format }: a file the app refused before sending it, only counted (L38c)
//   POST   /feedback         what went wrong with a converted score, in words (L23g, feedback.mjs)
//   GET    /feedback         the feedback kept, with the token of the service (respostas.mjs)
//   *      /feedback/files/  the file and the score of who chose to send them too (L30, feedbackFiles.mjs)
//
// Errors answer { error: <code>, message, ... } (files.mjs). Nothing is logged about who asked or what was sent: only
// the engine, the result, the time and the memory of each conversion, and whether instruments were chosen (not which).
import { spawn } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addressKeyer, clientAddress, deviceKeyer } from './address.mjs';
import { BeatsWeights } from './beats.mjs';
import { ENGINES, SOURCE_URL, settings as readSettings } from './config.mjs';
import { Feedback, MAX_TEXT, asksToSendFiles, feedbackRecord } from './feedback.mjs';
import { CODE_ONLY, FILE_NAME, FeedbackFiles } from './feedbackFiles.mjs';
import { ServiceError, broken, checkFiles, checkSizes, chooseEngine, contentDisposition, parseMultipart, resultName } from './files.mjs';
import { GameWeights } from './game.mjs';
import { INSTRUMENTS, INSTRUMENTS_MAX_BYTES, MOST_INSTRUMENTS, instrumentsIn } from './instruments.mjs';
import { Progress } from './progress.mjs';
import { Jobs } from './queue.mjs';
import { Totals, formatOf } from './totals.mjs';
import { Ymt3Weights } from './ymt3.mjs';

const TYPES = { musicxml: 'application/vnd.recordare.musicxml+xml', mxl: 'application/vnd.recordare.musicxml', mid: 'audio/midi' };
// (basicpitch_run.py's and both_run.py's: the program ran well, and heard nothing or was slow: nothing wrong with its weights)
const NOT_THE_WEIGHTS = new Set(['no notes', 'no beats', 'too long', 'not ready']);
const EXT = { pdf: 'pdf', png: 'png', jpeg: 'jpg', wav: 'wav', flac: 'flac', mp3: 'mp3' };

// slow (L23t): { idleS, graceS, minBytesPerS }: an upload that sends nothing for idleS, or that after graceS comes slower
// than minBytesPerS, is cut, so it doesn't keep its place among the uploads for as long as it likes.
function readBody(req, max, slow) {
    const declared = req.headers['content-length'] === undefined ? NaN : Number(req.headers['content-length']);
    if (declared > max) return Promise.reject(new ServiceError(413, 'body_too_large', 'The files are too large to send.', { max_bytes: max }));
    return new Promise((resolve, reject) => {
        const fixed = Number.isFinite(declared) ? Buffer.allocUnsafe(declared) : null;
        const chunks = [];
        let size = 0;
        let done = false;
        const began = Date.now();
        let last = began;
        const watch = slow && setInterval(() => {
            const now = Date.now();
            const s = (now - began) / 1000;
            if (now - last > slow.idleS * 1000 || (s > slow.graceS && size / s < slow.minBytesPerS)) {
                stop(new ServiceError(408, 'too_slow', 'The files were coming too slowly.'));
            }
        }, Math.min(1000, slow.idleS * 500));
        const stop = err => { clearInterval(watch); if (!done) { done = true; reject(err); } };
        req.on('data', c => {
            if (done) return;
            last = Date.now();
            if (size + c.length > (fixed ? declared : max)) return stop(new ServiceError(413, 'body_too_large', 'The files are too large to send.', { max_bytes: max }));
            if (fixed) c.copy(fixed, size); else chunks.push(c);
            size += c.length;
        });
        req.on('end', () => {
            clearInterval(watch);
            if (done) return;
            done = true;
            if (fixed && size !== declared) reject(broken('The upload was cut.', 'cortado'));
            else resolve(fixed || Buffer.concat(chunks, size));
        });
        // (closed by the other side in the middle: Node says so with an error first, which until L43d counted as one of the service)
        for (const end of ['error', 'close']) req.on(end, () => stop(broken('The upload was cut.', 'cortado')));
    });
}

// What the programs get of the service's environment (L23t): not its token, which a file made to break one of them could
// then read out.
const childEnv = extra => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/TOKEN|SECRET|PASSWORD|_KEY$/i.test(k))), ...extra });

// Why a program failed, for the log (L23t): the kind of error and the line of code, never its message, which may have a
// text read from the page (its title) or the whole name of the job's folder.
export function whatFailed(stderr) {
    const last = re => [...stderr.matchAll(re)].pop();
    const kind = last(/^(?:[\w$]+[.:] ?)*?([\w$]*(?:Error|Exception|Interrupt|Exit))\b/gm)?.[1];
    const at = last(/^[\w$]+(?:Error|Exception) at ([\w.]+:\d+)$/gm)?.[1] ?? last(/File "[^"\n]*?([\w.]+)", line (\d+)/g)?.slice(1).join(':');
    return `${kind ?? 'no error named'}${at ? ' at ' + at : ''}`;
}

function run(cmd, args, timeoutS, env) {
    return new Promise(resolve => {
        const p = spawn(cmd, args, { detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env });
        let out = '';
        let err = '';
        p.stdout.on('data', d => { out += d; });
        p.stderr.on('data', d => { err = (err + d).slice(-2000); });
        const t = setTimeout(() => kill(p), timeoutS * 1000); // (with ffmpeg, if it runs: L23t)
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

// after: also when the program itself has ended, for one of its own it left running (L23t).
function kill(p, after = false) {
    if (!p?.pid || (!after && p.exitCode !== null)) return;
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

// Item L41b: the instruments chosen, from the form: null when none were. Whatever is not wholly of the list is refused, and
// so is a choice for a program that makes none.
function chosenInstruments(parts, engine) {
    const said = parts.filter(p => p.name === 'instruments');
    if (!said.length) return null;
    const named = said.length === 1 && said[0].filename === undefined && said[0].data.length <= INSTRUMENTS_MAX_BYTES ? instrumentsIn(said[0].data.toString('latin1')) : null;
    if (!named || (named.length && engine !== 'mt3')) throw new ServiceError(422, 'bad_instruments', 'These instruments cannot be chosen for this file.');
    return named.length ? named : null;
}

// Item L43c: the meter each part was in at the end of the conversion before, of the same long PDF ("6/8,6/8,-"), so that this
// one goes on from there (homr_patch.py): only for homr, and only written so. It goes into a program's environment.
const TIMES = /^(?:\d{1,2}\/\d{1,2}|-)(?:,(?:\d{1,2}\/\d{1,2}|-)){0,99}$/;
function timesBefore(parts, engine) {
    const said = parts.filter(p => p.name === 'times');
    if (!said.length) return null;
    const times = said.length === 1 && said[0].filename === undefined && said[0].data.length <= 700 ? said[0].data.toString('latin1') : '';
    if (engine !== 'homr' || !TIMES.test(times)) throw new ServiceError(422, 'bad_times', 'This is not how a conversion goes on.');
    return times;
}

// Item L59: that the app knows of a PDF with a score and then the part of each instrument, which homr then leaves out: "0", or
// what homr said itself at the end of the conversion before ("44:20:0", homr_patch.py), and "+" when more pages come. Only written so, for the same reason.
const SCORE = /^\d{1,5}(?::\d{1,3}(?::\d{1,5})?)?\+?$/;
function scoreBefore(parts, engine) {
    const said = parts.filter(p => p.name === 'score');
    if (!said.length) return null;
    const score = said.length === 1 && said[0].filename === undefined && said[0].data.length <= 20 ? said[0].data.toString('latin1') : '';
    if (engine !== 'homr' || !SCORE.test(score)) throw new ServiceError(422, 'bad_times', 'This is not how a conversion goes on.');
    return score;
}

export function createService(s = readSettings(), { log = (...a) => console.log(new Date().toISOString(), ...a) } = {}) {
    const jobs = new Jobs(s);
    // Deletes a job's folder; one that could not be deleted now is tried again by the sweeper (L23t).
    const discard = dir => fsp.rm(dir, { recursive: true, force: true }).catch(e => log(`a folder was not deleted yet: ${e.code}`));
    const making = new Set(); // the folders of jobs not in the line yet
    // Item L43d: what tells that a sending is the same as another: who sends, what is asked and the files, only as a code made
    // with a key of this start; it goes with the job (`same`), and while a file is still being looked into, here. And `form`: a
    // browser whose connection broke may send the same request again by itself (Chromium does), and then the boundary of the
    // form, which it draws for each one, is the same, also when nothing comes of the form itself.
    const sameKey = randomBytes(32);
    const sameOf = (key, engine, instruments, times, score, files) => {
        const h = createHmac('sha256', sameKey).update(JSON.stringify([key, engine, instruments, times, score, files.map(f => f.data.length)]));
        for (const f of files) h.update(f.data);
        return h.digest('base64url');
    };
    const formOf = (from, type) => {
        const boundary = /boundary="?([^";\s]{24,})/i.exec(type || '')?.[1];
        return boundary && createHmac('sha256', sameKey).update(from + ' ' + boundary).digest('base64url');
    };
    // (one whose score was already given, one cancelled or failed is not given again)
    const there = is => [...jobs.all.values()].find(j => is(j) && (j.state === 'queued' || j.state === 'running' || (j.state === 'done' && j.resultPath)));
    const looking = new Map(); // same or form -> a promise, over when that sending has its job or was refused
    let closing = false;
    // a waiting job nobody asked about for abandonS is dropped by the line: its files go with it (L23s)
    jobs.onAbandoned = job => { discard(job.dir); };
    const feedback = new Feedback(s);
    const feedbackFiles = new FeedbackFiles(s, { log, now: () => jobs.now() });
    void feedbackFiles.sweep(); // (what passed its time while the service was off)
    const totals = new Totals(s, { log, now: () => jobs.now() });
    jobs.onFinished = job => totals.ended(job);
    const game = new GameWeights(s, { log });
    void game.open();
    const ymt3 = new Ymt3Weights(s, { log });
    void ymt3.open();
    const beats = new BeatsWeights(s, { log }); // (L34: for the audios BEATS_FOR names)
    void beats.open();
    const downloaded = { basicpitch: game, mt3: ymt3 }; // engine -> the weights of the better program for it
    const keyOf = addressKeyer();
    const deviceOf = deviceKeyer();
    const uploading = new Set(); // the requests being read: { from: address key, large }
    // Item L28: what each address asked for in this minute
    let minute = { at: 0, by: new Map() };
    function brake(from, sends) {
        const at = Math.floor(jobs.now() / 60_000);
        if (minute.at !== at) minute = { at, by: new Map() };
        const n = minute.by.get(from) ?? { requests: 0, sends: 0 };
        minute.by.set(from, n);
        n.requests += 1;
        if (sends) n.sends += 1;
        if (n.requests > s.limits.requestsPerMinute || n.sends > s.limits.sendsPerMinute) {
            throw new ServiceError(429, 'busy', 'Too many requests came from your address. Try again in a minute.');
        }
    }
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
            per_device: { at_once: l.activePerDevice, jobs_per_day: l.dailyJobsPerDevice, units_per_day: l.dailyUnitsPerDevice },
            per_address: { at_once: l.activePerAddress, jobs_per_day: l.dailyJobs, units_per_day: l.dailyUnits },
            queue_max: l.queueMax,
            at_once: s.atOnce,
            feedback: { max_chars: MAX_TEXT, per_day: s.feedback.perAddress, files: feedbackFiles.limits() },
            progress: true, // (L27: a running job says how far it is)
            refusals: true, // (L38c: the app says what it refused alone, POST /refused)
            continues: true, // (L43c: a conversion can go on from another, with `times`)
            instruments: { names: INSTRUMENTS, max: MOST_INSTRUMENTS }, // (L41b: what a choice before mt3 can have)
            seconds: { start: s.speed.startS, homr_page: s.speed.homrPageS, audiveris_page: s.speed.audiverisPageS,
                transkun_per_audio_second: s.speed.transkunFactor, mt3_per_audio_second: s.speed.mt3Factor,
                basicpitch_per_audio_second: s.speed.basicpitchFactor },
        };
    }

    // Two files are looked into at a time (L23t): a large image takes hundreds of MB while it is opened.
    let probing = 0;
    const turns = [];
    async function probe(category, files) {
        if (probing < 2) probing++;
        else await new Promise(go => { turns.push(go); });
        try {
            return await look(category, files);
        } finally {
            const next = turns.shift();
            if (next) next();
            else probing--;
        }
    }

    async function look(category, files) {
        const r = await run(s.probe[0], [...s.probe.slice(1), category, ...files], s.probeTimeoutS, childEnv({ AUDIO_MAX_SECONDS: String(s.limits.transkunMaxSeconds) }));
        let out;
        try { out = JSON.parse(r.out); } catch { out = null; }
        if (r.code !== 0 || !out || out.error) {
            if (out?.error === 'unsupported_format') throw new ServiceError(415, 'unsupported_format', 'Only PDF, PNG, JPG, MP3, WAV and FLAC files can be converted.');
            throw new ServiceError(422, 'invalid_file', 'The file could not be read.');
        }
        return out;
    }

    async function create(req, res, who, again) {
        const from = keyOf(who.address);
        const sending = () => [...uploading].filter(u => u.from === from).length;
        // (sent again, its job may be in the line already, and its own place must not refuse it: asked below)
        const form = formOf(from, req.headers['content-type']);
        const byForm = () => form && there(j => j.form === form);
        const give = job => {
            job.lastSeen = jobs.now();
            totals.again('ja_estava');
            json(req, res, 202, jobs.status(job));
        };
        if (!again && !byForm()) jobs.admit(from, from, sending());
        // (L23t: a small file doesn't wait for two large ones coming slowly; the memory is what is counted)
        const large = !(Number(req.headers['content-length']) <= s.limits.smallUploadBytes);
        if ([...uploading].filter(u => u.large === large).length >= (large ? s.limits.uploadsAtOnce : s.limits.smallUploadsAtOnce)) throw new ServiceError(503, 'busy', 'The service is receiving other files. Try again in a minute.');
        const disk = fs.statfsSync(s.workDir);
        if (disk.bavail * disk.bsize < s.limits.minFreeDiskBytes) throw new ServiceError(503, 'low_disk', 'The service is full. Try again later.');
        const upload = { from, large };
        uploading.add(upload);
        let dir = null;
        let over = () => {};
        try {
            let body;
            let parts;
            try {
                body = await readBody(req, s.limits.bodyMaxBytes, s.slowUpload);
                parts = parseMultipart(body, req.headers['content-type']);
            } catch (e) {
                while (looking.has(form)) await looking.get(form);
                const job = byForm();
                if (e.code !== 'bad_request' || !job) throw e;
                return give(job);
            }
            const field = name => parts.find(p => p.name === name && p.filename === undefined)?.data.subarray(0, 100).toString('utf8').trim() || undefined;
            const asked = field('engine');
            const key = deviceOf(field('device')) ?? from; // (L28: the app before it sends none)
            checkSizes(parts);
            const { category, files } = checkFiles(parts, s.limits);
            const engine = chooseEngine(category, asked);
            const instruments = chosenInstruments(parts, engine);
            const times = timesBefore(parts, engine);
            const score = scoreBefore(parts, engine);
            const same = sameOf(key, engine, instruments, times, score, files);
            const once = again ? same : form;
            while (looking.has(once)) await looking.get(once);
            const before = there(j => j.same === same && (again || (form && j.form === form)));
            if (before) return give(before);
            jobs.admit(key, from, sending() - 1); // again: the line may have grown during the upload
            const keys = [same, form].filter(k => k && !looking.has(k));
            const looked = new Promise(go => { over = () => { for (const k of keys) looking.delete(k); go(); }; });
            for (const k of keys) looking.set(k, looked);
            const id = randomBytes(16).toString('base64url');
            dir = path.join(s.workDir, id);
            making.add(id);
            await fsp.mkdir(path.join(dir, 'in'), { recursive: true });
            const names = files.map((f, i) => (category === 'image' ? `p${String(i + 1).padStart(2, '0')}` : 'input') + '.' + EXT[f.type]);
            for (let i = 0; i < files.length; i++) await fsp.writeFile(path.join(dir, 'in', names[i]), files[i].data);
            const first = files[0].filename;
            body = null;
            parts.length = 0;
            files.length = 0;

            const p = await probe(category, names.map(n => path.join(dir, 'in', n))).catch(e => {
                // (L38: probe.py doesn't say which of the images it was: the first one's ending)
                if (e.code === 'unsupported_format') e.format = formatOf(first);
                throw e;
            });
            const job = { id, key, from, engine, category, dir, inputs: names, pages: 0, seconds: 0, instruments, times, score, same, form };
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
            jobs.checkUnits(key, Jobs.units(job), from);
            jobs.admit(key, from, sending() - 1);
            // The page was closed meanwhile (L23t): nobody would know the job to ask about it or to cancel it
            if (res.closed || res.destroyed) throw broken('The upload was cut.', 'cortado');
            job.resultName = resultName(first, ENGINES[engine].gives);
            jobs.add(job);
            totals.begun(job);
            if (again) totals.again('chegou');
            making.delete(id);
            dir = null; // the job owns it now
            log(`job ${id.slice(0, 6)} queued: ${engine}, ${job.pages ? job.pages + ' pages' : Math.round(job.seconds) + ' s of audio'}, ${jobs.line.length} waiting`);
            pump();
            json(req, res, 202, jobs.status(job));
        } finally {
            over();
            uploading.delete(upload);
            if (dir) await discard(dir);
            if (dir) making.delete(path.basename(dir));
        }
    }

    function pump() {
        if (closing) return;
        for (const job of jobs.takeNext()) {
            totals.started(job);
            try {
                startJob(job);
            } catch (e) { // (no process could be made: the lane is not left taken by a job that never ran, L23t)
                log(`job ${job.id.slice(0, 6)} not started: ${e.code}`);
                jobs.finish(job, 'failed', { error: { code: 'conversion_failed', message: 'Something went wrong in the conversion.' } });
                discard(job.dir);
            }
        }
    }

    function startJob(job) {
        const timeoutS = Math.max(s.timeoutMinS, jobs.estimate(job) * s.timeoutFactor);
        const inputs = job.inputs.map(n => path.join(job.dir, 'in', n));
        const p = spawn(s.runner[0], [...s.runner.slice(1), job.engine, job.dir, ...inputs], {
            detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'pipe'],
            // (L23m: the title only when queue.mjs found the memory for it)
            env: childEnv(job.engine === 'homr' ? { HOMR_TITLE: job.title ? '1' : '0', HOMR_TIMES: job.times ?? '', HOMR_SCORE: job.score ?? '' } : { AUDIO_MAX_SECONDS: String(s.limits.transkunMaxSeconds), ...beats.env(job.engine), ...downloaded[job.engine]?.env(),
                // (L41b: always said, so that nothing of the service's own environment stands for a choice)
                INSTRUMENTS: job.instruments?.join(',') ?? '' }),
        });
        children.set(job, p);
        const began = readUsage();
        job.watch = { peak: began.memory, available: began.available, cpu: began.cpu, at: Date.now() };
        let err = '';
        // Item L27: how far it is, for who asks; the lines that say it stay out of the log
        if (job.engine !== 'audiveris') job.progress = new Progress({ pageS: s.speed.homrPageS, seconds: job.seconds });
        p.stderr.setEncoding('utf8');
        p.stderr.on('data', d => { err = (err + (job.progress ? job.progress.take(d) : d)).slice(-3000); });
        // (item L51: a PDF whose pages have eight staffs goes on while it is being read; one that stopped is stopped)
        const startedAt = Date.now();
        const late = () => {
            if (job.engine === 'homr' && job.progress.moving(timeoutS / 4) && Date.now() - startedAt < timeoutS * s.timeoutMoving * 1000) {
                timer = setTimeout(late, timeoutS * 250);
                return;
            }
            job.timedOut = true;
            kill(p);
        };
        let timer = setTimeout(late, timeoutS * 1000);
        let ended = false;
        const end = async code => {
            if (ended) return;
            ended = true;
            clearTimeout(timer);
            children.delete(job);
            kill(p, true);
            // (whatever goes wrong here, a full disk for one, the lane is freed and the line goes on: L23q)
            try {
                await conclude(code);
            } catch (e) {
                log(`job ${job.id.slice(0, 6)} end: ${e.code || e.name}`);
                jobs.finish(job, job.state === 'cancelled' ? 'cancelled' : 'failed',
                    job.state === 'cancelled' ? {} : { error: { code: 'conversion_failed', message: 'Something went wrong in the conversion.' } });
                await discard(job.dir);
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
                await discard(job.dir);
            } else {
                if (result) {
                    job.resultPath = result;
                    job.resultBytes = bytes;
                    job.resultType = path.extname(result).slice(1);
                    job.resultName = job.resultName.replace(/\.[^.]+$/, '.' + job.resultType);
                    if (job.instruments) job.choice = job.progress?.choice ?? { used: false };
                    jobs.finish(job, 'done');
                } else {
                    const error = job.timedOut
                        ? { code: 'timeout', message: 'The conversion took too long and was stopped.' }
                        : code === 0 || code === 2
                            ? { code: 'dont_recognize_notes', message: 'No music was found in the file.' }
                            : { code: 'conversion_failed', message: 'Something went wrong in the conversion.' };
                    jobs.finish(job, 'failed', { error });
                    await discard(job.dir);
                    if (error.code === 'conversion_failed') log(`job ${job.id.slice(0, 6)} exit ${code}: ${whatFailed(err)}`);
                }
            }
            const st = job.stats;
            const wrote = job.progress?.by;
            const better = downloaded[job.engine];
            // (GAME or YourMT3+ is tried and breaks: its files are looked at again, and taken again if they are not whole)
            if (better && wrote?.why && !NOT_THE_WEIGHTS.has(wrote.why)) void better.open();
            const on = s.beats.for.includes(job.engine) && job.progress?.beats;
            if (on?.why && !NOT_THE_WEIGHTS.has(on.why)) void beats.open();
            log(`job ${job.id.slice(0, 6)} ${job.state}${job.error ? ' ' + job.error.code : ''}: ${job.engine}${wrote ? ` by ${wrote.by}${wrote.why ? ` (${better?.words.name}: ${wrote.why})` : ''}` : ''}` +
                (job.choice ? `, instruments chosen (${job.choice.used ? 'used' : 'left aside'})` : '') +
                (on ? `, rhythm by ${on.by}${on.why ? ` (${beats.words.name} ${on.why})` : ''}` : '') +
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
            discard(job.dir);
            pump(); // (what waited behind it, in its lane, may fit now)
        } else if (job.state === 'running') {
            jobs.stop(job); // (the lane is freed when the program is gone: startJob's end)
            kill(children.get(job));
        } else if (job.resultPath) {
            job.resultPath = null;
            discard(job.dir);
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
        res.on('close', () => stream.destroy()); // (a download given up: L23t)
        res.on('finish', () => {
            if (job.resultPath !== file) return;
            job.resultPath = null;
            discard(job.dir);
        });
    }

    // Item L30: the file and the score of one code (feedbackFiles.mjs)
    async function filesOf(req, res, code, name) {
        if (req.method === 'POST' && !name) {
            const read = async () => parseMultipart(await readBody(req, s.feedback.files.bodyMaxBytes, s.slowUpload), req.headers['content-type']);
            const kept = await feedbackFiles.receive(code, Number(req.headers['content-length']), read).catch(async e => {
                // (what is still coming is let go by for a moment: refused in the middle, the person would only see a
                // connection that broke, and not why)
                if (!req.complete && !req.destroyed) {
                    await new Promise(go => { req.on('end', go).on('close', go).on('error', go).resume(); setTimeout(go, 5000).unref(); });
                }
                throw e;
            });
            log('feedback files kept');
            return json(req, res, 201, kept);
        }
        // Who has no token doesn't know what is here
        const file = feedback.reader(req.headers.authorization) && (name ? feedbackFiles.find(code, name) : req.method === 'DELETE');
        if (!file) throw new ServiceError(404, 'not_found', 'Not found.');
        if (req.method === 'DELETE' && !name) {
            const gone = [await feedbackFiles.remove(code), await feedback.drop(code)];
            if (!gone.some(Boolean)) throw new ServiceError(404, 'not_found', 'There is nothing with this code.');
            log('feedback deleted, as asked');
            return json(req, res, 200, { arquivos: gone[0], texto: gone[1] });
        }
        if (req.method !== 'GET') throw new ServiceError(404, 'not_found', 'Not found.');
        res.writeHead(200, headers(req, { 'Content-Type': 'application/octet-stream', 'Content-Length': file.bytes, 'Content-Disposition': contentDisposition(name) }));
        const stream = fs.createReadStream(file.path);
        stream.on('error', () => res.destroy());
        res.on('close', () => stream.destroy());
        stream.pipe(res);
    }

    async function handle(req, res) {
        const url = URL.parse(req.url, 'http://service');
        if (!url) throw new ServiceError(404, 'not_found', 'Not found.');
        const who = clientAddress(req.socket.remoteAddress, req.headers, s.tunnel);
        if (!who.local) brake(keyOf(who.address), (url.pathname === '/jobs' || url.pathname.startsWith('/feedback/')) && req.method === 'POST');
        if (url.pathname === '/health' && req.method === 'GET') {
            return json(req, res, 200, jobs.recent('health', () => ({ ok: true, queued: jobs.waiting().length, running: jobs.running.length, ...jobs.lanes(), voice: game.tell(), others: ymt3.tell(), beats: beats.tell() })).value);
        }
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
        if (url.pathname === '/jobs' && req.method === 'POST') {
            const again = url.searchParams.get('again') === '1';
            return create(req, res, who, again).catch(e => {
                totals.refused(e instanceof ServiceError ? e.code : undefined, e.format, e.why);
                if (again) totals.again('recusado');
                throw e;
            });
        }
        // (L38c: sent as plain text, with no question before it; what it says only picks from lists, so it needs no type)
        if (url.pathname === '/refused' && req.method === 'POST') {
            const body = await readBody(req, 200);
            let said;
            try { said = JSON.parse(body.toString('utf8')); } catch { said = null; }
            if (typeof said?.code !== 'string') throw new ServiceError(400, 'bad_request', 'Say which refusal.');
            totals.refusedByApp(said.code, said.format, keyOf(who.address));
            res.writeHead(204, headers(req));
            return res.end();
        }
        if (url.pathname === '/feedback' && req.method === 'POST') {
            const key = keyOf(who.address);
            feedback.admit(key);
            if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new ServiceError(415, 'bad_request', 'Send the feedback as JSON.');
            const body = await readBody(req, s.feedback.bodyMaxBytes);
            const record = feedbackRecord(body);
            // (L30: a code only for who asked to send the file, and only when there is room for one)
            const asked = asksToSendFiles(body);
            const code = asked && feedbackFiles.limits() ? feedbackFiles.newCode() : null;
            await feedback.save(key, code ? { ...record, envio: code } : record);
            log('feedback kept');
            if (asked) {
                if (code) feedbackFiles.expect(code, record.falha !== undefined);
                return json(req, res, 200, { envio: code, guarda_dias: s.feedback.files.keepDays });
            }
            res.writeHead(204, headers(req));
            return res.end();
        }
        if (url.pathname === '/feedback' && req.method === 'GET') {
            if (!feedback.reader(req.headers.authorization)) throw new ServiceError(404, 'not_found', 'Not found.');
            const records = await feedback.read();
            return json(req, res, 200, records.map(r => (r.envio ? { ...r, arquivos: feedbackFiles.kept.get(r.envio)?.files ?? [] } : r)));
        }
        const sent = /^\/feedback\/files\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname);
        if (sent && CODE_ONLY.test(sent[1]) && (!sent[2] || FILE_NAME.test(sent[2]))) return filesOf(req, res, sent[1], sent[2]);
        if (url.pathname === '/totals' && req.method === 'GET') {
            if (!feedback.reader(req.headers.authorization)) throw new ServiceError(404, 'not_found', 'Not found.');
            return json(req, res, 200, totals.read());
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
            // (L23t: not its message, which may have the whole name of a job's folder)
            if (!known) log('error', e?.code || e?.name, String(e?.stack).split('\n').filter(l => /^\s+at /.test(l)).slice(0, 2).join(' | '));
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
                discard(job.dir);
            }
            if (job.finished && !job.resultPath) job.same = job.form = undefined; // (nothing of it is left to give again)
        }
        if (jobs.dropForgotten()) pump();
        // Whatever is left of a job that no longer needs its folder (L23t)
        let names = [];
        try { names = fs.readdirSync(s.workDir); } catch { /* next time */ }
        for (const name of names) {
            const job = jobs.all.get(name);
            if (!making.has(name) && !(job && (job.resultPath || jobs.line.includes(job) || jobs.running.includes(job)))) discard(path.join(s.workDir, name));
        }
        jobs.sweep();
        feedback.sweep();
        void feedbackFiles.sweep();
    }, s.sweepS * 1000);
    sweeper.unref();

    const close = () => new Promise(resolve => {
        closing = true;
        const kept = totals.close(); // (before the programs are stopped: those did not fail)
        clearInterval(sweeper);
        clearInterval(sampler);
        for (const p of children.values()) kill(p);
        const quiet = Promise.all([game.close(), ymt3.close(), beats.close()]);
        server.close(() => Promise.all([kept, quiet]).then(() => resolve()));
        server.closeAllConnections?.();
    });
    return { server, jobs, close };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const s = readSettings();
    const { server, close } = createService(s);
    server.listen(s.port, s.host, () => console.log(`conversion service on ${s.host}:${s.port}`));
    const stop = () => close().then(() => {
        // (a program being stopped may still be writing: tried again for a second; the next start also clears it, L23t)
        for (const e of fs.readdirSync(s.workDir)) fs.rmSync(path.join(s.workDir, e), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
        process.exit(0);
    });
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}
