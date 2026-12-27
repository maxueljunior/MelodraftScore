// Items L40b, L41 and L34: the weights of a program that are not in this repository, nor in the image, which are public: the
// service takes them, once, from their authors into a volume, and keeps them only if they are byte by byte the ones that
// were measured. The service never waits for them and never fails without them: until they are there, or when they cannot
// be, the program that did the work before does it, and /health says so. GAME's are in game.mjs, YourMT3+'s in
// ymt3.mjs, Beat This!'s in beats.mjs.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

export class Weights {
    // s: { dir, url, retryS, timeoutS } (config.mjs); off: why it is not wanted, or nothing; what: { name, url, bytes,
    // sha256 }, or a small one in the tests; words: what the log says of it
    constructor(s, { off, what, words, log = () => {} }) {
        this.s = s;
        this.off = off;
        this.log = log;
        this.what = what;
        this.words = words;
        this.model = null; // where the weights are, once they are there and right
        this.why = off || 'starting'; // why not, for /health
        this.tries = 0;
        this.busy = null;
        this.timer = null;
        this.stop = new AbortController();
    }

    // Looks for the weights in the volume, and takes them from their authors if they are not there or not whole. Called when
    // the service starts, and again when a conversion found something wrong with them.
    open() {
        if (this.off || this.stop.signal.aborted) return Promise.resolve();
        clearTimeout(this.timer);
        this.busy ??= this.look().catch(e => this.failed(e)).finally(() => { this.busy = null; });
        return this.busy;
    }

    async look() {
        const place = path.join(this.s.dir, this.what.name);
        this.model = null;
        if (!await this.whole(place)) {
            this.why = 'downloading';
            await this.take(place);
            this.log(`${this.words.name}: its weights were downloaded`);
        }
        this.model = place;
        this.why = null;
        this.tries = 0;
        this.log(this.words.ready);
    }

    async ask() {
        const signal = AbortSignal.any([this.stop.signal, AbortSignal.timeout(this.s.timeoutS * 1000)]);
        const r = await fetch(this.s.url || this.what.url, { signal });
        if (r.ok) return r;
        await r.body?.cancel();
        throw new Error(`HTTP ${r.status}`);
    }

    failed(e) {
        if (this.stop.signal.aborted) return;
        // (the cause has the network's own code: ENOTFOUND, ECONNREFUSED)
        this.why = String(e.cause?.code ?? e.code ?? (e.name === 'Error' ? e.message : e.name)).slice(0, 40);
        const waitS = Math.min(this.s.retryS * 4 ** this.tries++, 6 * 3600);
        this.log(`${this.words.name}: its weights are not here (${this.why}); ${this.words.without}, and they are tried again in ${Math.round(waitS)} s`);
        this.timer = setTimeout(() => { void this.open(); }, waitS * 1000);
        this.timer.unref();
    }

    close() {
        clearTimeout(this.timer);
        this.stop.abort();
        return this.busy ?? Promise.resolve();
    }
}

// Weights which are one file, kept as it comes.
export class FileWeights extends Weights {
    async whole(file) {
        const stat = await fsp.stat(file).catch(() => null);
        if (stat?.size !== this.what.bytes) return false;
        const sum = createHash('sha256');
        for await (const c of fs.createReadStream(file, { highWaterMark: 1 << 20, signal: this.stop.signal })) sum.update(c);
        return sum.digest('hex') === this.what.sha256;
    }

    // From the network to the disk as it comes: hundreds of MiB are never in the service's memory.
    async take(file) {
        await fsp.access(this.s.dir); // (no volume there: ENOENT, and nothing is downloaded for nothing)
        const r = await this.ask();
        const { bytes, sha256 } = this.what;
        const sum = createHash('sha256');
        // Written apart and then put in place, so a service stopped halfway leaves nothing that looks ready
        const fresh = `${file}.new`;
        try {
            await pipeline(r.body, async function* measured(chunks) {
                let size = 0;
                for await (const c of chunks) {
                    size += c.length;
                    if (size > bytes) break; // (not the file that was measured, and nobody knows how long)
                    sum.update(c);
                    yield c;
                }
                if (size !== bytes || sum.digest('hex') !== sha256) throw new Error('sha256');
            }, fs.createWriteStream(fresh, { flush: true }));
        } catch (e) {
            await fsp.rm(fresh, { force: true });
            throw e;
        }
        await fsp.rename(fresh, file);
    }
}
