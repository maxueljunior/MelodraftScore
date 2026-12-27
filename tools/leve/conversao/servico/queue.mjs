// Item L23b: the line of conversions and the limits per address: one conversion at a time (waiting or running) and, per
// day (UTC), a number of conversions and of units (a page, or a minute of music begun). Plain logic, with the clock
// passed in, so tests/unit/conversaoServico.test.ts can drive it.
//
// Item L23h2: two lanes, so a photo is not stuck behind a long audio file (MT3 takes up to about 20 minutes): the score
// lane (homr, Audiveris) and the audio lane (Transkun, MT3) each run one conversion at a time, and the two run together
// when their memory fits the container's (config.mjs, memory). In each lane the line keeps its order; a job that waits
// for memory keeps its lane's place, so nothing behind it in that lane goes first.
//
// Item L23q: the wait shown is the line played forward by takeNext's own rules (plan), a cancelled conversion keeps its
// lane until its program is really gone (its memory with it: stop), and a waiting job whose page was closed counts for
// nobody, though it has its place back if it asks again before its turn.
//
// Item L28: many people at once. Each lane runs as many conversions as config.mjs's atOnce says, while their memory fits.
// The limits count by device (job.key) and, wider, by address (job.from); who sends no device counts by the address alone.
// The turns are fair: each file more that a person has waiting takes its turn as if it had come fairS later, so who sends
// ten does not go before who sent one, and still nobody waits for ever.
import { ServiceError } from './files.mjs';

const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const nextDay = ms => { const d = new Date(ms); d.setUTCHours(24, 0, 0, 0); return d.toISOString(); };

export const LANES = { homr: 'score', audiveris: 'score', transkun: 'audio', mt3: 'audio', basicpitch: 'audio' };
const AUDIO = new Set(['transkun', 'mt3', 'basicpitch']);

export class Jobs {
    constructor(settings, now = () => Date.now()) {
        this.s = settings;
        this.now = now;
        this.all = new Map(); // id -> job
        this.line = []; // the waiting jobs, in order
        this.running = []; // at most atOnce per lane
        this.days = new Map(); // device or address key -> { day, jobs, units }
        this.kept = new Map(); // what `recent` keeps for a second
        this.onFinished = null; // called with each job that ended, also an abandoned one (L28b)
        this.onAbandoned = null; // called with a waiting job dropped for lack of questions (L23s)
    }

    // Seconds this conversion should take on the VPS (L23b's and L23h2's measures; config.mjs).
    estimate(job) {
        const sp = this.s.speed;
        if (job.engine === 'transkun') return sp.startS + job.seconds * sp.transkunFactor;
        if (job.engine === 'mt3') return sp.startS + job.seconds * sp.mt3Factor;
        if (job.engine === 'basicpitch') return sp.startS + job.seconds * sp.basicpitchFactor;
        return sp.startS + job.pages * (job.engine === 'audiveris' ? sp.audiverisPageS : sp.homrPageS);
    }

    static units(job) {
        return AUDIO.has(job.engine) ? Math.max(1, Math.ceil(job.seconds / 60)) : job.pages;
    }

    memory(job) {
        if (job.engine === 'homr' && job.title) return this.s.memory.homrTitle;
        return this.s.memory[job.engine] ?? this.s.memory.budget;
    }

    // May `job` start while `others` run: its lane is free, and their memory and its own fit (one alone always may).
    fits(job, others) {
        const lane = LANES[job.engine];
        if (others.filter(o => LANES[o.engine] === lane).length >= this.s.atOnce[lane]) return false;
        return others.length === 0 || others.reduce((sum, o) => sum + this.memory(o), this.memory(job)) <= this.s.memory.budget;
    }

    // Do a and b keep each other from running: the same lane, or more memory together than there is.
    clash(a, b) {
        return LANES[a.engine] === LANES[b.engine] || this.memory(a) + this.memory(b) > this.s.memory.budget;
    }

    today(key) {
        const day = dayOf(this.now());
        let d = this.days.get(key);
        if (!d || d.day !== day) {
            d = { day, jobs: 0, units: 0 };
            this.days.set(key, d);
        }
        return d;
    }

    used(key, device = false) {
        const d = this.today(key);
        const l = this.s.limits;
        const [jobs, units] = device ? [l.dailyJobsPerDevice, l.dailyUnitsPerDevice] : [l.dailyJobs, l.dailyUnits];
        return { jobs: d.jobs, units: d.units, jobs_left: Math.max(0, jobs - d.jobs),
            units_left: Math.max(0, units - d.units), resets_at: nextDay(this.now()) };
    }

    // The conversions a device or an address has waiting or running.
    active(key) {
        const its = j => j.key === key || j.from === key;
        let n = this.running.filter(j => its(j) && j.state === 'running').length; // (one being stopped doesn't count)
        for (const j of this.line) if (its(j) && !this.gone(j)) n++;
        return n;
    }

    // The same answer for a second, or until the line changes: hundreds of waiting people ask how it goes every 3 s.
    recent(what, make) {
        const k = this.kept.get(what);
        const now = this.now();
        if (k && now >= k.at && now - k.at < 1000) return k;
        const made = { at: now, value: make() };
        this.kept.set(what, made);
        return made;
    }

    // A waiting job nobody asked about for abandonS: the page was closed.
    gone(job) {
        return this.now() - job.lastSeen > this.s.abandonS * 1000;
    }

    waiting() {
        return this.line.filter(j => !this.gone(j));
    }

    // May this device send one more? Before the file is read only the address is known (key and from are then the same,
    // as for who sends no device). `sending`: the files of this address being received now.
    admit(key, from = key, sending = 0) {
        const l = this.s.limits;
        const device = key !== from;
        if (device) {
            if (this.active(key) >= l.activePerDevice) {
                throw new ServiceError(429, 'one_at_a_time', 'Wait for one of your conversions to finish before sending another.');
            }
            const u = this.used(key, true);
            if (!u.jobs_left || !u.units_left) throw new ServiceError(429, 'daily_limit', 'You reached the conversions of today.', { ...u, scope: 'device' });
        }
        if (this.active(from) + sending >= l.activePerAddress) {
            throw new ServiceError(429, 'one_at_a_time', 'Wait for your conversion to finish before sending another.');
        }
        const u = this.used(from);
        if (!u.jobs_left || !u.units_left) throw new ServiceError(429, 'daily_limit', 'Your internet address reached the conversions of today.', { ...u, scope: 'address' });
        if (this.waiting().length >= l.queueMax) {
            throw new ServiceError(503, 'queue_full', 'Too many conversions are waiting. Try again in a few minutes.');
        }
    }

    // After the file is read: are its pages or minutes within what is left today?
    checkUnits(key, units, from = key) {
        for (const [k, device] of key === from ? [[from, false]] : [[key, true], [from, false]]) {
            const u = this.used(k, device);
            if (units > u.units_left) {
                throw new ServiceError(429, 'daily_limit', 'This file has more pages or minutes than you have left today.',
                    { ...u, units, scope: device ? 'device' : 'address' });
            }
        }
    }

    add(job) {
        job.units = Jobs.units(job);
        for (const key of new Set([job.key, job.from ?? job.key])) {
            const d = this.today(key);
            d.jobs += 1;
            d.units += job.units;
        }
        job.state = 'queued';
        job.created = job.lastSeen = this.now();
        // (its turn, by the last of its own in this lane that still waits or runs)
        const own = [...this.line.filter(j => !this.gone(j)), ...this.running.filter(j => j.state === 'running')]
            .filter(j => j.key === job.key && LANES[j.engine] === LANES[job.engine]);
        job.turn = Math.max(job.created, ...own.map(j => j.turn + this.s.fairS * 1000));
        this.all.set(job.id, job);
        Jobs.place(this.line, job);
        this.kept.clear();
        return job;
    }

    // Puts a job in the line by its turn, after those of the same turn.
    static place(line, job) {
        let at = line.length;
        while (at > 0 && line[at - 1].turn > job.turn) at--;
        line.splice(at, 0, job);
    }

    // The jobs that may start now, in the line's order (each lane keeps its order; see fits). A waiting job nobody asked
    // about for abandonS (the page was closed) is dropped.
    takeNext() {
        const started = [];
        const held = new Set(); // lanes whose first waiting job cannot start yet
        for (const job of [...this.line]) {
            const lane = LANES[job.engine];
            if (held.has(lane)) continue;
            const gone = this.gone(job);
            if (!this.fits(job, this.running)) {
                if (!gone) held.add(lane); // (one that is gone holds up nobody)
                continue;
            }
            this.line.splice(this.line.indexOf(job), 1);
            if (gone) {
                this.finish(job, 'cancelled', { reason: 'abandoned' });
                this.onAbandoned?.(job); // the server deletes the job's folder (L23s)
                continue;
            }
            // Item L23m: homr reads the title and the composer only when that memory fits beside what runs (a photo sent
            // while MT3 converts goes without, as fast as before); an audio file waits for it then.
            if (job.engine === 'homr') job.title = this.withTitle(job, this.running);
            this.kept.clear();
            job.state = 'running';
            job.started = this.now();
            this.running.push(job);
            started.push(job);
        }
        return started;
    }

    // Item L23t: a waiting job nobody asked about for keepWaitingS goes without waiting for its turn, which behind long
    // audio files could take hours, with the person's file kept all that time. Returns how many went.
    dropForgotten() {
        const old = this.line.filter(j => this.now() - j.lastSeen > this.s.keepWaitingS * 1000);
        for (const job of old) {
            this.finish(job, 'cancelled', { reason: 'abandoned' });
            this.onAbandoned?.(job);
        }
        return old.length;
    }

    withTitle(job, others) {
        // (L43c: one that goes on from another has no title to read)
        return !job.times && this.fits({ ...job, title: true }, others);
    }

    // A running job was cancelled: it is so for who asks, but its lane is free only when its program ended (finish), or
    // the next one would start beside the memory of the one being stopped.
    stop(job) {
        this.kept.clear();
        job.state = 'cancelled';
        job.reason = 'cancelled';
        job.finished = this.now();
    }

    finish(job, state, extra = {}) {
        this.kept.clear();
        const r = this.running.indexOf(job);
        if (r >= 0) this.running.splice(r, 1);
        const i = this.line.indexOf(job);
        if (i >= 0) this.line.splice(i, 1);
        job.state = state;
        job.finished = this.now();
        Object.assign(job, extra);
        this.onFinished?.(job);
        return job;
    }

    // Seconds a running job should still take. Past its estimate nobody knows: a tenth of what it took so far, so the wait
    // of who comes next doesn't stand at "in a second".
    left(job) {
        if (job.state === 'cancelled') return 1;
        const elapsed = (this.now() - job.started) / 1000;
        // (L27: by the pace it goes at, once it says it: a page of many staffs takes longer than the estimate)
        const measured = job.progress?.left();
        if (measured != null) return Math.max(1, measured);
        return Math.max(1, this.estimate(job) - elapsed, elapsed / 10);
    }

    // When each waiting job should start, in seconds from now, by the estimates: the line played forward, with the rules
    // of takeNext (also homr's title, whose memory may keep an audio file waiting). Returns job -> { start, as }: as is
    // the job as it would run. `extra`: a job not in the line yet, put where it would go (what /health tells a newcomer).
    plan(extra) {
        let active = this.running.map(job => ({ as: job, end: this.left(job) }));
        const waiting = this.waiting();
        if (extra) Jobs.place(waiting, extra);
        const plan = new Map();
        let t = 0;
        while (waiting.length) {
            active = active.filter(a => a.end > t);
            const held = new Set();
            for (const job of [...waiting]) {
                const lane = LANES[job.engine];
                if (held.has(lane)) continue;
                const others = active.map(a => a.as);
                if (!this.fits(job, others)) {
                    held.add(lane);
                    continue;
                }
                const as = job.engine === 'homr' ? { ...job, title: this.withTitle(job, others) } : job;
                plan.set(job, { start: t, as });
                active.push({ as, end: t + this.estimate(job) });
                waiting.splice(waiting.indexOf(job), 1);
            }
            if (!waiting.length) break;
            t = Math.min(...active.map(a => a.end));
        }
        return plan;
    }

    // How many go before this one in its way (what runs or should start first, in its lane or too large to run beside
    // it), and in how many seconds it should start.
    wait(job, plan = this.plan()) {
        const mine = plan.get(job);
        if (!mine) return { ahead: 0, wait_s: 0 };
        const before = [...this.running];
        for (const [other, o] of plan) if (other !== job && o.start < mine.start) before.push(o.as);
        return { ahead: before.filter(o => this.clash(o, mine.as)).length, wait_s: Math.round(mine.start) };
    }

    // What /health says of each lane: what waits and runs in it, and the wait of a newcomer (a page, or a minute of music).
    lanes() {
        const out = {};
        for (const [lane, engine] of [['score', 'homr'], ['audio', 'mt3']]) {
            const probe = { engine, pages: 1, seconds: 60, turn: this.now() };
            out[lane] = {
                queued: this.waiting().filter(j => LANES[j.engine] === lane).length,
                running: this.running.filter(j => LANES[j.engine] === lane).length,
                wait_s: this.wait(probe, this.plan(probe)).wait_s,
            };
        }
        return out;
    }

    status(job) {
        const out = { id: job.id, state: job.state, engine: job.engine, kind: job.category, units: job.units,
            estimate_s: Math.round(this.estimate(job)) };
        if (job.category === 'audio') out.seconds = Math.round(job.seconds * 10) / 10;
        else out.pages = job.pages;
        if (job.state === 'queued') {
            const { at, value } = this.recent('plan', () => this.plan());
            const { ahead, wait_s } = this.wait(job, value);
            Object.assign(out, { ahead, wait_s: Math.max(0, Math.round(wait_s - (this.now() - at) / 1000)) });
        }
        if (job.state === 'running') {
            out.elapsed_s = Math.round((this.now() - job.started) / 1000);
            if (job.progress) out.progress = job.progress.tell();
        }
        if (job.state === 'done') out.result = { name: job.resultName, bytes: job.resultBytes, deleted: !job.resultPath };
        if (job.choice) out.instruments = job.choice; // (L41b: { used, left_out })
        if (job.error) out.error = job.error;
        if (job.reason) out.reason = job.reason;
        if (job.stats) out.stats = job.stats;
        return out;
    }

    // Forget the records of jobs that ended keepJobS ago, and the days that are over.
    sweep() {
        const now = this.now();
        for (const [id, job] of this.all) {
            if (job.finished && now - job.finished > this.s.keepJobS * 1000) this.all.delete(id);
        }
        const day = dayOf(now);
        for (const [key, d] of this.days) if (d.day !== day) this.days.delete(key);
    }
}
