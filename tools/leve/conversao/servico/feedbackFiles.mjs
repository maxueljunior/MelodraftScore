// Item L30: the file a person converted and the score it gave, sent after rating the score "Bad" and only when the person
// ticks "Also send the file". The words go first, as always (feedback.mjs), so a file that does not get here takes nothing
// away from them; asked for with them ("arquivo": true), a code comes back, and the files go to its address:
//
//   POST   /feedback                {..., "arquivo": true}                 200 { envio: "ABCDE-23456", guarda_dias } or
//                                                                          { envio: null } when there is no room for files
//   POST   /feedback/files/<code>   multipart: "file" (one or more), "score"   201 { envio, apagado_em }
//   GET    /feedback/files/<code>/<name>   with the token: one of the files (respostas.mjs)
//   DELETE /feedback/files/<code>          with the token: the files and the words of that code, for who asks
//
// Item L43b: of a conversion that gave no score there is no "score" to send: words that said why ("falha") let the files come
// alone. The app offers it only where /limits says so ("no_score"), since a service from before asks for the score.
//
// Kept in a folder each, <day>-<code>, in the volume of the feedback, under names given here (the name the file had is not
// read): who sent it is not known, and only the code, which the person sees, finds it again. The day is in the folder's
// name, so what is deleted after keepDays does not depend on the service having run since. The files are never opened here:
// only their first bytes are looked at, for what they are.
//
// The ceilings: of one sending, of a day, of everything kept, and of the disk, which the conversions need more: past any of
// them the files are refused and the words kept.
import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ServiceError, checkFiles } from './files.mjs';

const DAY = 86_400_000;
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
// (no letter or digit that is taken for another when it is read aloud or copied by hand)
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = '[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}';
export const CODE_ONLY = new RegExp(`^${CODE}$`);
const FOLDER = new RegExp(`^(\\d{4}-\\d{2}-\\d{2})-(${CODE})$`);
/** The names the files have here, and nothing else is read or given back. */
export const FILE_NAME = /^(?:original-\d{2}\.(?:pdf|png|jpg|wav|flac|mp3)|partitura\.(?:musicxml|mxl|mid))$/;
const EXT = { pdf: 'pdf', png: 'png', jpeg: 'jpg', wav: 'wav', flac: 'flac', mp3: 'mp3' };

const newCode = () => {
    const five = () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    return `${five()}-${five()}`;
};

/** What a score is, by what is in it: MusicXML, the same compressed (a zip), or MIDI; null for anything else. */
export function scoreType(data) {
    if (data.subarray(0, 4).toString('latin1') === 'MThd') return 'mid';
    if (data.length >= 4 && data.readUInt32BE(0) === 0x504b0304) return 'mxl';
    const text = data.subarray(0, 4096).toString('utf8').replace(/^\ufeff/, '').trimStart();
    return text.startsWith('<') && /<score-(partwise|timewise)[\s/>]/.test(text) ? 'musicxml' : null;
}

export class FeedbackFiles {
    constructor(settings, { now = () => Date.now(), log = () => {} } = {}) {
        this.s = settings;
        this.f = settings.feedback.files;
        this.now = now;
        this.log = log;
        this.waiting = new Map(); // code -> { alone, until, busy, done }: who was given a code and may send the files
        this.coming = new Map(); // code -> the bytes being received
        this.kept = new Map(); // code -> { folder, day, bytes, files: [{ nome, bytes }] }
        let names = [];
        try { names = fs.readdirSync(this.f.dir); } catch { /* nothing was sent yet */ }
        for (const folder of names) {
            const at = path.join(this.f.dir, folder);
            const m = FOLDER.exec(folder);
            // (what was being written when the service stopped)
            if (!m) { if (folder.startsWith('.novo-')) fs.rmSync(at, { recursive: true, force: true }); continue; }
            const files = [];
            for (const nome of fs.readdirSync(at)) if (FILE_NAME.test(nome)) files.push({ nome, bytes: fs.statSync(path.join(at, nome)).size });
            this.kept.set(m[2], { folder, day: m[1], files, bytes: files.reduce((sum, x) => sum + x.bytes, 0) });
        }
    }

    /** May this many bytes more come: under the ceiling of the day and of all, and with the disk the conversions need? */
    room(bytes = 0) {
        const today = dayOf(this.now());
        let all = bytes;
        let ofDay = bytes;
        for (const n of this.coming.values()) { all += n; ofDay += n; }
        for (const k of this.kept.values()) { all += k.bytes; if (k.day === today) ofDay += k.bytes; }
        if (all > this.f.maxBytes || ofDay > this.f.dayMaxBytes) return false;
        try {
            const dir = this.s.feedback.dir; // (a volume; made at the first record where there is none)
            const disk = fs.statfsSync(fs.existsSync(dir) ? dir : path.dirname(dir));
            return disk.bavail * disk.bsize - bytes >= this.f.minFreeDiskBytes;
        } catch { return false; }
    }

    /** What /limits says of it: nothing when no file would be taken now, and the app then does not offer it. */
    limits() {
        return this.f.maxBytes > 0 && this.room() ? { keep_days: this.f.keepDays, max_bytes: this.f.bodyMaxBytes, no_score: true } : undefined;
    }

    newCode() {
        let code = newCode();
        while (this.waiting.has(code) || this.kept.has(code)) code = newCode();
        return code;
    }

    /** The words with this code are kept: its files may come, for a while; without a score when there was none (`alone`). */
    expect(code, alone = false) {
        this.waiting.set(code, { alone, until: this.now() + this.f.waitS * 1000, busy: false, done: null });
    }

    /** The files of a code: read() gives the parts of the form, once there is a place and room for them. */
    async receive(code, length, read) {
        const w = this.waiting.get(code);
        if (!w || w.until < this.now()) throw new ServiceError(410, 'feedback_files_gone', 'This code no longer takes files.');
        if (w.busy || this.coming.size >= this.f.uploadsAtOnce) throw new ServiceError(503, 'busy', 'The service is receiving other files. Try again in a minute.');
        // (sent again because the answer was lost on the way: the files are here)
        if (w.done) { await read(); return w.done; }
        if (!(length > 0)) throw new ServiceError(411, 'bad_request', 'Say how long the form is.');
        if (length > this.f.bodyMaxBytes) throw new ServiceError(413, 'body_too_large', 'The files are too large to send.', { max_bytes: this.f.bodyMaxBytes });
        if (!this.room(length)) throw new ServiceError(503, 'feedback_files_full', 'There is no room for more files now.');
        w.busy = true;
        this.coming.set(code, length);
        try {
            const parts = await read();
            const { files } = checkFiles(parts, this.s.limits);
            const scores = parts.filter(p => p.name === 'score' && p.filename !== undefined);
            const type = scores.length === 1 ? scoreType(scores[0].data) : null;
            const none = w.alone && scores.length === 0;
            if (!type && !none) throw new ServiceError(415, 'unsupported_format', 'Send the score that came out, in the field "score".');
            if (!none && scores[0].data.length > this.f.scoreMaxBytes) throw new ServiceError(413, 'body_too_large', 'The files are too large to send.', { max_bytes: this.f.scoreMaxBytes });
            await this.keep(code, [
                ...files.map((x, i) => ({ nome: `original-${String(i + 1).padStart(2, '0')}.${EXT[x.type]}`, data: x.data })),
                ...(none ? [] : [{ nome: `partitura.${type}`, data: scores[0].data }]),
            ]);
            w.done = { envio: code, apagado_em: this.deletedOn(this.kept.get(code).day) };
            return w.done;
        } finally {
            w.busy = false;
            this.coming.delete(code);
        }
    }

    async keep(code, files) {
        const day = dayOf(this.now());
        const folder = `${day}-${code}`;
        const making = path.join(this.f.dir, `.novo-${code}`);
        try {
            await fsp.mkdir(making, { recursive: true, mode: 0o700 });
            for (const x of files) await fsp.writeFile(path.join(making, x.nome), x.data, { mode: 0o600 });
            await fsp.rename(making, path.join(this.f.dir, folder)); // (there whole, or not at all)
        } catch (e) {
            this.log(`feedback files not kept: ${e.code}`);
            await fsp.rm(making, { recursive: true, force: true }).catch(() => {});
            throw new ServiceError(503, 'feedback_files_full', 'The files could not be kept.');
        }
        const list = files.map(x => ({ nome: x.nome, bytes: x.data.length }));
        this.kept.set(code, { folder, day, files: list, bytes: list.reduce((sum, x) => sum + x.bytes, 0) });
    }

    /** The last day the files of that day are here. */
    deletedOn(day) {
        return dayOf(Date.parse(day) + this.f.keepDays * DAY);
    }

    /** Where one of the files of a code is, and its size; null when there is none by that name. */
    find(code, name) {
        const k = this.kept.get(code);
        const file = k?.files.find(x => x.nome === name);
        return file ? { path: path.join(this.f.dir, k.folder, file.nome), bytes: file.bytes } : null;
    }

    async remove(code) {
        const k = this.kept.get(code);
        if (!k) return false;
        await fsp.rm(path.join(this.f.dir, k.folder), { recursive: true, force: true });
        this.kept.delete(code);
        this.waiting.delete(code);
        return true;
    }

    /** Deletes what was sent keepDays ago; one that could not be deleted is tried again at the next sweep. */
    async sweep() {
        const now = this.now();
        for (const [code, w] of this.waiting) if (!w.busy && w.until < now) this.waiting.delete(code);
        for (const [code, k] of [...this.kept]) {
            if (this.deletedOn(k.day) > dayOf(now)) continue;
            await this.remove(code).then(() => this.log('feedback files deleted: their time is over'), e => this.log(`feedback files not deleted yet: ${e.code}`));
        }
    }
}
