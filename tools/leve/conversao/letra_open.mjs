// Item L23y: the words that are sung, opened with our engine as the app does: each syllable of homr's MusicXML must be at the
// same note, in the same verse, with its hyphens and its line, and again after saving as .mscz and opening that.
//   node tools/leve/conversao/letra_open.mjs <file.musicxml>...
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { startEngine } from '../engine.mjs';

const leve = await startEngine({ quiet: true });
const call = (name, ...args) => {
  if (leve.call(name, 'number', args.map((a) => (typeof a === 'number' ? 'number' : 'string')), args) !== 1) throw new Error(`${name}: ${args[0]}`);
};
const text = (xml) => xml.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const one = (xml, name) => new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`).exec(xml)?.[1];

/** Every syllable: part, measure, where in it (quarters), verse, words, how it is joined and whether it is held. */
function words(xml) {
  const found = [];
  let p = 0;
  for (const [, part] of xml.matchAll(/<part\s[^>]*>([\s\S]*?)<\/part>/g)) {
    p += 1;
    let divisions = 1;
    for (const [m, [measure]] of [...part.matchAll(/<measure\b[\s\S]*?<\/measure>/g)].entries()) {
      let at = 0;
      let start = 0;
      for (const [whole, name] of measure.matchAll(/<(note|backup|forward|divisions)\b[^>]*>[\s\S]*?<\/\1>/g)) {
        if (name === 'divisions') {
          divisions = Number(text(whole));
          continue;
        }
        const long = Number(one(whole, 'duration') ?? 0) / divisions;
        if (name === 'backup') at -= long;
        else if (name === 'forward') at += long;
        else {
          if (!/<chord\s*\/>/.test(whole)) {
            start = at;
            at += long;
          }
          for (const [lyric, number] of whole.matchAll(/<lyric\b[^>]*?number="(\d+)"[^>]*>[\s\S]*?<\/lyric>/g)) {
            const said = [...lyric.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>|<elision\b[^>]*>([\s\S]*?)<\/elision>/g)].map(([, a, b]) => (a ?? (b || ' ')).trim()).join('');
            if (said) found.push([p, m + 1, start.toFixed(2), number, said, one(lyric, 'syllabic') ?? 'single', /<extend\b(?![^>]*stop)/.test(lyric)].join(' '));
          }
        }
      }
    }
  }
  return found.sort();
}

const all = { syllables: 0, opened: 0, saved: 0 };
for (const file of process.argv.slice(2)) {
  const wanted = words(readFileSync(file, 'utf8'));
  leve.open(file);
  const lyrics = () => {
    call('leve_export', '/work/out.musicxml', 'musicxml', 1, 0);
    return words(leve.engine.FS.readFile('/work/out.musicxml', { encoding: 'utf8' }));
  };
  const opened = lyrics();
  call('leve_save_mscz', '/work/again.mscz');
  call('leve_open', '/work/again.mscz');
  const saved = lyrics();
  if (process.env.MSCZ) writeFileSync(process.env.MSCZ, leve.engine.FS.readFile('/work/again.mscz'));
  const lost = (from, to) => {
    const left = [...to];
    return from.filter((x) => {
      const i = left.indexOf(x);
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
  };
  const [a, b, extra] = [lost(wanted, opened), lost(opened, saved), lost(opened, wanted)];
  all.syllables += wanted.length;
  all.opened += wanted.length - a.length;
  all.saved += opened.length - b.length;
  console.log(basename(file), wanted.length, 'syllables,', wanted.length - a.length, 'the same when opened,', saved.length - lost(saved, opened).length, 'after saving', [...a.slice(0, 6), '|', ...extra.slice(0, 6), '|', ...b.slice(0, 3)].join('; '));
}
console.log(JSON.stringify(all));
