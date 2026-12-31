// Item L23b of docs/LEVE.md: the conversion service (tools/leve/conversao/servico), with stand-ins for homr, Audiveris,
// Transkun and the probe (conversaoFake.mjs): the line of one conversion at a time and the place each one sees, the limits
// of MuseScore and of the VPS, the limits per address and per day, the files deleted after, who may call it (Cloudflare,
// the app's origins). The real programs and the same notes as L23a were proved on the VPS (docs/LEVE-REGISTRO.md, L23b).
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { addressKeyer, addressPrefix, clientAddress, deviceKeyer } from '../../tools/leve/conversao/servico/address.mjs';
import { settings } from '../../tools/leve/conversao/servico/config.mjs';
import { GAME, GameWeights, unzip, type Weights } from '../../tools/leve/conversao/servico/game.mjs';
import { BEATS, BeatsWeights } from '../../tools/leve/conversao/servico/beats.mjs';
import { INSTRUMENTS, INSTRUMENTS_MAX_BYTES, MOST_INSTRUMENTS, instrumentsIn } from '../../tools/leve/conversao/servico/instruments.mjs';
import { YMT3, Ymt3Weights } from '../../tools/leve/conversao/servico/ymt3.mjs';
import { imageFiles } from '../../tools/leve/conversao/servico/image.mjs';
import { feedbackRecord } from '../../tools/leve/conversao/servico/feedback.mjs';
import { checkFiles, checkSizes, contentDisposition, fileType, parseMultipart, resultName } from '../../tools/leve/conversao/servico/files.mjs';
import { Jobs, LANES, type Job } from '../../tools/leve/conversao/servico/queue.mjs';
import { AGAIN, FILE_CODES, FORMATS, Totals, UPLOADS, formatOf, refusal } from '../../tools/leve/conversao/servico/totals.mjs';
import { APP_CODES } from '../../tools/leve/conversao/servico/refusals.mjs';
import { Progress } from '../../tools/leve/conversao/servico/progress.mjs';
import { createService, whatFailed } from '../../tools/leve/conversao/servico/server.mjs';

const fake = path.join(path.dirname(fileURLToPath(import.meta.url)), 'conversaoFake.mjs');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pdf = (text: string) => Buffer.from('%PDF-1.7 ' + text);
const png = (text: string) => Buffer.concat([PNG, Buffer.from(' ' + text)]);
const wav = (text: string) => Buffer.from('RIFF\0\0\0\0WAVE ' + text);
const CF = '173.245.48.1'; // an address of Cloudflare's

let running: { close: () => Promise<void> }[] = [];
const folders: string[] = [];
const folder = (prefix: string) => { folders.push(fs.mkdtempSync(path.join(os.tmpdir(), prefix))); return folders.at(-1)!; };
afterEach(async () => {
  await Promise.all(running.map((s) => s.close()));
  running = [];
  for (const f of folders.splice(0)) fs.rmSync(f, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

async function start(env: Record<string, string> = {}) {
  const work = folder('conversao-');
  const s = settings({ WORK_DIR: work, FEEDBACK_DIR: folder('conversao-feedback-'), SWEEP_S: '3600', START_S: '1', HOMR_PAGE_S: '2', VOICE_ENGINE: 'basicpitch', BEATS_FOR: '', ...env });
  s.runner = [process.execPath, fake, 'run'];
  s.probe = [process.execPath, fake, 'probe'];
  const lines: string[] = [];
  const service = createService(s, { log: (...a) => { lines.push(a.join(' ')); } });
  running.push(service);
  await new Promise<void>((resolve) => service.server.listen(0, '127.0.0.1', resolve));
  const port = (service.server.address() as { port: number }).port;
  const call = (p: string, init: RequestInit & { from?: string; origin?: string } = {}) => {
    const headers = new Headers(init.headers);
    headers.set('x-forwarded-for', CF);
    headers.set('cf-connecting-ip', init.from ?? '203.0.113.1');
    if (init.origin) headers.set('origin', init.origin);
    return fetch(`http://127.0.0.1:${port}${p}`, { ...init, headers });
  };
  const send = (files: [Buffer, string][], from = '203.0.113.1', engine?: string, origin?: string, device?: string) => {
    const form = new FormData();
    for (const [data, name] of files) form.append('file', new Blob([new Uint8Array(data)]), name);
    if (engine) form.append('engine', engine);
    if (device) form.append('device', device);
    return call('/jobs', { method: 'POST', body: form, from, origin });
  };
  const until = async (id: string, from: string, states: string[]) => {
    for (let i = 0; i < 800; i++) {
      const j = await (await call(`/jobs/${id}`, { from })).json();
      if (states.includes(j.state)) return j;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error(`job ${id} never reached ${states}`);
  };
  return { work, s, service, call, send, until, port, lines };
}

describe('how far a conversion is (item L27)', () => {
  const clock = () => { let t = 0; return { now: () => t * 1000, to: (s: number) => { t = s; } }; };
  const say = (p: Progress, what: unknown) => p.take(`melodraft: ${JSON.stringify(what)}\n`);

  it('takes only its own lines, also cut in pieces, and leaves the others for the log', () => {
    const p = new Progress();
    expect(p.tell()).toEqual({ step: 'start' });
    expect(p.take('Loading\nmelodraft: {"step":"pa')).toBe('Loading\n');
    expect(p.take('ge","page":1,"pages":2}\nAn error')).toBe('An error');
    expect(p.tell()).toMatchObject({ step: 'staffs', page: 1, pages: 2 });
    expect(p.take('melodraft: not json\n')).toBe('');
    expect(p.take('melodraft: {"step":"read","staff":7}\n')).toBe('');
    expect(p.tell()).toMatchObject({ step: 'staffs', page: 1 });
  });

  it('measures what is left by the staffs read, without the first one’s opening', () => {
    const c = clock();
    const p = new Progress({ pageS: 23, now: c.now });
    say(p, { step: 'page', page: 1, pages: 1 });
    expect(p.tell().left_s).toBe(23);
    c.to(13);
    say(p, { step: 'staffs', count: [1, 1, 1, 1, 1, 1], at: [[], [], [], [], [], []] });
    say(p, { step: 'read', staff: 0 });
    expect(p.tell().left_s).toBe(18); // 6 × 1.8 + 6 to open + 1
    c.to(20);
    say(p, { step: 'read', staff: 1 });
    expect(p.tell().left_s).toBe(10);
    c.to(23);
    say(p, { step: 'read', staff: 2 });
    c.to(26);
    say(p, { step: 'read', staff: 3 });
    expect(p.tell()).toMatchObject({ step: 'read', staff: 3, read: [0, 1, 2], left_s: 10 }); // 3 × 3 measured + 1
    say(p, { step: 'write' });
    expect(p.tell()).toMatchObject({ step: 'write', read: [0, 1, 2, 3], left_s: 1 });
    expect(p.tell().staff).toBeUndefined();
  });

  it('counts the two pages of a sheet cut in two, each with its own time (item L60)', () => {
    const c = clock();
    const p = new Progress({ pageS: 23, now: c.now });
    say(p, { step: 'page', page: 1, pages: 2, part: 1, parts: 1 });
    expect(p.tell()).not.toHaveProperty('parts');
    c.to(1);
    say(p, { step: 'page', page: 1, pages: 2, part: 1, parts: 2 });
    expect(p.tell()).toEqual({ step: 'staffs', page: 1, pages: 2, part: 1, parts: 2, left_s: 92 }); // (four pages)
    c.to(37);
    say(p, { step: 'page', page: 1, pages: 2, part: 2, parts: 2 });
    expect(p.tell()).toMatchObject({ page: 1, part: 2, left_s: 90 }); // 3 pages of 36 s, less the 6 to open
  });

  it('measures an audio by the pieces heard, and says no time before one was', () => {
    const c = clock();
    const p = new Progress({ now: c.now });
    say(p, { step: 'listen', done: 0, total: 4 });
    expect(p.tell()).toEqual({ step: 'listen', done: 0, total: 4 });
    c.to(10);
    say(p, { step: 'listen', done: 1, total: 4 });
    c.to(15);
    expect(p.tell()).toEqual({ step: 'listen', done: 1, total: 4, left_s: 25 });
    c.to(50);
    say(p, { step: 'beat' });
    expect(p.tell()).toEqual({ step: 'beat', left_s: 4 }); // 3 + 2% of the 50 it was heard in
    c.to(70);
    expect(p.tell()).toEqual({ step: 'beat', left_s: 1 });
    say(p, { step: 'write' });
    expect(p.tell()).toEqual({ step: 'write', left_s: 1 });
    // (nothing heard before it)
    const q = new Progress({ now: c.now });
    say(q, { step: 'beat' });
    expect(q.tell()).toEqual({ step: 'beat', left_s: 3 });
    // by Beat This! (item L34) it is the length of the audio that counts
    const r = new Progress({ now: c.now, seconds: 600 });
    say(r, { step: 'beat', long: true });
    expect(r.tell()).toEqual({ step: 'beat', left_s: 35 });
    // and so does putting the notes on them (item L40f), which nobody in the line is told minutes for
    say(r, { step: 'write' });
    expect(r.tell()).toEqual({ step: 'write', left_s: 13 });
    c.to(80);
    expect(r.tell()).toEqual({ step: 'write', left_s: 3 });
  });

  it('takes the seconds left from the program that knows them, and counts them down (item L41c)', () => {
    const c = clock();
    const p = new Progress({ now: c.now });
    say(p, { step: 'listen', done: 0, total: 1 });
    c.to(20);
    say(p, { step: 'listen', done: 8, total: 80, left_s: 63 });
    expect(p.tell()).toEqual({ step: 'listen', done: 8, total: 80, left_s: 63 }); // (and not nine times the 20 s)
    c.to(30);
    expect(p.tell().left_s).toBe(53);
    c.to(200);
    expect(p.tell().left_s).toBe(1);
    say(p, { step: 'listen', done: 16, total: 80, left_s: 'soon' });
    expect(p.tell().left_s).toBe(800);
  });

  it('comes in the job’s status while it runs, and /limits says so', async () => {
    const { call, send, until } = await start();
    expect((await (await call('/limits')).json()).progress).toBe(true);
    const { id } = await (await send([[png('tells sleep=1500'), 'a.png']])).json();
    let told;
    for (let i = 0; i < 100 && !(told?.step === 'read' && told.staff); i++) {
      told = (await (await call(`/jobs/${id}`)).json()).progress;
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(told).toMatchObject({ step: 'read', page: 1, pages: 1, turn: 1, count: [1, 1, 1], read: [0], staff: 1 });
    expect((await until(id, '203.0.113.1', ['done'])).progress).toBeUndefined();
  });
});

describe('the files, by MuseScore rules', () => {
  const limits = settings({}).limits;
  const part = (data: Buffer, filename = 'x') => ({ name: 'file', filename, data });

  it('knows a file by its first bytes, not by its name', () => {
    expect(fileType(pdf(''))).toBe('pdf');
    expect(fileType(png(''))).toBe('png');
    expect(fileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(fileType(wav(''))).toBe('wav');
    expect(fileType(Buffer.from('fLaC...'))).toBe('flac');
    expect(fileType(Buffer.from('ID3\x04'))).toBe('mp3');
    expect(fileType(Buffer.from([0xff, 0xfb, 0x90, 0x00]))).toBe('mp3'); // MPEG-1 layer III
    expect(fileType(Buffer.from([0xff, 0xfd, 0x90, 0x00]))).toBe(null); // layer II
    expect(fileType(Buffer.from('<?xml version="1.0"?>'))).toBe(null);
    expect(fileType(Buffer.from('PK\x03\x04'))).toBe(null);
  });

  it('reads a form as the browser sends it', async () => {
    const form = new FormData();
    form.append('engine', 'audiveris');
    form.append('file', new Blob([new Uint8Array(png('a'))]), 'página 1.png');
    form.append('file', new Blob([new Uint8Array(png('b\r\n--x'))]), 'b.png');
    const request = new Request('http://x/', { method: 'POST', body: form });
    const body = Buffer.from(await request.arrayBuffer());
    const parts = parseMultipart(body, request.headers.get('content-type')!);
    expect(parts.map((p) => [p.name, p.filename])).toEqual([['engine', undefined], ['file', 'página 1.png'], ['file', 'b.png']]);
    expect(parts[0].data.toString()).toBe('audiveris');
    expect(parts[2].data.equals(png('b\r\n--x'))).toBe(true);
    expect(() => parseMultipart(body, 'application/json')).toThrow(/multipart/);
  });

  it('takes one kind at a time, one PDF, up to 15 images of 75 MiB together, one audio file of 50 MiB', () => {
    expect(checkFiles([part(pdf(''))], limits).category).toBe('pdf');
    const code = (parts: ReturnType<typeof part>[], l = limits) => {
      try { checkFiles(parts, l); return 'ok'; } catch (e) { return (e as { code: string }).code; }
    };
    expect(code([part(pdf('')), part(png(''))])).toBe('mixed_file_types');
    expect(code([part(pdf('')), part(pdf(''))])).toBe('multiple_pdf_files');
    expect(code([part(wav('')), part(wav(''))])).toBe('too_many_audio_files');
    expect(code(Array.from({ length: 16 }, () => part(png(''))))).toBe('too_many_images');
    expect(code(Array.from({ length: 15 }, () => part(png(''))))).toBe('ok');
    expect(code([part(Buffer.from('hello'))])).toBe('unsupported_format');
    expect(code([part(png('')), part(png(''))], { ...limits, imagesMaxBytes: 12 })).toBe('combined_image_too_large');
    expect(code([part(pdf('xx'))], { ...limits, pdfMaxBytes: 5 })).toBe('file_too_large');
    expect(code([part(wav('xx'))], { ...limits, audioMaxBytes: 5 })).toBe('audio_file_too_large');
    expect(code([])).toBe('no_file');
    expect([limits.pdfMaxBytes, limits.imagesMaxBytes, limits.imagesMaxFiles, limits.audioMaxBytes]).toEqual([78643200, 78643200, 15, 52428800]);
  });

  it('names the result after the file, safely', () => {
    expect(resultName('C:\\Users\\x\\Ave Maria (coro).pdf', 'musicxml')).toBe('Ave Maria (coro).musicxml');
    expect(resultName('../../etc/passwd', 'mid')).toBe('passwd.mid');
    expect(resultName('', 'mxl')).toBe('score.mxl');
    expect(contentDisposition('Canção "1".mid')).toBe('attachment; filename="Can__o _1_.mid"; filename*=UTF-8\'\'Can%C3%A7%C3%A3o%20%221%22.mid');
  });
});

// Item L23t: the review of the service.
describe('a file made to do harm, or a page that goes away (L23t)', { timeout: 30_000 }, () => {
  /** A request written by hand: its headers, what is sent of its body, and the answer (or none, when it was given up). */
  const raw = (port: number, options: http.RequestOptions, body: Buffer | null, from = '203.0.113.50') => {
    const req = http.request({ host: '127.0.0.1', port, method: 'POST', path: '/jobs', ...options,
      headers: { 'x-forwarded-for': CF, 'cf-connecting-ip': from, 'content-type': 'multipart/form-data; boundary=b', ...options.headers } });
    const answer = new Promise<{ status: number; error?: string }>((resolve) => {
      req.on('response', (res) => { let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => resolve({ status: res.statusCode!, error: t ? JSON.parse(t).error : undefined })); });
      req.on('error', () => resolve({ status: 0 }));
    });
    if (body) req.write(body); else req.flushHeaders();
    return { req, answer };
  };
  const form = (text: string) => Buffer.from(`--b\r\ncontent-disposition: form-data; name="file"; filename="a.pdf"\r\n\r\n%PDF-1.7 ${text}\r\n--b--\r\n`);
  const soon = async (is: () => boolean) => { for (let i = 0; i < 200 && !is(); i++) await new Promise((r) => setTimeout(r, 25)); return is(); };

  it('takes no time over a very long name, and never cuts a letter in half', () => {
    const began = Date.now();
    expect(resultName('a' + ' '.repeat(300_000) + 'x.pdf', 'mid')).toBe('x.mid');
    expect(Date.now() - began).toBeLessThan(200);
    const long = resultName('a'.repeat(79) + '\u{20BB7}\u{20BB7}.pdf', 'mid');
    expect(long).toBe('a'.repeat(79) + '\u{20BB7}.mid');
    expect(() => contentDisposition(long)).not.toThrow();
    const part = (n: number) => Buffer.from(`--b\r\ncontent-disposition: form-data; name="file"; filename="${'x'.repeat(n)}"\r\n\r\nA\r\n--b--\r\n`);
    expect(parseMultipart(part(1000), 'multipart/form-data; boundary=b').length).toBe(1);
    expect(() => parseMultipart(part(20_000), 'multipart/form-data; boundary=b')).toThrow(/broken/);
  });

  it('cuts an upload which sends nothing or comes too slowly, and small files do not wait for slow large ones', async () => {
    const t = await start({ UPLOAD_IDLE_S: '0.6', UPLOADS_AT_ONCE: '1', SMALL_UPLOAD_BYTES: '1000' });
    const still = raw(t.port, { headers: { 'content-length': '5000' } }, null);
    await new Promise((r) => setTimeout(r, 100));
    expect(await raw(t.port, { headers: { 'content-length': '5000' } }, null, '203.0.113.51').answer).toEqual({ status: 503, error: 'busy' });
    expect((await t.send([[pdf('pages=1'), 'a.pdf']], '203.0.113.52')).status).toBe(202);
    expect(await still.answer).toEqual({ status: 408, error: 'too_slow' });
    // The place is free again
    const slow = await start({ UPLOAD_IDLE_S: '5', UPLOAD_GRACE_S: '0.5', UPLOAD_MIN_BYTES_PER_S: '1000' });
    const drip = raw(slow.port, { headers: { 'content-length': '5000' } }, Buffer.from('--b'));
    const more = setInterval(() => drip.req.write('x'), 100);
    expect((await drip.answer).error).toBe('too_slow');
    clearInterval(more);
    drip.req.destroy();
  });

  it('makes no job for a page closed before it knew of it', async () => {
    const t = await start();
    const body = form('pages=1 slowprobe=700');
    const { req, answer } = raw(t.port, { headers: { 'content-length': String(body.length) } }, body);
    req.end();
    expect(await soon(() => fs.readdirSync(t.work).length === 1)).toBe(true);
    req.destroy();
    await answer;
    expect(await soon(() => fs.readdirSync(t.work).length === 0)).toBe(true);
    expect(t.service.jobs.all.size).toBe(0);
    expect((await (await t.call('/limits', { from: '203.0.113.50' })).json()).today.jobs).toBe(0);
  });

  it('logs the kind of an error and its place, never what the page says nor the name of a folder', async () => {
    const t = await start();
    const a = await (await t.send([[pdf('exit=1 says'), 'Minha Valsa.pdf']])).json();
    await t.until(a.id, '203.0.113.1', ['failed']);
    expect(await soon(() => t.lines.some((l) => l.includes('exit 1')))).toBe(true);
    const log = t.lines.join('\n');
    expect(log).toContain('exit 1: ValueError at writer.py:12');
    expect(log).not.toContain('Valsa');
    expect(log).not.toContain(a.id);
    expect(whatFailed('Traceback (most recent call last):\n  File "/app/mt3_run.py", line 20, in main\n    x\nsoundfile.LibsndfileError: Error opening \'/work/abc/tmp/audio.wav\'')).toBe('LibsndfileError at mt3_run.py:20');
    expect(whatFailed('java.lang.IllegalStateException: Minha Valsa')).toBe('IllegalStateException');
    expect(whatFailed('Found title: Minha Valsa')).toBe('no error named');
  });

  it('gives the programs no token of the service', async () => {
    process.env.FEEDBACK_TOKEN = 'segredo-de-teste';
    try {
      const t = await start();
      for (const [name, want] of [['FEEDBACK_TOKEN', ''], ['HOMR_TITLE', '1']]) {
        const a = await (await t.send([[pdf(`env=${name}`), 'a.pdf']])).json();
        await t.until(a.id, '203.0.113.1', ['done']);
        expect(await (await t.call(`/jobs/${a.id}/result`)).text()).toContain(`env="${want}"`);
      }
    } finally { delete process.env.FEEDBACK_TOKEN; }
  });

  it('sweeps a folder nobody needs any more, and keeps those of the jobs there are', async () => {
    const t = await start({ SWEEP_S: '0.2' });
    fs.mkdirSync(path.join(t.work, 'left-behind'));
    const a = await (await t.send([[pdf('sleep=700'), 'a.pdf']])).json();
    const b = await (await t.send([[pdf(''), 'b.pdf']], '203.0.113.2')).json();
    expect(await soon(() => !fs.readdirSync(t.work).includes('left-behind'))).toBe(true);
    expect(fs.readdirSync(t.work).sort()).toEqual([a.id, b.id].sort());
    for (const [j, from] of [[a, '203.0.113.1'], [b, '203.0.113.2']] as const) {
      await t.until(j.id, from, ['done']);
      expect((await t.call(`/jobs/${j.id}/result`, { from })).status).toBe(200);
    }
  });

  it('looks into two files at a time, however many come together', async () => {
    const t = await start();
    const began = Date.now();
    const sent = await Promise.all([1, 2, 3].map((n) => t.send([[png('slowprobe=1000'), 'a.png']], `203.0.113.${n}`)));
    expect(sent.map((r) => r.status)).toEqual([202, 202, 202]);
    expect(Date.now() - began).toBeGreaterThan(2000);
  });

  it('answers an address that is not one', async () => {
    const t = await start();
    const { req, answer } = raw(t.port, { method: 'GET', path: '//' }, null);
    req.end();
    expect(await answer).toEqual({ status: 404, error: 'not_found' });
  });
});

describe('who is asking', () => {
  it('trusts the address Cloudflare gives only when Cloudflare is the one connecting', () => {
    expect(clientAddress('10.0.1.5', { 'x-forwarded-for': CF, 'cf-connecting-ip': '198.51.100.7' })).toEqual({ address: '198.51.100.7', viaCloudflare: true, local: false });
    // Someone reaching the VPS directly, with a made-up header
    expect(clientAddress('10.0.1.5', { 'x-forwarded-for': '198.51.100.9, 198.51.100.8', 'cf-connecting-ip': '1.2.3.4' })).toEqual({ address: '198.51.100.8', viaCloudflare: false, local: false });
    expect(clientAddress('::ffff:198.51.100.8', { 'cf-connecting-ip': '1.2.3.4' }).viaCloudflare).toBe(false);
    expect(clientAddress('127.0.0.1', {}).local).toBe(true);
    expect(clientAddress('10.0.1.5', { 'x-forwarded-for': '2400:cb00::1', 'cf-connecting-ip': '2001:db8::1' }).viaCloudflare).toBe(true);
  });

  it('counts an IPv6 address by its /64, and keeps only a keyed hash', () => {
    expect(addressPrefix('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(addressPrefix('2001:db8::5')).toBe('2001:db8:0:0::/64');
    expect(addressPrefix('198.51.100.7')).toBe('198.51.100.7');
    const key = addressKeyer(Buffer.alloc(32, 1));
    expect(key('2001:db8:1:2::9')).toBe(key('2001:db8:1:2:ffff::1'));
    expect(key('198.51.100.7')).not.toContain('198');
    expect(key('198.51.100.7')).not.toBe(addressKeyer(Buffer.alloc(32, 2))('198.51.100.7'));
  });
});

// Each job starts two Node processes (the stand-in probe and runner): with the whole suite running at once, Windows takes
// over 5 s for the five jobs of a test.
describe('the service', { timeout: 30_000 }, () => {
  it('runs one conversion at a time; the second person sees their place, and the files are gone after', async () => {
    const t = await start();
    const a = await (await t.send([[pdf('pages=2 sleep=2000'), 'Hino.pdf']], '203.0.113.1')).json();
    const b0 = await t.send([[pdf('pages=3'), 'b.pdf']], '203.0.113.2');
    expect(b0.status).toBe(202);
    const b = await b0.json();
    const first = await t.until(a.id, '203.0.113.1', ['running']);
    expect(first.engine).toBe('homr');
    const second = await (await t.call(`/jobs/${b.id}`, { from: '203.0.113.2' })).json();
    expect(second).toMatchObject({ state: 'queued', ahead: 1, pages: 3, units: 3 });
    expect(second.wait_s).toBeGreaterThan(0);
    expect(t.service.jobs.line.length).toBe(1);
    const done = await t.until(a.id, '203.0.113.1', ['done']);
    expect(done.result).toMatchObject({ name: 'Hino.musicxml', deleted: false });
    expect(done.stats).toMatchObject({ peak_mb: 50, wall_s: 0.5, cpu_s: 0.5 });
    // The input is deleted when the conversion ends; the result when it is downloaded.
    expect(fs.readdirSync(path.join(t.work, a.id))).not.toContain('in');
    const r = await t.call(`/jobs/${a.id}/result`, { from: '203.0.113.1' });
    expect(r.headers.get('content-disposition')).toContain('filename="Hino.musicxml"');
    expect(r.headers.get('content-type')).toBe('application/vnd.recordare.musicxml+xml');
    expect(await r.text()).toBe('<score engine="homr" inputs="1"/>');
    await t.until(b.id, '203.0.113.2', ['done']);
    expect((await t.call(`/jobs/${b.id}/result`, { from: '203.0.113.2' })).status).toBe(200);
    // The folder goes after the download ends; on a busy computer that can take more than 100 ms (L23d)
    for (let i = 0; i < 50 && fs.readdirSync(t.work).length > 0; i++) await new Promise((r2) => setTimeout(r2, 100));
    expect(fs.readdirSync(t.work)).toEqual([]);
    expect((await t.call(`/jobs/${a.id}/result`, { from: '203.0.113.1' })).status).toBe(410);
  });

  it('takes one conversion at a time per address, and a number of conversions and pages a day', async () => {
    const t = await start({ ACTIVE_PER_ADDRESS: '1', DAILY_JOBS: '2', DAILY_UNITS: '5' });
    const a = await (await t.send([[pdf('pages=1 sleep=5000'), 'a.pdf']])).json();
    const again = await t.send([[pdf('pages=1'), 'b.pdf']]);
    expect(again.status).toBe(429);
    expect((await again.json()).error).toBe('one_at_a_time');
    expect((await t.call(`/jobs/${a.id}`, { method: 'DELETE' })).status).toBe(200);
    // Four pages more than the five of the day: refused after reading them, with what is left.
    const big = await t.send([[pdf('pages=5'), 'c.pdf']]);
    expect(big.status).toBe(429);
    expect(await big.json()).toMatchObject({ error: 'daily_limit', units_left: 4, units: 5 });
    const b = await (await t.send([[pdf('pages=1'), 'd.pdf']])).json();
    await t.until(b.id, '203.0.113.1', ['done']);
    const third = await t.send([[pdf('pages=1'), 'e.pdf']]);
    expect(third.status).toBe(429);
    const why = await third.json();
    expect(why).toMatchObject({ error: 'daily_limit', jobs: 2, jobs_left: 0 });
    expect(Date.parse(why.resets_at)).toBeGreaterThan(Date.now());
    // Another address is not affected.
    expect((await t.send([[pdf('pages=1'), 'f.pdf']], '203.0.113.9')).status).toBe(202);
    const limits = await (await t.call('/limits')).json();
    expect(limits.today).toMatchObject({ jobs: 2, jobs_left: 0 });
    expect(limits.pdf.max_pages).toEqual({ homr: 10, audiveris: 50 });
  });

  it('refuses more pages, longer music and larger files than the VPS takes, and what is not PDF, image or audio', async () => {
    const t = await start({ BODY_MAX_BYTES: String(4096), DAILY_UNITS: '100' });
    const tooMany = await t.send([[pdf('pages=11'), 'a.pdf']]);
    expect(tooMany.status).toBe(422);
    expect(await tooMany.json()).toMatchObject({ error: 'too_many_pages', max_pages: 10, pages: 11 });
    const viaAudiveris = await t.send([[pdf('pages=11'), 'a.pdf']], '203.0.113.3', 'audiveris');
    expect(viaAudiveris.status).toBe(202);
    const long = await t.send([[wav('seconds=601'), 'a.wav']], '203.0.113.4');
    expect(await long.json()).toMatchObject({ error: 'too_long', max_seconds: 600 });
    expect((await (await t.send(Array.from({ length: 11 }, (_, i) => [png('w=10'), `${i}.png`] as [Buffer, string]), '203.0.113.5')).json()).error).toBe('too_many_pages');
    expect((await (await t.send([[png('w=9000 h=9000'), 'a.png']], '203.0.113.5')).json()).error).toBe('image_too_large');
    const text = await t.send([[Buffer.from('<score-partwise/>'), 'a.musicxml']], '203.0.113.6');
    expect(text.status).toBe(415);
    expect((await text.json()).error).toBe('unsupported_format');
    expect((await (await t.send([[wav('seconds=10'), 'a.wav']], '203.0.113.6', 'homr')).json()).error).toBe('bad_engine');
    expect((await (await t.send([[pdf('broken'), 'a.pdf']], '203.0.113.6')).json()).error).toBe('invalid_file');
    const huge = await t.send([[Buffer.concat([pdf(''), Buffer.alloc(5000)]), 'a.pdf']], '203.0.113.7');
    expect(huge.status).toBe(413);
    expect((await huge.json()).error).toBe('body_too_large');
    // Nothing refused stays on the disk (only the job sent to Audiveris).
    expect(fs.readdirSync(t.work).length).toBeLessThanOrEqual(1);
  });

  it('cancels, stops what takes too long, says when no music was found, and deletes the files each time', async () => {
    const t = await start({ TIMEOUT_MIN_S: '0.3', TIMEOUT_FACTOR: '0.1' });
    const a = await (await t.send([[pdf('sleep=5000'), 'a.pdf']], '203.0.113.1')).json();
    await t.until(a.id, '203.0.113.1', ['failed']).then((j) => expect(j.error.code).toBe('timeout'));
    // (item L51: one that goes on saying what it reads is not stopped at its limit, but it is at three times that)
    const slow = await start({ TIMEOUT_MIN_S: '1.2', TIMEOUT_FACTOR: '0.1', TIMEOUT_MOVING: '3' });
    const reads = await (await slow.send([[pdf('tells again=50 sleep=2000'), 'a.pdf']], '203.0.113.1')).json();
    await slow.until(reads.id, '203.0.113.1', ['done']);
    const quiet = await (await slow.send([[pdf('tells sleep=2000'), 'a.pdf']], '203.0.113.1')).json();
    await slow.until(quiet.id, '203.0.113.1', ['failed']).then((j) => expect(j.error.code).toBe('timeout'));
    const endless = await (await slow.send([[pdf('tells again=50 sleep=20000'), 'a.pdf']], '203.0.113.1')).json();
    await slow.until(endless.id, '203.0.113.1', ['failed']).then((j) => expect(j.error.code).toBe('timeout'));
    const t2 = await start();
    const b = await (await t2.send([[pdf('sleep=5000'), 'a.pdf']], '203.0.113.1')).json();
    await t2.until(b.id, '203.0.113.1', ['running']);
    // A second conversion waits; the first is cancelled while it runs: the second starts once the program is gone (L23q)
    const behind = await (await t2.send([[pdf('pages=1'), 'c.pdf']], '203.0.113.9')).json();
    expect(await (await t2.call(`/jobs/${b.id}`, { method: 'DELETE' })).json()).toMatchObject({ state: 'cancelled' });
    const again = await t2.send([[pdf('pages=1 sleep=10'), 'again.pdf']], '203.0.113.1');
    expect(again.status).toBe(202);
    const againId = (await again.json()).id;
    await t2.until(behind.id, '203.0.113.9', ['done']);
    await t2.until(againId, '203.0.113.1', ['done']);
    for (const [id, from] of [[behind.id, '203.0.113.9'], [againId, '203.0.113.1']]) await (await t2.call(`/jobs/${id}/result`, { from })).text();
    const c = await (await t2.send([[pdf('exit=2'), 'a.pdf']], '203.0.113.2')).json();
    expect((await t2.until(c.id, '203.0.113.2', ['failed'])).error.code).toBe('dont_recognize_notes');
    const d = await (await t2.send([[pdf('exit=1'), 'a.pdf']], '203.0.113.3')).json();
    expect((await t2.until(d.id, '203.0.113.3', ['failed'])).error.code).toBe('conversion_failed');
    await new Promise((r) => setTimeout(r, 300));
    expect(fs.readdirSync(t.work)).toEqual([]);
    expect(fs.readdirSync(t2.work)).toEqual([]);
  });

  it('keeps a line of at most QUEUE_MAX, and drops a waiting job nobody asks about', async () => {
    // (2 s before a waiting job counts as abandoned: with 0.2 s, on a busy computer b already did when c came, L23p)
    const t = await start({ QUEUE_MAX: '1', ABANDON_S: '2' });
    const a = await (await t.send([[pdf('sleep=4000'), 'a.pdf']], '203.0.113.1')).json();
    await t.until(a.id, '203.0.113.1', ['running']);
    const b = await (await t.send([[pdf(''), 'b.pdf']], '203.0.113.2')).json();
    const full = await t.send([[pdf(''), 'c.pdf']], '203.0.113.3');
    expect(full.status).toBe(503);
    expect((await full.json()).error).toBe('queue_full');
    // Nobody asks about b while a runs: when a ends, b is dropped.
    await t.until(a.id, '203.0.113.1', ['done']);
    await new Promise((r) => setTimeout(r, 100));
    expect(await (await t.call(`/jobs/${b.id}`, { from: '203.0.113.2' })).json()).toMatchObject({ state: 'cancelled', reason: 'abandoned' });
    // ... and its folder goes with it (L23s): the files do not stay on the VPS
    expect(fs.readdirSync(t.work)).not.toContain(b.id);
  });

  it('converts audio that is not piano with MT3, by the minute, and not a PDF', async () => {
    const t = await start({ DAILY_UNITS: '100' });
    const a = await (await t.send([[wav('seconds=150'), 'coro.wav']], '203.0.113.1', 'mt3')).json();
    expect(a).toMatchObject({ engine: 'mt3', kind: 'audio', units: 3, seconds: 150 });
    // (1 s to start, as these tests set it, and 2 s for each second of audio)
    expect(a.estimate_s).toBe(301);
    const done = await t.until(a.id, '203.0.113.1', ['done']);
    expect(done.result.name).toBe('coro.mid');
    expect(await (await t.call(`/jobs/${a.id}/result`, { from: '203.0.113.1' })).text()).toBe('<score engine="mt3" inputs="1"/>');
    expect((await (await t.send([[pdf(''), 'a.pdf']], '203.0.113.2', 'mt3')).json()).error).toBe('bad_engine');
    const limits = await (await t.call('/limits')).json();
    expect(limits.seconds).toMatchObject({ start: 1, mt3_per_audio_second: 2, transkun_per_audio_second: 2 });
  });

  it('takes the instruments chosen for an audio only from its list, tells the program and says what came of them (L41b)', async () => {
    // (a value of the service's own environment is no one's choice)
    const own = process.env.INSTRUMENTS;
    process.env.INSTRUMENTS = 'tuba';
    try {
      const t = await start({ DAILY_JOBS: '100' });
      expect((await (await t.call('/limits')).json()).instruments).toEqual({ names: INSTRUMENTS, max: 15 });
      let n = 0;
      const ask = async (audio: string, engine: string, ...said: (string | Blob)[]) => {
        const from = `203.0.113.${++n}`;
        const form = new FormData();
        form.append('engine', engine);
        for (const s of said) typeof s === 'string' ? form.append('instruments', s) : form.append('instruments', s, 'a.wav');
        form.append('file', new Blob([new Uint8Array(wav(audio))]), 'a.wav');
        const r = await t.call('/jobs', { method: 'POST', body: form, from });
        const body = await r.json();
        if (r.status !== 202) return [r.status, body.error];
        const job = await t.until(body.id, from, ['done']);
        return [await (await t.call(`/jobs/${body.id}/result`, { from })).text(), job.instruments];
      };
      const wrote = (names: string) => `<score engine="mt3" inputs="1" env="${names}"/>`;
      expect(await ask('env=INSTRUMENTS chose=used', 'mt3')).toEqual([wrote(''), undefined]);
      expect(await ask('env=INSTRUMENTS chose=used', 'mt3', '')).toEqual([wrote(''), undefined]);
      expect(await ask('env=INSTRUMENTS chose=used out=7', 'mt3', 'cello,violin')).toEqual([wrote('violin,cello'), { used: true, left_out: 7 }]);
      expect(await ask('env=INSTRUMENTS chose=aside', 'mt3', 'drums')).toEqual([wrote('drums'), { used: false }]);
      // (a program that says nothing of it did not use it)
      expect(await ask('env=INSTRUMENTS', 'mt3', 'drums')).toEqual([wrote('drums'), { used: false }]);
      const no = [422, 'bad_instruments'];
      for (const bad of ['kazoo', 'violin,', ',', 'violin;rm -rf /', 'violin\ncello', ' violin', 'Violin', '__proto__', '\u0000', 'violin,'.repeat(100_000), INSTRUMENTS.join(',')]) expect(await ask('', 'mt3', bad)).toEqual(no);
      expect(await ask('', 'mt3', 'violin', 'cello')).toEqual(no);
      expect(await ask('', 'mt3', new Blob(['violin']))).toEqual(no);
      expect(await ask('', 'transkun', 'violin')).toEqual(no);
      expect(await ask('', 'basicpitch', 'voice')).toEqual(no);
      // (it still answers, and its log does not say which they were)
      expect((await t.call('/health')).status).toBe(200);
      expect(t.lines.filter((l) => /instruments chosen \(used\)/.test(l))).toHaveLength(1);
      expect(t.lines.filter((l) => /instruments chosen \(left aside\)/.test(l))).toHaveLength(2);
      expect(t.lines.join()).not.toMatch(/violin|cello|kazoo/);
    } finally {
      if (own === undefined) delete process.env.INSTRUMENTS;
      else process.env.INSTRUMENTS = own;
    }
  });

  it('tells homr the meter a conversion goes on in, written only as a meter, and reads no title then (L43c)', async () => {
    const own = process.env.HOMR_TIMES;
    process.env.HOMR_TIMES = '7/8'; // (a value of the service's own environment is no one's)
    try {
      const t = await start({ DAILY_JOBS: '100' });
      expect((await (await t.call('/limits')).json()).continues).toBe(true);
      let n = 0;
      const ask = async (page: string, engine: string, ...said: (string | Blob)[]) => {
        const from = `203.0.113.${++n}`;
        const form = new FormData();
        form.append('engine', engine);
        for (const s of said) typeof s === 'string' ? form.append('times', s) : form.append('times', s, 'a.pdf');
        form.append('file', new Blob([new Uint8Array(engine === 'homr' ? pdf(page) : wav(page))]), 'a');
        const r = await t.call('/jobs', { method: 'POST', body: form, from });
        const body = await r.json();
        if (r.status !== 202) return [r.status, body.error];
        await t.until(body.id, from, ['done']);
        return /env="([^"]*)"/.exec(await (await t.call(`/jobs/${body.id}/result`, { from })).text())?.[1];
      };
      expect(await ask('env=HOMR_TIMES', 'homr')).toBe('');
      expect(await ask('env=HOMR_TIMES', 'homr', '6/8,-,12/16')).toBe('6/8,-,12/16');
      expect(await ask('env=HOMR_TITLE', 'homr')).toBe('1');
      expect(await ask('env=HOMR_TITLE', 'homr', '4/4')).toBe('0');
      const no = [422, 'bad_times'];
      for (const bad of ['', '6/8,', ',', '6', '6/8;rm -rf /', '6/8\n', ' 6/8', '123/4', '../..', '4/4,'.repeat(200) + '4/4']) expect(await ask('', 'homr', bad)).toEqual(no);
      expect(await ask('', 'homr', '6/8', '6/8')).toEqual(no);
      expect(await ask('', 'homr', new Blob(['6/8']))).toEqual(no);
      expect(await ask('', 'mt3', '6/8')).toEqual(no);
    } finally {
      if (own === undefined) delete process.env.HOMR_TIMES;
      else process.env.HOMR_TIMES = own;
    }
  });

  it('tells homr that the app knows of the parts after a score, written only as homr says it (L59)', async () => {
    const own = process.env.HOMR_SCORE;
    process.env.HOMR_SCORE = '9:9'; // (a value of the service's own environment is no one's)
    try {
      const t = await start({ DAILY_JOBS: '100' });
      let n = 0;
      const ask = async (engine: string, ...said: (string | Blob)[]) => {
        const from = `203.0.113.${++n}`;
        const form = new FormData();
        form.append('engine', engine);
        for (const s of said) typeof s === 'string' ? form.append('score', s) : form.append('score', s, 'a.pdf');
        form.append('file', new Blob([new Uint8Array(engine === 'homr' ? pdf('env=HOMR_SCORE') : wav(''))]), 'a');
        const r = await t.call('/jobs', { method: 'POST', body: form, from });
        const body = await r.json();
        if (r.status !== 202) return [r.status, body.error];
        await t.until(body.id, from, ['done']);
        return /env="([^"]*)"/.exec(await (await t.call(`/jobs/${body.id}/result`, { from })).text())?.[1];
      };
      expect(await ask('homr')).toBe(''); // (an app from before: every page is converted, as it was)
      for (const good of ['0', '0+', '44:20', '44:20:12+']) expect(await ask('homr', good)).toBe(good);
      const no = [422, 'bad_times'];
      for (const bad of ['', '+', '44:', '44:20:1:1', '0;rm -rf /', '0\n', ' 0', '123456', '1'.repeat(30)]) expect(await ask('homr', bad)).toEqual(no);
      expect(await ask('homr', '0', '0')).toEqual(no);
      expect(await ask('homr', new Blob(['0']))).toEqual(no);
      expect(await ask('mt3', '0')).toEqual(no);
    } finally {
      if (own === undefined) delete process.env.HOMR_SCORE;
      else process.env.HOMR_SCORE = own;
    }
  });

  it('reads the instruments chosen each once, in the order of the list, at most fifteen and the drums (L41b)', () => {
    expect(instrumentsIn('')).toEqual([]);
    expect(instrumentsIn('drums,violin,violin')).toEqual(['violin', 'drums']);
    const pitched = INSTRUMENTS.filter((i) => i !== 'drums');
    expect(instrumentsIn([...pitched.slice(0, MOST_INSTRUMENTS), 'drums'].join(','))).toHaveLength(MOST_INSTRUMENTS + 1);
    expect(instrumentsIn(pitched.slice(0, MOST_INSTRUMENTS + 1).join(','))).toBeNull();
    expect(instrumentsIn('x'.repeat(INSTRUMENTS_MAX_BYTES + 1))).toBeNull();
    for (const strange of [undefined, null, 3, ['violin']]) expect(instrumentsIn(strange)).toBeNull();
  });

  it('converts a solo voice with Basic Pitch, in the audio lane, by the minute (L23k2)', async () => {
    const t = await start({ DAILY_UNITS: '100' });
    const a = await (await t.send([[wav('seconds=90'), 'canto.wav']], '203.0.113.1', 'basicpitch')).json();
    expect(a).toMatchObject({ engine: 'basicpitch', kind: 'audio', units: 2, seconds: 90 });
    // (1 s to start, as these tests set it, and 0.15 s for each second of audio)
    expect(a.estimate_s).toBe(15);
    await t.until(a.id, '203.0.113.1', ['done']);
    expect(await (await t.call(`/jobs/${a.id}/result`, { from: '203.0.113.1' })).text()).toBe('<score engine="basicpitch" inputs="1"/>');
    expect((await (await t.send([[png('w=10'), 'a.png']], '203.0.113.2', 'basicpitch')).json()).error).toBe('bad_engine');
    expect((await (await t.call('/limits')).json()).seconds).toMatchObject({ basicpitch_per_audio_second: 0.15 });
    expect(LANES.basicpitch).toBe('audio');
  });

  it('runs a photo beside a long audio file when their memory fits, and keeps each lane in order (L23h2)', async () => {
    const t = await start({ DAILY_UNITS: '100' });
    const long = await (await t.send([[wav('seconds=300 sleep=4000'), 'banda.wav']], '203.0.113.1', 'mt3')).json();
    await t.until(long.id, '203.0.113.1', ['running']);
    // A photo does not wait for MT3: homr and MT3 fit together (1600 + 1300 MB of 2900)
    const photo = await (await t.send([[png('w=10'), 'foto.png']], '203.0.113.2')).json();
    const p = await t.until(photo.id, '203.0.113.2', ['running', 'done']);
    expect(p.state === 'running' || p.state === 'done').toBe(true);
    // Piano waits for MT3 (one audio at a time), and says so
    const piano = await (await t.send([[wav('seconds=30'), 'piano.wav']], '203.0.113.3')).json();
    const waiting = await (await t.call(`/jobs/${piano.id}`, { from: '203.0.113.3' })).json();
    expect(waiting).toMatchObject({ state: 'queued', engine: 'transkun' });
    expect(waiting.ahead).toBeGreaterThanOrEqual(1);
    expect(waiting.wait_s).toBeGreaterThan(550);
    const health = await (await t.call('/health')).json();
    expect(health.audio).toMatchObject({ queued: 1, running: 1 });
    expect(health.score.wait_s).toBeLessThan(health.audio.wait_s);
    await t.until(piano.id, '203.0.113.3', ['done']);
    expect((await (await t.call(`/jobs/${long.id}`, { from: '203.0.113.1' })).json()).state).toBe('done');
  });

  it('answers only what came through Cloudflare, and browsers only from the app', async () => {
    const t = await start();
    const direct = await fetch(`http://127.0.0.1:${t.port}/limits`);
    expect(direct.status).toBe(403);
    expect((await direct.json()).error).toBe('not_through_cloudflare');
    const health = await fetch(`http://127.0.0.1:${t.port}/health`);
    expect(await health.json()).toEqual({ ok: true, queued: 0, running: 0, score: { queued: 0, running: 0, wait_s: 0 }, audio: { queued: 0, running: 0, wait_s: 0 }, voice: { by: 'basicpitch', why: 'off' }, others: { by: 'mt3', why: 'memory' }, beats: { by: 'before', why: 'off' } });
    const app = await t.call('/limits', { origin: 'https://app.melodraft.com' });
    expect(app.headers.get('access-control-allow-origin')).toBe('https://app.melodraft.com');
    expect(app.headers.get('cache-control')).toBe('no-store');
    const other = await t.send([[pdf(''), 'a.pdf']], '203.0.113.1', undefined, 'https://example.com');
    expect(other.status).toBe(403);
    expect(other.headers.get('access-control-allow-origin')).toBe(null);
    const pre = await t.call('/jobs', { method: 'OPTIONS', origin: 'http://localhost:5174', headers: { 'access-control-request-method': 'POST' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-methods')).toBe('GET, POST, DELETE');
    const info = await (await t.call('/')).json();
    expect(info.engines.map((e: { name: string; license: string }) => `${e.name} ${e.license}`)).toEqual(['homr AGPL-3.0', 'Audiveris AGPL-3.0', 'Transkun MIT', 'MT3 Apache-2.0 (MT3), MIT (MR-MT3)', 'YourMT3+ Apache-2.0', 'Basic Pitch Apache-2.0', 'GAME MIT (code), CC BY-NC-SA 4.0 (weights)', 'Beat This! MIT']);
    expect(info.source).toMatch(/^https:\/\/github\.com\/maxueljunior\/MelodraftScore\/tree\/main\/tools\/leve\/conversao\/servico$/);
    expect((await t.call('/jobs/AAAAAAAAAAAAAAAAAAAAAA')).status).toBe(404);
  });
});

describe('the two lanes (L23h2)', () => {
  const s = settings({ START_S: '15' });
  let id = 0;
  const job = (engine: string, more: Record<string, unknown> = {}): Job => ({ id: String(++id), key: String(id), engine,
    category: engine === 'homr' || engine === 'audiveris' ? 'pdf' : 'audio', pages: 1, seconds: 60, ...more });

  it('starts a score and an audio file together only when their memory fits, and keeps the order of each lane', () => {
    let now = 0;
    const jobs = new Jobs(s, () => now);
    const mt3 = jobs.add(job('mt3', { seconds: 600 }));
    const transkun = jobs.add(job('transkun'));
    const homr = jobs.add(job('homr', { pages: 2 }));
    expect(jobs.takeNext()).toEqual([mt3, homr]);
    // (homr ends first, but Transkun could not have run beside it either)
    expect(jobs.wait(transkun)).toEqual({ ahead: 2, wait_s: 1215 });
    jobs.finish(homr, 'done');
    // Transkun and homr do not fit together (2000 + 1600 of 2900): a PDF sent while Transkun runs waits for it
    jobs.finish(mt3, 'done');
    expect(jobs.takeNext()).toEqual([transkun]);
    const pdf = jobs.add(job('homr'));
    const audiveris = jobs.add(job('audiveris'));
    expect(jobs.takeNext()).toEqual([]);
    expect(jobs.wait(pdf)).toEqual({ ahead: 1, wait_s: Math.round(15 + 60 * 2) });
    // (Audiveris doesn't fit beside Transkun either (L23q: 2000 + 1000), and goes after the PDF in its lane)
    expect(jobs.wait(audiveris).ahead).toBe(2);
    now += 100_000;
    expect(jobs.takeNext()).toEqual([]);
    jobs.finish(transkun, 'done');
    expect(jobs.takeNext()).toEqual([pdf]);
    // (the PDF runs alone, so with its title (L23m): an audio file sent now would wait for it)
    expect(jobs.lanes()).toEqual({ score: { queued: 1, running: 1, wait_s: 38 + 28 }, audio: { queued: 0, running: 0, wait_s: 38 } });
  });

  it('reads the title of a page only when its memory fits beside what runs, and an audio file waits for it then (L23m)', () => {
    const jobs = new Jobs(s, () => 0);
    // Alone, or beside Basic Pitch (2000 + 900 of 2900): with the title
    const alone = jobs.add(job('homr'));
    expect(jobs.takeNext()).toEqual([alone]);
    expect(alone.title).toBe(true);
    // MT3 does not fit beside homr with the title (2000 + 1300): it waits for it
    const mt3 = jobs.add(job('mt3'));
    expect(jobs.takeNext()).toEqual([]);
    jobs.finish(alone, 'done');
    expect(jobs.takeNext()).toEqual([mt3]);
    // A photo sent while MT3 runs does not wait: it goes without the title (1600 + 1300)
    const photo = jobs.add(job('homr'));
    expect(jobs.takeNext()).toEqual([photo]);
    expect(photo.title).toBe(false);
    jobs.finish(mt3, 'done');
    jobs.finish(photo, 'done');
    const voice = jobs.add(job('basicpitch'));
    expect(jobs.takeNext()).toEqual([voice]);
    const page = jobs.add(job('homr'));
    expect(jobs.takeNext()).toEqual([page]);
    expect(page.title).toBe(true);
  });

  it('tells the wait by the line played forward: homr with its title keeps MT3 waiting, and says so (L23q)', () => {
    const jobs = new Jobs(s, () => 0);
    const page = jobs.add(job('homr', { pages: 2 }));
    const mt3 = jobs.add(job('mt3', { seconds: 30 }));
    // Before either starts: the page will run with its title (2000 + 1300 of 2900), so MT3 is told it waits for it
    expect(jobs.wait(mt3)).toEqual({ ahead: 1, wait_s: 15 + 2 * 23 });
    expect(jobs.takeNext()).toEqual([page]);
    expect(jobs.wait(mt3)).toEqual({ ahead: 1, wait_s: 15 + 2 * 23 });
  });

  it('tells no one to wait for a page that was closed, and gives it back its place if it asks again (L23q)', () => {
    let now = 0;
    const jobs = new Jobs({ ...s, abandonS: 180, limits: { ...s.limits, queueMax: 2 } }, () => now);
    const running = jobs.add(job('transkun', { seconds: 100 }));
    expect(jobs.takeNext()).toEqual([running]);
    const closed = jobs.add(job('mt3', { seconds: 60 }));
    now = 60_000;
    const later = jobs.add(job('basicpitch', { seconds: 60 }));
    expect(jobs.wait(later).ahead).toBe(2);
    now = 200_000; // closed: 200 s without a question; later asked 140 s ago
    expect(jobs.wait(later)).toEqual({ ahead: 1, wait_s: 20 });
    expect(jobs.lanes().audio.queued).toBe(1);
    expect(() => jobs.admit('someone')).not.toThrow(); // (the line has room: the closed one doesn't count)
    // Past its estimate, what runs is taken as ending in a tenth of the time it took, not in a second
    expect(jobs.left(running)).toBe(20);
    // The closed page asks again before its turn: its place is back
    closed.lastSeen = now;
    expect(jobs.wait(later).ahead).toBe(2);
    jobs.finish(running, 'done');
    expect(jobs.takeNext()).toEqual([closed]);
  });

  it('frees the lane of a cancelled conversion only when its program is gone (L23q)', () => {
    const jobs = new Jobs(s, () => 0);
    const piano = jobs.add(job('transkun'));
    expect(jobs.takeNext()).toEqual([piano]);
    const strings = jobs.add(job('mt3'));
    jobs.stop(piano);
    expect(piano.state).toBe('cancelled');
    // (its memory is still there)
    expect(jobs.takeNext()).toEqual([]);
    expect(jobs.wait(strings).wait_s).toBe(1);
    // Who cancelled may send another one already
    expect(jobs.active(piano.key)).toBe(0);
    jobs.finish(piano, 'cancelled');
    expect(jobs.takeNext()).toEqual([strings]);
  });

  it('lets go of a waiting file nobody asks about for half an hour, though its turn has not come (L23t)', () => {
    let now = 0;
    const jobs = new Jobs(s, () => now);
    const gone: unknown[] = [];
    (jobs as unknown as { onAbandoned: (job: unknown) => void }).onAbandoned = (job) => { gone.push(job); };
    const long = jobs.add(job('mt3', { seconds: 600 }));
    expect(jobs.takeNext()).toEqual([long]);
    const [closed, open] = [jobs.add(job('mt3')), jobs.add(job('mt3'))];
    now = 1_000_000; // (17 minutes: its place is still kept)
    open.lastSeen = now;
    expect(jobs.dropForgotten()).toBe(0);
    now = 1_800_000;
    expect(jobs.dropForgotten()).toBe(1);
    expect(gone).toEqual([closed]);
    expect([closed.state, closed.reason, jobs.line]).toEqual(['cancelled', 'abandoned', [open]]);
  });

  it('counts a minute begun of audio as a unit, for MT3 as for Transkun', () => {
    expect(Jobs.units({ engine: 'mt3', seconds: 61 })).toBe(2);
    expect(Jobs.units({ engine: 'transkun', seconds: 10 })).toBe(1);
    expect(Jobs.units({ engine: 'homr', pages: 3 })).toBe(3);
  });
});

describe('many people at once (L28)', { timeout: 30_000 }, () => {
  const s = settings({ START_S: '10', HOMR_PAGE_S: '20', SCORES_AT_ONCE: '3', MEMORY_BUDGET_MB: '11000', QUEUE_MAX: '100' });
  let id = 0;
  const job = (key: string, engine = 'homr', more: Record<string, unknown> = {}) => ({ id: String(++id), key, engine,
    category: engine === 'homr' ? 'image' : 'audio', pages: 1, seconds: 60, ...more });
  const error = (run: () => unknown) => { try { run(); return 'ok'; } catch (e) { const x = e as { code: string; extra?: { scope?: string } }; return x.extra?.scope ? `${x.code} ${x.extra.scope}` : x.code; } };
  const DEVICE = (n: number) => `device-number-${String(n).padStart(4, '0')}`;

  it('runs as many scores at once as it is told, with their titles, and an audio beside them', () => {
    const jobs = new Jobs(s, () => 0);
    const photos = ['a', 'b', 'c', 'd', 'e'].map((k) => jobs.add(job(k)));
    const audio = jobs.add(job('f', 'mt3'));
    const audio2 = jobs.add(job('g', 'mt3'));
    expect(jobs.takeNext()).toEqual([...photos.slice(0, 3), audio]);
    expect(photos.slice(0, 3).every((p) => (p as { title?: boolean }).title)).toBe(true);
    expect(jobs.wait(photos[3])).toEqual({ ahead: 3, wait_s: 30 });
    expect(jobs.wait(photos[4])).toEqual({ ahead: 3, wait_s: 30 });
    expect(jobs.wait(audio2)).toEqual({ ahead: 1, wait_s: 130 });
    jobs.finish(photos[1], 'done');
    expect(jobs.takeNext()).toEqual([photos[3]]);
  });

  it('never starts more than the memory takes, whatever the number says', () => {
    const jobs = new Jobs({ ...s, memory: { ...s.memory, budget: 4500 } }, () => 0);
    for (const k of ['a', 'b', 'c', 'd']) jobs.add(job(k));
    const audio = jobs.add(job('e', 'mt3'));
    const started = jobs.takeNext();
    expect(started.length).toBe(2);
    expect(started).not.toContain(audio);
    // (the audio waits for one photo, and is not left behind by those that came before it)
    jobs.finish(started[0], 'done');
    expect(jobs.takeNext().length).toBe(1);
  });

  it('takes turns: who sent ten does not go before who sent one, and still nobody waits for ever', () => {
    let now = 0;
    const jobs = new Jobs({ ...s, atOnce: { score: 1, audio: 1 } }, () => now);
    const ten = Array.from({ length: 10 }, () => jobs.add(job('ten')));
    expect(jobs.takeNext()).toEqual([ten[0]]);
    now = 1000;
    const one = jobs.add(job('one'));
    const other = jobs.add(job('other'));
    expect(jobs.wait(one).ahead).toBe(1);
    expect(jobs.wait(ten[1]).ahead).toBe(3);
    const order: unknown[] = [];
    let running: ReturnType<typeof job> = ten[0];
    for (let i = 0; i < 11; i++) { jobs.finish(running, 'done'); [running] = jobs.takeNext() as (typeof running)[]; order.push(running); }
    expect(order).toEqual([one, other, ...ten.slice(1)]);
    // Newcomers without end: the second file of one person goes before those who came ten minutes after it
    const crowd = new Jobs({ ...s, atOnce: { score: 1, audio: 1 } }, () => now);
    crowd.add(job('a'));
    const second = crowd.add(job('a'));
    now += 599_000;
    const early = crowd.add(job('b'));
    now += 2000;
    const late = crowd.add(job('c'));
    expect(crowd.line.slice(1)).toEqual([early, second, late]);
  });

  it('counts by device and, wider, by address; the app that sends no device, by address', () => {
    const jobs = new Jobs({ ...s, limits: { ...s.limits, activePerDevice: 2, dailyJobsPerDevice: 3, dailyUnitsPerDevice: 9, activePerAddress: 5, dailyJobs: 6, dailyUnits: 20 } }, () => 0);
    const send = (key: string, from: string, pages = 1) => error(() => { jobs.admit(key, from); jobs.checkUnits(key, pages, from); jobs.add(job(key, 'homr', { from, pages })); });
    const end = () => { for (const j of [...jobs.line]) jobs.finish(j, 'done'); };
    expect([send('d1', 'school'), send('d1', 'school'), send('d1', 'school')]).toEqual(['ok', 'ok', 'one_at_a_time']);
    end();
    expect([send('d1', 'school', 8), send('d1', 'school'), send('d1', 'home')]).toEqual(['daily_limit device', 'ok', 'daily_limit device']);
    // Another device of the same school goes on, up to the address's own ceiling
    expect([send('d2', 'school'), send('d3', 'school'), send('d4', 'school'), send('d5', 'school')]).toEqual(['ok', 'ok', 'ok', 'daily_limit address']);
    end();
    // Without a device: only the address counts
    expect(Array.from({ length: 7 }, () => send('old', 'old'))).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'one_at_a_time', 'one_at_a_time']);
    end();
    expect([send('old', 'old'), send('old', 'old')]).toEqual(['ok', 'daily_limit address']);
  });

  it('gives each person at least 40 files a day, and a class its own room', () => {
    const l = settings({}).limits;
    expect(l.dailyJobsPerDevice).toBeGreaterThanOrEqual(40);
    expect(l.dailyUnitsPerDevice / l.dailyJobsPerDevice).toBe(3);
    expect(l.activePerAddress).toBeGreaterThan(40);
    expect(l.requestsPerMinute).toBeGreaterThan(2 * l.activePerAddress * 40);
  });

  it('knows the device through the service, and takes the app that sends none or a made-up one by its address', async () => {
    const t = await start({ DAILY_JOBS_PER_DEVICE: '1', DAILY_JOBS: '3' });
    const send = async (device?: string, from = '203.0.113.1') => {
      const r = await t.send([[pdf('pages=1'), 'a.pdf']], from, undefined, undefined, device);
      const b = await r.json();
      return r.status === 202 ? 'ok' : `${b.error} ${b.scope}`;
    };
    expect([await send(DEVICE(1)), await send(DEVICE(1)), await send(DEVICE(1), '198.51.100.1')]).toEqual(['ok', 'daily_limit device', 'daily_limit device']);
    expect([await send(DEVICE(2)), await send('<b>'), await send(DEVICE(3)), await send()]).toEqual(['ok', 'ok', 'daily_limit address', 'daily_limit address']);
    const l = await (await t.call('/limits')).json();
    expect(l).toMatchObject({ per_device: { jobs_per_day: 1 }, per_address: { jobs_per_day: 3 }, at_once: { score: 1, audio: 1 }, today: { jobs_left: 0 } });
    expect(t.lines.join('\n')).not.toContain('device-number');
    const key = deviceKeyer(Buffer.alloc(32, 1));
    expect([key(undefined), key('short'), key('x'.repeat(65))]).toEqual([null, null, null]);
    expect(key(DEVICE(1))).not.toContain('device');
  });

  it('runs two at once for real, and the third is told its place', async () => {
    const t = await start({ SCORES_AT_ONCE: '2', MEMORY_BUDGET_MB: '6000' });
    const sent = [];
    for (const n of [1, 2, 3]) sent.push(await (await t.send([[png('sleep=3000'), 'a.png']], '203.0.113.1', undefined, undefined, DEVICE(n))).json());
    await t.until(sent[0].id, '203.0.113.1', ['running']);
    expect((await (await t.call(`/jobs/${sent[1].id}`)).json()).state).toBe('running');
    expect(await (await t.call(`/jobs/${sent[2].id}`)).json()).toMatchObject({ state: 'queued', ahead: 2 });
    for (const j of sent) await t.until(j.id, '203.0.113.1', ['done']);
  });

  it('stops a robot for the rest of the minute, and nobody else', async () => {
    const t = await start({ REQUESTS_PER_MINUTE: '20' });
    const codes = [];
    for (let i = 0; i < 45; i++) codes.push((await t.call('/limits')).status); // (more than two minutes' worth, should the minute turn)
    expect(codes).toContain(429);
    expect(codes.slice(0, 20)).not.toContain(429);
    expect((await t.call('/limits', { from: '203.0.113.2' })).status).toBe(200);
  });

  it('behind a tunnel believes only Cloudflare’s own header, and only from inside', () => {
    const ask = (socket: string, headers: Record<string, string>) => clientAddress(socket, headers, true);
    expect(ask('172.20.0.3', { 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '1.2.3.4, 198.51.100.7' })).toEqual({ address: '198.51.100.7', viaCloudflare: true, local: false });
    expect(ask('198.51.100.8', { 'cf-connecting-ip': '1.2.3.4' })).toEqual({ address: '198.51.100.8', viaCloudflare: false, local: false });
    expect(ask('172.20.0.3', { 'x-forwarded-for': CF })).toMatchObject({ viaCloudflare: false });
    expect(ask('127.0.0.1', {}).local).toBe(true);
    expect([settings({ REQUIRE_CLOUDFLARE: 'tunnel' }), settings({})].map((x) => [x.requireCloudflare, x.tunnel])).toEqual([[true, true], [true, false]]);
  });

  it('gives the feedback to who has the token, knowing only its SHA-256', async () => {
    const token = 'segredo-de-teste';
    const t = await start({ FEEDBACK_DIR: folder('feedback-'), FEEDBACK_READER_SHA256: createHash('sha256').update(token).digest('hex') });
    expect((await t.call('/feedback', { headers: { authorization: `Bearer ${token}` } })).status).toBe(200);
    expect((await t.call('/feedback', { headers: { authorization: 'Bearer errado' } })).status).toBe(404);
  });

  it('answers hundreds who wait without working the line out each time', () => {
    let now = 0;
    const jobs = new Jobs(s, () => now);
    const all = Array.from({ length: 400 }, (_, i) => jobs.add(job(`p${i}`)));
    jobs.takeNext();
    const began = Date.now();
    for (const j of all) jobs.status(j);
    expect(Date.now() - began).toBeLessThan(1000);
    const before = jobs.status(all[399]) as { wait_s: number; ahead: number };
    expect(before).toMatchObject({ ahead: 399, wait_s: 132 * 30 + 30 });
    now = 900;
    expect((jobs.status(all[399]) as { wait_s: number }).wait_s).toBe(before.wait_s - 1);
  });
});

describe('what went wrong, in words (L23g)', () => {
  const post = (t: Awaited<ReturnType<typeof start>>, body: unknown, from = '203.0.113.1', type = 'application/json') =>
    t.call('/feedback', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), from, origin: 'https://app.melodraft.com', headers: { 'content-type': type } });
  const kept = (dir: string) => fs.readdirSync(dir).flatMap((n) => fs.readFileSync(path.join(dir, n), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));

  it('keeps only the text, the kind, the converter, the language and the day', () => {
    const r = feedbackRecord(Buffer.from(JSON.stringify({
      texto: '  As colcheias\r\nsaíram\u0000 erradas\u202e\u009b31m\u2028 ', tipo: 'pdf', motor: 'homr', lingua: 'pt', nome: 'Ana', email: 'a@b.c', arquivo: 'x',
    })), Date.UTC(2026, 11, 20, 15, 4));
    expect(r).toEqual({ dia: '2026-12-20', tipo: 'pdf', motor: 'homr', lingua: 'pt', texto: 'As colcheias\nsaíram erradas31m' });
    expect(feedbackRecord(Buffer.from(JSON.stringify({ texto: 'x', tipo: '<b>', motor: 1 }))).tipo).toBe('outro');
    const code = (body: string) => { try { feedbackRecord(Buffer.from(body)); return 'ok'; } catch (e) { return (e as { code: string }).code; } };
    expect(code('{"texto":"   "}')).toBe('no_text');
    expect(code('[1]')).toBe('bad_request');
    expect(code('not json')).toBe('bad_request');
    expect(code(JSON.stringify({ texto: 'é'.repeat(3000) }))).toBe('ok');
    expect(code(JSON.stringify({ texto: 'é'.repeat(3001) }))).toBe('text_too_long');
  });

  it('takes it from the app, a few a day for each address, and gives it only with the token', async () => {
    const dir = folder('feedback-');
    // (the token is in a variable and the header is built from it, so check:exposed does not take the header for a leak)
    const token = 'segredo-de-teste';
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_PER_ADDRESS: '2', FEEDBACK_PER_DAY: '3', FEEDBACK_TOKEN: token });
    const pre = await t.call('/feedback', { method: 'OPTIONS', origin: 'https://app.melodraft.com', headers: { 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
    expect(pre.status).toBe(204);
    const ok = await post(t, { texto: 'Faltou a segunda pauta.', tipo: 'imagem', motor: 'homr', lingua: 'pt' });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.melodraft.com');
    expect((await post(t, { texto: 'De novo.', tipo: 'pdf', motor: 'audiveris', lingua: 'en' })).status).toBe(204);
    const third = await post(t, { texto: 'Mais uma.' });
    expect([third.status, (await third.json()).error]).toEqual([429, 'feedback_limit']);
    expect((await post(t, { texto: 'Outra pessoa.' }, '198.51.100.7')).status).toBe(204);
    const all = await post(t, { texto: 'Uma quarta, do dia.' }, '198.51.100.8');
    expect([all.status, (await all.json()).error]).toEqual([503, 'feedback_full']);
    const records = kept(dir);
    expect(records.map((r) => r.texto)).toEqual(['Faltou a segunda pauta.', 'De novo.', 'Outra pessoa.']);
    expect(Object.keys(records[0]).sort()).toEqual(['dia', 'lingua', 'motor', 'texto', 'tipo']);
    expect(JSON.stringify(records)).not.toMatch(/203\.0\.113|198\.51\.100/);
    expect((await t.call('/feedback')).status).toBe(404);
    expect((await t.call('/feedback', { headers: { authorization: 'Bearer errado' } })).status).toBe(404);
    const read = await t.call('/feedback', { headers: { authorization: `Bearer ${token}` } });
    expect((await read.json()).map((r: { motor: string }) => r.motor)).toEqual(['homr', 'audiveris', 'outro']);
    expect((await (await t.call('/')).json()).limits.feedback).toEqual({ max_chars: 3000, per_day: 2, files: { keep_days: 90, max_bytes: 88 * 1048576, no_score: true } });
  });

  it('keeps no more than its ceiling of bytes, and nobody reads it without a token', async () => {
    const dir = folder('feedback-');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_MAX_BYTES: '200' });
    expect((await post(t, { texto: 'x' }, '203.0.113.1', 'text/plain')).status).toBe(415);
    expect((await post(t, 'x'.repeat(40_000))).status).toBe(413);
    expect((await post(t, { texto: 'a'.repeat(100) })).status).toBe(204);
    const full = await post(t, { texto: 'b'.repeat(100) }, '198.51.100.7');
    expect([full.status, (await full.json()).error]).toEqual([503, 'feedback_full']);
    expect((await t.call('/feedback', { headers: { authorization: 'Bearer ' } })).status).toBe(404);
  });
});

describe('the file and the score with the words (L30)', { timeout: 30_000 }, () => {
  const token = 'segredo-de-teste';
  const auth = { authorization: `Bearer ${token}` };
  const XML = Buffer.from('<?xml version="1.0"?>\n<score-partwise version="3.1"></score-partwise>');
  const jpg = (words: string) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(words)]);
  type On = Awaited<ReturnType<typeof start>>;
  const write = (t: On, more: Record<string, unknown> = {}, from = '203.0.113.1') =>
    t.call('/feedback', { method: 'POST', body: JSON.stringify({ texto: 'Faltou uma pauta.', tipo: 'imagem', motor: 'homr', lingua: 'pt', ...more }), from, origin: 'https://app.melodraft.com', headers: { 'content-type': 'application/json' } });
  const code = async (t: On, from?: string) => (await (await write(t, { arquivo: true }, from)).json()).envio as string;
  const give = (t: On, to: string, files: [Buffer, string][], score: Buffer | null = XML, from = '203.0.113.1') => {
    const form = new FormData();
    for (const [data, name] of files) form.append('file', new Blob([new Uint8Array(data)]), name);
    if (score) form.append('score', new Blob([new Uint8Array(score)]), 'score');
    return t.call(`/feedback/files/${to}`, { method: 'POST', body: form, from, origin: 'https://app.melodraft.com' });
  };
  const said = async (r: Response) => [r.status, (await r.json()).error];
  const list = async (t: On) => (await (await t.call('/feedback', { headers: auth })).json()) as { texto: string; envio?: string; arquivos?: { nome: string; bytes: number }[] }[];
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);

  it('keeps the words alone as before when the box is not ticked', async () => {
    const dir = folder('feedback-');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token });
    const r = await write(t, { arquivo: false });
    expect([r.status, await r.text()]).toEqual([204, '']);
    expect(fs.readdirSync(dir)).toEqual([`${day(0).slice(0, 7)}.jsonl`]);
    expect(Object.keys((await list(t))[0]).sort()).toEqual(['dia', 'lingua', 'motor', 'texto', 'tipo']);
    expect((await (await t.call('/limits')).json()).feedback.files).toEqual({ keep_days: 90, max_bytes: 88 * 1048576, no_score: true });
  });

  it('keeps every page and the score under names of its own, and gives them back only with the token', async () => {
    const dir = folder('feedback-');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token });
    const to = await code(t);
    expect(to).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    const r = await give(t, to, [[jpg('um'), '../../Maria da Silva.jpg'], [png('dois'), 'C:\\fotos\\p2.exe']]);
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ envio: to, apagado_em: day(-90) });
    const at = path.join(dir, 'arquivos', `${day(0)}-${to}`);
    expect(fs.readdirSync(at).sort()).toEqual(['original-01.jpg', 'original-02.png', 'partitura.musicxml']);
    expect(fs.readFileSync(path.join(at, 'original-01.jpg'))).toEqual(jpg('um'));
    const [record] = await list(t);
    expect(record).toMatchObject({ envio: to, arquivos: [{ nome: 'original-01.jpg', bytes: jpg('um').length }, { nome: 'original-02.png' }, { nome: 'partitura.musicxml', bytes: XML.length }] });
    const written = fs.readdirSync(dir).filter((n) => n.endsWith('.jsonl')).map((n) => fs.readFileSync(path.join(dir, n), 'utf8')).join('') + t.lines.join('\n');
    expect(written).not.toMatch(/Maria|203\.0\.113/);
    expect(t.lines.join('\n')).not.toContain(to);

    const file = `/feedback/files/${to}/original-02.png`;
    for (const headers of [{}, { authorization: 'Bearer errado' }] as Record<string, string>[]) {
      expect((await t.call(file, { headers })).status).toBe(404);
      expect((await t.call(`/feedback/files/${to}`, { headers })).status).toBe(404);
      expect((await t.call(`/feedback/files/${to}`, { method: 'DELETE', headers })).status).toBe(404);
    }
    const got = await t.call(file, { headers: auth });
    expect(Buffer.from(await got.arrayBuffer())).toEqual(png('dois'));
    expect([got.headers.get('content-type'), got.headers.get('content-disposition')?.slice(0, 10)]).toEqual(['application/octet-stream', 'attachment']);
    for (const name of ['..%2f..%2ftotais.json', 'original-09.png', 'comentario.json', '%2e%2e']) expect((await t.call(`/feedback/files/${to}/${name}`, { headers: auth })).status, name).toBe(404);
    // Sent again because the answer was lost: the same answer, and nothing twice
    expect(await (await give(t, to, [[jpg('um'), 'a']])).json()).toEqual({ envio: to, apagado_em: day(-90) });
    expect(fs.readdirSync(at)).toHaveLength(3);
  });

  it('takes a PDF with a compressed score and an audio file with its MIDI, and nothing by its name', async () => {
    const dir = folder('feedback-');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, FEEDBACK_FILES_BODY_MAX_BYTES: '20000' });
    const mxl = Buffer.from('PK\x03\x04resto', 'latin1');
    const mid = Buffer.from('MThd\0\0\0\x06');
    expect((await give(t, await code(t), [[pdf('x'), 'a.pdf']], mxl)).status).toBe(201);
    expect((await give(t, await code(t), [[wav('x'), 'a.wav']], mid)).status).toBe(201);
    expect((await list(t)).map((r) => r.arquivos!.map((f) => f.nome))).toEqual([['original-01.pdf', 'partitura.mxl'], ['original-01.wav', 'partitura.mid']]);
    const to = await code(t, '198.51.100.7');
    expect(await said(await give(t, to, [[Buffer.from('MZ um programa'), 'foto.jpg']]))).toEqual([415, 'unsupported_format']);
    expect(await said(await give(t, to, [[jpg('a'), 'a.jpg'], [pdf('b'), 'b.pdf']]))).toEqual([415, 'mixed_file_types']);
    expect(await said(await give(t, to, [[jpg('a'), 'a.jpg']], Buffer.from('<html>score-partwise</html>')))).toEqual([415, 'unsupported_format']);
    expect(await said(await give(t, to, [[jpg('a'), 'a.jpg']], null))).toEqual([415, 'unsupported_format']);
    expect(await said(await give(t, to, [[jpg('a'.repeat(30_000)), 'a.jpg']]))).toEqual([413, 'body_too_large']);
    expect(await said(await give(t, 'AAAAA-BBBBB', [[jpg('a'), 'a.jpg']]))).toEqual([410, 'feedback_files_gone']);
    // (refused, and still open to the right ones; the words were kept all along)
    expect((await give(t, to, [[jpg('a'), 'a.jpg']])).status).toBe(201);
    expect(await list(t)).toHaveLength(3);
    expect(fs.readdirSync(path.join(dir, 'arquivos')).filter((n) => n.startsWith('.'))).toEqual([]);
  });

  it('keeps why there was no score, from its own list, and takes the file alone only then (L43b)', async () => {
    const dir = folder('feedback-');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token });
    const why = async (falha: unknown) => (await (await write(t, { arquivo: true, falha })).json()).envio as string;
    const to = await why('dont_recognize_notes');
    expect((await give(t, to, [[pdf('x'), 'Carta da Maria.pdf']], null)).status).toBe(201);
    // (something that is no score is refused all the same, and a score that is one is kept)
    const other = await why('<b>Maria</b>');
    expect(await said(await give(t, other, [[pdf('x'), 'a.pdf']], Buffer.from('nada')))).toEqual([415, 'unsupported_format']);
    expect((await give(t, other, [[pdf('x'), 'a.pdf']])).status).toBe(201);
    // Of an app that says no reason, the score is asked for as before
    expect(await said(await give(t, await code(t), [[pdf('x'), 'a.pdf']], null))).toEqual([415, 'unsupported_format']);
    const all = await list(t);
    expect(all.map((r) => (r as { falha?: string }).falha)).toEqual(['dont_recognize_notes', 'outro', undefined]);
    expect(all[0].arquivos!.map((f) => f.nome)).toEqual(['original-01.pdf']);
    expect(JSON.stringify(all)).not.toMatch(/Maria/);
  });

  it('gives as many codes as each connection may write, and a code that waited too long is over', async () => {
    const t = await start({ FEEDBACK_PER_ADDRESS: '1', FEEDBACK_FILES_WAIT_S: '0.05' });
    const to = await code(t);
    expect(await said(await write(t, { arquivo: true }))).toEqual([429, 'feedback_limit']);
    await new Promise((r) => setTimeout(r, 120));
    expect(await said(await give(t, to, [[jpg('a'), 'a.jpg']]))).toEqual([410, 'feedback_files_gone']);
    const brake = await start({ SENDS_PER_MINUTE: '1' });
    expect((await give(brake, 'AAAAA-BBBBB', [[jpg('a'), 'a']])).status).toBe(410);
    expect(await said(await give(brake, 'AAAAA-BBBBB', [[jpg('a'), 'a']]))).toEqual([429, 'busy']);
  });

  it('full, of all or of the day, or with the disk short: refuses the file, keeps the words and goes on converting', async () => {
    const big = jpg('a'.repeat(3000));
    for (const env of [{ FEEDBACK_FILES_MAX_BYTES: '6000' }, { FEEDBACK_FILES_DAY_MAX_BYTES: '6000' }] as Record<string, string>[]) {
      const dir = folder('feedback-');
      const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, ...env });
      const [first, second] = [await code(t), await code(t)];
      expect((await give(t, first, [[big, 'a.jpg']])).status).toBe(201);
      expect(await said(await give(t, second, [[big, 'a.jpg']]))).toEqual([503, 'feedback_files_full']);
      // It counts what is there again after a new start
      await t.service.close();
      const again = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, ...env });
      expect(await said(await give(again, await code(again), [[big, 'a.jpg']]))).toEqual([503, 'feedback_files_full']);
      expect((await list(again)).map((r) => r.arquivos!.length)).toEqual([2, 0, 0]);
    }
    for (const env of [{ FEEDBACK_FILES_MAX_BYTES: '0' }, { FEEDBACK_FILES_MIN_FREE_DISK_BYTES: '1e18' }] as Record<string, string>[]) {
      const t = await start({ FEEDBACK_TOKEN: token, ...env });
      expect((await (await t.call('/limits')).json()).feedback).toEqual({ max_chars: 3000, per_day: 5 });
      expect(await (await write(t, { arquivo: true })).json()).toEqual({ envio: null, guarda_dias: 90 });
      expect((await list(t)).map((r) => [r.texto, r.envio])).toEqual([['Faltou uma pauta.', undefined]]);
      const { id } = await (await t.send([[png('a'), 'a.png']])).json();
      await t.until(id, '203.0.113.1', ['done']);
    }
    // A disk that fails while it is written: nothing half kept, and the words are there
    const dir = folder('feedback-');
    fs.writeFileSync(path.join(dir, 'arquivos'), 'not a folder');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token });
    expect(await said(await give(t, await code(t), [[big, 'a.jpg']]))).toEqual([503, 'feedback_files_full']);
    expect(await list(t)).toHaveLength(1);
  });

  it('keeps nothing of an upload that was cut, and the code still takes it', async () => {
    const dir = folder('feedback-');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token });
    const to = await code(t);
    await new Promise<void>((done) => {
      const req = http.request({ host: '127.0.0.1', port: t.port, path: `/feedback/files/${to}`, method: 'POST', headers: { 'x-forwarded-for': CF, 'cf-connecting-ip': '203.0.113.1', 'content-type': 'multipart/form-data; boundary=x', 'content-length': '5000' } });
      req.on('error', () => done());
      req.write('--x\r\n');
      setTimeout(() => req.destroy(), 100);
    });
    await expect.poll(async () => (await give(t, to, [[jpg('a'), 'a.jpg']])).status).toBe(201);
    expect(fs.readdirSync(path.join(dir, 'arquivos'))).toEqual([`${day(0)}-${to}`]);
  });

  it('deletes them by itself after 90 days, also when it was off that day, and what was half written', async () => {
    const dir = folder('feedback-');
    const files = path.join(dir, 'arquivos');
    const put = (name: string) => { fs.mkdirSync(path.join(files, name), { recursive: true }); fs.writeFileSync(path.join(files, name, 'original-01.pdf'), '%PDF-'); };
    for (const name of [`${day(200)}-AAAAA-22222`, `${day(90)}-AAAAA-33333`, `${day(89)}-AAAAA-44444`, `${day(0)}-AAAAA-55555`, '.novo-AAAAA-66666']) put(name);
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, SWEEP_S: '0.05' });
    await expect.poll(() => fs.readdirSync(files).sort()).toEqual([`${day(89)}-AAAAA-44444`, `${day(0)}-AAAAA-55555`]);
    // The day passes with the service on
    const now = Date.now();
    t.service.jobs.now = () => now + 86_400_000;
    await expect.poll(() => fs.readdirSync(files)).toEqual([`${day(0)}-AAAAA-55555`]);
    t.service.jobs.now = () => now + 90 * 86_400_000;
    await expect.poll(() => fs.readdirSync(files)).toEqual([]);
  });

  it('is read, downloaded and deleted by its code with respostas.mjs', async () => {
    const dir = folder('feedback-');
    const here = path.join(folder('ruins-'), 'ruins');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, REQUIRE_CLOUDFLARE: '0' });
    await write(t, { texto: 'Só o texto.' });
    const to = await code(t);
    await give(t, to, [[jpg('um'), 'Maria.jpg']]);
    const run = (...args: string[]) => new Promise<string>((done, fail) => {
      execFile(process.execPath, ['tools/leve/conversao/servico/respostas.mjs', '--site', `http://127.0.0.1:${t.port}`, ...args],
        { env: { ...process.env, FEEDBACK_TOKEN: token, RUINS_DIR: here } }, (e, out, err) => (e ? fail(new Error(err + out)) : done(out)));
    });
    expect(await run()).toMatch(new RegExp(`Só o texto\\.[^]*\\[${to}\\] original-01\\.jpg \\(0\\.0 MB\\), partitura\\.musicxml[^]*2 kept, 1 with files`));
    fs.mkdirSync(path.join(here, `${day(91)}-AAAAA-22222`), { recursive: true });
    await run('--baixar');
    expect(fs.readdirSync(here)).toEqual([`${day(0)}-${to}`]);
    expect(fs.readFileSync(path.join(here, `${day(0)}-${to}`, 'original-01.jpg'))).toEqual(jpg('um'));
    // A copy goes 30 days after it was downloaded, and always before the service's own 90 (item L30b)
    const copy = (sent: number, downloaded?: number) => {
      const name = `${day(sent)}-AAAAA-${String(sent).padStart(2, '2')}${downloaded === undefined ? '999' : String(downloaded).padStart(3, '2')}`;
      fs.mkdirSync(path.join(here, name), { recursive: true });
      if (downloaded !== undefined) fs.writeFileSync(path.join(here, name, 'comentario.json'), JSON.stringify({ baixado: day(downloaded) }));
      return name;
    };
    const stay = [copy(40, 29), copy(88, 2), copy(29)];
    [copy(31, 30), copy(89, 1), copy(30)].forEach((name) => expect(fs.existsSync(path.join(here, name))).toBe(true));
    // (downloading again does not start the 30 days again)
    const mine = path.join(here, `${day(0)}-${to}`, 'comentario.json');
    expect(JSON.parse(fs.readFileSync(mine, 'utf8')).baixado).toBe(day(0));
    fs.writeFileSync(mine, JSON.stringify({ baixado: day(12) }));
    await run('--baixar');
    expect(JSON.parse(fs.readFileSync(mine, 'utf8')).baixado).toBe(day(12));
    expect(fs.readdirSync(here).sort()).toEqual([...stay, `${day(0)}-${to}`].sort());
    // (and check:exposed, run before each push, deletes them too)
    copy(31, 30);
    await new Promise<void>((done) => { execFile(process.execPath, ['tools/exposed/check.mjs', 'tools/exposed'], { env: { ...process.env, RUINS_DIR: here } }, () => done()); });
    expect(fs.readdirSync(here).sort()).toEqual([...stay, `${day(0)}-${to}`].sort());
    stay.forEach((name) => fs.rmSync(path.join(here, name), { recursive: true }));
    expect(await run('--apagar', to.toLowerCase())).toContain('the files and the words deleted');
    expect(fs.readdirSync(here)).toEqual([]);
    expect(fs.readdirSync(path.join(dir, 'arquivos'))).toEqual([]);
    expect((await list(t)).map((r) => r.texto)).toEqual(['Só o texto.']);
    await expect(run('--apagar', to)).rejects.toThrow();
  });
});

describe('the sums of each day (item L28b)', { timeout: 30_000 }, () => {
  const token = 'segredo-dos-testes';
  const D1 = 'aparelho-numero-0001';
  const D2 = 'aparelho-numero-0002';
  type Day = { dia: string; aparelhos: number; sem_numero: number; partidas: number; espera: number[]; espera_maior_s: number } & Record<'foto' | 'pdf' | 'audio' | 'motivos' | 'recusados' | 'codigos' | 'formatos' | 'app_codigos' | 'app_formatos' | 'envios' | 'reenvios', Record<string, number>>;
  const totals = async (t: Awaited<ReturnType<typeof start>>) => (await (await t.call('/totals', { headers: { authorization: `Bearer ${token}` } })).json()) as Day[];

  it('counts devices, conversions, failures, refusals and waits, keeps only numbers, and goes on after a new start', async () => {
    const dir = folder('totals-');
    const env = { FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, TOTALS_SAVE_S: '0.02' };
    const t = await start(env);
    const go = async (files: [Buffer, string][], device: string | undefined, end: string, from = '203.0.113.1') => {
      const { id } = await (await t.send(files, from, undefined, undefined, device)).json();
      await t.until(id, from, [end]);
    };
    await go([[png('a'), 'Valsa da Maria.png']], D1, 'done');
    await go([[pdf('exit=2'), 'a.pdf']], D1, 'failed');
    await go([[wav('exit=1'), 'a.wav']], D2, 'failed');
    await go([[png('b'), 'b.png']], undefined, 'done', '198.51.100.7');
    expect((await t.send([[Buffer.from('nada'), 'a.txt']], '203.0.113.1', undefined, undefined, D2)).status).toBe(415);
    const { id } = await (await t.send([[png('sleep=20000'), 'c.png']], '203.0.113.1', undefined, undefined, D2)).json();
    await t.until(id, '203.0.113.1', ['running']);
    await t.call(`/jobs/${id}`, { method: 'DELETE' });
    await expect.poll(async () => (await totals(t))[0].foto.canceladas).toBe(1);

    const [day] = await totals(t);
    expect(day).toMatchObject({
      aparelhos: 2, sem_numero: 1, partidas: 1,
      foto: { comecadas: 3, terminadas: 2, falhas: 0, canceladas: 1 },
      pdf: { comecadas: 1, terminadas: 0, falhas: 1, canceladas: 0 },
      audio: { comecadas: 1, terminadas: 0, falhas: 1, canceladas: 0 },
      motivos: { sem_notas: 1, erro: 1, tempo: 0 }, recusados: { arquivo: 1, cheio: 0, limite: 0, envio: 0, erro: 0 },
      codigos: { unsupported_format: 1 }, formatos: { txt: 1 },
    });
    expect(day.espera.reduce((a, b) => a + b, 0)).toBe(5);
    // Who has no token, or the wrong one, doesn't know that they are there
    expect((await t.call('/totals')).status).toBe(404);
    expect((await t.call('/totals', { headers: { authorization: 'Bearer errado' } })).status).toBe(404);

    // Stopped with one running: begun, and not a failure; the next start goes on from the same numbers
    const last = await (await t.send([[pdf('sleep=20000'), 'd.pdf']], '203.0.113.1', undefined, undefined, D1)).json();
    await t.until(last.id, '203.0.113.1', ['running']);
    await t.service.close();
    const kept = fs.readFileSync(path.join(dir, 'totais.json'), 'utf8');
    expect(fs.readdirSync(dir)).toEqual(['totais.json']);
    expect(kept.replace(/"\d{4}-\d{2}-\d{2}"|"[a-z0-9_]+"/g, '')).toMatch(/^[\d{}[\]:,]+$/); // (the names of the sums, and digits)
    const again = await start(env);
    expect((await totals(again))[0]).toMatchObject({ partidas: 2, aparelhos: 2, pdf: { comecadas: 2, falhas: 1, canceladas: 0 }, foto: { terminadas: 2 } });
  });

  it('never holds a conversion when the numbers cannot be kept or read', async () => {
    const dir = folder('totals-');
    fs.writeFileSync(path.join(dir, 'totais.json'), '{"2026-12-2');
    const t = await start({ FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, TOTALS_SAVE_S: '0.02' });
    expect(fs.existsSync(path.join(dir, 'totais.json.broken'))).toBe(true);
    await expect.poll(() => fs.existsSync(path.join(dir, 'totais.json'))).toBe(true);
    fs.rmSync(dir, { recursive: true });
    fs.writeFileSync(dir, 'not a folder');
    const { id } = await (await t.send([[png('a'), 'a.png']], undefined, undefined, undefined, D1)).json();
    await t.until(id, '203.0.113.1', ['done']);
    await expect.poll(() => t.lines.filter((l) => l.startsWith('totals not kept')).length).toBe(1);
    expect((await totals(t))[0].foto.terminadas).toBe(1);
  });

  it('counts each reason a file is refused for, and the ending of a format not taken, only from its lists (item L38)', async () => {
    const dir = folder('totals-');
    const env = { FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, TOTALS_SAVE_S: '0.02', HOMR_MAX_PAGES: '2' };
    const t = await start(env);
    const send = async (name: string, content = Buffer.from('nada')) => (await t.send([[content, name]], '203.0.113.1', undefined, undefined, D1)).json();
    for (const name of ['Carta da Maria.DOCX', 'b.m4a', 'sem-ponto', 'c.segredo', 'd.__proto__', 'e.constructor']) expect((await send(name)).error).toBe('unsupported_format');
    // (refused by probe.py, after the first bytes passed)
    expect((await send('f.png', png('otherformat'))).error).toBe('unsupported_format');
    expect((await send('g.pdf', pdf('pages=3'))).error).toBe('too_many_pages');
    const [day] = await totals(t);
    expect(day.recusados.arquivo).toBe(8);
    expect(day.codigos).toEqual({ unsupported_format: 7, too_many_pages: 1 });
    expect(day.formatos).toEqual({ docx: 1, m4a: 1, png: 1, outra: 4 });
    await t.service.close();
    const kept = fs.readFileSync(path.join(dir, 'totais.json'), 'utf8');
    expect(kept).not.toMatch(/Maria|segredo|proto|constructor/);
    expect((await totals(await start(env)))[0]).toMatchObject({ codigos: day.codigos, formatos: day.formatos });
  });

  it('counts apart what the app refused and never sent, from its lists and up to a number for each address (item L38c)', async () => {
    const dir = folder('totals-');
    const env = { FEEDBACK_DIR: dir, FEEDBACK_TOKEN: token, TOTALS_SAVE_S: '0.02', REFUSALS_PER_ADDRESS: '12', ALLOWED_ORIGINS: 'https://app.melodraft.com' };
    const t = await start(env);
    expect((await (await t.call('/limits')).json()).refusals).toBe(true);
    const say = (body: unknown, from?: string, origin = 'https://app.melodraft.com') =>
      t.call('/refused', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), from, origin });
    for (const code of APP_CODES) expect((await say({ code, format: 'DOCX' })).status).toBe(204);
    expect((await say({ code: 'unsupported_format', format: 'Carta da Maria.segredo', name: 'Maria' })).status).toBe(204);
    expect((await say({ code: '__proto__' })).status).toBe(204);
    // (past the address's number: answered the same, and not counted)
    expect((await say({ code: 'too_many_images' })).status).toBe(204);
    expect((await say({ code: 'too_many_images' }, '198.51.100.7')).status).toBe(204);
    expect((await say('not json')).status).toBe(400);
    expect((await say({ format: 'docx' })).status).toBe(400);
    expect((await say({ code: 'x'.repeat(300) })).status).toBe(413);
    expect((await say({ code: 'too_many_pages' }, '198.51.100.8', 'https://outro.example')).status).toBe(403);
    const [day] = await totals(t);
    expect(day.app_codigos).toEqual({ ...Object.fromEntries(APP_CODES.map((c) => [c, 1])), outro: 1, unsupported_format: 2, too_many_images: 2 });
    expect(day.app_formatos).toEqual({ docx: 1, outra: 1 });
    // apart from the service's own, which stay as they were
    expect([day.recusados.arquivo, day.codigos, day.formatos]).toEqual([0, {}, {}]);
    await t.service.close();
    expect(fs.readFileSync(path.join(dir, 'totais.json'), 'utf8')).not.toMatch(/Maria|segredo|proto/);
    expect((await totals(await start(env)))[0]).toMatchObject({ app_codigos: day.app_codigos, app_formatos: day.app_formatos });
    for (const code of APP_CODES) expect(FILE_CODES).toContain(code);
    expect(fs.readFileSync('tools/leve/conversao/servico/totais.mjs', 'utf8')).toMatch(/most\(d\.app_codigos[\s\S]*d\.app_formatos/);
  });

  it('has a name in totais.mjs for every code, and every code the files are refused with is in the list (item L38)', () => {
    const read = (name: string) => fs.readFileSync(`tools/leve/conversao/servico/${name}`, 'utf8');
    const thrown = [...`${read('files.mjs')}\n${read('server.mjs')}`.matchAll(/ServiceError\(4(?:00|13|15|22), '(\w+)'/g)].map((m) => m[1]);
    // (text_too_long and no_text are of the feedback, in another file; not_found is no file)
    for (const code of thrown.filter((c) => refusal(c) === 'arquivo')) expect(FILE_CODES).toContain(code);
    for (const code of [...FILE_CODES, 'outro']) expect(read('totais.mjs')).toMatch(new RegExp(`\\b${code}: '`));
  });

  it('counts each code of the list, and another as "outro"; a day from before opens as it was (item L38)', () => {
    const dir = folder('totals-');
    const old = { aparelhos: 4, recusados: { arquivo: 66, cheio: 1 }, codigos: { inventado: 9 }, formatos: { exe: 3, m4a: -1 } };
    fs.writeFileSync(path.join(dir, 'totais.json'), JSON.stringify({ '2026-12-23': old }));
    const sums = new Totals({ totals: { file: path.join(dir, 'totais.json'), saveS: 60, keepDays: 800 } }, { now: () => Date.parse('2026-12-24T12:00:00Z') });
    for (const code of [...FILE_CODES, 'um_codigo_novo']) sums.refused(code, 'exe');
    const [before, today] = sums.read();
    expect(before).toMatchObject({ aparelhos: 4, recusados: { arquivo: 66, cheio: 1 } });
    expect([before.codigos, before.formatos, before.app_codigos, before.app_formatos]).toEqual([{}, {}, {}, {}]);
    expect(today.codigos).toEqual(Object.fromEntries([...FILE_CODES, 'outro'].map((c) => [c, 1])));
    expect(today.formatos).toEqual({ outra: 1 });
    expect(today.recusados.arquivo).toBe(FILE_CODES.length + 1);
    for (const end of FORMATS) expect(formatOf(`Um nome.${end.toUpperCase()}`)).toBe(end);
    expect(['nome.exe', 'nome', 'mp3', undefined, 'a.mp3.exe', 'a.\u212Aar'].map((n) => formatOf(n))).toEqual(Array(6).fill('outra'));
    return sums.close();
  });

  // Item L43d: a sending that did not come whole
  describe('a sending that comes broken, and the same once more (item L43d)', () => {
    const TYPE = 'multipart/form-data; boundary=b';
    const field = (name: string, value: string) => `--b\r\ncontent-disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;
    const file = (text: string) => `--b\r\ncontent-disposition: form-data; name="file"; filename="Valsa da Maria.pdf"\r\n\r\n%PDF-1.7 ${text}\r\n`;
    const whole = (text: string, more = '') => Buffer.from(`${field('device', D1)}${more}${file(text)}--b--\r\n`);
    const go = async (env: Record<string, string> = {}) => {
      const t = await start({ FEEDBACK_DIR: folder('totals-'), FEEDBACK_TOKEN: token, TOTALS_SAVE_S: '0.02', ...env });
      const post = async (body: Buffer, again = false, type = TYPE) => {
        const r = await t.call(again ? '/jobs?again=1' : '/jobs', { method: 'POST', body: new Uint8Array(body), headers: { 'content-type': type } });
        return { status: r.status, ...((await r.json()) as { error?: string; id?: string; state?: string }) };
      };
      const today = async () => (await (await t.call('/limits')).json()).today as { jobs: number; units: number };
      return { ...t, post, today, day: async () => (await totals(t))[0] };
    };

    it('tells each way of breaking apart, only in numbers, and none of them costs anything', async () => {
      const t = await go({ UPLOAD_IDLE_S: '0.4' });
      const body = whole('pages=2');
      for (const [sent, type] of [[Buffer.alloc(0)], [Buffer.from('nothing here')], [body.subarray(0, 60)], [body.subarray(0, body.length - 20)], [whole('pages=2', field('bytes', '5000'))], [body, 'text/plain']] as [Buffer, string?][]) {
        expect(await t.post(sent, false, type ?? TYPE)).toMatchObject({ status: 400, error: 'bad_request' });
      }
      // fewer bytes than its own Content-Length says, closed there; and one that stops coming
      const half = (end: boolean) => new Promise<void>((resolve) => {
        const req = http.request({ host: '127.0.0.1', port: t.port, method: 'POST', path: '/jobs', headers: { 'x-forwarded-for': CF, 'cf-connecting-ip': '203.0.113.1', 'content-type': TYPE, 'content-length': body.length } });
        req.on('response', (r) => r.resume().on('end', resolve)).on('error', () => resolve());
        req.write(body.subarray(0, 50));
        if (end) setTimeout(() => req.destroy(), 100);
      });
      await half(true);
      await half(false);
      await expect.poll(async () => (await t.day()).recusados.envio).toBe(8);
      const day = await t.day();
      expect(day.envios).toEqual({ vazio: 1, sem_partes: 1, quebrado: 2, tamanho: 1, sem_formulario: 1, cortado: 1, lento: 1 });
      expect([day.pdf.comecadas, day.codigos, day.reenvios]).toEqual([0, {}, {}]);
      expect(await t.today()).toMatchObject({ jobs: 0, units: 0 });
      expect(t.service.jobs.all.size).toBe(0);
      expect(fs.readdirSync(t.work)).toEqual([]);
      // whole, once more: one conversion, one of the day
      const { status, id } = await t.post(whole('pages=2', field('bytes', '16')), true);
      expect(status).toBe(202);
      await t.until(id!, '203.0.113.1', ['done']);
      expect(await t.today()).toMatchObject({ jobs: 1, units: 2 });
      expect((await t.day()).reenvios).toEqual({ chegou: 1 });
      await t.service.close();
      const kept = fs.readFileSync(t.s.totals.file, 'utf8');
      expect(kept).not.toMatch(/Maria/);
      expect(kept.replace(/"\d{4}-\d{2}-\d{2}"|"[a-z0-9_]+"/g, '')).toMatch(/^[\d{}[\]:,]+$/);
      expect(t.lines.join('\n')).not.toMatch(/Maria/);
    });

    it('gives the job of the first when that one did come, whatever its state, and never counts it twice', async () => {
      const t = await go({ QUEUE_MAX: '1', DAILY_JOBS_PER_DEVICE: '3' });
      const slow = whole('sleep=1500 slowprobe=300');
      // the first still being looked into when the second comes: together, the same job
      const [a, b] = await Promise.all([t.post(slow), new Promise<void>((r) => setTimeout(r, 100)).then(() => t.post(slow, true))]);
      expect([a.status, b.status, b.id]).toEqual([202, 202, a.id]);
      await t.until(a.id!, '203.0.113.1', ['running']);
      expect((await t.post(slow, true)).id).toBe(a.id);
      // waiting, and the line full with it: its own place does not refuse it, and one that is new is refused
      const waiting = await t.post(whole('waits'));
      expect(waiting.state).toBe('queued');
      expect(await t.post(whole('waits'), true)).toMatchObject({ status: 202, id: waiting.id });
      expect(await t.post(whole('new'), true)).toMatchObject({ status: 503, error: 'queue_full' });
      // done and not fetched yet: the same; once fetched, there is nothing left to give, and it is converted
      await t.until(waiting.id!, '203.0.113.1', ['done']);
      expect((await t.post(whole('waits'), true)).id).toBe(waiting.id);
      await (await t.call(`/jobs/${waiting.id}/result`)).text();
      // (the service notes that it was fetched as the answer ends, which may be just after it is read here)
      await new Promise((r) => setTimeout(r, 250));
      expect(await t.today()).toMatchObject({ jobs: 2, units: 2 });
      const third = await t.post(whole('waits'), true);
      expect(third.id).not.toBe(waiting.id);
      expect((await t.day()).reenvios).toEqual({ ja_estava: 4, recusado: 1, chegou: 1 });
      expect((await t.day()).pdf.comecadas).toBe(3);
      // the day over for this device: refused also when it says it is once more
      expect(await t.post(whole('another'), true)).toMatchObject({ status: 429, error: 'daily_limit' });
    });

    it('knows the request a browser repeated by itself, also when nothing came of it but its headers', async () => {
      const t = await go({ QUEUE_MAX: '1' });
      const type = (n: number) => `multipart/form-data; boundary=----WebKitFormBoundaryAbCdEfGh1234567${n}`;
      const as = (n: number, text: string) => Buffer.from(whole(text).toString().replaceAll('--b', `------WebKitFormBoundaryAbCdEfGh1234567${n}`));
      const a = await t.post(as(1, 'sleep=1500'), false, type(1));
      await t.until(a.id!, '203.0.113.1', ['running']);
      const b = await t.post(as(2, 'waits'), false, type(2));
      expect(b.state).toBe('queued');
      // (the line is full with it)
      for (const body of [as(2, 'waits'), Buffer.alloc(0), as(2, 'waits').subarray(0, 200)]) expect(await t.post(body, false, type(2))).toMatchObject({ status: 202, id: b.id });
      expect(await t.post(as(3, 'waits'), false, type(3))).toMatchObject({ status: 503, error: 'queue_full' });
      // from another address the same boundary says nothing
      const other = await t.call('/jobs', { method: 'POST', body: new Uint8Array(0), headers: { 'content-type': type(1) }, from: '198.51.100.7' });
      expect(other.status).toBe(503);
      await t.until(b.id!, '203.0.113.1', ['done']);
      expect((await t.call('/jobs', { method: 'POST', body: new Uint8Array(0), headers: { 'content-type': type(1) }, from: '198.51.100.7' })).status).toBe(400);
      expect(await t.today()).toMatchObject({ jobs: 2 });
      expect((await t.day()).reenvios).toEqual({ ja_estava: 3 });
    });

    it('takes the same file twice when nobody says it is once more, and never gives a job to another device or for another choice', async () => {
      const t = await go({ SCORES_AT_ONCE: '1' });
      const same = whole('sleep=3000');
      const [first, second] = [await t.post(same), await t.post(same)];
      expect(second.id).not.toBe(first.id);
      const other = Buffer.from(same.toString().replace(D1, D2));
      const others = [other, whole('sleep=3000', field('engine', 'audiveris')), whole('sleep=3001')];
      const ids = [first.id, second.id];
      for (const body of others) {
        const { status, id } = await t.post(body, true);
        expect(status).toBe(202);
        expect(ids).not.toContain(id);
        ids.push(id);
      }
      // one cancelled is not given again
      await t.call(`/jobs/${ids[4]}`, { method: 'DELETE' });
      expect(ids).not.toContain((await t.post(whole('sleep=3001'), true)).id);
      expect(JSON.stringify(await (await t.call(`/jobs/${first.id}`)).json())).not.toMatch(/same/);
    });

    it('knows the sizes the app said, and asks nothing of who says none or says nonsense', () => {
      const parts = (said?: string) => [...(said === undefined ? [] : [{ name: 'bytes', data: Buffer.from(said) }]), ...['ab', 'cde'].map((x) => ({ name: 'file', filename: 'a.png', data: Buffer.from(x) }))];
      for (const said of [undefined, '2,3', '', 'x', '2,', '-1']) expect(() => checkSizes(parts(said))).not.toThrow();
      for (const said of ['2', '2,4', '3,2', '2,3,1', '0']) expect(() => checkSizes(parts(said))).toThrow(/whole/);
    });

    it('has words in totais.mjs for each, and every way the service names is in the list', () => {
      const read = (name: string) => fs.readFileSync(`tools/leve/conversao/servico/${name}`, 'utf8');
      const named = [...`${read('files.mjs')}\n${read('server.mjs')}`.matchAll(/broken\('[^']+', '(\w+)'\)/g)].map((m) => m[1]);
      expect(new Set([...named, 'lento'])).toEqual(new Set(UPLOADS));
      for (const name of [...UPLOADS, ...AGAIN]) expect(read('totais.mjs')).toMatch(new RegExp(`\\b${name}: '`));
    });
  });

  it('says why in a few words', () => {
    expect(['queue_full', 'one_at_a_time', 'bad_request', 'too_long', undefined].map((c) => refusal(c))).toEqual(['cheio', 'limite', 'envio', 'arquivo', 'erro']);
  });
});

describe('the weights of GAME (item L40b)', () => {
  const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
  const inside = { 'config.json': Buffer.from('{"samplerate":44100}'), 'encoder.onnx': Buffer.alloc(5000, 'a model ') };
  const zip = Buffer.from(zipSync({ 'GAME-test/': new Uint8Array(), ...Object.fromEntries(Object.entries(inside).map(([n, d]) => [`GAME-test/${n}`, new Uint8Array(d)])) }));
  const servers: http.Server[] = [];
  afterEach(() => { for (const s of servers.splice(0)) s.close(); });
  // The authors' release, as this test wants it to answer
  async function release(answer: { status?: number; body?: Buffer } = {}) {
    const asked: string[] = [];
    const server = http.createServer((req, res) => {
      asked.push(req.url!);
      if (req.url === '/moved') { res.writeHead(302, { location: '/file' }); return res.end(); }
      res.writeHead(answer.status ?? 200);
      res.end(answer.body ?? zip);
    });
    servers.push(server);
    await new Promise<void>((go) => server.listen(0, '127.0.0.1', go));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/moved`;
    const what: Weights = { name: 'GAME-test', url, bytes: zip.length, sha256: sha(zip), files: Object.fromEntries(Object.entries(inside).map(([n, d]) => [n, sha(d)])) };
    return { asked, what, answer };
  }
  const weights = (what: Weights, env: Record<string, string>) => {
    const lines: string[] = [];
    const game = new GameWeights(settings(env), { what, log: (...a) => { lines.push(a.join(' ')); } });
    running.push(game);
    return { game, lines };
  };

  it('are the ones that were measured, from their authors’ release', () => {
    expect(GAME.url).toBe('https://github.com/openvpi/GAME/releases/download/v1.0.3/GAME-1.0.3-small-onnx.zip');
    // (the programs of game_run.py, each with its sum)
    expect(Object.keys(GAME.files).sort()).toEqual(['bd2dur.onnx', 'config.json', 'dur2bd.onnx', 'encoder.onnx', 'estimator.onnx', 'segmenter.onnx']);
    expect([...unzip(zip).keys()]).toEqual(Object.keys(inside));
  });

  it('are downloaded once into the volume, and Basic Pitch takes the voice until then', async () => {
    const { what, asked } = await release();
    const dir = folder('game-');
    const { game } = weights(what, { GAME_DIR: dir });
    expect(game.tell()).toMatchObject({ by: 'basicpitch' });
    expect(game.env()).toEqual({ GAME_MODEL: '' });
    await game.open();
    expect(game.tell()).toEqual({ by: 'game' });
    expect(game.env()).toEqual({ GAME_MODEL: path.join(dir, 'GAME-test') });
    for (const [name, data] of Object.entries(inside)) expect(fs.readFileSync(path.join(dir, 'GAME-test', name)).equals(data)).toBe(true);
    expect(fs.readdirSync(dir)).toEqual(['GAME-test']);
    // The service starts again: they are there
    const again = weights(what, { GAME_DIR: dir });
    await again.game.open();
    expect(again.game.tell()).toEqual({ by: 'game' });
    expect(asked).toEqual(['/moved', '/file']);
    // One of them is not what it was, or the volume was emptied: taken again
    fs.writeFileSync(path.join(dir, 'GAME-test', 'encoder.onnx'), 'broken');
    await again.game.open();
    expect(again.game.tell()).toEqual({ by: 'game' });
    expect(fs.readFileSync(path.join(dir, 'GAME-test', 'encoder.onnx')).equals(inside['encoder.onnx'])).toBe(true);
    expect(asked).toHaveLength(4);
  });

  it('are not used when they cannot be downloaded or are other ones, and are tried again', async () => {
    const { what, answer, asked } = await release({ status: 404 });
    const dir = folder('game-');
    const { game, lines } = weights(what, { GAME_DIR: dir });
    const why = async () => { await game.open(); expect(game.env()).toEqual({ GAME_MODEL: '' }); return game.tell(); };
    expect(await why()).toEqual({ by: 'basicpitch', why: 'HTTP 404' });
    expect(lines.at(-1)).toMatch(/not here \(HTTP 404\); Basic Pitch writes down the voice, and they are tried again in 60 s/);
    answer.status = 200;
    answer.body = Buffer.concat([zip.subarray(0, -1), Buffer.from('!')]);
    expect(await why()).toEqual({ by: 'basicpitch', why: 'sha256' });
    expect(lines.at(-1)).toMatch(/in 240 s/);
    answer.body = Buffer.concat([zip, Buffer.from('more')]);
    expect(await why()).toEqual({ by: 'basicpitch', why: 'sha256' });
    expect(fs.readdirSync(dir)).toEqual([]);
    for (const s of servers.splice(0)) await new Promise((go) => { s.closeAllConnections(); s.close(go); });
    expect(await why()).toEqual({ by: 'basicpitch', why: 'ECONNREFUSED' });
    // No volume: nothing is downloaded for nothing
    const none = weights(what, { GAME_DIR: path.join(dir, 'none') });
    await none.game.open();
    expect(none.game.tell()).toEqual({ by: 'basicpitch', why: 'ENOENT' });
    expect(asked).toHaveLength(6);
  });

  it('come by themselves after a failure', async () => {
    const { what, answer } = await release({ status: 503 });
    const { game } = weights(what, { GAME_DIR: folder('game-'), GAME_RETRY_S: '0.05' });
    await game.open();
    answer.status = 200;
    for (let i = 0; i < 200 && game.tell().by !== 'game'; i++) await new Promise((r) => setTimeout(r, 25));
    expect(game.tell()).toEqual({ by: 'game' });
  });

  it('are left out by one setting, without asking anyone for them', async () => {
    const { what, asked } = await release();
    const { game } = weights(what, { GAME_DIR: folder('game-'), VOICE_ENGINE: 'basicpitch' });
    await game.open();
    expect(game.tell()).toEqual({ by: 'basicpitch', why: 'off' });
    expect(asked).toEqual([]);
  });

  it('not being there fails no conversion, and the log says who wrote down the voice', async () => {
    const { what, asked } = await release({ status: 404 });
    const t = await start({ VOICE_ENGINE: 'game', GAME_DIR: folder('game-'), GAME_URL: what.url, GAME_RETRY_S: '3600' });
    for (let i = 0; i < 200 && !t.lines.some((l) => l.includes('HTTP 404')); i++) await new Promise((r) => setTimeout(r, 25));
    expect((await (await t.call('/health')).json()).voice).toEqual({ by: 'basicpitch', why: 'HTTP 404' });
    const convert = async (text: string, engine: string) => {
      const { id } = await (await t.send([[wav(text), 'canto.wav']], '203.0.113.1', engine)).json();
      expect((await t.until(id, '203.0.113.1', ['done', 'failed'])).state).toBe('done');
      return (await t.call(`/jobs/${id}/result`)).text();
    };
    expect(await convert('seconds=5 env=GAME_MODEL heardby=basicpitch', 'basicpitch')).toContain('env=""');
    expect(t.lines.some((l) => /done: basicpitch by basicpitch, /.test(l))).toBe(true);
    // GAME ran and broke: its files are looked at again
    expect(asked).toHaveLength(2);
    await convert('seconds=5 heardby=basicpitch why=InvalidGraph', 'basicpitch');
    expect(t.lines.some((l) => /done: basicpitch by basicpitch \(GAME: InvalidGraph\), /.test(l))).toBe(true);
    for (let i = 0; i < 200 && asked.length < 4; i++) await new Promise((r) => setTimeout(r, 25));
    expect(asked).toHaveLength(4);
    // The other instruments know nothing of it
    expect(await convert('seconds=5 env=GAME_MODEL', 'mt3')).toContain('env=""');
    expect(t.lines.some((l) => /done: mt3, /.test(l))).toBe(true);
  });
});

// basicpitch_run.py's hear, with stand-ins for the two programs: neither is on every machine
const HEAR = `
import json, os, sys, types
sys.path.insert(0, 'tools/leve/conversao/servico')
import audio_in, basicpitch_run
said = []
audio_in.say = lambda **what: said.append(what)
basicpitch_run.transcribe = lambda wav: [(0.0, 1.0, 60, 0.5)]
def hear(model, game):
    os.environ['GAME_MODEL'] = model
    def transcribe(wav, folder, say):
        if isinstance(game, Exception):
            raise game
        return game
    sys.modules['game_run'] = types.SimpleNamespace(transcribe=transcribe) if game != 'missing' else None
    del said[:]
    notes, by = basicpitch_run.hear('a.wav')
    assert by == said[-1]['by']
    return [n[2] for n in notes], said[-1]
notes = [(0.0, 1.0, 72, 0.6), (0.5, 1.5, 74, 0.6)]
print(json.dumps([hear('', notes), hear('/game', notes), hear('/game', []), hear('/game', RuntimeError('broken')), hear('/game', MemoryError()), hear('/game', 'missing')]))
`;
const python = process.platform === 'win32' ? 'python' : 'python3';

describe.skipIf(spawnSync(python, ['--version']).status !== 0)('who writes down a voice (item L40b)', () => {
  it('is GAME when it is there and hears notes, and Basic Pitch otherwise, never an error', () => {
    expect(JSON.parse(execFileSync(python, ['-B', '-X', 'utf8', '-c', HEAR], { encoding: 'utf8' }))).toEqual([
      [[60], { by: 'basicpitch' }],
      [[72, 74], { by: 'game' }],
      [[60], { by: 'basicpitch', why: 'no notes' }],
      [[60], { by: 'basicpitch', why: 'RuntimeError' }],
      [[60], { by: 'basicpitch', why: 'MemoryError' }],
      [[60], { by: 'basicpitch', why: 'ModuleNotFoundError' }],
    ]);
  });
});

describe('the weights of YourMT3+ (item L41)', () => {
  const file = Buffer.alloc(3_000_000, 'the weights of a program ');
  const servers: http.Server[] = [];
  afterEach(() => { for (const s of servers.splice(0)) s.close(); });
  async function authors(answer: { status?: number; body?: Buffer; cut?: boolean } = {}) {
    let asked = 0;
    const server = http.createServer((_req, res) => {
      asked++;
      res.writeHead(answer.status ?? 200, answer.cut ? { 'Content-Length': file.length } : {});
      if (answer.cut) return res.write(file.subarray(0, 1_000_000), () => res.destroy());
      res.end(answer.body ?? file);
    });
    servers.push(server);
    await new Promise<void>((go) => server.listen(0, '127.0.0.1', go));
    const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    return { answer, asked: () => asked, what: { name: 'test.ckpt', url, bytes: file.length, sha256: createHash('sha256').update(file).digest('hex') } };
  }
  const room = { MEMORY_BUDGET_MB: '18000' };
  const weights = (what: typeof YMT3, env: Record<string, string>) => {
    const lines: string[] = [];
    const ymt3 = new Ymt3Weights(settings({ ...room, ...env }), { what, log: (...a) => { lines.push(a.join(' ')); } });
    running.push(ymt3);
    return { ymt3, lines };
  };

  it('are the ones that were measured, from their authors', () => {
    expect(YMT3).toMatchObject({ bytes: 758957292, sha256: '7427055b51c3c8c86f6a35493cf0741d8db29186052055b59193590a82e6ec01' });
    expect(YMT3.url).toMatch(/^https:\/\/huggingface\.co\/spaces\/mimbres\/YourMT3\/resolve\/[0-9a-f]{40}\/.+_b80_ps2\/checkpoints\/model\.ckpt$/);
  });

  it('are downloaded once into the volume, and MT3 is alone until then', async () => {
    const { what, asked } = await authors();
    const dir = folder('ymt3-');
    const { ymt3 } = weights(what, { YMT3_DIR: dir });
    expect(ymt3.env()).toEqual({ YMT3_MODEL: '' });
    expect(ymt3.tell()).toMatchObject({ by: 'mt3' });
    await ymt3.open();
    expect(ymt3.tell()).toEqual({ by: 'both' });
    expect(ymt3.env()).toEqual({ YMT3_MODEL: path.join(dir, 'test.ckpt') });
    expect(fs.readFileSync(path.join(dir, 'test.ckpt')).equals(file)).toBe(true);
    expect(fs.readdirSync(dir)).toEqual(['test.ckpt']);
    const again = weights(what, { YMT3_DIR: dir });
    await again.ymt3.open();
    expect(again.ymt3.tell()).toEqual({ by: 'both' });
    expect(asked()).toBe(1);
    // the same length, but not the same: taken again
    fs.writeFileSync(path.join(dir, 'test.ckpt'), Buffer.alloc(file.length, 'x'));
    await again.ymt3.open();
    expect(fs.readFileSync(path.join(dir, 'test.ckpt')).equals(file)).toBe(true);
    expect(asked()).toBe(2);
  });

  it('are not used when they cannot be downloaded, are other ones or stop halfway, and leave nothing behind', async () => {
    const { what, answer, asked } = await authors({ status: 404 });
    const dir = folder('ymt3-');
    const { ymt3, lines } = weights(what, { YMT3_DIR: dir });
    const why = async () => { await ymt3.open(); expect(ymt3.env()).toEqual({ YMT3_MODEL: '' }); expect(fs.readdirSync(dir)).toEqual([]); return ymt3.tell(); };
    expect(await why()).toEqual({ by: 'mt3', why: 'HTTP 404' });
    expect(lines.at(-1)).toMatch(/^YourMT3\+: its weights are not here \(HTTP 404\); MT3 alone hears the other instruments, and they are tried again in 60 s/);
    answer.status = 200;
    for (const body of [Buffer.alloc(file.length, 'x'), Buffer.concat([file, Buffer.from('more')]), file.subarray(1)]) {
      answer.body = body;
      expect(await why()).toEqual({ by: 'mt3', why: 'sha256' });
    }
    answer.cut = true;
    expect((await why() as { why: string }).why).toMatch(/^[\w ]+$/);
    const none = weights(what, { YMT3_DIR: path.join(dir, 'none') });
    await none.ymt3.open();
    expect(none.ymt3.tell()).toEqual({ by: 'mt3', why: 'ENOENT' });
    expect(asked()).toBe(5);
  });

  it('are left out by one setting, or where there is no memory for the two, without asking anyone for them', async () => {
    const { what, asked } = await authors();
    for (const [env, why] of [[{ OTHERS_ENGINE: 'mt3' }, 'off'], [{ MEMORY_BUDGET_MB: '2900' }, 'memory']] as const) {
      const { ymt3 } = weights(what, { YMT3_DIR: folder('ymt3-'), ...env });
      await ymt3.open();
      expect(ymt3.tell()).toEqual({ by: 'mt3', why });
      // (MT3 alone then takes the memory it took before)
      expect(settings({ ...room, ...env }).memory.mt3).toBe(1300);
    }
    expect(asked()).toBe(0);
    expect(settings(room).memory.mt3).toBeGreaterThan(1300);
  });

  it('go to MT3’s conversions alone, and the log says whether YourMT3+ was in them', async () => {
    const { what, asked } = await authors();
    const dir = folder('ymt3-');
    fs.writeFileSync(path.join(dir, YMT3.name), 'not them');
    const t = await start({ ...room, YMT3_DIR: dir, YMT3_URL: what.url, YMT3_RETRY_S: '3600' });
    // (what comes is not the real one, so the service goes on with MT3 alone)
    for (let i = 0; i < 200 && !t.lines.some((l) => /YourMT3\+.*sha256/.test(l)); i++) await new Promise((r) => setTimeout(r, 25));
    expect((await (await t.call('/health')).json()).others).toEqual({ by: 'mt3', why: 'sha256' });
    const convert = async (text: string, engine: string) => {
      const { id } = await (await t.send([[wav(text), 'banda.wav']], '203.0.113.1', engine)).json();
      expect((await t.until(id, '203.0.113.1', ['done', 'failed'])).state).toBe('done');
      return (await t.call(`/jobs/${id}/result`)).text();
    };
    expect(await convert('seconds=5 env=YMT3_MODEL heardby=both', 'mt3')).toContain('env=""');
    expect(t.lines.some((l) => /done: mt3 by both, /.test(l))).toBe(true);
    // It heard nothing, was slow or has no weights yet: they are not taken again for that. It broke: they are looked at again
    const before = asked();
    for (const why of ['no_notes', 'too_long', 'not_ready']) await convert(`seconds=5 heardby=mt3 why=${why}`, 'mt3');
    expect(t.lines.some((l) => /done: mt3 by mt3 \(YourMT3\+: not ready\), /.test(l))).toBe(true);
    await new Promise((r) => setTimeout(r, 200));
    expect(asked()).toBe(before);
    await convert('seconds=5 heardby=mt3 why=RuntimeError', 'mt3');
    expect(t.lines.some((l) => /done: mt3 by mt3 \(YourMT3\+: RuntimeError\), /.test(l))).toBe(true);
    for (let i = 0; i < 200 && asked() === before; i++) await new Promise((r) => setTimeout(r, 25));
    expect(asked()).toBe(before + 1);
  });
});

// join_notes.py: whose notes the score of the other instruments has. (start, end, pitch, program, is_drum)
const JOIN = `
import json, sys
sys.path.insert(0, 'tools/leve/conversao/servico')
from join_notes import join
line = lambda program, pitches, at=0.0, long=0.5: [(at + i, at + i + long, p, program, False) for i, p in enumerate(pitches)]
drum = (0.0, 0.1, 38, 0, True)
said = lambda pair: [pair[1], [[round(n[0], 2), n[2], n[3], n[4]] for n in pair[0]]]
violin = line(40, [60, 62, 64, 65])
print(json.dumps({
  'choir': said(join(line(52, [60, 50]) + [drum], line(40, [60, 62, 64]))),
  'choir of a synthesizer': said(join(line(52, [60, 62, 64, 65, 67]) + [drum], violin)),
  'song': said(join(line(52, [60, 62]) + line(0, [70]) + [drum], violin + [drum])),
  'piano': said(join(line(0, [60, 62, 64, 65, 67]) + [drum], line(40, [60, 62, 64, 65]) + line(71, [80], 9.0))),
  'piano unlike': said(join(line(0, [50, 51, 52, 60]), violin)),
  'nothing from YourMT3+': said(join(line(48, [60]), [drum])),
  'nothing from MT3': said(join([], violin + [drum])),
  'mistakes': said(join([(0.0, 0.5, 60, 48, False), (0.0, 0.5, 72, 48, False), (1.2, 1.5, 62, 48, False), (2.0, 2.05, 50, 48, False), drum], violin)),
  'more': said(join([(1.0, 1.5, 55, 48, False), (6.0, 6.5, 41, 48, False)], violin + line(43, [40, 41], 5.0))),
  'one sound': said(join([(9.0, 9.5, 30, 48, False)], violin + [(0.02, 0.5, 60, 73, False), (1.0, 1.4, 74, 73, False)])),
}))
`;

describe.skipIf(spawnSync(python, ['--version']).status !== 0)('the notes of MT3 and of YourMT3+ as one (item L41)', () => {
  const run = (code: string, env: Record<string, string> = {}) => JSON.parse(execFileSync(python, ['-B', '-X', 'utf8', '-c', code], { encoding: 'utf8', env: { ...process.env, ...env } }));
  it('are YourMT3+’s with what only MT3 heard and is no mistake of its, on MT3’s instruments for a choir and for a piano both hear (item L41c)', () => {
    const violin = [[0, 60, 40, false], [1, 62, 40, false], [2, 64, 40, false], [3, 65, 40, false]];
    expect(run(JOIN)).toEqual({
      choir: ['named', [[0, 60, 52, false], [1, 50, 52, false], [1, 62, 52, false], [2, 64, 52, false]]],
      'choir of a synthesizer': ['mt3', [[0, 60, 52, false], [1, 62, 52, false], [2, 64, 52, false], [3, 65, 52, false], [4, 67, 52, false], [0, 38, 0, true]]],
      // (two of three notes are voices: until L41c such a song was MT3's alone)
      song: ['both', [[0, 60, 40, false], [0, 70, 40, false], [1, 62, 40, false], [2, 64, 40, false], [3, 65, 40, false], [0, 38, 0, true]]],
      // (and the clarinet YourMT3+ hears in it is the piano)
      piano: ['named', [[0, 60, 0, false], [1, 62, 0, false], [2, 64, 0, false], [3, 65, 0, false], [4, 67, 0, false], [9, 80, 0, false]]],
      // (the notes only the "piano" has go to the violin beside them)
      'piano unlike': ['both', [[0, 50, 40, false], [0, 60, 40, false], [1, 51, 40, false], [1, 62, 40, false], [2, 52, 40, false], [2, 64, 40, false], [3, 60, 40, false], [3, 65, 40, false]]],
      'nothing from YourMT3+': ['mt3', [[0, 60, 48, false]]],
      'nothing from MT3': ['both', [...violin, [0, 38, 0, true]]],
      // an octave above a note that sounds, a note that begins again while it is held, one too short; and the drums are YourMT3+'s
      mistakes: ['both', violin],
      more: ['both', [[0, 60, 40, false], [1, 55, 40, false], [1, 62, 40, false], [2, 64, 40, false], [3, 65, 40, false], [5, 40, 43, false], [6, 41, 43, false]]],
      // of two instruments on the same note, the one with more notes
      'one sound': ['both', [[0, 60, 40, false], [1, 74, 73, false], [1, 62, 40, false], [2, 64, 40, false], [3, 65, 40, false], [9, 30, 40, false]]],
    });
  });

  it('say how long is left by the slower of the two, without the time each took to open (item L41c)', () => {
    expect(run(`
import json, sys
sys.path.insert(0, 'tools/leve/conversao/servico')
from both_run import Heard
said, now = [], [0]
h = Heard(lambda **what: said.append([now[0], what['done'], what['total'], what.get('left_s')]), lambda: now[0])
h.wait_for('ymt3')
for now[0], who, done, total in [(5, 'mt3', 0, 12), (9, 'mt3', 4, 12), (15, 'ymt3', 0, 40), (23, 'ymt3', 8, 40), (25, 'mt3', 8, 12), (31, 'ymt3', 16, 40)]:
    h.tell(who, done, total)
h.without('mt3')
now[0] = 39
h.tell('ymt3', 24, 40)
print(json.dumps(said))`)).toEqual([
      [0, 0, 1, null], [5, 0, 1, null], [9, 0, 1, null], [15, 0, 40, null],
      // (8 pieces in 8 s, 32 to go; by the clock of the whole, opening too, it was 92)
      [23, 8, 40, 32],
      // (what MT3 says in between moves neither the piece nor the pace of the other)
      [25, 8, 40, 30], [31, 16, 40, 24], [39, 24, 40, 16],
    ]);
  });

  it('are MT3’s alone when YourMT3+ is not there, breaks, hears nothing or takes too long, and never an error', () => {
    const dir = folder('both-');
    fs.writeFileSync(path.join(dir, 'ymt3_run.py'), `
import json, os, sys, time
how = os.environ['YMT3_MODEL']
print('melodraft: {"step":"listen","done":1,"total":4}', file=sys.stderr, flush=True)
if how == 'breaks': raise RuntimeError('broken')
if how == 'slow': time.sleep(60)
if how == 'exits': sys.exit('it (cannot) go-on, really')
json.dump([] if how == 'silent' else [['a']] if how == 'strange' else [[0.0, 1.0, 72, 40, False]], open(sys.argv[2], 'w'))
`);
    const code = `
import json, os, sys, tempfile, time, types
sys.path.insert(0, 'tools/leve/conversao/servico')
import audio_in, both_run
both_run.HERE = os.environ['FAKE']
class Notes(list):
    def add(self, **what): self.append(types.SimpleNamespace(**what))
class Sequence:
    def __init__(self, **what): self.notes, self.tempos, self.total_time = Notes(), Notes(), 0
music_pb2 = types.SimpleNamespace(NoteSequence=Sequence)
protobuf = types.ModuleType('note_seq.protobuf'); protobuf.music_pb2 = music_pb2
sys.modules.update({'note_seq': types.ModuleType('note_seq'), 'note_seq.protobuf': protobuf, 'numpy': types.SimpleNamespace(save=lambda path, audio: open(path, 'w').close())})
heard = []
class Transcriber:
    def __init__(self, threads): pass
    def transcribe(self, audio, say):
        say('listen', 0, 2); say('listen', 1, 2)
        return both_run.sequence(heard)
def write_midi(ns, path, chosen=False): json.dump([[n.pitch, n.program] for n in ns.notes], open(path, 'w'))
sys.modules['mt3_run'] = types.SimpleNamespace(load_audio=lambda source: 'audio', Transcriber=Transcriber, write_midi=write_midi, as_before=lambda target, audio: None)
out = {}
for how, notes in [('', [60]), ('hears', [60]), ('breaks', [60]), ('silent', [60]), ('strange', [60]), ('exits', [60]), ('slow', [60]), ('hears', []), ('silent', []), ('', [])]:
    os.environ['YMT3_MODEL'], os.environ['YMT3_PATIENCE_S'] = how, '1.5' if how == 'slow' else '20'
    heard[:] = [(5.0, 6.0, p, 48, False) for p in notes]
    said = []
    audio_in.say = lambda **what: said.append(what)
    target = os.path.join(os.environ['FAKE'], 'out.mid')
    if os.path.exists(target): os.remove(target)
    began = time.monotonic()
    code = both_run.main(['in.wav', target])
    assert time.monotonic() - began < 20
    steps = [s for s in said if s.get('step') == 'listen']
    assert all(s['done'] <= s['total'] for s in steps)
    out[f'{how or "alone"} {len(notes)}'] = [code, json.load(open(target)) if os.path.exists(target) else None, next((s for s in said if 'by' in s), None)]
# (item L41b: the same with instruments chosen; no choice, or one that breaks, gives the file of before)
taken = []
import choose
choose.take_out = lambda target, drums: taken.append(drums)
drum = (5.5, 5.6, 38, 0, True)
for how, names, more in [('hears', 'voice,violin', []), ('', 'viola,drums', []), ('hears', 'viola,tuba', [drum]), ('', 'drums', []), ('', 'drums', [drum]), ('', '', [drum]), ('', 'kazoo', []), ('', 'broken', [])]:
    os.environ['YMT3_MODEL'], os.environ['INSTRUMENTS'] = how, names if names != 'broken' else 'viola'
    heard[:] = [(5.0, 6.0, 60, 52 if 'voice' in names else 48, False), *more]
    said = []
    whole = choose.give
    if names == 'broken': choose.give = None
    both_run.main(['in.wav', target])
    choose.give = whole
    out[f'chosen {names or "none"} {how}{len(more)}'] = [json.load(open(target)), next((s for s in said if 'choice' in s), None), taken[:]]
    taken.clear()
del os.environ['YMT3_PATIENCE_S'], os.environ['INSTRUMENTS']
out['patience'] = [both_run.patience(took, seconds) for took, seconds in ((10, 5), (100, 600), (776, 600))]
print(json.dumps(out))
`;
    // (each, with what MT3 took, within the time the service gives: 300 s, or three times 15 s and 2 s for each second of audio)
    expect(run(code, { FAKE: dir })).toEqual({
      patience: [60, 900, 1164],
      'alone 1': [0, [[60, 48]], { by: 'mt3', why: 'not ready' }],
      'hears 1': [0, [[72, 40], [60, 40]], { by: 'both' }],
      'breaks 1': [0, [[60, 48]], { by: 'mt3', why: 'RuntimeError' }],
      'silent 1': [0, [[60, 48]], { by: 'mt3', why: 'no notes' }],
      'strange 1': [0, [[60, 48]], { by: 'mt3', why: 'ValueError' }],
      'exits 1': [0, [[60, 48]], { by: 'mt3', why: 'itcannotgoonreally' }],
      'slow 1': [0, [[60, 48]], { by: 'mt3', why: 'too long' }],
      'hears 0': [0, [[72, 40]], { by: 'both' }],
      'silent 0': [2, null, null],
      'alone 0': [2, null, null],
      // (item L41c: a choir's notes are all the voice's, also the one which YourMT3+ heard on a violin that was chosen)
      'chosen voice,violin hears0': [[[72, 52], [60, 52]], { choice: 'used', left_out: 0 }, []],
      'chosen viola,drums 0': [[[60, 41]], { choice: 'used', left_out: 0 }, []],
      'chosen viola,tuba hears1': [[[72, 41], [60, 41]], { choice: 'used', left_out: 0 }, []],
      'chosen drums 0': [[[60, 48]], { choice: 'aside' }, []],
      'chosen drums 1': [[[60, 48], [38, 0]], { choice: 'used', left_out: 1 }, [false]],
      'chosen none 1': [[[60, 48], [38, 0]], null, []],
      'chosen kazoo 0': [[[60, 48]], null, []],
      'chosen broken 0': [[[60, 48]], { choice: 'aside' }, []],
    });
  }, 60_000);
});

// choose.py and both_run.give: whose the notes are when the person said which instruments play (item L41b)
describe.skipIf(spawnSync(python, ['--version']).status !== 0)('the notes given to the instruments chosen (item L41b)', () => {
  const run = (code: string) => JSON.parse(execFileSync(python, ['-B', '-X', 'utf8', '-c', "import json, sys\nsys.path.insert(0, 'tools/leve/conversao/servico')\nimport choose\n" + code], { encoding: 'utf8' }));

  it('know the same instruments as the service, each written with a program of its own that it is also heard by', () => {
    const [names, programs, heard, low] = run(`
t = choose.INSTRUMENTS
print(json.dumps([sorted([*t, choose.DRUMS]), [v[0] for v in t.values()], [n for n, v in t.items() if v[0] not in v[1]], [n for n, v in t.items() if not 0 <= v[2] <= v[4] <= v[3] <= 127]]))`);
    expect(names).toEqual([...INSTRUMENTS].sort());
    expect(new Set(programs).size).toBe(INSTRUMENTS.length - 1);
    expect(heard).toEqual([]);
    expect(low).toEqual([]);
  });

  it('stay all there, on a chosen instrument each: the one that was heard, or the most like it', () => {
    const said = run(`
line = lambda program, *pitches: [(i * 1.0, i + 0.5, p, program, False) for i, p in enumerate(pitches)]
drum = (0.0, 0.1, 38, 0, True)
def given(notes, names, heard=None):
    out = choose.give(notes, heard or [notes], names)
    assert sorted(n[:3] for n in out) == sorted(n[:3] for n in notes)
    return [n[3] for n in out if not n[4]] + (['drums'] if any(n[4] for n in out) else [])
print(json.dumps({
  'as heard': given(line(40, 72, 50) + line(42, 48), ['cello', 'violin']),
  'like it': given(line(48, 76, 40), ['cello', 'flute', 'violin']),
  'like the family': given(line(73, 70), ['clarinet', 'electric-guitar']),
  'a section': given(line(42, 48), ['bassoon', 'strings']),
  'not the section': given(line(42, 48), ['cello', 'strings']),
  'forgotten': given(line(73, 80) + [drum], ['tuba']),
  'as it was before the merge': given(line(48, 60, 62), ['oboe', 'violin'], [line(68, 60, 62)]),
  'only the other heard it': given(line(40, 72) + [(0.1, 0.4, 50, 0, False)], ['piano', 'violin'], [line(40, 72)]),
}))`);
    expect(said).toEqual({
      // (a low note heard on the violin stays with it, though the cello plays it)
      'as heard': [42, 40, 40],
      'like it': [40, 42],
      'like the family': [71],
      'a section': [48],
      'not the section': [42],
      forgotten: [58, 'drums'],
      'as it was before the merge': [68, 68],
      'only the other heard it': [40, 40],
    });
  });

  it('are only left out when they are the drums, or everything else, and were not chosen; and they are counted', () => {
    expect(run(`
drums, notes = [(0, 1, 38, 0, True)] * 3, [(0, 1, 60, 40, False)] * 2
all = notes + drums
print(json.dumps([choose.left_out(all, ['violin']), choose.left_out(all, ['violin', 'drums']), choose.left_out(all, ['drums']), choose.left_out(notes, ['violin']), choose.left_out(drums, ['drums']),
  choose.usable(notes, ['drums']), choose.usable(drums, ['violin']), choose.usable(all, ['drums']), choose.usable(notes, ['tuba'])]))`)).toEqual([[true, 3], null, [false, 2], null, null, false, false, true, true]);
  });

  it('are taken out of the finished file with everything else where it was', () => {
    expect(run(`
import types
class M:
    def __init__(self, type, time=0, channel=None): self.type, self.time, self.channel, self.is_meta = type, time, channel, channel is None
    def copy(self, time): return M(self.type, time, self.channel)
class File:
    def __init__(self, target): self.tracks = [[M('set_tempo'), M('time_signature', 4)], [M('note_on', 5, 0), M('note_on', 2, 9), M('note_off', 3, 0)], [M('note_on', 1, 9), M('end_of_track', 2)]]
    def save(self, target): out.append([[[m.type, m.time] for m in t] for t in self.tracks])
sys.modules['mido'] = types.SimpleNamespace(MidiFile=File, MidiTrack=list)
out = []
choose.take_out('a.mid', True); choose.take_out('a.mid', False)
print(json.dumps(out))`)).toEqual([
      [[['set_tempo', 0], ['time_signature', 4]], [['note_on', 5], ['note_off', 5]]],
      [[['set_tempo', 0], ['time_signature', 4]], [['note_on', 7]], [['note_on', 1], ['end_of_track', 2]]],
    ]);
  });
});

describe('the weights of Beat This! (item L34)', () => {
  const file = Buffer.alloc(500_000, 'where the beats are ');
  const what = { name: 'beats.ckpt', url: '', bytes: file.length, sha256: createHash('sha256').update(file).digest('hex') };
  const servers: http.Server[] = [];
  afterEach(() => { for (const s of servers.splice(0)) s.close(); });
  async function authors(answer: { status: number; asked: number }) {
    const server = http.createServer((_req, res) => { answer.asked++; res.writeHead(answer.status); res.end(file); });
    servers.push(server);
    await new Promise<void>((go) => server.listen(0, '127.0.0.1', go));
    return `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  }
  const weights = (url: string, env: Record<string, string>) => {
    const beats = new BeatsWeights(settings({ BEATS_URL: url, ...env }), { what });
    running.push(beats);
    return beats;
  };

  it('are the ones that were measured, taken once from their authors, and the rhythm is as before until then', async () => {
    expect(BEATS).toMatchObject({ bytes: 81058141, sha256: '8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331' });
    expect(BEATS.url).toMatch(/^https:\/\/cloud\.cp\.jku\.at\/.+\/final0\.ckpt$/);
    const answer = { status: 200, asked: 0 };
    const url = await authors(answer);
    const dir = folder('beats-');
    const beats = weights(url, { BEATS_DIR: dir });
    expect(beats.env('basicpitch')).toEqual({ BEATS_WEIGHTS: '' });
    expect(beats.tell()).toMatchObject({ by: 'before' });
    await beats.open();
    // the voice, the piano (L23k5) and the others (L40f)
    const file = path.join(dir, 'beats.ckpt');
    expect(beats.tell()).toEqual({ by: 'beat_this', for: ['basicpitch', 'transkun', 'mt3'] });
    expect(['basicpitch', 'transkun', 'mt3'].map((e) => beats.env(e).BEATS_WEIGHTS)).toEqual([file, file, file]);
    // (the way back for the others alone, without a new image)
    const two = weights(url, { BEATS_DIR: dir, BEATS_FOR: 'voice, piano,nobody' });
    await two.open();
    expect(['basicpitch', 'transkun', 'mt3'].map((e) => two.env(e).BEATS_WEIGHTS)).toEqual([file, file, '']);
    await weights(url, { BEATS_DIR: dir }).open();
    expect(answer.asked).toBe(1);
    // (the way back, without a new image: nobody is asked for them, and the programs get nothing)
    const off = weights(url, { BEATS_DIR: folder('beats-'), BEATS_FOR: '' });
    await off.open();
    expect([off.tell(), off.env('basicpitch'), answer.asked]).toEqual([{ by: 'before', why: 'off' }, { BEATS_WEIGHTS: '' }, 1]);
  });

  it('fail no conversion of any audio, and the log says whose beats the rhythm is on', async () => {
    const answer = { status: 404, asked: 0 };
    const t = await start({ BEATS_FOR: 'voice,piano', BEATS_DIR: folder('beats-'), BEATS_URL: await authors(answer), BEATS_RETRY_S: '3600' });
    for (let i = 0; i < 200 && !t.lines.some((l) => l.includes('HTTP 404')); i++) await new Promise((r) => setTimeout(r, 25));
    expect(t.lines.some((l) => /^Beat This!: its weights are not here \(HTTP 404\); the rhythm of the audio is written as before, /.test(l))).toBe(true);
    expect((await (await t.call('/health')).json()).beats).toEqual({ by: 'before', why: 'HTTP 404' });
    const convert = async (text: string, engine: string) => {
      const { id } = await (await t.send([[wav(text), 'banda.wav']], '203.0.113.1', engine)).json();
      expect((await t.until(id, '203.0.113.1', ['done', 'failed'])).state).toBe('done');
      return (await t.call(`/jobs/${id}/result`)).text();
    };
    for (const engine of ['transkun', 'basicpitch', 'mt3']) expect(await convert('seconds=5 env=BEATS_WEIGHTS rhythmby=before why=not_ready', engine)).toContain('env=""');
    expect(t.lines.filter((l) => /done: \w+, rhythm by before \(Beat This! not ready\), /.test(l))).toHaveLength(2);
    expect(t.lines.some((l) => /done: mt3, \d/.test(l))).toBe(true); // (it was not asked for)
    await convert('seconds=5 rhythmby=beat_this', 'transkun');
    expect(t.lines.some((l) => /done: transkun, rhythm by beat_this, /.test(l))).toBe(true);
    // No beat in the audio: they are not taken again for that. It broke: they are looked at again
    await convert('seconds=5 rhythmby=before why=no_beats', 'transkun');
    await new Promise((r) => setTimeout(r, 200));
    expect(answer.asked).toBe(1);
    await convert('seconds=5 rhythmby=before why=RuntimeError', 'transkun');
    for (let i = 0; i < 200 && answer.asked < 2; i++) await new Promise((r) => setTimeout(r, 25));
    expect(answer.asked).toBe(2);
  });
});

// beats.py's place, with stand-ins for Beat This! and for the notes put on its beats
const PLACE = `
import json, os, sys, types
sys.path.insert(0, 'tools/leve/conversao/servico')
import audio_in, beats
said, done = [], []
audio_in.say = lambda **what: said.append(what)
def place(weights, heard, fits, others=None):
    beats.WEIGHTS = weights
    beats.hear = lambda source: heard
    def on_beats(source, target, scores, before=None):
        if isinstance(fits, Exception): raise fits
        assert before == (others and others()) # (the beats of before, for the engines of every instrument: L23k6)
        assert scores == 'beats' # (of a voice, without the bar lines: L23k5)
        return fits
    sys.modules['rhythm'] = types.SimpleNamespace(on_beats=on_beats)
    del said[:], done[:]
    beats.place('a.wav', 'a.mid', lambda: done.append('as before'), meter=False, others=others)
    return [*said, *done]
print(json.dumps([place('w', (['beats', 'lines'], None), True), place('', None, True), place('w', (None, 'killed 9'), True), place('w', (['beats', 'lines'], None), False), place('w', (['beats', 'lines'], None), ValueError('x')), place('w', (['beats', 'lines'], None), True, lambda: [1, 2])]))
del said[:]
beats.WEIGHTS = ''
beats.place('a.wav', 'a.mid')
assert said == []
`;
// rhythm.py: what the page has of 16 beats of notes at 100 a minute, each beat with the parts said, played this loosely (seconds)
const RHYTHM = `
import json, sys
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
import rhythm
def page(parts, loose=0.0, beats=16, bpm=100, silence=1.23):
    rng, step = np.random.default_rng(7), 60 / bpm
    at = sorted(b + p for b in range(beats) for p in parts[b % len(parts)])
    spans = [(silence + a * step + rng.normal(0, loose), silence + z * step - 0.03) for a, z in zip(at, at[1:] + [beats])]
    score = np.full(int(50 * (silence + beats * step + 1)), -6.0)
    for b in range(beats): score[round(50 * (silence + b * step))] = 4.0
    way = rhythm.choose(spans, score)
    unit = 1.5 if way['compound'] else 1
    return {'cuts': [int(c) for c in way['cuts']], 'compound': bool(way['compound']), 'right': bool(np.allclose(way['starts'], at, atol=1e-6)),
            'joined': bool(np.allclose(way['stops'][:-1], way['starts'][1:], atol=1e-6)), 'speed': abs(60 / float(np.median(np.diff(way['times']))) - bpm) <= 2}
half, four, three = [0, 0.5], [0, 0.25, 0.5, 0.75], [0, 1 / 3, 2 / 3]
print(json.dumps({'eighths': page([half, [0]]), 'loose eighths': page([half, [0]], 0.03), 'sixteenths': page([four, half, [0]]), 'some thirds': page([half, half, half, three]),
                  'thirds': page([three, three, [0, 2 / 3], [0]]), 'nothing to go by': rhythm.choose([(1.0, 1.5)], np.zeros(3)) is None}))
`;
// L23k5: a tune of 12 measures at 100 a minute, bass on the first beat of each and chords on the others, `lead` beats before the
// first bar line: what the service says of its meter, and the one there was before; the network's numbers are the service's own
const METER = `
import contextlib, io, json, sys, types
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
import meter, mt3_run, rhythm
AIR = [72, 74, 76, 77, 79, 77, 76, 74, 72, 71, 72, 74]
def tune(count, lead, thirds=False):
    notes, total, parts = [], lead + 12 * count, [0, 1 / 3, 2 / 3] if thirds else [0, 0.5]
    for b in range(total):
        at, chord = (b - lead) % count, [(48, 64, 67), (53, 65, 69), (55, 65, 71), (48, 64, 67)][max(0, (b - lead) // count) % 4]
        if at == 0: notes.append((b, min(count, 2), chord[0] - 12, 85))
        elif b >= lead: notes += [(b, 0.9, p, 60) for p in chord[1:]]
        for p in [0] if at == 0 or b == total - 1 else parts:
            notes.append((b + p, 0.9 if at == 0 or b == total - 1 else parts[1], AIR[(b * 2 + (p > 0)) % 12] + 3 * (at == 0), 84 if at == 0 else 74))
    return total, [(1 + b * 0.6, 1 + (b + d) * 0.6 - 0.02, float(p), float(v), False) for b, d, p, v in sorted(notes)]
def heard(count, lead, thirds=False):
    total, notes = tune(count, lead, thirds)
    beat, line = np.full((2, 50 * (total + 4)), -6.0)
    beat[np.round(50 * (1 + 0.6 * np.arange(total))).astype(int)] = 4
    line[np.round(50 * (1 + 0.6 * np.arange(lead, total, count))).astype(int)] = 3
    spans, (*_, pitch, level, drum) = [n[:2] for n in notes], [np.array(v) for v in zip(*notes)]
    say = lambda w: [w['count'], w['line'], bool(w['compound'])]
    return say(rhythm.choose(spans, beat, None, (pitch, level, drum, line))), say(rhythm.choose(spans, beat))
def asked(count, lead, bpm, four, thirds=False):  # (L23k6: the beats of before L34, this fast, as a second opinion; none with 0)
    total, notes = tune(count, lead, thirds)
    beat, line = np.full((2, 50 * (total + 4)), -6.0)
    beat[np.round(50 * (1 + 0.6 * np.arange(total))).astype(int)] = 1
    spans, (*_, pitch, level, drum) = [n[:2] for n in notes], [np.array(v) for v in zip(*notes)]
    way = rhythm.choose(spans, beat, None, (pitch, level, drum, line), (bpm and np.arange(1, 1 + 0.6 * total, 60 / bpm) if bpm else None, False, four))
    return [round(way['bpm']), way['count'], way['line'], bool(way['compound'])]
def before(count, lead):  # (on the beats of before L34, the first of them one before the music)
    total, notes = tune(count, lead)
    events = [(s, 0, types.SimpleNamespace(type=t, velocity=int(v), note=int(p), channel=0)) for a, z, p, v, _ in notes for s, t in ((a, 'note_on'), (z, 'note_off'))]
    return mt3_run.heard_lines(events, 1 + 0.6 * np.arange(-1, total), False, 4)
out = {'waltz': heard(3, 0), 'waltz from its third beat': heard(3, 1), 'march from its fourth beat': heard(4, 1), 'nine eighths': heard(3, 0, True),
       'before: waltz from its third beat': before(3, 1), 'before: a measure begins the page': before(4, 3)}
out['asked: waltz from its third beat'] = [asked(3, 1, bpm, 4) for bpm in (100, 200, 50, 0)] # (what is heard is plain)
out['asked: nine eighths'] = asked(3, 0, 100, 4, True)
def taken(bpm, lead, parts=(0, 0.5), compound=False): # which way comes first, when meter.py has it likelier than the one at 100 by lead
    way = lambda name, bpm, parts, compound: {'name': name, 'bpm': bpm, 'compound': compound, 'nats': 1, 'times': np.arange(40) * 60 / bpm, 'places': np.array([b + p for b in range(16) for p in parts])}
    said = np.full((2, 9), -9.0)
    said[0, 6], said[1, 6] = 0, lead # (four beats, from the second one)
    after = rhythm.after_before(said, [way('1', 100, (0, 0.5), False), way('1' if compound else 'x', bpm, parts, compound)], [(0, 1)], (np.arange(16) * 0.6, False, 4))
    return int(after.max(1).argmax())
out['taken'] = [taken(50, 3), taken(50, 5), taken(200, 1), taken(200, 2), taken(100, 2, (0, 1 / 3, 2 / 3), True), taken(100, 3, (0, 1 / 3, 2 / 3), True)]
thirds = [{'name': '1', 'bpm': 80, 'compound': c, 'nats': 1, 'times': np.arange(40) * 0.75, 'places': np.array([b + p for b in range(16) for p in (0, 1 / 3, 2 / 3)])} for c in (False, True)]
out['only thirds'] = int(rhythm.after_before(np.array([[0.0] * 9, [-6.0] * 9]), thirds, [(0, 1)], (None, False, 4)).max(1).argmax())
meter.WEIGHTS = 'nowhere'
meter.load.cache_clear()
with contextlib.redirect_stderr(io.StringIO()) as said:
    out['before: without the numbers'] = [before(3, 1), said.getvalue().strip()]
out['written'] = [rhythm.signatures(*a) for a in ((0, 4, False, 0, 480), (0, 3, False, 0, 480), (1, 3, False, 0, 480), (1, 4, False, 240, 480), (1, 4, False, 160, 480), (1, 2, True, 480, 720), (3, 4, False, 360, 480))]
print(json.dumps(out))
`;
// L23k7: a person holds the music for a beat, and Beat This! hears one beat too many there; or one is lost. In which measure the
// bass of each measure is written (0, 1, 2... when every bar line is right), with PIANO_BARS on, with bars.npz away, and off;
// and the likeliest way to count six beats, by bars.py, against all the ways there are, one by one
const BARS = `
import contextlib, io, itertools, json, os, sys
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
import bars, rhythm
os.environ['PIANO_BARS'] = '1'
AIR = [72, 74, 76, 77, 79, 77, 76, 74, 72, 71, 72, 74]
def held(count, more, lost, at=6):
    clock, notes = lambda b: 1 + 0.6 * (b + (more if b >= at * count else 0)), []
    beat, line = np.full((2, 50 * (12 * count + 6)), -6.0)
    for b in range(12 * count):
        k, chord = b % count, [(48, 64, 67), (53, 65, 69), (55, 65, 71), (48, 64, 67)][b // count % 4]
        notes += [(clock(b), clock(b) + 1.16, chord[0] - 12, 85)] if k == 0 else [(clock(b), clock(b) + 0.54, p, 60) for p in chord[1:]]
        notes += [(clock(b) + p, clock(b) + p + (0.54 if k == 0 else 0.28), AIR[(b * 2 + (p > 0)) % 12] + 3 * (k == 0), 84 if k == 0 else 74) for p in ([0] if k == 0 else [0, 0.3])]
        if b != lost: beat[round(50 * clock(b))] = 4
        if k == 0: line[round(50 * clock(b))] = 3
    if more: beat[round(50 * (clock(at * count) - 0.6))] = 4
    s, e, p, v = (np.array(x, float) for x in zip(*sorted(notes)))
    way = rhythm.choose(list(zip(s, e)), beat, None, (p, v, p < 0, line))
    return [way['count'], [round(float(x), 2) for x in ((way['starts'] - way['line']) / way['count'])[p < 48]]]
out = {'held': held(4, 1, None), 'held, in three': held(3, 1, None), 'steady': held(4, 0, None)}
rng = np.random.default_rng(3)
places, breaks, opening = rng.normal(0, 2, (6, 9)), -np.abs(rng.normal(0, 2, (6, 2))), rng.normal(0, 1, 9)
off = []
for count in (2, 3, 4):
    ways = {}
    for first in range(count):
        for kinds in itertools.product((0, 1, -1), repeat=5):
            broken = [(t + 1, kind) for t, kind in enumerate(kinds) if kind]
            ways[first, tuple(broken)] = bars.score(places, breaks, opening, count, first, broken)
    first, broken = bars.path(places, breaks, opening, count)
    off.append(max(ways.values()) - ways[first, tuple(broken)])
out['the likeliest'] = bool(max(off) < 1e-9)
bars.WEIGHTS = 'nowhere'
bars.load.cache_clear()
with contextlib.redirect_stderr(io.StringIO()) as said:
    out['without the numbers'] = [held(4, 1, None), said.getvalue().strip()]
    del os.environ['PIANO_BARS']
    out['off'] = [held(4, 1, None), said.getvalue().count('\\n')]
print(json.dumps(out))
`;
const numpy = spawnSync(python, ['-c', 'import numpy']).status === 0;

describe.skipIf(spawnSync(python, ['--version']).status !== 0)('the rhythm of the audio (item L34)', () => {
  const run = (code: string) => JSON.parse(execFileSync(python, ['-B', '-X', 'utf8', '-c', code], { encoding: 'utf8' }));
  it('is on the beats of Beat This! when it is there and finds them, and as before otherwise, never an error', () => {
    const [beat, write] = [{ step: 'beat', long: true }, { step: 'write' }];
    expect(run(PLACE)).toEqual([
      [beat, write, { beats: 'beat_this' }],
      [{ step: 'beat' }, { beats: 'before', why: 'not ready' }, 'as before'],
      [beat, { beats: 'before', why: 'killed 9' }, 'as before'],
      [beat, write, { beats: 'before', why: 'no beats' }, 'as before'],
      [beat, write, { beats: 'before', why: 'ValueError' }, 'as before'],
      [beat, write, { beats: 'beat_this' }],
    ]);
  });

  it.skipIf(!numpy)('has the figures that were played: a loose player gets no finer ones, and the silence before the music is left out', () => {
    const said = run(RHYTHM);
    const right = { compound: false, right: true, joined: true, speed: true };
    expect(said).toEqual({
      eighths: { ...right, cuts: [1, 2] },
      'loose eighths': { ...right, cuts: [1, 2] },
      sixteenths: { ...right, cuts: [1, 2, 4] },
      'some thirds': { ...right, cuts: [1, 2, 3] },
      thirds: { ...right, compound: true, cuts: [1, 3] },
      'nothing to go by': true,
    });
  });

  // Items L23k5 and L23k6
  it.skipIf(!numpy)('has the meter and the first bar line that were played, a pickup too, and the ones of before when they cannot be told', () => {
    expect(run(METER)).toEqual({
      waltz: [[3, 0, false], [4, 0, false]],
      'waltz from its third beat': [[3, 1, false], [4, 0, false]],
      'march from its fourth beat': [[4, 1, false], [4, 0, false]],
      'nine eighths': [[3, 0, true], [4, 0, true]],
      'before: waltz from its third beat': [3, 2],
      'before: a measure begins the page': null, // (as it is written anyway)
      'before: without the numbers': [null, 'the meter as before: FileNotFoundError'],
      // L23k6: the beats of before are a second opinion. What the notes and Beat This! say plainly stays; another speed or another
      // cut of the beat has to be likelier by more; and beats which are always in thirds are dotted ones
      'asked: waltz from its third beat': [[100, 3, 1, false], [100, 3, 1, false], [100, 3, 1, false], [100, 3, 1, false]],
      'asked: nine eighths': [100, 3, 0, true],
      taken: [0, 1, 0, 1, 0, 1],
      'only thirds': 1,
      // [the ticks left out, the meters of the file]: the pickup is a shorter measure, from its first note
      written: [
        [0, []],
        [0, [[0, 3, 4]]],
        [0, [[0, 1, 4], [480, 3, 4]]],
        [240, [[0, 1, 8], [240, 4, 4]]],
        [0, [[0, 1, 4], [480, 4, 4]]], // (a third of a beat: from the beat)
        [480, [[0, 1, 8], [240, 6, 8]]],
        [360, [[0, 9, 16], [1080, 4, 4]]],
      ],
    });
  });
});

describe.skipIf(!numpy)('the bar lines of a piano played by a person (item L23k7)', () => {
  it('follow the music where the count of the beats breaks, with PIANO_BARS on, and are the ones of before when it is off or they cannot be told', () => {
    const right = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const broken = right.map((x) => (x < 6 ? x - 0.25 : x)); // (one first bar line for the whole piece: a beat out until there)
    expect(JSON.parse(execFileSync(python, ['-B', '-X', 'utf8', '-c', BARS], { encoding: 'utf8' }))).toEqual({
      held: [4, right],
      'held, in three': [3, right],
      steady: [4, right],
      'the likeliest': true,
      'without the numbers': [[4, broken], 'the bar lines as before: FileNotFoundError'],
      off: [[4, broken], 1],
    });
  });
});

describe('the image GitHub builds', () => {
  it('has every file of the service, and homr changed before anything runs it', () => {
    const dir = 'tools/leve/conversao/servico';
    const text = fs.readFileSync(path.join(dir, 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');
    const names = ['homr.txt', 'transkun.txt', 'mt3.txt', 'basicpitch.txt', 'ymt3.txt', 'homr_patch.py', 'run-engine.sh', 'server.mjs', 'config.mjs', 'address.mjs', 'files.mjs',
      'queue.mjs', 'feedback.mjs', 'feedbackFiles.mjs', 'totals.mjs', 'refusals.mjs', 'progress.mjs', 'weights.mjs', 'game.mjs', 'ymt3.mjs', 'beats.mjs', 'instruments.mjs', 'probe.py', 'homr_run.py', 'transkun_run.py', 'mt3_run.py', 'mt3_logmel.py', 'both_run.py', 'ymt3_run.py', 'join_notes.py', 'choose.py', 'basicpitch_run.py', 'game_run.py', 'audio_in.py', 'confidence.py', 'beats.py', 'rhythm.py', 'meter.py', 'meter.npz', 'bars.py', 'bars.npz'];
    // what image.mjs sends to GitHub: these, the Dockerfile and the workflow, and nothing else
    expect(imageFiles().sort()).toEqual(['.github/workflows/converter-image.yml', ...['Dockerfile', ...names].map((n) => `${dir}/${n}`)].sort());
    // every module a program of the image takes from beside it is in the image too
    for (const name of names.filter((n) => n.endsWith('.mjs')))
      for (const [, other] of fs.readFileSync(path.join(dir, name), 'utf8').matchAll(/from '\.\/([^']+)'/g)) expect(names, name).toContain(other);
    expect(text).toMatch(/^COPY --chmod=755 run-engine\.sh \/app\/$/m);
    // L23d: homr is changed right after pip installs it, before anything runs it
    expect(text).toMatch(/pip install --no-cache-dir -r \/tmp\/homr\.txt \\\n\s+&& \/opt\/homr\/bin\/python -I \/tmp\/homr_patch\.py &&/);
    // L23t: the temporary files of a program (MT3 writes the whole audio in one) go in the job's folder, which is deleted
    // however it ends; the audio is read in one place, with its limits; a stopped program leaves no process behind
    const engine = fs.readFileSync(path.join(dir, 'run-engine.sh'), 'utf8');
    expect(engine).toMatch(/^export TMPDIR=\$dir\/tmp$/m);
    expect(engine).toMatch(/-Djava\.io\.tmpdir=\$dir\/tmp/);
    for (const name of names.filter((n) => n.endsWith('.py') && n !== 'audio_in.py')) expect(fs.readFileSync(path.join(dir, name), 'utf8'), name).not.toMatch(/['"]ffmpeg['"]/);
    // L40b: GAME's weights are not free to pass on, and the image is public: they are never put in it
    expect(text.replace(/^#.*$/gm, '')).not.toMatch(/openvpi|\.onnx/i);
    // L41: nor YourMT3+'s, whose authors do not answer for the recordings they came from; its code is, at the commit measured
    expect(text.replace(/^#.*$/gm, '')).not.toMatch(/\.ckpt|resolve\/|git-lfs/i);
    expect(text).toContain('git -C /ymt3 checkout ' + /resolve\/([0-9a-f]{40})\//.exec(YMT3.url)![1]);
    // L34: Beat This!'s code, at the commit whose licence covers its weights too
    expect(text).toContain('git -C /beats checkout b95c8ab0c58c2d9fcfd40508ae8dffbc05ac4f5c');
    expect(text).toMatch(/^ENTRYPOINT \["tini", "--"\]$/m);
  });
});
