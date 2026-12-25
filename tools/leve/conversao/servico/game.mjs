// Item L40b: the weights of GAME, the program that writes down a solo voice (game_run.py). They are CC BY-NC-SA 4.0
// (non-commercial), so the service takes them from the project's own release on GitHub into a volume (GAME_DIR, as
// weights.mjs tells). Without them "Voice" is Basic Pitch's, as before. VOICE_ENGINE=basicpitch leaves GAME out.
import { createHash } from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { Weights } from './weights.mjs';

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

export class GameWeights extends Weights {
    // what: GAME, or a small one in the tests
    constructor({ voice }, { log, what = GAME } = {}) {
        super(voice, { log, what, off: voice.game ? null : 'off', words: { name: 'GAME', ready: 'the voice is written down by GAME', without: 'Basic Pitch writes down the voice' } });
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
        const r = await this.ask();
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

    // What the program gets of it (basicpitch_run.py): the folder, or nothing, and then it is Basic Pitch's.
    env() {
        return { GAME_MODEL: this.model ?? '' };
    }

    // For /health
    tell() {
        return this.model ? { by: 'game' } : { by: 'basicpitch', why: this.why };
    }
}
