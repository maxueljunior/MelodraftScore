// Compares two cursor tracks from track-cursor.mjs, the real app's and the web version's: for each
// web screenshot, when the real app's cursor was at the same place (interpolated between its
// screenshots), and how far apart in time that is. Positive: the web version is behind.
// Usage: node tools/engine-probe/compare-cursor.mjs <real track.json> <web track.json>
import { readFileSync } from 'node:fs';

const [realFile, webFile] = process.argv.slice(2);
const real = JSON.parse(readFileSync(realFile, 'utf8')).rows.filter((r) => r.measure !== null);
const web = JSON.parse(readFileSync(webFile, 'utf8')).rows.filter((r) => r.measure !== null);
const out = [];
// With repeats the cursor passes the same place more than once, so the match closest in time wins,
// and only within a second: a web screenshot just before a jump may have no real one to match.
for (const w of web) {
  let best = null;
  for (let i = 0; i + 1 < real.length; i++) {
    const a = real[i];
    const b = real[i + 1];
    if (b.measure <= a.measure) continue; // a jump (a seek or a repeat) between these two screenshots
    if (w.measure >= a.measure && w.measure <= b.measure) {
      const t = a.seconds + ((w.measure - a.measure) / (b.measure - a.measure)) * (b.seconds - a.seconds);
      if (!best || Math.abs(w.seconds - t) < Math.abs(w.seconds - best)) best = t;
    }
  }
  if (best !== null && Math.abs(w.seconds - best) <= 1) out.push({ measure: w.measure, web: w.seconds, real: +best.toFixed(3), lagMs: Math.round((w.seconds - best) * 1000) });
}
const lags = out.map((o) => o.lagMs);
console.log(JSON.stringify({
  compared: out.length,
  webShots: web.length,
  lagMs: lags.length ? { min: Math.min(...lags), max: Math.max(...lags), mean: Math.round(lags.reduce((s, x) => s + x, 0) / lags.length) } : null,
  rows: out,
}, null, 1));
