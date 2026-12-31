// Item L27: how far a conversion is, for the app's picture of it. The programs say it in their stderr, one line at a
// time, "melodraft: {json}" (homr_patch.py, audio_in.py's say), and only what they really did:
//   homr:   {step:'page',page,pages}  {step:'turn',turn}  {step:'staffs',count:[1|2...],at:[[x,y...]...]}
//           {step:'read',staff}  {step:'write'}
//           (a sheet with two pages on it says its page twice more, with part 1 and 2 of parts 2: item L60)
//   audio:  {step:'listen',done,total,left_s?}  {step:'beat',long?}  {step:'write'}   (long: by Beat This!, L34)
//   voice:  {by:'game'} or {by:'basicpitch',why}: which of the two wrote the notes, for the service's log (L40b)
//   others: left_s: the seconds left, by the program that knows them: two hear it, each at its own pace (both_run.py, L41c)
//   others: {by:'both'}, {by:'named'} (both, on MT3's instruments: L41c) or {by:'mt3',why}: whether YourMT3+'s notes are in it
//           beside MT3's, for the same log (L41)
//   others: {choice:'used',left_out} or {choice:'aside'}: whether the notes went to the instruments the person chose, and
//           how many had no place in them (L41b)
//   audio:  {beats:'beat_this'} or {beats:'before',why}: whether the notes are on the beats Beat This! found (L34)
// A Progress takes those lines and tells it all in one piece (tell), with the seconds left by the pace measured so far.
// Plain logic with the clock passed in: the service has it in server.mjs, and the app for its own homr (homr.worker.ts).

const MARK = 'melodraft: ';
const MAX_STAFFS = 200;
const count = v => Number.isInteger(v) && v >= 0 && v < 1e6;

// Measured on the service's container (L27, a page of 8 staffs in 33 s): the reader opens in about 6 s, inside the first
// staff's time; then 1.8 s a staff; and the title and the file after the last one. All for a page of PAGE_S.
const PAGE_S = 23;
const OPEN_S = 6;
const STAFF_S = 1.8;
const TAIL_S = 1;
// What an audio still needs once it was heard (its beat, and the file), measured on the service (L40c): 2 to 4 s for 27 s to
// 10 minutes of music, and the more the slower the listening was.
const BEAT_S = 3;
const BEAT_SHARE = 0.02;
// The same by Beat This! (L34), by the seconds of audio: 7 s for 33 s, 37 s for 10 minutes, on a computer slower than the server.
const LONG_BEAT_S = 5;
const LONG_BEAT_SHARE = 0.05;
// And the notes put on those beats (L40f), the most for the other instruments: 12 s for 10 minutes, on the same computer.
const WRITE_S = 1;
const WRITE_SHARE = 0.02;

export class Progress {
    // pageS: the seconds a page should take, until one was measured
    // seconds: how long the audio is
    constructor({ pageS = PAGE_S, seconds = 0, now = () => Date.now() } = {}) {
        this.pageS = pageS;
        this.seconds = seconds;
        this.now = now;
        this.at = null;
        this.pageTimes = [];
        this.by = null;
        this.beats = null;
        this.choice = null;
        this.said = null; // when the last line of ours came
        this.rest = '';
    }

    // A piece of the program's stderr; gives back what is not ours (for the log), and calls `changed` once if any was.
    take(text, changed) {
        const lines = (this.rest + text).split('\n');
        this.rest = lines.pop();
        let others = '';
        // (never kept without end: a program that writes no line break)
        if (!this.rest.startsWith(MARK.slice(0, this.rest.length)) || this.rest.length > 200_000) {
            others = this.rest;
            this.rest = '';
        }
        let any = false;
        let kept = '';
        for (const line of lines) {
            if (this.line(line)) any = true;
            else kept += line + '\n';
        }
        if (any) changed?.();
        return kept + others;
    }

    // One line; whether it was one of ours.
    line(line) {
        if (!line.startsWith(MARK)) return false;
        this.said = this.now();
        let m;
        try { m = JSON.parse(line.slice(MARK.length)); } catch { return true; }
        if (typeof m !== 'object' || !m) return true;
        if (['game', 'basicpitch', 'both', 'named', 'mt3'].includes(m.by)) {
            this.by = { by: m.by, why: /^[\w ]{1,40}$/.test(m.why) ? m.why : undefined };
            return true;
        }
        if (['beat_this', 'before'].includes(m.beats)) {
            this.beats = { by: m.beats, why: /^[\w ]{1,40}$/.test(m.why) ? m.why : undefined };
            return true;
        }
        if (['used', 'aside'].includes(m.choice)) {
            this.choice = m.choice === 'used' ? { used: true, left_out: count(m.left_out) ? m.left_out : 0 } : { used: false };
            return true;
        }
        const now = this.now();
        const a = this.at;
        if (m.step === 'page' && count(m.page) && count(m.pages)) {
            // (the first page's time has the reader's opening in it)
            const parts = count(m.parts) && m.parts > 1 ? m.parts : 1;
            // (the sheet was only looked at so far, and is now cut in two: no page was read)
            const cut = a?.page === m.page && a.parts < parts;
            if (a?.pageBegan && !cut) this.pageTimes.push(Math.max(1, (now - a.pageBegan) / 1000 - (this.pageTimes.length ? 0 : OPEN_S * this.pageS / PAGE_S)));
            this.at = { step: 'staffs', page: m.page, pages: m.pages, part: count(m.part) ? Math.min(m.part, parts) : 1, parts, pageBegan: now, turn: 0, count: [], outlines: [], read: [] };
        } else if (m.step === 'listen' && count(m.done) && count(m.total) && m.total) {
            this.at = { step: 'listen', done: Math.min(m.done, m.total), total: m.total, began: a?.began ?? now, last: now, left: Number.isFinite(m.left_s) ? m.left_s : null };
        } else if (m.step === 'beat') {
            this.at = { step: 'beat', began: now, needs: m.long === true ? LONG_BEAT_S + this.seconds * LONG_BEAT_SHARE : BEAT_S + (a?.step === 'listen' ? (now - a.began) / 1000 : 0) * BEAT_SHARE };
        } else if (m.step === 'write') {
            if (a?.step === 'read') a.read.push(a.staff);
            this.at = { ...a, step: 'write', staff: undefined, wrote: now };
        } else if (a?.page && m.step === 'turn' && count(m.turn)) {
            a.turn = m.turn % 4;
        } else if (a?.page && m.step === 'staffs' && Array.isArray(m.count) && Array.isArray(m.at) && m.count.length === m.at.length && m.count.length <= MAX_STAFFS) {
            Object.assign(a, {
                count: m.count.map(n => (n === 2 ? 2 : 1)),
                outlines: m.at.map(o => (Array.isArray(o) && o.length <= 40 ? o.map(v => (Number.isFinite(v) ? v : 0)) : [])),
                read: [], staff: undefined,
            });
        } else if (a?.page && m.step === 'read' && count(m.staff) && m.staff < a.count.length) {
            if (a.step === 'read' && a.staff !== undefined) {
                a.read.push(a.staff);
                if (a.read.length === 1) a.firstRead = now;
            }
            Object.assign(a, { step: 'read', staff: m.staff, staffBegan: now });
        }
        return true;
    }

    // Whether it said something in the last `seconds`.
    moving(seconds) {
        return this.said !== null && this.now() - this.said < seconds * 1000;
    }

    // The seconds left by what was measured in this conversion; null while there is nothing to measure by.
    left() {
        const a = this.at;
        if (!a) return null;
        const now = this.now();
        if (a.step === 'listen') {
            if (!a.done) return null;
            if (a.left !== null) return Math.max(1, a.left - (now - a.last) / 1000);
            const pace = (a.last - a.began) / 1000 / a.done;
            return Math.max(1, (a.total - a.done) * pace - (now - a.last) / 1000);
        }
        // (without this the app told the rest of the estimate made before: minutes, after "about 10 seconds")
        if (a.step === 'beat') return Math.max(1, a.needs - (now - a.began) / 1000);
        if (a.step === 'write' && !a.page) return Math.max(1, WRITE_S + this.seconds * WRITE_SHARE - (now - a.wrote) / 1000);
        if (!a.page) return null;
        const pageS = this.pageTimes.length ? this.pageTimes.reduce((x, y) => x + y, 0) / this.pageTimes.length : this.pageS;
        // (the sheets after one with two pages most likely have two as well)
        const after = (Math.max(0, a.pages - a.page) * a.parts + a.parts - a.part) * pageS;
        if (a.step === 'write') return after + TAIL_S;
        if (a.step === 'read') {
            const staffs = list => list.reduce((n, i) => n + a.count[i], 0);
            const slow = this.pageS / PAGE_S;
            const measured = staffs(a.read.slice(1)); // (the first one's time has the reader's opening in it)
            const pace = measured >= 2 ? (a.staffBegan - a.firstRead) / 1000 / measured : STAFF_S * slow;
            const remain = a.count.reduce((n, c) => n + c, 0) - staffs(a.read);
            const opening = a.read.length || this.pageTimes.length ? 0 : OPEN_S * slow;
            return after + TAIL_S + Math.max(1, remain * pace + opening - (now - a.staffBegan) / 1000);
        }
        const spent = (now - a.pageBegan) / 1000;
        return after + Math.max(1, pageS - spent, spent / 10);
    }

    // What the app gets (GET /jobs/<id>, "progress"): { step: 'start' } until the program says something.
    tell() {
        const a = this.at;
        const left = this.left();
        const out = { step: a?.step ?? 'start' };
        if (left !== null) out.left_s = Math.round(left);
        if (a?.step === 'listen') Object.assign(out, { done: a.done, total: a.total });
        if (a?.page) {
            Object.assign(out, { page: a.page, pages: a.pages });
            if (a.parts > 1) Object.assign(out, { part: a.part, parts: a.parts });
            if (a.count.length) Object.assign(out, { turn: a.turn, count: a.count, at: a.outlines, read: a.read });
            if (a.staff !== undefined) out.staff = a.staff;
        }
        return out;
    }
}
