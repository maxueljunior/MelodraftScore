// Item L28: a crowd at the conversion service, played with the service's own line (queue.mjs) on a clock that jumps, and
// the times measured on the server: photos arrive at random for an hour, at each pace given; the wait of each, what the app
// was told on arrival against what it was, and how many were refused.
//   node tools/leve/conversao/carga-sim.mjs --at-once 6 --page-s 40 [--spread 0.25] [--queue 400] [100 300 1000]
import { settings } from './servico/config.mjs';
import { Jobs } from './servico/queue.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return Number(i < 0 ? fallback : args.splice(i, 2)[1]); };
const atOnce = opt('--at-once', 6);
const pageS = opt('--page-s', 40);
const spread = opt('--spread', 0.25);
const queue = opt('--queue', 400);
const paces = args.length ? args.map(Number) : [100, 300, 1000];
let seed = 28;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const at = (list, q) => (list.length ? Math.round([...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))]) : 0);
const text = s => (s.ahead ? `"${s.ahead} go before yours. It should start in ${s.wait_s < 60 ? 'less than a minute' : `about ${Math.round(s.wait_s / 60)} min`}."` : '"Yours is next."');

for (const pace of paces) {
    let now = 0;
    const startS = 5;
    const jobs = new Jobs(settings({ SCORES_AT_ONCE: String(atOnce), MEMORY_BUDGET_MB: '18000', QUEUE_MAX: String(queue), START_S: String(startS), HOMR_PAGE_S: String(pageS - startS) }), () => now * 1000);
    const ends = new Map();
    const waits = [];
    const off = [];
    let refused = 0;
    let sent = 0;
    let worst = null;
    let next = 0;
    while (next < 3600 || jobs.line.length || jobs.running.length) {
        const end = Math.min(Infinity, ...ends.values());
        now = Math.min(next < 3600 ? next : Infinity, end);
        for (const j of jobs.line) j.lastSeen = now * 1000; // (everybody keeps asking)
        for (const [job, t] of ends) if (t <= now) { ends.delete(job); jobs.finish(job, 'done'); }
        if (next <= now && next < 3600) {
            next += (-Math.log(1 - random()) * 3600) / pace;
            sent++;
            const key = `person ${sent}`;
            try {
                jobs.admit(key, `home ${sent}`);
                const job = jobs.add({ id: String(sent), key, from: `home ${sent}`, engine: 'homr', category: 'image', pages: 1 });
                const told = jobs.status(job);
                job.told = { ahead: told.ahead, wait_s: told.wait_s };
            } catch { refused++; }
        }
        for (const job of jobs.takeNext()) {
            const wait = (job.started - job.created) / 1000;
            waits.push(wait);
            off.push(Math.abs(wait - job.told.wait_s));
            if (!worst || wait > worst.wait) worst = { wait, told: job.told };
            ends.set(job, now + pageS * (1 - spread + 2 * spread * random()));
        }
    }
    console.log(`${pace} an hour: ${sent} sent, ${refused} refused; wait median ${at(waits, 0.5)} s, 90% within ${at(waits, 0.9)} s, longest ${at(waits, 1)} s; told on arrival within ${at(off, 0.9)} s of it for 90%; the last one out ${Math.round((now - 3600) / 60)} min after the hour; the longest was told ${text(worst.told)}`);
}
