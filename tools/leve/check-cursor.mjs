// Item L5e of docs/LEVE.md: the playback cursor against the desktop app's.
//   node tools/leve/check-cursor.mjs [--real] [score ...]
//
// The desktop app does not say where its cursor is, but it writes where each chord and rest segment is on its page,
// and when each one plays, with the repeats (MuseScore4.exe -o x.spos, PositionsWriter): the segment's x, the top of
// its system's first staff, the system's height (pagePos times 12, at the default PNG resolution of 1200 dpi) and the
// time in milliseconds (RepeatList::utick2utime). Its cursor (PlaybackCursor::resolveCursorRectByTick) is one space
// left of the segment when the segment's time comes, 3 spaces above the first staff, and the system's height plus 6
// spaces tall. Those files are kept in tests/fixtures/playback/real/<score>.spos; --real writes them again with the
// installed app (Windows).
// Here each score plays in Node as the page plays it (tools/leve/check-sound.mjs, option "cursor": the two engines,
// blocks of 128 frames), and after each block the cursor is read as the page reads it (leve_play_state). At each
// segment's time, the cursor's x, taken back to that time from the line through it in the blocks up to the next
// segment's time, must be the desktop's: the
// page, the top and the height to the file's twelfth of a unit (1/1200 inch), and the x up to a unit and a twelfth
// to the left (both cursors drop the segment's fraction of a unit, the file a twelfth), and up to a tick and half a
// millisecond in time (both cursors are at the tick the time falls in, NotationPlayback::secToTick, and the file
// rounds the time to the millisecond). A segment with nothing shown (sx 0: only in hidden staves) has no place of its
// own on the cursor's way (it skips segments that are not visible) and is left out.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir } from './engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const REAL_DIR = join(root, 'tests/fixtures/playback/real');
const MUSESCORE = 'C:\\Program Files\\MuseScore 4\\bin\\MuseScore4.exe';
/** The spos units (pagePos times 12) in the cursor's units (1/360 inch, DrawData::CANVAS_DPI); 1200 is the score's DPI. */
const SPOS_PER_CANVAS = (12 * 1200) / 360;
const SPOS_PER_UNIT = 12;

const args = process.argv.slice(2);
const real = args.includes('--real');
const scores = args.filter((a) => !a.startsWith('--')).map((s) => resolve(s));
if (!scores.length) {
  scores.push(
    ...['tempo', 'repeats', 'chords', 'mixer', 'drums'].map((n) => join(root, `tests/fixtures/playback/${n}.mscz`)),
    join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz'),
    join(root, 'tests/fixtures/canvas/triumph.mscz'),
  );
}

const sposOf = (score) => join(REAL_DIR, `${basename(score, extname(score))}.spos`);
if (real) {
  mkdirSync(REAL_DIR, { recursive: true });
  for (const score of scores) {
    // Start-Process -Wait: called directly, the app returns before the file is written.
    execFileSync('powershell.exe', ['-NoProfile', '-Command', `$p = Start-Process '${MUSESCORE}' -ArgumentList '-o "${sposOf(score)}" "${score}"' -PassThru -Wait -WindowStyle Hidden; exit $p.ExitCode`]);
  }
}

function readSpos(file) {
  const text = readFileSync(file, 'utf8');
  const elements = new Map();
  for (const m of text.matchAll(/<element id="(\d+)" x="([-\d.]+)" y="([-\d.]+)" sx="([-\d.]+)" sy="([-\d.]+)" page="(\d+)"/g)) {
    elements.set(m[1], { x: Number(m[2]), y: Number(m[3]), sx: Number(m[4]), sy: Number(m[5]), page: Number(m[6]) });
  }
  const events = [...text.matchAll(/<event elid="(\d+)" position="(-?\d+)"/g)].map((m) => ({ id: m[1], seconds: Number(m[2]) / 1000 }));
  return { elements, events };
}

let failed = false;
const report = [];
for (const score of scores) {
  const spos = sposOf(score);
  if (!existsSync(spos)) throw new Error(`no ${spos}: run with --real on a machine with MuseScore Studio 4.7.6`);
  const { elements, events } = readSpos(spos);
  execFileSync(process.execPath, [join(here, 'check-sound.mjs'), '--render', 'whole', '--block', '128', `${score}#cursor`], { maxBuffer: 1 << 26 });
  // [seconds, tick, page, x, y, w, h]
  const rows = JSON.parse(readFileSync(join(cacheDir, 'sound-check/whole-0.cursor.json'), 'utf8'));
  const worst = { dx: 0, dtMs: 0 };
  const wrong = [];
  let compared = 0;
  let skipped = 0;
  for (const [k, event] of events.entries()) {
    const e = elements.get(event.id);
    if (e.sx === 0) {
      skipped += 1;
      continue;
    }
    const after = rows.findIndex((r) => r[0] >= event.seconds);
    if (after < 0) {
      wrong.push({ ...event, why: 'the cursor stopped before' });
      continue;
    }
    const b = rows[after];
    const sp = b[5] / 0.4;
    // The blocks from the segment's time to the next one's, on the cursor's system: between two segments the cursor
    // moves on in steps of a tick, in a line (the least squares line through them, taken back to the segment's time).
    const next = events.slice(k + 1).find((n) => n.seconds > event.seconds)?.seconds ?? Infinity;
    const run = [];
    // It stops at a jump: back (a repeat, which may come a little before the file's time, rounded to the millisecond),
    // or on to the next measure (after the last segment there is no next time).
    for (let i = after; i < rows.length && rows[i][0] < next && rows[i][2] === b[2] && rows[i][4] === b[4]; i += 1) {
      if (run.length && (rows[i][1] < run.at(-1)[1] || rows[i][3] < run.at(-1)[3])) break;
      if (run.length >= 2 && rows[i][3] - run.at(-1)[3] > 3 * (run[1][3] - run[0][3]) + 0.5) break;
      run.push(rows[i]);
    }
    let x = b[3];
    let speed = 0; // in 1/1200 inch a second
    let tick = 0; // a tick's seconds
    if (run.length >= 2 && run.at(-1)[1] > run[0][1]) {
      const mt = run.reduce((t, r) => t + r[0], 0) / run.length;
      const mx = run.reduce((t, r) => t + r[3], 0) / run.length;
      const slope = run.reduce((t, r) => t + (r[0] - mt) * (r[3] - mx), 0) / run.reduce((t, r) => t + (r[0] - mt) ** 2, 0);
      x = mx + slope * (event.seconds - mt);
      speed = slope * (SPOS_PER_CANVAS / SPOS_PER_UNIT);
      tick = (run.at(-1)[0] - run[0][0]) / (run.at(-1)[1] - run[0][1]);
    }
    const dx = ((x + sp) * SPOS_PER_CANVAS - e.x) / SPOS_PER_UNIT; // in 1/1200 inch
    const dy = ((b[4] + 3 * sp) * SPOS_PER_CANVAS - e.y) / SPOS_PER_UNIT;
    const dh = ((b[6] - 6 * sp) * SPOS_PER_CANVAS - e.sy) / SPOS_PER_UNIT;
    const behind = 1 + 1 / 12 + speed * (tick + 0.0005);
    const ahead = 1 / 12 + speed * 0.0005;
    compared += 1;
    if (Math.abs(dx) > Math.abs(worst.dx)) worst.dx = dx;
    const dtMs = speed ? (dx / speed) * 1000 : 0;
    if (Math.abs(dtMs) > Math.abs(worst.dtMs)) worst.dtMs = dtMs;
    if (b[2] !== e.page || Math.abs(dy) > 1 / 12 || Math.abs(dh) > 1 / 12 || dx < -behind || dx > ahead) {
      wrong.push({ ...event, page: [e.page, b[2]], dx: +dx.toFixed(3), dtMs: +dtMs.toFixed(3), tickMs: +(tick * 1000).toFixed(3), dy: +dy.toFixed(3), dh: +dh.toFixed(3) });
    }
  }
  if (wrong.length) failed = true;
  report.push({ score: basename(score), segments: elements.size, events: events.length, compared, skipped, worstDx: +worst.dx.toFixed(3), worstDtMs: +worst.dtMs.toFixed(3), wrong: wrong.slice(0, 10), wrongCount: wrong.length });
}
console.log(JSON.stringify(report, null, 1));
if (failed) {
  console.error('the cursor is not where the desktop app has it');
  process.exit(1);
}
