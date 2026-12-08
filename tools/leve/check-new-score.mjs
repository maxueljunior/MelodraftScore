// Item L10a (File > New): the engine makes the three scores of tools/leve/new-score-real.ps1 with leve_new_score, the
// options the page's New score dialog gives for the same choices, saves each and compares its files with the real
// MuseScore Studio 4.7.6's, saved with Ctrl+S right after Done (tests/fixtures/new-score/real-<case>.mscz). Item L10a2:
// and the four of tools/leve/template-score-real.ps1, made from a template ("template-<case>": the template's folder
// from res/templates.json, written in the engine's file system as the page's worker writes it).
//   node tools/leve/check-new-score.mjs [--write <folder>]
// Compared: every .mscx, score_style.mss, viewsettings.json and automation.json byte for byte, without the <eid>s
// (random in both) and the eids of <linkedTo> (a template with linked staves), the creation date (the day each was made) and the platform ("Unknown" in the engine, as in every
// score it saves); and audiosettings.json with its tracks in any order.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { cacheDir, startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;

/** The page's options for each case (newScore.ts's optionsOf, with the dialog's choices of new-score-real.ps1). */
export const CASES = {
  flute: {
    title: 'Minha flauta', composer: 'Ana Souza', subtitle: '', lyricist: '', copyright: '',
    instruments: [{ instrument: 'flute', soloist: false }], order: 'orchestra', customized: false,
    key: 0, atonal: false, timesig: [4, 4], timesigType: 0, measures: 32, pickup: null, tempo: null,
  },
  choir: {
    title: 'Coro', subtitle: 'Para quatro vozes', composer: 'Composer / arranger', lyricist: 'Joana Lima', copyright: '',
    instruments: ['piano', 'bass-synthesizer', 'alto-guitar', 'soprano', 'tenor'].map((instrument) => ({ instrument, soloist: false })),
    order: 'orchestra', customized: false,
    key: 1, atonal: false, timesig: [3, 4], timesigType: 0, measures: 16, pickup: [1, 4], tempo: { bpm: 100, beat: 2, dot: false },
  },
  band: {
    title: 'Untitled score', subtitle: '', composer: 'Composer / arranger', lyricist: '', copyright: '',
    instruments: ['bb-trumpet', 'electric-guitar-tablature', 'electric-bass-4-str-tab'].map((instrument) => ({ instrument, soloist: false })),
    order: 'orchestra', customized: false,
    key: -1, atonal: false, timesig: [2, 2], timesigType: 2, measures: 8, pickup: null, tempo: null,
  },
};

/** Item L10a2: the dialog's options when a template is chosen (newScore.ts's optionsOf), with the second page's
 *  choices of template-score-real.ps1, by the template's title */
const fromTemplate = (template, extra = {}) => ({
  title: 'Untitled score', subtitle: '', composer: 'Composer / arranger', lyricist: '', copyright: '',
  instruments: [], order: '', customized: false,
  key: 0, atonal: false, timesig: [4, 4], timesigType: 0, measures: 32, pickup: null, tempo: null,
  ...extra, template,
});
CASES['template-treble'] = fromTemplate('Treble Clef');
CASES['template-satb'] = fromTemplate('SATB + Piano', {
  title: 'Coro', subtitle: 'Para quatro vozes', lyricist: 'Joana Lima',
  key: 1, timesig: [3, 4], measures: 16, pickup: [1, 4], tempo: { bpm: 100, beat: 2, dot: false },
});
CASES['template-guitar'] = fromTemplate('Guitar + Tablature');
CASES['template-symphony'] = fromTemplate('Symphony Orchestra');

const clean = (xml) =>
  xml
    .replace(/<eid>[^<]*<\/eid>/g, '')
    .replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>')
    .replace(/<metaTag name="creationDate">[^<]*<\/metaTag>/, '')
    .replace(/<metaTag name="platform">[^<]*<\/metaTag>/, '');

// audiosettings.json: its tracks in any order (the desktop's follow an MSVC unordered_map's, as check-playback.mjs)
const sortedKeys = (v) =>
  Array.isArray(v) ? v.map(sortedKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortedKeys(v[k])])) : v;
const audioContent = (bytes) => {
  if (!bytes) return null;
  const json = sortedKeys(JSON.parse(strFromU8(bytes)));
  json.tracks?.sort((a, b) => (`${a.partId}:${a.instrumentId}` < `${b.partId}:${b.instrumentId}` ? -1 : 1));
  return JSON.stringify(json);
};

const leve = await startEngine({ quiet: true, letter: true });
const text = (pointer) => {
  if (!pointer) return null;
  const value = leve.engine.UTF8ToString(pointer);
  leve.call('leve_free', null, ['number'], [pointer]);
  return value;
};
let failed = 0;
const pack = existsSync(join(cacheDir, 'res/templates.json')) ? JSON.parse(readFileSync(join(cacheDir, 'res/templates.json'), 'utf8')) : null;
/** The template's folder in the engine's file system (engine.worker.ts's templateFile) */
const templateFile = (title) => {
  const index = pack?.templates.findIndex((templ) => templ.title === title) ?? -1;
  if (index < 0) throw new Error(`no template "${title}" in res/templates.json (tools/leve/templates.mjs)`);
  const dir = `/work/templates/${index}`;
  for (const [path, content] of Object.entries(pack.templates[index].files)) {
    const at = `${dir}/${path}`;
    leve.engine.FS.mkdirTree(at.slice(0, at.lastIndexOf('/')));
    leve.engine.FS.writeFile(at, content);
  }
  return `${dir}/${pack.templates[index].path}`;
};
for (const [name, given] of Object.entries(CASES)) {
  const options = given.template ? { ...given, template: templateFile(given.template) } : given;
  if (leve.call('leve_new_score', 'number', ['string'], [JSON.stringify(options)]) !== 1) {
    console.log(`${name}: leve_new_score refused the options`);
    failed += 1;
    continue;
  }
  const file = `/work/${name}.mscz`;
  leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [file, 'mscz', 0, 0]);
  const bytes = leve.engine.FS.readFile(file);
  if (writeTo) {
    mkdirSync(writeTo, { recursive: true });
    writeFileSync(join(writeTo, `${name}.mscz`), bytes);
  }
  const ours = unzipSync(bytes);
  const real = unzipSync(readFileSync(join(root, 'tests/fixtures/new-score', `real-${name}.mscz`)));
  if (writeTo) {
    for (const [who, files] of [['ours', ours], ['real', real]]) {
      for (const [entry, data] of Object.entries(files)) {
        if (/\.(mscx|mss|json)$/.test(entry)) writeFileSync(join(writeTo, `${name}.${who}.${entry.replace(/\//g, '_')}`), data);
      }
    }
  }
  const wrong = [];
  for (const entry of Object.keys(real).filter((f) => /\.(mscx|mss|json)$/.test(f))) {
    const mine = Object.keys(ours).find((f) => (entry.endsWith('.mscx') ? f.endsWith('.mscx') && !f.includes('/') : f === entry));
    const same = entry.endsWith('audiosettings.json') ? audioContent(ours[mine]) === audioContent(real[entry]) : mine && clean(strFromU8(ours[mine])) === clean(strFromU8(real[entry]));
    if (!mine || !same) wrong.push(entry);
  }
  const pages = leve.call('leve_page_count', 'number');
  console.log(`${name}: ${wrong.length ? `different: ${wrong.join(', ')}` : `the real app's (${Object.keys(real).filter((f) => /\.(mscx|mss|json)$/.test(f)).join(', ')})`}; ${pages} page(s); title "${text(leve.call('leve_meta_tag', 'number', ['string'], ['workTitle']))}"`);
  if (wrong.length) failed += 1;
}
// Item L10a2: the preview of a template draws its first page and leaves the score open as it was
{
  const before = leve.call('leve_page_count', 'number');
  const title = text(leve.call('leve_meta_tag', 'number', ['string'], ['workTitle']));
  const json = text(leve.call('leve_template_preview', 'number', ['string'], [templateFile('Grand Staff')]));
  const size = [0, 1].map((i) => leve.call('leve_template_preview_size', 'number', ['number'], [i]));
  const same = leve.call('leve_page_count', 'number') === before && text(leve.call('leve_meta_tag', 'number', ['string'], ['workTitle'])) === title;
  const ok = !!json && json.includes('Grand Staff') && size[0] > 0 && size[1] > size[0] && same;
  console.log(`the preview of Grand Staff: ${ok ? `its first page, ${size.map((v) => v.toFixed(1)).join(' by ')}, the score open untouched` : 'WRONG'}`);
  if (!ok) failed += 1;
  const none = leve.call('leve_template_preview', 'number', ['string'], ['/work/templates/none.mscx']);
  console.log(`a template that is not there: ${none === 0 ? 'no preview' : 'a preview?'}`);
  if (none !== 0) failed += 1;
}
// Options the dialog cannot give are refused, and nothing breaks
const refused = leve.call('leve_new_score', 'number', ['string'], [JSON.stringify({ ...CASES.flute, instruments: [{ instrument: 'no-such-instrument' }] })]);
console.log(`an unknown instrument: ${refused === 0 ? 'refused' : 'NOT refused'}`);
if (refused !== 0) failed += 1;
process.exit(failed ? 1 : 0);
