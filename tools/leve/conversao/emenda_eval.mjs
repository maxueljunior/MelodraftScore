// Item L43c: the pieces of a long PDF, converted by homr and joined by the app (leve/src/convertJoin.ts), against the same
// pages converted at once and against the whole score (emenda_make.mjs):
//   node tools/leve/conversao/emenda_eval.mjs <out.musicxml> <pages:file.musicxml[:untold]>... [--at-once <file>] [--ref <file>]
// Writes the joined score and says, for each: parts and staves, measures, and every key, meter, clef, tempo and name with
// the measure it is written in; then, page by page, which measures' notes are not those of the pages converted at once.
import { readFileSync, writeFileSync } from 'node:fs';
import { joinPieces } from '../../../leve/src/convertJoin.ts';

const args = process.argv.slice(2);
const taken = (name) => {
  const at = args.indexOf(name);
  return at < 0 ? null : args.splice(at, 2)[1];
};
const [atOnce, ref] = [taken('--at-once'), taken('--ref')];
const [out, ...given] = args;
const pieces = given.map((said) => {
  const [, pages, file, untold] = /^(\d+):(.*?)(:untold)?$/.exec(said);
  return { xml: file === '-' ? null : readFileSync(file, 'utf8'), pages: Number(pages), told: !untold };
});
const joined = joinPieces(pieces);
writeFileSync(out, joined);

const of = (text, name) => new RegExp(`<${name}\\b[^>]*>\\s*([^<]*)`).exec(text)?.[1].trim() ?? '';
function read(xml) {
  const names = [...xml.matchAll(/<score-part\b[\s\S]*?<\/score-part>/g)].map(([part]) => of(part, 'part-name'));
  return [...xml.matchAll(/<part\s[^>]*>([\s\S]*?)<\/part>/g)].map(([, body], i) => {
    const measures = body.match(/<measure\b[^>]*?(?:\/>|>[\s\S]*?<\/measure>)/g);
    const signs = { keys: [], meters: [], clefs: [], tempos: [] };
    const pages = [];
    let divisions = 1;
    const notes = measures.map((m, k) => {
      const page = /imgpage:\s*(\d+)/.exec(m);
      if (page) pages.push([Number(page[1]), k]);
      divisions = Number(of(m, 'divisions') || divisions);
      for (const [key] of m.matchAll(/<key\b[\s\S]*?<\/key>/g)) signs.keys.push(`${k + 1}:${of(key, 'fifths')}`);
      for (const [t] of m.matchAll(/<time\b[\s\S]*?<\/time>/g)) signs.meters.push(`${k + 1}:${of(t, 'beats')}/${of(t, 'beat-type')}`);
      for (const [c, n] of m.matchAll(/<clef\b(?:[^>]*number="(\d+)")?[^>]*>[\s\S]*?<\/clef>/g)) signs.clefs.push(`${k + 1}:${of(c, 'sign')}${of(c, 'line')}${n && n !== '1' ? `(${n})` : ''}`);
      for (const [t] of m.matchAll(/<metronome\b[\s\S]*?<\/metronome>/g)) signs.tempos.push(`${k + 1}:${of(t, 'beat-unit')}=${of(t, 'per-minute')}`);
      return (m.match(/<note\b[\s\S]*?<\/note>/g) ?? []).filter((n) => /<pitch>/.test(n)).map((n) => `${of(n, 'step')}${of(n, 'alter')}${of(n, 'octave')}:${Number(of(n, 'duration')) / divisions}`).join(' ');
    });
    return { name: names[i], staves: Math.max(1, Number(of(body, 'staves'))), numbers: measures.map((m) => /number="([^"]*)"/.exec(m)?.[1]), notes, pages, ...signs };
  });
}
const few = (list) => (list.length > 24 ? `${list.slice(0, 24).join(' ')} … (${list.length})` : list.join(' '));
const show = (label, xml) => {
  const parts = read(xml);
  console.log(`${label}: ${parts.length} parts, title "${of(xml, 'work-title') || of(xml, 'movement-title')}"`);
  for (const p of parts) console.log(`  ${p.name} [${p.staves}] ${p.notes.length} measures, ${p.notes.filter((n) => n).length} with notes; key ${few(p.keys)}; meter ${few(p.meters)}; clef ${few(p.clefs)}; tempo ${few(p.tempos)}`);
  return parts;
};
const mine = show('joined', joined);
console.log(`  numbers ${mine.every((p) => p.numbers.every((n, i) => n === String(i + 1))) ? 'in order' : 'WRONG'}, all parts ${new Set(mine.map((p) => p.notes.length)).size === 1 ? 'as long' : 'NOT AS LONG'}`);
if (atOnce) {
  const once = show('at once', readFileSync(atOnce, 'utf8'));
  const cut = (part, i) => part.notes.slice(part.pages[i][1], part.pages[i + 1]?.[1]);
  mine.forEach((part, i) => {
    if (!once[i]) return;
    const other = [];
    part.pages.forEach(([page], at) => {
      const there = once[i].pages.findIndex(([p]) => p === page);
      const [a, b] = [cut(part, at), there < 0 ? [] : cut(once[i], there)];
      const count = Math.max(a.length, b.length);
      const wrong = Array.from({ length: count }, (_, k) => k).filter((k) => (a[k] ?? '') !== (b[k] ?? ''));
      if (wrong.length) other.push(`page ${page + 1}: ${wrong.length} of ${count}`);
    });
    console.log(`  part ${i + 1} against at once: ${other.join('; ') || 'every measure the same'}`);
  });
}
if (ref) show('the score', readFileSync(ref, 'utf8'));
