// Writes leve/public/THIRD-PARTY-NOTICES.txt (item L15): every library, font and sound in what the light version's
// page downloads, with its licence, and the full texts. The app's Home links to it. The file is in Git, so the build
// and the publishing only copy it; run this again when a library or a font enters, leaves or changes version:
//   node tools/leve/notices.mjs            # needs .cache/leve (setup.sh) and the prototype's notices
//   node tools/leve/notices.mjs --check    # fails when the file is not what this would write
// The engine and the audio engine are built from the same source tree as the prototype's, so their texts come from its
// notices (tools/engine-probe/make-notices.mjs, .cache/phase0/out/web), without Qt's modules, which are not linked
// here. The fonts that only the light version has come with their own licence files.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { COMPONENTS, EMSCRIPTEN } from '../engine-probe/make-notices.mjs';

const root = resolve(import.meta.dirname, '../..');
const OUT = join(root, 'leve/public/THIRD-PARTY-NOTICES.txt');
const PROTOTYPE = join(root, '.cache/phase0/out/web/THIRD-PARTY-NOTICES.txt');
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r/g, '');
const rule = (char = '=') => char.repeat(78);

const FONTS = '.cache/leve/res/fonts';
const PARTS = 'tools/leve/engine/fonts/segoe-parts';
const cut = 'Cut to the characters the app uses.';
/** What the light version has and the prototype has not. */
const LIGHT = [
  { name: 'Liberation Sans, Serif and Mono', license: 'OFL-1.1', files: [`${FONTS}/liberation/copyright`] },
  { name: 'Liberation Sans Narrow 1.07', license: 'GPL-2.0-only with a font exception (its text is below)', files: [`${FONTS}/liberation-narrow/copyright`, `${FONTS}/liberation-narrow/GPL-2.txt`] },
  { name: 'Carlito', license: 'OFL-1.1', files: [`${FONTS}/crosextra/copyright-carlito`] },
  { name: 'Caladea', license: 'OFL-1.1', files: [`${FONTS}/crosextra/copyright-caladea`] },
  { name: 'Selawik 1.01', license: 'OFL-1.1', files: [`${FONTS}/selawik/LICENSE.txt`] },
  { name: 'DejaVu Sans and DejaVu Sans Mono', license: 'Bitstream Vera licence; DejaVu\'s changes are in the public domain', files: [`${FONTS}/dejavu/DEJAVU-LICENSE`] },
  { name: 'Inter', license: 'OFL-1.1', note: cut, files: [`${PARTS}/OFL-Inter.txt`] },
  { name: 'Fira Sans', license: 'OFL-1.1', note: cut, files: [`${PARTS}/OFL-FiraSans.txt`] },
  ...[['', ''], [' Armenian', 'Armenian'], [' Coptic', 'Coptic'], [' Georgian', 'Georgian'], [' Symbols', 'Symbols'], [' Symbols 2', 'Symbols2']]
    .map(([name, file]) => ({ name: `Noto Sans${name}`, license: 'OFL-1.1', note: cut, files: [`${PARTS}/OFL-NotoSans${file}.txt`] })),
  { name: 'Archivo (the interface)', license: 'OFL-1.1', note: 'Cut to the Latin characters.', files: ['landing/node_modules/@fontsource-variable/archivo/LICENSE'] },
  { name: 'Qt 6.10.2 (code and data rewritten from its source: bidirectional text, line breaks, images, number and date formats, color names)',
    license: 'LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only, used here under GPL-3.0-only', note: 'Copyright (C) The Qt Company Ltd. and others. No Qt library is linked in.', files: [] },
  { name: 'Unicode Character Database and CLDR data (in the tables taken from Qt)', license: 'Unicode-3.0', files: [] },
  { name: 'emoji-segmenter 0.4.0', license: 'Apache-2.0', note: 'Copyright 2019 Google LLC.', files: [] },
  { name: 'zlib 1.3', license: 'Zlib', note: 'Copyright (C) 1995-2023 Jean-loup Gailly and Mark Adler.', files: [] },
  // Item L26b: the voice dictation, downloaded only when it is first used
  { name: 'ONNX Runtime Web 1.31.1 (onnxruntime-web), with the libraries built into its WebAssembly', license: 'MIT', note: 'Downloaded only to dictate notes.', files: ['leve/src/models/onnxruntime-LICENSE.txt', 'leve/src/models/onnxruntime-ThirdPartyNotices.txt'] },
  { name: 'Whisper small and base, the speech models of OpenAI, as onnx-community converted them to ONNX', license: 'MIT', note: 'https://github.com/openai/whisper. The graphs and the table of pieces were changed by this project (tools/leve/voz/montar_modelo.py). Downloaded only to dictate notes.', files: ['leve/src/models/whisper-LICENSE.txt'] },
];
/** The standard texts the lists above name. */
const STANDARD = ['Apache-2.0', 'BSD-3-Clause', 'GPL-3.0-only', 'LGPL-3.0-only', 'MIT', 'OFL-1.1', 'Unicode-3.0', 'Zlib'];

/** The prototype's notices by title: "<component>: <file>" or "License text: <id>". */
function prototypeTexts() {
  if (!existsSync(PROTOTYPE)) throw new Error(`${PROTOTYPE} is not there: build the prototype (tools/engine-probe/rebuild.sh)`);
  const text = readFileSync(PROTOTYPE, 'utf8').replace(/\r/g, '');
  const heads = [...text.matchAll(/^-{78}\n(.+)\n-{78}\n/gm)];
  return new Map(heads.map((m, i) => [m[1], text.slice(m.index + m[0].length, heads[i + 1]?.index ?? text.length).trimEnd()]));
}

/** The clip at the end of an exported video is this version's own (tools/leve/video/make-clip.mjs), not the prototype's. */
const OWN_CLIP = { name: 'The Melodraft icon and the "Made with Melodraft" clip of the MP4 video export', version: 'made by this project (make-clip.mjs, from leve/public/icon.svg)',
  note: 'Part of this project, under the same license as the program. The text of the clip is set in Archivo.' };
const components = COMPONENTS.map((c) => (/"Made with .*" clip/.test(c.name) ? { ...c, ...OWN_CLIP } : c));

const WHERE = { app: 'engine', audio: 'audio engine', served: 'downloaded on its own' };
const where = (text) => text.replace(/\b(app|audio|served)\b/g, (word) => WHERE[word]);

function build() {
  const texts = prototypeTexts();
  const missing = [];
  const out = [
    'MELODRAFT: THIRD-PARTY NOTICES', rule(),
    'Melodraft is built from the source code of MuseScore Studio 4.7.6, with changes and an interface of its own.',
    'It is an independent project, not affiliated with or endorsed by Muse Group. MuseScore is a trademark of',
    'MuseScore Limited. The program is distributed under the GNU General Public License, version 3',
    '(GPL-3.0-only), without any warranty. Its complete source code:',
    '', '  https://github.com/maxueljunior/MelodraftScore', '',
    'Below: the libraries, fonts and sounds inside it, then the full text of each licence.', '',
    rule(), '1. MuseScore Studio, the libraries in its source tree, its fonts and its sound', rule(), '',
  ];
  for (const c of components) {
    const version = c.name === 'MuseScore Studio' ? '4.7.6 (tag v4.7.6) with this project\'s patches' : c.version;
    out.push(`* ${c.name}`, `  Version: ${version}`, `  Licence: ${c.license}`, `  In: ${where(c.where)}`);
    if (c.note) out.push(`  ${c.note.replace('The patch is', 'The patches are')}`);
    out.push('');
  }
  out.push(rule(), '2. Fonts, code and data of this version', rule(), '');
  for (const c of LIGHT) out.push(`* ${c.name}`, `  Licence: ${c.license}`, ...(c.note ? [`  ${c.note}`] : []), '');
  out.push(rule(), '3. The Emscripten runtime compiled into the program', rule(), '');
  for (const e of EMSCRIPTEN) out.push(`* ${e.name}`, `  Version: ${e.version}`, `  Licence: ${e.license}`, '');

  out.push(rule(), '4. Licence texts and copyright notices', rule(), '');
  const section = (title, text) => {
    if (!text?.trim()) missing.push(title);
    else out.push(rule('-'), title, rule('-'), text.trimEnd(), '');
  };
  for (const c of components) {
    for (const file of c.files) section(`${c.name}: ${file}`, texts.get(`${c.name}: ${file}`));
    if (c.header) section(`${c.name}: the notice in ${c.header}`, texts.get(`${c.name}: the notice in ${c.header}`));
  }
  for (const c of LIGHT) for (const file of c.files) section(`${c.name}: ${file.split('/').pop()}`, existsSync(join(root, file)) ? read(file) : '');
  for (const e of EMSCRIPTEN) section(`${e.name}: ${e.file}`, texts.get(`${e.name}: ${e.file}`));
  for (const id of STANDARD) section(`Licence text: ${id}`, texts.get(`License text: ${id}`));
  if (missing.length) throw new Error(`Missing licence texts:\n  ${missing.join('\n  ')}`);
  return `${out.join('\n')}\n`;
}

const text = build();
if (process.argv.includes('--check')) {
  const same = existsSync(OUT) && readFileSync(OUT, 'utf8').replace(/\r/g, '') === text;
  console.log(same ? 'THIRD-PARTY-NOTICES.txt is up to date' : 'THIRD-PARTY-NOTICES.txt is out of date: node tools/leve/notices.mjs');
  if (!same) process.exit(1);
} else {
  writeFileSync(OUT, text);
  console.log(`${OUT}: ${text.length} characters`);
}
