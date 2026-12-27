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
  // (Item L23h2: Basic Pitch, which converted audio that is not piano on the device from L23e, is no longer downloaded:
  // that audio goes to the service's MT3, below.)
  { name: 'ONNX Runtime Web 1.31.1 (onnxruntime-web), with the libraries built into its WebAssembly', license: 'MIT', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['leve/src/models/onnxruntime-LICENSE.txt', 'leve/src/models/onnxruntime-ThirdPartyNotices.txt'] },
  // Item L23a4: File > Convert file…, a PDF or images converted on a computer, by homr in the browser; downloaded only
  // then (tools/leve/homr-files.mjs). The texts come from the wheels and packages it downloads (tools/leve/homr-licenses/),
  // the weights' licence and CPython's from their repositories at the versions used, the MPL from mozilla.org.
  { name: 'homr 1.0.0 (its Python code, with this project\'s changes, tools/leve/conversao/servico/homr_patch.py)', license: 'AGPL-3.0-only, with the homr app permission (its text is below)',
    note: 'Uses homr (https://github.com/liebharc/homr), licensed under AGPL-3.0. Its source, with the changes, is in this project\'s repository (tools/leve/homr-files.mjs puts it together).',
    files: ['tools/leve/homr-licenses/homr-LICENSE', 'tools/leve/homr-licenses/homr-LICENSE_EXCEPTION.md'] },
  { name: 'homr\'s model weights (made smaller: 8-bit weights, tools/leve/conversao/homr_int8.py)', license: 'CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/legalcode); the smaller weights are shared under the same licence',
    note: 'homr model weights by the homr contributors, https://github.com/liebharc/homr, licensed under CC BY-SA 4.0.', files: ['tools/leve/homr-licenses/homr-LICENSE_WEIGHTS.md'] },
  { name: 'Pyodide 314.0.8 (Python in WebAssembly), with CPython 3.14.2', license: 'MPL-2.0 (Pyodide); PSF-2.0 and the other licences of CPython (its text is below)', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/MPL-2.0.txt', 'tools/leve/homr-licenses/cpython-LICENSE.txt'] },
  { name: 'NumPy 2.4.6 (Pyodide\'s build)', license: 'BSD-3-Clause, and the licences of the code inside it (below)', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/numpy-LICENSES.txt'] },
  { name: 'OpenCV 4.11.0 (opencv-python 4.11.0.86, Pyodide\'s build), with the libraries built into it', license: 'Apache-2.0 (OpenCV); MIT (the opencv-python package); the others below', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/opencv-python-LICENSE.txt', 'tools/leve/homr-licenses/opencv-python-LICENSE-3RD-PARTY.txt'] },
  { name: 'Pillow 12.2.0 (Pyodide\'s build)', license: 'MIT-CMU', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/pillow-LICENSE'] },
  { name: 'typing_extensions 4.15.0', license: 'PSF-2.0', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/typing_extensions-LICENSE'] },
  // Item L23m2: the title and the composer of the page, read by homr with RapidOCR.
  { name: 'RapidOCR 3.10.1 (its Python code)', license: 'Apache-2.0', note: 'Copyright (c) 2021 RapidOCR Authors, https://github.com/RapidAI/RapidOCR. Parts of it: Copyright (c) 2020 PaddlePaddle Authors. Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/rapidocr-LICENSE.txt'] },
  { name: 'PP-OCRv6 small (detection and recognition) and ch_ppocr_mobile_v2.0_cls, the text models of PaddleOCR as RapidOCR converted them to ONNX', license: 'Apache-2.0', note: 'Copyright Baidu and the PaddleOCR rights holders, https://github.com/PaddlePaddle/PaddleOCR. The two PP-OCRv6 models were changed by this project: their weights in 8 bits (tools/leve/conversao/homr_int8.py).', files: ['tools/leve/homr-licenses/rapidocr-MODEL_LICENSES.md'] },
  { name: 'pyclipper 1.4.0 (Pyodide\'s build), with Clipper 6.4.2', license: 'MIT (pyclipper); BSL-1.0 (Clipper)', note: 'Downloaded only to convert a PDF or images on a computer.', files: ['tools/leve/homr-licenses/pyclipper-LICENSE.txt'] },
  { name: 'PDFium (@embedpdf/pdfium 2.15.1, its WebAssembly build)', license: 'BSD-3-Clause and Apache-2.0 (PDFium); MIT (@embedpdf/pdfium)', note: 'Downloaded only to convert a PDF on a computer.', files: ['node_modules/@embedpdf/pdfium/LICENSE.pdfium', 'node_modules/@embedpdf/pdfium/LICENSE'] },
  // Item L48: the search "What do you want to do?" (leve/src/ask/), downloaded when it is first opened.
  { name: 'multilingual-e5-small (its weights, taught for the search "What do you want to do?" and made smaller, tools/leve/busca/)', license: 'MIT', note: 'Copyright (c) Microsoft Corporation, https://huggingface.co/intfloat/multilingual-e5-small. It runs on the device.', files: [] },
];
/** Item L23h2: what converts the files sent to Melodraft's conversion service (tools/leve/conversao/servico/), which
 *  runs there and is not downloaded; its source is in this project's repository. */
const SERVICE = [
  { name: 'homr 1.0.0', license: 'AGPL-3.0-only, with the homr app permission', note: 'PDFs and images. Its text is above (homr in section 2).', files: [] },
  { name: 'Audiveris 5.11.0', license: 'AGPL-3.0-only', note: 'PDFs with more pages than homr takes. https://github.com/Audiveris/audiveris', files: [] },
  { name: 'Transkun 2.0.1', license: 'MIT', note: 'Piano audio. https://github.com/Yujia-Yan/Transkun', files: [] },
  { name: 'MT3, its checkpoint "mt3" (converted to PyTorch)', license: 'Apache-2.0', note: 'Audio of other instruments, a choir or a band. Copyright Google LLC (Magenta), https://github.com/magenta/mt3.', files: [] },
  { name: 'MR-MT3 (commit 826ea84)', license: 'MIT (its code taken from MT3: Apache-2.0)', note: 'The code that runs MT3, https://github.com/gudgud96/MR-MT3.', files: ['tools/leve/mt3-licenses/MR-MT3-LICENSE'] },
  // Item L41: beside MT3, on the same audio. Its weights too are in no repository, image or download of this project (servico/ymt3.mjs).
  { name: 'YourMT3+ (commit 5e66c1e), its model "YPTF.MoE+Multi (PS)"', license: 'Apache-2.0', note: 'Audio of other instruments, a choir or a band, together with MT3. By Sungkyun Chang, Emmanouil Benetos, Holger Kirchhoff and Simon Dixon, https://huggingface.co/spaces/mimbres/YourMT3. The model is used as its authors published it; the code that runs it was changed by this project to be faster (tools/leve/conversao/servico/ymt3_run.py).', files: [] },
  // Item L40b: a solo voice goes to GAME on the service, and to Basic Pitch (item L23k2) when GAME cannot. The weights are
  // for non-commercial use: they are in no repository, image or download of this project (servico/game.mjs).
  { name: 'GAME 1.0.3, Generative Adaptive MIDI Extractor, its small model', license: 'CC BY-NC-SA 4.0 (the model, https://creativecommons.org/licenses/by-nc-sa/4.0/); MIT (its code)',
    note: 'Audio of a solo voice. By Team OpenVPI, https://github.com/openvpi/GAME. The model is used as its authors published it, run by ONNX Runtime 1.23.2 (MIT).', files: ['tools/leve/game-licenses/GAME-LICENSE'] },
  { name: 'Basic Pitch 0.4.0, with its ONNX model, run by ONNX Runtime 1.23.2 (MIT)', license: 'Apache-2.0', note: 'Audio of a solo voice, when GAME cannot. Copyright 2022 Spotify AB, https://github.com/spotify/basic-pitch.', files: ['leve/src/models/basic-pitch-NOTICE.txt'] },
  // Item L34: the beats of any audio, for its rhythm. Its weights are in no repository, image or download of this project (servico/beats.mjs).
  { name: 'Beat This! (commit b95c8ab), its model "final0"', license: 'MIT (its code and its model)', note: 'The beats of any audio. By Francesco Foscarin, Jan Schlüter and Gerhard Widmer, https://github.com/CPJKU/beat_this. The model is used as its authors published it; it runs with rotary-embedding-torch 0.9.2 (MIT, Phil Wang).', files: ['tools/leve/beats-licenses/beat_this-LICENSE'] },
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

  out.push(rule(), '4. On Melodraft\'s conversion service, for File > Convert file… (it runs there: nothing of it is downloaded)', rule(), '');
  for (const c of SERVICE) out.push(`* ${c.name}`, `  Licence: ${c.license}`, `  ${c.note}`, '');
  out.push(rule(), '5. Licence texts and copyright notices', rule(), '');
  const section = (title, text) => {
    if (!text?.trim()) missing.push(title);
    else out.push(rule('-'), title, rule('-'), text.trimEnd(), '');
  };
  for (const c of components) {
    for (const file of c.files) section(`${c.name}: ${file}`, texts.get(`${c.name}: ${file}`));
    if (c.header) section(`${c.name}: the notice in ${c.header}`, texts.get(`${c.name}: the notice in ${c.header}`));
  }
  for (const c of [...LIGHT, ...SERVICE]) for (const file of c.files) section(`${c.name}: ${file.split('/').pop()}`, existsSync(join(root, file)) ? read(file) : '');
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
