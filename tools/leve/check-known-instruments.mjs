// Item L45b: MIDI, MEI and MNX files opened by the engine alone and as the page opens them (leve/src/knownInstruments.ts),
// compared: what the instruments known again change of a score, and that nothing else does.
//   node tools/leve/check-known-instruments.mjs [--ms <MuseScore's source>] [--exports] [--only <text>] [--slice 1/4] [--json <file>]
// The files: the importers' tests in MuseScore's source, the W3C examples of MNX next to it, and tests/fixtures. With
// --exports, every MuseScore file of tests/fixtures instead, exported to the three formats and opened again: then also how
// many parts have the instrument and the sound the score had.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineIn, instrumentsOf } from './check-instruments.mjs';
import { cacheDir } from './engine.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const option = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const ms = resolve(option('--ms', join(cacheDir, 'ms')));
const exportsToo = process.argv.includes('--exports');
const only = option('--only', '');

const files = [];
const walk = (dir, wanted) => {
  if (existsSync(dir)) for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, wanted);
    else if (wanted.test(name) && path.includes(only)) files.push(path);
  }
};
if (exportsToo) walk(join(root, 'tests/fixtures'), /\.(mscz|mscx)$/i);
else {
  walk(join(ms, 'src/importexport'), /\.(mid|midi|kar|mei|mnx)$/i);
  walk(join(ms, '../deps/mnxdom/third_party/w3c-mnx/examples'), /\.json$/i);
  walk(join(root, 'tests/fixtures'), /\.(mid|midi|kar|mei|mnx)$/i);
}

const [slice, slices] = option('--slice', '1/1').split('/').map(Number);
const chosen = files.filter((_, i) => i % slices === slice - 1);

/** What of the score is not its instruments: each staff's music without the ids, the drums' noteheads and stems, and
 *  what the transposition changes (the notes' written spelling, the key signature as written). */
const music = (mscx) =>
  mscx.slice(mscx.lastIndexOf('</Part>'))
    .replace(/<(eid|linkedMain|tpc2?|head|StemDirection|actualKey|concertKey|line|fret|string)>[^<]*<\/\1>\s*/g, '')
    .replace(/\s+/g, ' ');
const state = (engine) => {
  const mscx = engine.mscx();
  const tracks = engine.json('leve_play_dump').tracks.filter(({ instrument }) => instrument !== 'metronome');
  const pages = [];
  for (let i = 0; i < engine.pageCount(); i += 1) pages.push(engine.pageJson(i));
  return {
    ids: instrumentsOf(mscx).map(({ id }) => id), names: instrumentsOf(mscx).length, music: music(mscx), pages: pages.join('\n'),
    sounds: tracks.map(({ setup }) => setup.replace(/primary|secondary/g, '')),
  };
};

let engine = await engineIn('en');
let opened = 0;
const totals = {};
const found = [];
const count = (format, what, n = 1) => ((totals[format] ??= {})[what] = (totals[format][what] ?? 0) + n);
for (const path of chosen) {
  const jobs = [];
  if (exportsToo) {
    try {
      if ((opened += 1) % 40 === 0) engine = await engineIn('en');
      if (!engine.openContent(`own.${path.split('.').pop()}`, readFileSync(path))) continue;
      const before = state(engine);
      for (const format of ['mid', 'mei', 'mnx']) {
        try {
          jobs.push([format, engine.exported(format), before]);
        } catch {
          count(format, 'not written');
        }
      }
    } catch (error) {
      console.log(`${relative(root, path)}: ${error.message}`);
      engine = await engineIn('en');
      continue;
    }
  } else jobs.push([path.split('.').pop().toLowerCase().replace('json', 'mnx'), readFileSync(path), null]);
  for (const [format, bytes, before] of jobs) {
    const name = `${relative(exportsToo ? root : resolve(ms, '../../..'), path)}${before ? ` > ${format}` : ''}`;
    try {
      if ((opened += 1) % 40 === 0) engine = await engineIn('en');
      if (!engine.openContent(`again.${format}`, bytes)) {
        count(format, 'do not open');
        continue;
      }
      const alone = state(engine);
      // The page reads a score whose instruments it changed from a .mscx, so it draws it as any score saved and opened again
      engine.saveAndReopen();
      const again = state(engine);
      if (!engine.openAsPage(`again.${format}`, bytes)) throw new Error('opens with the engine alone, and not as the page');
      const page = state(engine);
      count(format, 'files');
      const drawn = page.pages === alone.pages || page.pages === again.pages;
      // (not known again: the score is the importer's; the engine alone draws some lyrics' dashes otherwise each time)
      if (!engine.knownAgain) count(format, 'the same');
      else if (drawn && alone.ids.join() === page.ids.join() && alone.sounds.join() === page.sounds.join()) count(format, 'the same');
      else if (alone.ids.join() === page.ids.join()) {
        count(format, `the same instruments, ${drawn ? 'sounding' : 'drawn'} otherwise`);
        if (!before) found.push({ name, drawn });
      }
      else count(format, 'other instruments');
      if (alone.music !== page.music && again.music !== page.music) {
        count(format, 'OTHER MUSIC');
        const at = [...alone.music].findIndex((c, i) => c !== page.music[i]);
        found.push({ name, alone: alone.music.slice(Math.max(0, at - 120), at + 200), page: page.music.slice(Math.max(0, at - 120), at + 200) });
      }
      if (before && before.ids.length === page.ids.length) {
        for (const [which, state] of [['alone', alone], ['page', page]]) {
          if (state.ids.length !== before.ids.length) continue;
          count(format, `instruments right, ${which}`, before.ids.filter((id, i) => id === state.ids[i]).length);
          count(format, `sounds right, ${which}`, before.sounds.filter((sound, i) => sound === state.sounds[i]).length);
        }
        count(format, 'parts', before.ids.length);
        before.ids.forEach((id, i) => {
          if (alone.ids[i] === id && page.ids[i] !== id) {
            count(format, 'WAS RIGHT, NOW WRONG');
            found.push({ name, was: id, now: page.ids[i] });
          } else if (page.ids[i] !== id) found.push({ name, id, still: page.ids[i] });
        });
      } else if (!before && alone.ids.join() !== page.ids.join()) found.push({ name, alone: alone.ids.join(), page: page.ids.join() });
    } catch (error) {
      count(format, 'FAILED');
      found.push({ name, error: error.message });
      engine = await engineIn('en');
    }
  }
}
console.log(totals);
if (option('--json')) writeFileSync(option('--json'), JSON.stringify(found, null, 1));
process.exit(0);
