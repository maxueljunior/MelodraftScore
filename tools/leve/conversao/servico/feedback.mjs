// Item L23g: what went wrong with a converted score, in the words of the one who rated it "Bad" (the desktop's
// ScoreQualityFeedbackPanel, after ReviewScoreQualityPanel). The app sends the text, the kind of file, the converter and
// the app's language; nothing else is kept: no address, no name, no file, no score, no time of day. One line of JSON a
// record, in a file a month (feedbackDir, a volume of Coolify), deleted after keepMonths.
// Item L30: who ticks "Also send the file" asks for it here ("arquivo": true) and gets a code, which goes in the record too
// ("envio"); the files then go to feedbackFiles.mjs. Without it, everything is as before.
// Item L43b: who got no score at all (a conversion that failed, a file refused) can say what happened too: the app then adds
// what it told the person ("falha", one of FAILURES), and the record keeps it. Of an app that does not say it, nothing changes.
//
//   POST /feedback   {"texto": "...", "tipo": "pdf", "motor": "homr", "lingua": "pt"}   204
//   GET  /feedback   Authorization: Bearer <FEEDBACK_TOKEN>: every record kept, for respostas.mjs; 404 without a token
//
// Against abuse: a few a day for each address (counted in memory, by the same hashed key as the conversions), a few
// hundred a day in all, and a ceiling on the bytes kept.
import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ServiceError } from './files.mjs';

// The desktop's maxFeedbackLength.
export const MAX_TEXT = 3000;
// What the app says the conversion was (convertFile.ts's eventKind) and what converted it.
export const KINDS = ['pdf', 'imagem', 'audio', 'audio_voz', 'audio_outro', 'gravacao', 'gravacao_voz', 'gravacao_outro'];
export const CONVERTERS = ['homr', 'audiveris', 'transkun', 'mt3', 'basicpitch', 'homr_navegador'];
// Why there was no score (L43b): how a conversion ends without one, the refusals of the service, and the three the app decides alone.
export const FAILURES = ['dont_recognize_notes', 'timeout', 'broke', 'lost', 'unsupported_format', 'file_too_large',
    'audio_file_too_large', 'body_too_large', 'combined_image_too_large', 'too_many_pages', 'too_long', 'image_too_large', 'invalid_file', 'bad_request', 'no_file',
    'daily_limit', 'queue_full', 'busy', 'low_disk', 'too_slow', 'heic', 'locked', 'not_handed'];
export const LANGS = ['en', 'pt', 'es', 'fr', 'de', 'ja', 'zh'];

const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

/** The record to keep, from what the app sent; a ServiceError when it is not one. */
export function feedbackRecord(body, now = Date.now()) {
    let data;
    try { data = JSON.parse(body.toString('utf8')); } catch { data = null; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ServiceError(400, 'bad_request', 'Send the feedback as JSON.');
    if (typeof data.texto !== 'string') throw new ServiceError(400, 'no_text', 'Write what went wrong.');
    // Control characters out (a line break and a tab stay; L23t: also the C1 ones, which a terminal may obey, and the other
    // marks of direction and of line), the same form for the same letters
    const texto = data.texto.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').trim();
    if (!texto) throw new ServiceError(400, 'no_text', 'Write what went wrong.');
    if ([...texto].length > MAX_TEXT) throw new ServiceError(413, 'text_too_long', `Write up to ${MAX_TEXT} characters.`, { max_chars: MAX_TEXT });
    const pick = (value, list) => (list.includes(value) ? value : 'outro');
    return {
        dia: dayOf(now), tipo: pick(data.tipo, KINDS), motor: pick(data.motor, CONVERTERS), lingua: pick(data.lingua, LANGS),
        ...(data.falha === undefined ? {} : { falha: pick(data.falha, FAILURES) }), texto,
    };
}

/** Item L30: did the person tick the box that sends the file too? */
export function asksToSendFiles(body) {
    try { return JSON.parse(body.toString('utf8'))?.arquivo === true; } catch { return false; }
}

export class Feedback {
    constructor(settings, now = () => Date.now()) {
        this.s = settings;
        this.now = now;
        this.days = new Map(); // address key -> { day, n }
        this.all = { day: '', n: 0 };
        this.writing = Promise.resolve();
    }

    /** Before the body is read: may this address send one more today? */
    admit(key) {
        const day = dayOf(this.now());
        const f = this.s.feedback;
        if (this.all.day !== day) this.all = { day, n: 0 };
        if (this.all.n >= f.perDay) throw new ServiceError(503, 'feedback_full', 'Too much feedback came today. Try again tomorrow.');
        const d = this.days.get(key);
        if (d && d.day === day && d.n >= f.perAddress) throw new ServiceError(429, 'feedback_limit', 'You sent feedback enough times today. Thank you!');
    }

    count(key) {
        const day = dayOf(this.now());
        const d = this.days.get(key);
        if (d && d.day === day) d.n += 1;
        else this.days.set(key, { day, n: 1 });
        this.all.n += 1;
    }

    async bytes() {
        let total = 0;
        for (const name of await fsp.readdir(this.s.feedback.dir).catch(() => [])) {
            total += (await fsp.stat(path.join(this.s.feedback.dir, name)).catch(() => ({ size: 0 }))).size;
        }
        return total;
    }

    /** Appends the record to the month's file, one at a time. */
    save(key, record) {
        const run = async () => {
            const f = this.s.feedback;
            this.admit(key); // again: another one may have been kept while this was read
            const line = JSON.stringify(record) + '\n';
            if ((await this.bytes()) + Buffer.byteLength(line) > f.maxBytes) {
                throw new ServiceError(503, 'feedback_full', 'Too much feedback is kept. Try again later.');
            }
            try {
                await fsp.mkdir(f.dir, { recursive: true });
                await fsp.appendFile(path.join(f.dir, record.dia.slice(0, 7) + '.jsonl'), line, { mode: 0o600 });
            } catch {
                throw new ServiceError(503, 'feedback_unavailable', 'The feedback could not be kept. Try again later.');
            }
            this.count(key);
        };
        const done = this.writing.then(run, run);
        this.writing = done.catch(() => {});
        return done;
    }

    /** Item L30: deletes the record with this code (envio), for who asked; true when there was one. */
    drop(code) {
        const run = async () => {
            const dir = this.s.feedback.dir;
            for (const n of (await fsp.readdir(dir).catch(() => [])).filter(x => /^\d{4}-\d{2}\.jsonl$/.test(x))) {
                const file = path.join(dir, n);
                const lines = (await fsp.readFile(file, 'utf8')).split('\n');
                const left = lines.filter(line => {
                    try { return JSON.parse(line).envio !== code; } catch { return true; }
                });
                if (left.length === lines.length) continue;
                await fsp.writeFile(file + '.novo', left.join('\n'), { mode: 0o600 });
                await fsp.rename(file + '.novo', file);
                return true;
            }
            return false;
        };
        const done = this.writing.then(run, run);
        this.writing = done.catch(() => {});
        return done;
    }

    /** Every record kept, oldest first. */
    async read() {
        const dir = this.s.feedback.dir;
        const names = (await fsp.readdir(dir).catch(() => [])).filter(n => /^\d{4}-\d{2}\.jsonl$/.test(n)).sort();
        const out = [];
        for (const n of names) {
            for (const line of (await fsp.readFile(path.join(dir, n), 'utf8')).split('\n')) {
                if (!line) continue;
                try { out.push(JSON.parse(line)); } catch { /* a line cut by a full disk */ }
            }
        }
        return out;
    }

    /** May this request read the records (the token of the service, set in Coolify)? */
    reader(authorization) {
        const { token, tokenSha256 } = this.s.feedback;
        if (!token && !tokenSha256) return false;
        const said = String(authorization || '').replace(/^Bearer\s+/i, '');
        const given = Buffer.from(tokenSha256 ? createHash('sha256').update(said).digest('hex') : said);
        const want = Buffer.from(tokenSha256 || token);
        return given.length === want.length && timingSafeEqual(given, want);
    }

    /** Deletes the months older than keepMonths, and forgets the days that are over. */
    sweep() {
        const day = dayOf(this.now());
        for (const [key, d] of this.days) if (d.day !== day) this.days.delete(key);
        const d = new Date(this.now());
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() - this.s.feedback.keepMonths);
        const oldest = d.toISOString().slice(0, 7);
        let names = [];
        try { names = fs.readdirSync(this.s.feedback.dir); } catch { return; }
        for (const n of names) {
            const m = /^(\d{4}-\d{2})\.jsonl(?:\.novo)?$/.exec(n);
            if (m && m[1] < oldest) fs.rmSync(path.join(this.s.feedback.dir, n), { force: true });
        }
    }
}
