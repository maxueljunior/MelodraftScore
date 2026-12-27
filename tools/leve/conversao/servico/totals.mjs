// Item L28b: how many people use the service, in sums by day (UTC) and nothing else: the devices, the conversions begun,
// done, failed and cancelled, by kind (a photo, a PDF, an audio file), the files refused and the wait in the line. Item L38:
// of the files refused for what they are, how many by each code, and of a format not taken, how many by the ending of the
// name, both only from the fixed lists below: what comes from outside never makes a new name in the file. Everybody
// counts, also who declined the cookies of the app, because nothing here says who anybody is. Item L38c: what the app
// refuses alone, before sending (POST /refused), in its own sums (`app_codigos`, `app_formatos`), up to a number a day for
// each address. Item L43d: of the sendings that did not come whole (`envio`), how each one broke, and what became of the ones
// sent again by themselves.
//
// What goes to the disk (settings.totals.file, in the volume of the feedback, so it outlives an update) is only those
// numbers. To count each device once, the keyed hashes the limits already use are kept in memory for the day; they are lost
// when the service starts again, and a device that comes back after that counts once more: `partidas` says how many times it
// started, and `aparelhos` is then a "no more than". A conversion cut by a new start is begun and never ended.
//
// Nothing here may disturb a conversion: what fails is written in the log, and the numbers stay in memory for the next try.
//
//   GET /totals   Authorization: Bearer <FEEDBACK_TOKEN>: every day kept, for totais.mjs; 404 without the token
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { APP_CODES, FORMATS, formatOf } from './refusals.mjs';

export { FORMATS, formatOf };

const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

const KIND = { image: 'foto', pdf: 'pdf', audio: 'audio' };
/** The ends of the steps the waits are counted by, in seconds; what is longer goes in the last one. */
export const WAITS = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 86400];

/** Why a file was refused, from the service's own error (files.mjs, queue.mjs, server.mjs). */
export function refusal(code) {
    if (code === 'busy' || code === 'queue_full' || code === 'low_disk') return 'cheio';
    if (code === 'daily_limit' || code === 'one_at_a_time') return 'limite';
    if (code === 'too_slow' || code === 'bad_request') return 'envio';
    return code === undefined ? 'erro' : 'arquivo';
}
/** Item L38: the codes of the refusals that are `arquivo` (files.mjs and server.mjs); another counts as `outro`. */
export const FILE_CODES = ['no_file', 'too_many_parts', 'body_too_large', 'unsupported_format', 'mixed_file_types', 'multiple_pdf_files',
    'too_many_audio_files', 'too_many_images', 'file_too_large', 'audio_file_too_large', 'combined_image_too_large', 'bad_engine', 'bad_instruments', 'bad_times',
    'invalid_file', 'too_many_pages', 'image_too_large', 'too_long'];
/** Item L43d: how a sending broke (files.mjs's and server.mjs's `why`): nothing in it, no part, a part cut or wrong, fewer bytes
 *  than its own Content-Length or closed in the middle, a file with another size than the app said, no form at all, too slow. */
export const UPLOADS = ['vazio', 'sem_partes', 'quebrado', 'cortado', 'tamanho', 'sem_formulario', 'lento'];
/** Item L43d: the ones sent again: a conversion now, already in the line from the first time (also when the
 *  browser itself repeated the request), or refused again. */
export const AGAIN = ['chegou', 'ja_estava', 'recusado'];
// (in a day, only the ones that happened are kept: most never do)
const SPARSE = { codigos: [...FILE_CODES, 'outro'], formatos: [...FORMATS, 'outra'], app_codigos: [...APP_CODES, 'outro'], app_formatos: [...FORMATS, 'outra'],
    envios: [...UPLOADS, 'outro'], reenvios: [...AGAIN, 'outro'] };
const add = (day, field, name) => {
    const known = SPARSE[field].includes(name) ? name : SPARSE[field].at(-1);
    day[field][known] = (day[field][known] ?? 0) + 1;
};
const FAILURE = { timeout: 'tempo', dont_recognize_notes: 'sem_notas' };

const newDay = () => ({ aparelhos: 0, sem_numero: 0, partidas: 0,
    ...Object.fromEntries(Object.values(KIND).map(k => [k, { comecadas: 0, terminadas: 0, falhas: 0, canceladas: 0 }])),
    motivos: { sem_notas: 0, tempo: 0, erro: 0 }, recusados: { cheio: 0, limite: 0, envio: 0, arquivo: 0, erro: 0 },
    codigos: {}, formatos: {}, app_codigos: {}, app_formatos: {}, envios: {}, reenvios: {}, espera: WAITS.map(() => 0), espera_maior_s: 0 });

// Only the numbers this version knows, whatever the file has.
function merge(into, from) {
    for (const [k, v] of Object.entries(into)) {
        const f = from?.[k];
        if (typeof v === 'number') { if (Number.isFinite(f) && f >= 0) into[k] = f; } else if (f && typeof f === 'object') merge(v, f);
    }
    return into;
}

function dayFrom(numbers) {
    const day = merge(newDay(), numbers);
    for (const [field, names] of Object.entries(SPARSE)) {
        for (const name of names) {
            const n = numbers?.[field]?.[name];
            if (Number.isFinite(n) && n > 0) day[field][name] = n;
        }
    }
    return day;
}

export class Totals {
    constructor(settings, { now = () => Date.now(), log = () => {} } = {}) {
        this.s = settings.totals;
        this.now = now;
        this.log = log;
        this.days = new Map(); // "2026-12-22" -> its numbers
        this.seen = { day: '', keys: new Set() };
        this.told = { day: '', by: new Map() }; // (L38c)
        this.counted = new WeakMap(); // job -> { day, ended }
        this.timer = null;
        this.closed = false;
        this.failing = false;
        this.writing = Promise.resolve();
        this.load();
        this.count(() => { this.of(dayOf(this.now())).partidas += 1; });
    }

    load() {
        try {
            const text = fs.readFileSync(this.s.file, 'utf8');
            for (const [day, numbers] of Object.entries(JSON.parse(text))) {
                if (/^\d{4}-\d{2}-\d{2}$/.test(day)) this.days.set(day, dayFrom(numbers));
            }
        } catch (e) {
            if (e.code === 'ENOENT') return;
            // (kept aside, not written over)
            this.log(`totals not read: ${e.code ?? 'the file is broken'}`);
            try { fs.renameSync(this.s.file, `${this.s.file}.broken`); } catch { /* the numbers start again */ }
        }
    }

    of(day) {
        let d = this.days.get(day);
        if (!d) {
            this.days.set(day, d = newDay());
            const oldest = dayOf(this.now() - this.s.keepDays * 86_400_000);
            for (const k of this.days.keys()) if (k < oldest) this.days.delete(k);
        }
        return d;
    }

    // Every change goes through here: none may stop what called it.
    count(change) {
        if (this.closed) return;
        try { change(); } catch (e) { this.log(`totals: ${e.name}`); return; }
        this.timer ??= setTimeout(() => { this.timer = null; this.save(); }, this.s.saveS * 1000).unref();
    }

    /** A conversion in the line. Who sends no number (the app before L28) counts by the address, apart. */
    begun(job) {
        this.count(() => {
            const day = dayOf(this.now());
            this.counted.set(job, { day, ended: false });
            const d = this.of(day);
            d[KIND[job.category]].comecadas += 1;
            if (this.seen.day !== day) this.seen = { day, keys: new Set() };
            if (this.seen.keys.has(job.key)) return;
            this.seen.keys.add(job.key);
            d[job.key === job.from ? 'sem_numero' : 'aparelhos'] += 1;
        });
    }

    /** Its turn came. */
    started(job) {
        this.count(() => {
            const c = this.counted.get(job);
            if (!c) return;
            const s = Math.max(0, (job.started - job.created) / 1000);
            const d = this.of(c.day);
            const at = WAITS.findIndex(end => s <= end);
            d.espera[at < 0 ? WAITS.length - 1 : at] += 1;
            d.espera_maior_s = Math.max(d.espera_maior_s, Math.round(s));
        });
    }

    /** It ended, on the day it began, so that the sums of a day close. */
    ended(job) {
        this.count(() => {
            const c = this.counted.get(job);
            if (!c || c.ended) return;
            c.ended = true;
            const d = this.of(c.day);
            const kind = d[KIND[job.category]];
            if (job.state === 'done') kind.terminadas += 1;
            else if (job.state === 'cancelled') kind.canceladas += 1;
            else {
                kind.falhas += 1;
                d.motivos[FAILURE[job.error?.code] ?? 'erro'] += 1;
            }
        });
    }

    /** `format`: of an unsupported_format, what formatOf said of the name; `how`: of one that did not come whole, in UPLOADS. */
    refused(code, format, how) {
        this.count(() => {
            const d = this.of(dayOf(this.now()));
            const why = refusal(code);
            d.recusados[why] += 1;
            if (why === 'envio') add(d, 'envios', code === 'too_slow' ? 'lento' : how);
            if (why !== 'arquivo') return;
            add(d, 'codigos', code);
            if (code === 'unsupported_format') add(d, 'formatos', format);
        });
    }

    /** Item L43d: what became of one sent again (AGAIN). */
    again(end) {
        this.count(() => add(this.of(dayOf(this.now())), 'reenvios', end));
    }

    /** Item L38c: a file the app refused. `key`: the address, hashed, kept for the day only, so that nobody can fill the
     *  sums; past its number nothing more is counted. `format` is what the app said of the ending, cleaned again here. */
    refusedByApp(code, format, key) {
        this.count(() => {
            const day = dayOf(this.now());
            if (this.told.day !== day) this.told = { day, by: new Map() };
            const n = this.told.by.get(key) ?? 0;
            if (n >= this.s.refusalsPerAddress) return;
            this.told.by.set(key, n + 1);
            const d = this.of(day);
            add(d, 'app_codigos', code);
            if (code === 'unsupported_format') add(d, 'app_formatos', formatOf(`.${format}`));
        });
    }

    read() {
        return [...this.days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([dia, d]) => ({ dia, ...d, espera_ate_s: WAITS }));
    }

    // To a new file, which then takes the place of the old one: one cut in the middle never is the file.
    save() {
        const run = async () => {
            const next = `${this.s.file}.new`;
            try {
                await fsp.mkdir(path.dirname(this.s.file), { recursive: true });
                await fsp.writeFile(next, JSON.stringify(Object.fromEntries(this.days)), { mode: 0o600 });
                await fsp.rename(next, this.s.file);
                this.failing = false;
            } catch (e) {
                if (!this.failing) this.log(`totals not kept: ${e.code}`);
                this.failing = true; // (said once; tried again with the next change)
            }
        };
        this.writing = this.writing.then(run);
        return this.writing;
    }

    /** The last numbers to the disk; what is stopped after this is not counted as failed. */
    close() {
        if (this.closed) return this.writing;
        this.closed = true;
        clearTimeout(this.timer);
        return this.save();
    }
}
