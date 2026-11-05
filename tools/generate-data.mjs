// Generates src/data/*.json and public/templates from MuseScore Studio's own sources.
// Usage: node tools/generate-data.mjs <MuseScore git clone at v4.7.6> <install dir>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [clone, install] = process.argv.slice(2);
if (!clone || !install) throw new Error('Usage: generate-data.mjs <clone> <install dir>');

const show = (file) =>
  execFileSync('git', ['-C', clone, 'show', `HEAD:${file}`], { encoding: 'utf8', maxBuffer: 1 << 28 });
const write = (name, data) => {
  fs.mkdirSync('src/data', { recursive: true });
  fs.writeFileSync(`src/data/${name}.json`, `${JSON.stringify(data, null, 1)}\n`);
};

function tagText(block, tag) {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`).exec(block);
  return match ? match[1].trim().replace(/&amp;/g, '&') : '';
}

// Instruments, in file order, which is the sequence order the app sorts ties by.
// Entries with no trackName are base templates: other instruments inherit from them
// through <init>, and search never shows them because it matches on trackName.
const instrumentsXml = show('share/instruments/instruments.xml');
const blocks = new Map();
for (const item of instrumentsXml.matchAll(/<Instrument id="([^"]+)">([\s\S]*?)<\/Instrument>/g)) {
  blocks.set(item[1], item[2]);
}
function inherited(block, read) {
  for (let current = block, depth = 0; current && depth < 8; depth++) {
    const value = read(current);
    if (value) return value;
    current = blocks.get(tagText(current, 'init'));
  }
  return undefined;
}

const instruments = [];
for (const group of instrumentsXml.matchAll(/<InstrumentGroup id="([^"]+)">([\s\S]*?)<\/InstrumentGroup>/g)) {
  const groupName = tagText(group[2], 'name');
  for (const item of group[2].matchAll(/<Instrument id="([^"]+)">([\s\S]*?)<\/Instrument>/g)) {
    const block = item[2];
    const name = tagText(block, 'trackName');
    if (!name) continue;

    const staves = Number(inherited(block, (b) => tagText(b, 'staves'))) || 1;
    const clefFor = (staff) =>
      inherited(block, (b) => {
        const rows = [...b.matchAll(/<(transposingClef|clef)(?: staff="(\d)")?>([^<]+)</g)];
        return rows.find((row) => Number(row[2] ?? 1) === staff)?.[3];
      }) ?? 'G';
    const entry = { id: item[1], name, group: groupName, staves, clefs: Array.from({ length: staves }, (_, s) => clefFor(s + 1)) };
    const trait = tagText(block, 'traitName');
    if (trait) entry.trait = trait;

    const chromatic = Number(inherited(block, (b) => tagText(b, 'transposeChromatic')));
    if (chromatic) {
      entry.chromatic = chromatic;
      entry.diatonic = Number(inherited(block, (b) => tagText(b, 'transposeDiatonic'))) || 0;
    }
    if (inherited(block, (b) => (/<drumset>1|<StaffType[^>]*group="percussion"/.test(b) ? 'yes' : ''))) entry.percussion = true;
    instruments.push(entry);
  }
}
write('instruments', instruments);

// Display names, exactly as the app labels its palette cells.
const typesconv = show('src/engraving/types/typesconv.cpp');
const dynamics = {};
for (const row of typesconv.matchAll(/\{\s*DynamicType::\w+,\s*"([^"]+)",\s*SymId::\w+,\s*muse::TranslatableString\("engraving\/dynamictype",\s*"([^"]+)"/g)) {
  dynamics[row[1]] = row[2];
}
const clefs = {};
for (const row of typesconv.matchAll(/\{\s*ClefType::\w+,\s*"([^"]+)",\s*muse::TranslatableString\("engraving\/cleftype",\s*"([^"]+)"/g)) {
  clefs[row[1]] = row[2];
}
// symnames.cpp holds two parallel arrays, indexed by SymId.
const symNames = show('src/engraving/types/symnames.cpp');
const arrayItems = (name, pattern) => {
  const start = symNames.indexOf(`SymNames::${name} {`);
  if (start < 0) throw new Error(`symnames.cpp: ${name} not found`);
  const open = symNames.indexOf('{', start);
  const close = symNames.indexOf('\n} };', open);
  // Commented-out entries must go first, or every later name shifts by one.
  const body = symNames.slice(open, close).replace(/^\s*\/\/.*$/gm, '');
  return [...body.matchAll(pattern)].map((row) => row[1]);
};
const symbolIds = arrayItems('s_symNames', /^\s*"([^"]*)"/gm);
const symbolLabels = arrayItems('s_symUserNames', /TranslatableString(?:::untranslatable)?\((?:"engraving\/sym",\s*)?"((?:[^"\\]|\\.)*)"(?:,\s*"[^"]*")?\)/g);
if (symbolIds.length !== symbolLabels.length) throw new Error(`symbol arrays differ: ${symbolIds.length} vs ${symbolLabels.length}`);
const symbolNames = Object.fromEntries(symbolIds.map((id, index) => [id, symbolLabels[index]]));
// Equal lengths do not prove the arrays line up, so check known pairs at both ends.
for (const [id, label] of [['noSym', 'No symbol'], ['articAccentAbove', 'Accent above'], ['articStaccatoAbove', 'Staccato above']]) {
  if (symbolNames[id] !== label) throw new Error(`symbol arrays misaligned: ${id} is "${symbolNames[id]}"`);
}

const barlineCpp = show('src/engraving/dom/barline.cpp');
const barlines = [...barlineCpp.matchAll(/\{\s*BarLineType::(\w+),\s*(?:SymNames::userNameForSymId\(SymId::(\w+)\)|(?:muse::)?TranslatableString\("[^"]+",\s*"([^"]+)"\))/g)]
  .map((row) => ({ type: row[1], name: row[3] ?? symbolNames[row[2]] }));

const WANTED_SYMBOLS = [
  'articAccentAbove', 'articStaccatoAbove', 'articStaccatissimoAbove', 'articTenutoAbove', 'articTenutoStaccatoAbove',
  'articMarcatoAbove', 'articAccentStaccatoAbove', 'articMarcatoStaccatoAbove', 'articMarcatoTenutoAbove',
  'articStaccatissimoStrokeAbove', 'articStaccatissimoWedgeAbove', 'articStressAbove', 'articTenutoAccentAbove',
  'articUnstressAbove', 'brassMuteOpen', 'brassMuteClosed', 'stringsHarmonic', 'stringsUpBow', 'stringsDownBow',
];
const articulations = Object.fromEntries(WANTED_SYMBOLS.map((id) => [id, symbolNames[id] ?? '']));
// Tempo cells: pattern text, name and beats per second, skipping relative ones (the "1/2 x" group).
const paletteCreator = show('src/palette/internal/palettecreator.cpp');
const symbolText = { metNoteHalfUp: '\u{1D15E}', metNoteQuarterUp: '\u2669', metNote8thUp: '\u266A', metAugmentationDot: '.', space: ' ' };
const tempos = [];
for (const row of paletteCreator.matchAll(/TempoPattern\("((?:[^"\\]|\\.)*)",\s*(?:QT_TRANSLATE_NOOP\("palette",\s*)?"([^"]+)"\)?,\s*([\d.]+)\s*\/\s*([\d.]+),\s*(true|false)/g)) {
  if (row[5] === 'true') continue;
  const words = row[1].replace(/<sym>(\w+)<\/sym>/g, (_, id) => symbolText[id] ?? '');
  tempos.push({ name: row[2], words, bpm: Math.round((Number(row[3]) / Number(row[4])) * 60) });
}

// Key signature cells: this table runs from 7 flats to 7 sharps.
const keyNames = [...typesconv.matchAll(/TranslatableString\("engraving",\s*"([A-G][\u266D\u266F]? major \/ [^"]+)"\)/g)].map((row) => row[1]);
if (keyNames.length !== 15) throw new Error(`expected 15 key names, got ${keyNames.length}`);

write('palette-names', { dynamics, clefs, articulations, barlines, tempos, keyNames });

// Templates: categories.json lists them, and each one is a plain .mscx.
const templatesDir = path.join(install, 'templates');
const categories = JSON.parse(fs.readFileSync(path.join(templatesDir, 'categories.json'), 'utf8'));
const templates = [];
fs.rmSync('public/templates', { recursive: true, force: true });
for (const category of categories) {
  for (const file of category.files) {
    const source = path.join(templatesDir, file);
    if (!fs.existsSync(source)) continue;
    const name = path.basename(file);
    const target = path.join('public/templates', name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    const xml = fs.readFileSync(source, 'utf8');
    const metaTitle = /<metaTag name="workTitle">([^<]*)</.exec(xml)?.[1]?.trim();
    const fallback = name.replace(/\.mscx$/, '').replace(/^\d+-/, '').replace(/_/g, ' ');
    templates.push({ title: metaTitle || fallback, category: category.title, file: name });
  }
}
write('templates', templates);

console.log(JSON.stringify({
  instruments: instruments.length,
  percussion: instruments.filter((i) => i.percussion).length,
  transposing: instruments.filter((i) => i.chromatic).length,
  dynamics: Object.keys(dynamics).length,
  clefs: Object.keys(clefs).length,
  barlines,
  articulations,
  tempos: tempos.length,
  temposSample: tempos.slice(0, 8),
  keyNames,
  templates: templates.length,
  sampleTemplates: templates.slice(0, 4),
}, null, 0));
