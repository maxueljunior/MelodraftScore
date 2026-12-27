// Item L41: the weights of YourMT3+, which hears "another instrument or voice" beside MT3 (both_run.py). Its authors give the
// code and the weights as Apache-2.0, but do not answer for the rights of the recordings it learned from, so the weights are
// taken from them into a volume (YMT3_DIR), and are in neither the image nor the repository (weights.mjs). Without them
// the score is MT3's, as before, and /health says so. OTHERS_ENGINE=mt3 leaves YourMT3+ out.
import { FileWeights } from './weights.mjs';

export const YMT3 = {
    name: 'YourMT3-5e66c1e-yptf-moe-multi-ps.ckpt',
    url: 'https://huggingface.co/spaces/mimbres/YourMT3/resolve/5e66c1ea173a8186e0d20432b841d3180cc015b5/amt/logs/2024/mc13_256_g4_all_v7_mt3f_sqr_rms_moe_wf4_n8k2_silu_rope_rp_b80_ps2/checkpoints/model.ckpt',
    bytes: 758957292,
    sha256: '7427055b51c3c8c86f6a35493cf0741d8db29186052055b59193590a82e6ec01',
};

export class Ymt3Weights extends FileWeights {
    // what: YMT3, or a small one in the tests
    constructor({ others }, { log, what = YMT3 } = {}) {
        super(others, { log, what, off: others.off, words: { name: 'YourMT3+', ready: 'the other instruments are heard by MT3 and YourMT3+', without: 'MT3 alone hears the other instruments' } });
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
