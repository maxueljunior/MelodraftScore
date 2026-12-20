// Item L23b: the line of conversions (one runs at a time) and the limits per address: one conversion at a time
// (waiting or running) and, per day (UTC), a number of conversions and of units (a page, or a minute of music begun).
// Plain logic, with the clock passed in, so tests/unit/conversaoServico.test.ts can drive it.
import { ServiceError } from './files.mjs';

const dayOf = ms => new Date(ms).toISOString().slice(0, 10);
const nextDay = ms => { const d = new Date(ms); d.setUTCHours(24, 0, 0, 0); return d.toISOString(); };

export class Jobs {
    constructor(settings, now = () => Date.now()) {
        this.s = settings;
        this.now = now;
        this.all = new Map(); // id -> job
        this.line = []; // the waiting jobs, in order
        this.running = null;
        this.days = new Map(); // address key -> { day, jobs, units }
    }

    // Seconds this conversion should take on the VPS (L23b's measures; config.mjs).
    estimate(job) {
        const sp = this.s.speed;
        if (job.engine === 'transkun') return sp.startS + job.seconds * sp.transkunFactor;
        return sp.startS + job.pages * (job.engine === 'audiveris' ? sp.audiverisPageS : sp.homrPageS);
    }

    static units(job) {
        return job.engine === 'transkun' ? Math.max(1, Math.ceil(job.seconds / 60)) : job.pages;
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

    used(key) {
        const d = this.today(key);
        const l = this.s.limits;
        return { jobs: d.jobs, units: d.units, jobs_left: Math.max(0, l.dailyJobs - d.jobs),
            units_left: Math.max(0, l.dailyUnits - d.units), resets_at: nextDay(this.now()) };
    }

    active(key) {
        let n = this.running && this.running.key === key ? 1 : 0;
        for (const j of this.line) if (j.key === key) n++;
        return n;
    }

    // Before the file is read: may this address send one more?
    admit(key) {
        const l = this.s.limits;
        if (this.active(key) >= l.activePerAddress) {
            throw new ServiceError(429, 'one_at_a_time', 'Wait for your conversion to finish before sending another.');
        }
        const d = this.today(key);
        if (d.jobs >= l.dailyJobs || d.units >= l.dailyUnits) {
            throw new ServiceError(429, 'daily_limit', 'You reached the conversions of today.', { ...this.used(key) });
        }
        if (this.line.length >= l.queueMax) {
            throw new ServiceError(503, 'queue_full', 'Too many conversions are waiting. Try again in a few minutes.');
        }
    }

    // After the file is read: are its pages or minutes within what is left today?
    checkUnits(key, units) {
        const d = this.today(key);
        if (d.units + units > this.s.limits.dailyUnits) {
            throw new ServiceError(429, 'daily_limit', 'This file has more pages or minutes than you have left today.',
                { ...this.used(key), units });
        }
    }

    add(job) {
        const d = this.today(job.key);
        job.units = Jobs.units(job);
        d.jobs += 1;
        d.units += job.units;
        job.state = 'queued';
        job.created = job.lastSeen = this.now();
        this.all.set(job.id, job);
        this.line.push(job);
        return job;
    }

    // The next job to run. A waiting job nobody asked about for abandonS (the page was closed) is dropped.
    takeNext() {
        while (this.line.length) {
            const job = this.line.shift();
            if (this.now() - job.lastSeen > this.s.abandonS * 1000) {
                this.finish(job, 'cancelled', { reason: 'abandoned' });
                continue;
            }
            job.state = 'running';
            job.started = this.now();
            this.running = job;
            return job;
        }
        return null;
    }

    finish(job, state, extra = {}) {
        if (this.running === job) this.running = null;
        const i = this.line.indexOf(job);
        if (i >= 0) this.line.splice(i, 1);
        job.state = state;
        job.finished = this.now();
        Object.assign(job, extra);
        return job;
    }

    // How many run before this one (the running one included) and in how many seconds it should start.
    wait(job) {
        const i = this.line.indexOf(job);
        if (i < 0) return { ahead: 0, wait_s: 0 };
        let wait = 0;
        if (this.running) wait += Math.max(0, this.estimate(this.running) - (this.now() - this.running.started) / 1000);
        for (let k = 0; k < i; k++) wait += this.estimate(this.line[k]);
        return { ahead: i + (this.running ? 1 : 0), wait_s: Math.round(wait) };
    }

    status(job) {
        const out = { id: job.id, state: job.state, engine: job.engine, kind: job.category, units: job.units,
            estimate_s: Math.round(this.estimate(job)) };
        if (job.engine === 'transkun') out.seconds = Math.round(job.seconds * 10) / 10;
        else out.pages = job.pages;
        if (job.state === 'queued') Object.assign(out, this.wait(job));
        if (job.state === 'running') out.elapsed_s = Math.round((this.now() - job.started) / 1000);
        if (job.state === 'done') out.result = { name: job.resultName, bytes: job.resultBytes, deleted: !job.resultPath };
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
