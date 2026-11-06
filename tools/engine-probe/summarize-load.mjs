// Turns the report.json files of measure-load.mjs into one Markdown table.
// Usage: node tools/engine-probe/summarize-load.mjs [dir]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '.cache/load';
const s = (ms) => (ms === null || ms === undefined ? '-' : (ms / 1000).toFixed(1));
const mb = (bytes) => (bytes / 1e6).toFixed(1);
const median = (values) => {
  const sorted = values.filter((v) => v !== null).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
};

const rows = readdirSync(dir)
  .filter((name) => existsSync(join(dir, name, 'report.json')))
  .map((name) => JSON.parse(readFileSync(join(dir, name, 'report.json'), 'utf8')))
  .filter((report) => report.label);

console.log('| Run | Downloaded (MB) | `.wasm` downloaded (s) | App ready (s) | Score drawn after open (s) | Ready + score (s) | Key to screen, median / max (ms) | Event Timing, median / max (ms) | Wasm memory (MB) | Largest renderer, private (MB) | GPU process, private (MB) | Sound font asked / ready (s) | Sound font downloaded (MB) | Engine (worklet) wasm memory (MB) |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const keys = (r.keys ?? []).map((k) => k.lastDrawMs);
  const memory = r.memoryAfterSound ?? r.memoryAfterTyping ?? r.memoryAfterOpen;
  const font = r.soundFont;
  const processes = Array.isArray(memory?.processes) ? memory.processes : [];
  const renderer = Math.max(...processes.filter((p) => p.type === 'renderer').map((p) => p.privateMb), 0);
  const gpu = processes.find((p) => p.type === 'GPU')?.privateMb ?? '-';
  const timing = r.keyEventTiming ?? [];
  console.log(`| ${r.label} | ${mb(r.downloadedBytes)} | ${s(r.wasmDownloadedMs)} | ${s(r.appReadyMs)} | ${s(r.scoreShownMs)} | ${s(r.readyPlusScoreMs)} | ${keys.length ? `${median(keys)} / ${Math.max(...keys.filter((k) => k !== null))}` : '-'} | ${timing.length ? `${median(timing)} / ${Math.max(...timing)}` : '-'} | ${memory?.wasmMemoryMb ?? '-'} | ${renderer || '-'} | ${gpu} | ${font ? `${s(font.askedMs)} / ${s(font.loadedMs)}` : '-'} | ${font?.request ? mb(font.request.transferred ?? 0) : '-'} | ${memory?.workletWasmMemoryMb ?? '-'} |`);
}
