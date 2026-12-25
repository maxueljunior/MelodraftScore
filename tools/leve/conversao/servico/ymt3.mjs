// Item L41: the weights of YourMT3+, which hears "another instrument or voice" beside MT3 (both_run.py). Its authors give the
// code and the weights as Apache-2.0, but do not answer for the rights of the recordings it learned from, so the weights are
// taken from them into a volume (YMT3_DIR), and are in neither the image nor the repository (weights.mjs). Without them
// the score is MT3's, as before, and /health says so. OTHERS_ENGINE=mt3 leaves YourMT3+ out.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Weights } from './weights.mjs';

export const YMT3 = {
    name: 'YourMT3-5e66c1e-yptf-moe-multi-ps.ckpt',
    url: 'https://huggingface.co/spaces/mimbres/YourMT3/resolve/5e66c1ea173a8186e0d20432b841d3180cc015b5/amt/logs/2024/mc13_256_g4_all_v7_mt3f_sqr_rms_moe_wf4_n8k2_silu_rope_rp_b80_ps2/checkpoints/model.ckpt',
    bytes: 758957292,
    sha256: '7427055b51c3c8c86f6a35493cf0741d8db29186052055b59193590a82e6ec01',
};

export class Ymt3Weights extends Weights {
    // what: YMT3, or a small one in the tests
    constructor({ others }, { log, what = YMT3 } = {}) {
        super(others, { log, what, off: others.off, words: { name: 'YourMT3+', ready: 'the other instruments are heard by MT3 and YourMT3+', without: 'MT3 alone hears the other instruments' } });
    }

    async whole(file) {
        const stat = await fsp.stat(file).catch(() => null);
        if (stat?.size !== this.what.bytes) return false;
        const sum = createHash('sha256');
        for await (const c of fs.createReadStream(file, { highWaterMark: 1 << 20, signal: this.stop.signal })) sum.update(c);
        return sum.digest('hex') === this.what.sha256;
    }

    // From the network to the disk as it comes: 724 MiB are never in the service's memory.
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

    // What the program gets of it (both_run.py): the file, or nothing, and then it is MT3's.
    env() {
        return { YMT3_MODEL: this.model ?? '' };
    }

    // For /health
    tell() {
        return this.model ? { by: 'both' } : { by: 'mt3', why: this.why };
    }
}
