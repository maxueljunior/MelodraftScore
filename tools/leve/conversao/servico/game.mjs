// Item L40b: the weights of GAME, the program that writes down a solo voice (game_run.py). They are CC BY-NC-SA 4.0
// (non-commercial), so they are not in this repository, nor in the image, which are public: the service takes them, once,
// from the project's own release on GitHub into a volume (GAME_DIR), and keeps them only if they are byte by byte the ones
// that were measured. The service never waits for them and never fails without them: until they are there, or when they
// cannot be, "Voice" is Basic Pitch's, as before, and /health says so. VOICE_ENGINE=basicpitch leaves GAME out.
import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

export const GAME = {
    name: 'GAME-1.0.3-small-onnx',
    url: 'https://github.com/openvpi/GAME/releases/download/v1.0.3/GAME-1.0.3-small-onnx.zip',
    bytes: 45676364,
    sha256: '00ba0c64115b6b874d9ea4afd3e6cf822abda2a04e52569233b0a044fd40e4e8',
    files: {
        'config.json': '60dfe7e7b57db29475604eeea9b2abf5f8cd2a49326f1f4bc0e1c14ed151a55e',
        'encoder.onnx': 'a6868a702d9c88ccc06b19e54f49d88b7f8cba4a68517f20806bd81ef6f94e06',
        'dur2bd.onnx': '49d10d1ea186e43c51fd2c51cedb01a3852d363f1c7056ae77df50f7e8dd0996',
        'segmenter.onnx': '7724db4ba59a388fff5aba2f08f0ac025d4ca59caef80e7f474053a1455c88e5',
        'bd2dur.onnx': '6672d56b00f27a20e9bfaa92801c15e394bb520e49031d3ed2515b0a6cf27402',
        'estimator.onnx': 'a84738b2504472a1f22773cc6b0eccad1353a8f36229ad490b8fea85388bb5e1',
    },
};

const sha256 = data => createHash('sha256').update(data).digest('hex');

// The files of a zip, by the last part of their names. Only for one whose sha256 was checked: it trusts what is inside.
export function unzip(zip) {
    const out = new Map();
    const end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1');
    if (end < 0) throw new Error('not a zip');
    let at = zip.readUInt32LE(end + 16);
    for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
        const [method, size, nameLength] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28)];
        const local = zip.readUInt32LE(at + 42);
        const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
        const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
        const data = zip.subarray(from, from + size);
        if (!name.endsWith('/')) out.set(name.split('/').pop(), method === 0 ? data : inflateRawSync(data));
        at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    }
    return out;
}

export class GameWeights {
    // what: GAME, or a small one in the tests
    constructor({ voice }, { log = () => {}, what = GAME } = {}) {
        this.s = voice;
        this.log = log;
        this.what = what;
        this.model = null; // the folder of the weights, once they are there and right
        this.why = voice.game ? 'starting' : 'off'; // why not, for /health
        this.tries = 0;
        this.busy = null;
        this.timer = null;
        this.stop = new AbortController();
    }

    // Looks for the weights in the volume, and takes them from the release if they are not there or not whole. Called when
    // the service starts, and again when a conversion found something wrong with them.
    open() {
        if (!this.s.game || this.stop.signal.aborted) return Promise.resolve();
        clearTimeout(this.timer);
        this.busy ??= this.look().catch(e => this.failed(e)).finally(() => { this.busy = null; });
        return this.busy;
    }

    async look() {
        const folder = path.join(this.s.dir, this.what.name);
        this.model = null;
        if (!await this.whole(folder)) {
            this.why = 'downloading';
            await this.take(folder);
            this.log('GAME: its weights were downloaded');
        }
        this.model = folder;
        this.why = null;
        this.tries = 0;
        this.log('the voice is written down by GAME');
    }

    async whole(folder) {
        for (const [name, sum] of Object.entries(this.what.files)) {
            const data = await fsp.readFile(path.join(folder, name)).catch(() => null);
            if (!data || sha256(data) !== sum) return false;
        }
        return true;
    }

    async take(folder) {
        await fsp.access(this.s.dir); // (no volume there: ENOENT, and nothing is downloaded for nothing)
        const signal = AbortSignal.any([this.stop.signal, AbortSignal.timeout(this.s.timeoutS * 1000)]);
        const r = await fetch(this.s.url || this.what.url, { signal });
        if (!r.ok) {
            await r.body?.cancel();
            throw new Error(`HTTP ${r.status}`);
        }
        const chunks = [];
        let size = 0;
        for await (const c of r.body) {
            size += c.length;
            if (size > this.what.bytes) break; // (not the file that was measured, and nobody knows how long)
            chunks.push(c);
        }
        const zip = Buffer.concat(chunks);
        if (size !== this.what.bytes || sha256(zip) !== this.what.sha256) throw new Error('sha256');
        const files = unzip(zip);
        // Written apart and then put in place, so a service stopped halfway leaves nothing that looks ready
        const fresh = `${folder}.new`;
        await fsp.rm(fresh, { recursive: true, force: true });
        await fsp.mkdir(fresh);
        for (const name of Object.keys(this.what.files)) await fsp.writeFile(path.join(fresh, name), files.get(name) ?? '');
        if (!await this.whole(fresh)) throw new Error('sha256');
        await fsp.rm(folder, { recursive: true, force: true });
        await fsp.rename(fresh, folder);
    }

    failed(e) {
        if (this.stop.signal.aborted) return;
        // (the cause has the network's own code: ENOTFOUND, ECONNREFUSED)
        this.why = String(e.cause?.code ?? e.code ?? (e.name === 'Error' ? e.message : e.name)).slice(0, 40);
        const waitS = Math.min(this.s.retryS * 4 ** this.tries++, 6 * 3600);
        this.log(`GAME: its weights are not here (${this.why}); Basic Pitch writes down the voice, and they are tried again in ${Math.round(waitS)} s`);
        this.timer = setTimeout(() => { void this.open(); }, waitS * 1000);
        this.timer.unref();
    }

    // What the program gets of it (basicpitch_run.py): the folder, or nothing, and then it is Basic Pitch's.
    env() {
        return { GAME_MODEL: this.model ?? '' };
    }

    // For /health
    tell() {
        return this.model ? { by: 'game' } : { by: 'basicpitch', why: this.why };
    }

    close() {
        clearTimeout(this.timer);
        this.stop.abort();
        return this.busy ?? Promise.resolve();
    }
}
