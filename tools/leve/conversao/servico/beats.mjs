// Item L34: the weights of Beat This!, which finds the beats of the audio (beats.py) for the audio programs that BEATS_FOR
// names. Its authors give the code and the weights as MIT, but do not answer for the rights of the recordings it learned from,
// so, as YourMT3+'s (ymt3.mjs), the weights are taken from them into a volume (BEATS_DIR), and are in neither the image nor
// the repository. Without them the rhythm is written as before L34, and /health says so. An empty BEATS_FOR leaves Beat This! out.
import { FileWeights } from './weights.mjs';

export const BEATS = {
    name: 'beat_this-final0.ckpt',
    url: 'https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/final0.ckpt',
    bytes: 81058141,
    sha256: '8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331',
};

export class BeatsWeights extends FileWeights {
    // what: BEATS, or a small one in the tests
    constructor({ beats }, { log, what = BEATS } = {}) {
        super(beats, { log, what, off: beats.off, words: { name: 'Beat This!', ready: 'the beats of the audio are found by Beat This!', without: 'the rhythm of the audio is written as before' } });
    }

    // What a program gets of it (beats.py): the file, or nothing, and then the rhythm is as before.
    env(engine) {
        return { BEATS_WEIGHTS: (this.s.for.includes(engine) && this.model) || '' };
    }

    // For /health
    tell() {
        return this.model ? { by: 'beat_this', for: this.s.for } : { by: 'before', why: this.why };
    }
}
