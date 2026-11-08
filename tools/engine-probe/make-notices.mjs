// Writes THIRD-PARTY-NOTICES.txt for the WebAssembly build: every library, font and sound linked into
// MuseScoreStudio.wasm and MuseAudio.js, with its version, license and copyright, then the full text of
// each license (item 3, "Antes de publicar"). The MIT, BSD, zlib, OFL and FDK licenses ask for their
// text to go with a binary copy; a web page that sends the .wasm is a binary copy.
//
// Runs inside the parity-wasm image, where the checked-out tree, the CMake downloads, the Qt SBOM and
// the Emscripten runtime are (rebuild.sh does it):
//   docker run --rm -v parity-ms:/work -v <repo>/tools/engine-probe:/probe:ro -v <repo>/.cache/qt-licenses:/qtlic:ro \
//     -v <out>:/out parity-wasm:1 /emsdk/node/20.18.0_64bit/bin/node /probe/make-notices.mjs /out/THIRD-PARTY-NOTICES.txt
// The Qt license texts come from the LICENSES folders of the Qt 6.10.2 sources (.cache/qt-licenses, see
// docs/EVIDENCE.md, "Licenses"); the Qt binaries don't carry them, only the SPDX ids in their SBOM.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// What the app links besides Qt, from the link lines of MuseScoreStudio.js and MuseAudio.js in build.ninja
// (the .a files) and the fonts and sound the app carries. Paths are in the MuseScore tree (TREE).
// "where": app = MuseScoreStudio.wasm, audio = MuseAudio.js (the audio engine), served = a file the page downloads.
export const COMPONENTS = [
  { name: 'MuseScore Studio', version: '4.7.6 (tag v4.7.6) with this project\'s patch (overlay/)', license: 'GPL-3.0-only', where: 'app, audio', files: ['LICENSE.txt'],
    note: 'Copyright (C) 1999-2026 MuseScore Limited and others. The patch is GPL-3.0-only too.' },
  { name: 'FreeType (MuseScore\'s copy)', version: '2.14.1', license: 'FTL (chosen of FTL OR GPL-2.0-only)', where: 'app', files: ['src/framework/draw/thirdparty/freetype/freetype-2.14.1/LICENSE.TXT', 'src/framework/draw/thirdparty/freetype/freetype-2.14.1/docs/FTL.TXT'] },
  { name: 'HarfBuzz (MuseScore\'s copy)', version: '12.3.0', license: 'MIT-Modern-Variant', where: 'app', files: ['build.release/_deps/harfbuzz/harfbuzz/harfbuzz/COPYING'] },
  { name: 'liblouis', version: '3.24.0', license: 'LGPL-2.1-or-later', where: 'app (Braille export)', files: ['src/braille/thirdparty/liblouis/License.md'],
    note: 'The braille tables in tables/ are under their own LGPL notices, in their headers.' },
  { name: 'pugixml', version: 'from the MuseScore tree', license: 'MIT', where: 'app, audio', files: [], header: 'src/framework/global/thirdparty/pugixml/pugixml.hpp' },
  { name: 'PicoJSON', version: 'from the MuseScore tree', license: 'BSD-2-Clause', where: 'app, audio', files: [], header: 'src/framework/global/thirdparty/picojson/picojson.h' },
  { name: 'UTF8-CPP', version: 'from the MuseScore tree', license: 'BSL-1.0', where: 'app, audio', files: ['src/framework/global/thirdparty/utfcpp/LICENSE'] },
  { name: 'kors_async, kors_logger, kors_modularity, kors_msgpack, kors_profiler, kors_rpcqueue', version: 'from the MuseScore tree', license: 'MIT', where: 'app, audio',
    files: ['src/framework/global/thirdparty/kors_async/LICENSE', 'src/framework/global/thirdparty/kors_logger/LICENSE', 'src/framework/global/thirdparty/kors_modularity/LICENSE',
      'src/framework/global/thirdparty/kors_msgpack/LICENSE', 'src/framework/global/thirdparty/kors_profiler/LICENSE', 'src/framework/global/thirdparty/kors_rpcqueue/LICENSE'] },
  { name: 'Diff Template Library (dtl)', version: 'from the MuseScore tree', license: 'BSD-3-Clause', where: 'app', files: ['thirdparty/dtl/COPYING'] },
  { name: 'intervaltree', version: 'from the MuseScore tree', license: 'MIT', where: 'app', files: ['thirdparty/intervaltree/LICENSE'] },
  { name: 'rtf2html (modified for the Capella import)', version: '0.2.0', license: 'LGPL-2.1-or-later', where: 'app', files: ['thirdparty/rtf2html/COPYING.LESSER'] },
  { name: 'BeatRoot (MIDI import)', version: 'from the MuseScore tree', license: 'GPL-2.0-or-later', where: 'app', files: ['src/importexport/midi/thirdparty/beatroot/README.txt'],
    note: 'Simon Dixon and Chris Cannam, Centre for Digital Music, Queen Mary, University of London. Used under GPL-3.0, as version 2 "or any later version" allows.' },
  { name: 'libmei (MEI import and export)', version: 'from the MuseScore tree', license: 'LGPL-3.0-or-later (Verovio\'s libmei; the tree carries no license file)', where: 'app', files: [],
    note: 'Generated code from the Verovio project (Laurent Pugin and others). The headers say "Copyright (c) Authors and others".' },
  { name: 'mnxdom (MNX import and export)', version: 'CMake download', license: 'MIT', where: 'app', files: ['build.release/_deps/mnxdom-src/LICENSE'] },
  { name: 'JSON for Modern C++', version: 'CMake download', license: 'MIT', where: 'app', files: ['build.release/_deps/nlohmann_json-src/LICENSE.MIT'] },
  { name: 'Modern C++ JSON schema validator', version: 'CMake download', license: 'MIT', where: 'app', files: ['build.release/_deps/json_schema_validator-src/LICENSE'] },
  { name: 'FluidSynth', version: '2.3.3', license: 'LGPL-2.1-or-later', where: 'audio', files: ['src/framework/audio/thirdparty/fluidsynth/fluidsynth-2.3.3/AUTHORS', 'src/framework/audio/thirdparty/fluidsynth/fluidsynth-2.3.3/LICENSE'] },
  { name: 'LAME (MP3 export)', version: '3.100.0', license: 'LGPL-2.0-or-later', where: 'audio', files: ['src/framework/audio/thirdparty/lame/LICENSE', 'src/framework/audio/thirdparty/lame/COPYING'],
    note: 'LAME is used here; see https://lame.sourceforge.io' },
  { name: 'FLAC (FLAC export)', version: '1.4.3', license: 'BSD-3-Clause', where: 'audio', files: ['src/framework/audio/thirdparty/flac/flac-1.4.3/COPYING.Xiph'] },
  { name: 'Opus (OGG export)', version: '1.5.2', license: 'BSD-3-Clause', where: 'audio', files: ['src/framework/audio/thirdparty/opus/opus-1.5.2/COPYING'] },
  { name: 'libopusenc (OGG export)', version: '0.2.1', license: 'BSD-3-Clause', where: 'audio', files: ['src/framework/audio/thirdparty/opusenc/libopusenc-0.2.1/COPYING'] },
  { name: 'stb_vorbis', version: 'from the MuseScore tree', license: 'MIT OR Unlicense', where: 'audio', files: [], header: 'src/framework/audio/thirdparty/stb/stb_vorbis.c', tail: true },
  { name: 'Third-Party Modified Version of the Fraunhofer FDK AAC Codec Library for Android (AAC export)', version: '2.0.3', license: 'FDK-AAC', where: 'audio',
    files: ['src/framework/audio/thirdparty/fdk-aac/fdk-aac-2.0.3/NOTICE'],
    note: 'No patent license comes with this library (section 3 of its license). Changes by MuseScore, if any, are in its source in the MuseScore tree.' },
  // MP4 video export (item 2c3): the desktop app loads the user's FFmpeg; the web app links its own copy
  // (build-ffmpeg.sh, sources in /work/ffmpeg-wasm/src, next to the tree)
  { name: 'FFmpeg (libavformat, libavcodec, libavutil, libswscale, libswresample; MP4 video export)', version: '8.1.3 (tag n8.1.3), configured with --enable-gpl',
    license: 'GPL-2.0-or-later', where: 'app', files: ['../ffmpeg-wasm/src/ffmpeg/LICENSE.md', '../ffmpeg-wasm/src/ffmpeg/CREDITS', '../ffmpeg-wasm/src/ffmpeg/COPYING.GPLv2'],
    note: 'Built with only what the video export uses (see build-ffmpeg.sh in source/web-build.tar.gz). Used under GPL-3.0, as version 2 "or any later version" allows.' },
  { name: 'x264 (the H.264 encoder of the MP4 video export)', version: 'core 165 r3222 (commit b35605a, the "stable" branch)', license: 'GPL-2.0-or-later', where: 'app',
    files: ['../ffmpeg-wasm/src/x264/AUTHORS', '../ffmpeg-wasm/src/x264/COPYING'],
    note: 'Used under GPL-3.0, as version 2 "or any later version" allows. No patent license for H.264 comes with it.' },
  { name: 'Muse Sans Medium (the title of the MP4 video export)', version: '1.014 (from the MuseScore tree, src/importexport/videoexport/internal/resources)', license: 'not stated in the font',
    where: 'app', files: [],
    note: 'The font says "(c) 2018 LLC Contrast Foundry (LLC CoFo). All rights reserved." MuseScore Studio 4.7.6 carries it inside the desktop app in the same way.' },
  // Item 3d: the clip at the end of an exported video, in place of the desktop's "Made with musescore studio"
  { name: 'The Notavia icon and the "Made with Notavia" clip of the MP4 video export', version: 'made by this project (make-brand-assets.mjs, from site/icon.svg)',
    license: 'GPL-3.0-only', where: 'app', files: [],
    note: 'Part of this project\'s patch, under the same license as the program. The text of the clip is set in FreeSans (GNU FreeFont, in the MuseScore tree).' },
  // Fonts, all inside the .wasm (src/engraving/data/fonts/*.qrc, src/app and src/framework/ui)
  { name: 'Bravura and Bravura Text', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/bravura/LICENSE.txt'] },
  { name: 'Campania', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/campania/LICENSE'] },
  { name: 'Edwin', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/edwin/LICENSE.txt'] },
  { name: 'Finale Broadway', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/finalebroadway/OFL.txt'] },
  { name: 'Finale Maestro', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/finalemaestro/OFL.txt'] },
  { name: 'Gootville', version: '1.2', license: 'OFL-1.1', where: 'app', files: ['fonts/gootville/readme.txt'] },
  { name: 'Leland and Leland Text', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/leland/LICENSE.txt'] },
  { name: 'MuseJazz and MuseJazz Text', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/musejazz/OFL.txt'] },
  { name: 'Petaluma, Petaluma Script and Petaluma Text', version: 'from the MuseScore tree', license: 'OFL-1.1', where: 'app', files: ['fonts/petaluma/OFL.txt'] },
  { name: 'GNU FreeFont (FreeSans, FreeSerif)', version: 'from the MuseScore tree', license: 'GPL-3.0-or-later WITH Font-exception-2.0', where: 'app', files: [],
    note: 'Copyright (C) 2002-2012 GNU Freefont contributors. As a special exception, if you create a document which uses this font, the font does not by itself cause the document to be covered by the GPL.' },
  { name: 'MScore, MScore Text, mscore-BC, mscoreTab and the MuseScore icon font', version: 'from the MuseScore tree', license: 'GPL-3.0-only (part of MuseScore Studio)', where: 'app', files: [],
    note: 'MScore was formerly the Emmentaler font of LilyPond.' },
  // Sound
  { name: 'MS Basic SoundFont (sound/MS Basic.sf3)', version: 'from the MuseScore tree', license: 'MIT', where: 'served', files: ['share/sound/MS Basic_License.md'] },
];

// The Qt libraries in the link line, by their SBOM package names. Their "_Attribution_" packages (code
// Qt took from elsewhere) are listed too.
export const QT_PACKAGES = [
  'Core', 'Gui', 'Network', 'OpenGL', 'Widgets', 'Xml', 'QWasmIntegrationPlugin', 'QGifPlugin', 'QICOPlugin', 'QJpegPlugin', 'QTlsBackendCertOnlyPlugin',
  'BundledFreetype', 'BundledHarfbuzz', 'BundledLibjpeg', 'BundledLibpng', 'BundledPcre2', 'BundledZLIB',
  'Core5Compat', 'qtgraphicaleffectsplugin', 'qtgraphicaleffectsprivate',
  'Qml', 'QmlMeta', 'QmlModels', 'qmlplugin', 'modelsplugin', 'Quick', 'qtquick2plugin', 'quickwindow', 'QuickLayouts', 'qquicklayoutsplugin', 'QuickEffects', 'effectsplugin',
  'QuickShapesPrivate', 'QuickWidgets', 'QuickTemplates2', 'qtquicktemplates2plugin', 'QuickControls2', 'qtquickcontrols2plugin', 'QuickControls2Impl',
  'QuickControls2Basic', 'QuickControls2BasicStyleImpl', 'QuickControls2Fusion', 'QuickControls2FusionStyleImpl', 'QuickControls2Imagine', 'QuickControls2ImagineStyleImpl',
  'QuickControls2Material', 'QuickControls2MaterialStyleImpl', 'QuickControls2Universal', 'QuickControls2UniversalStyleImpl', 'QuickControls2FluentWinUI3StyleImpl',
  'LabsPlatform', 'LabsQmlModels', 'labsmodelsplugin',
  'ShaderTools', 'BundledGlslang_Glslang', 'BundledGlslang_Osdependent', 'BundledGlslang_Spirv', 'BundledSpirv_Cross',
  'Svg', 'QSvgPlugin', 'QSvgIconPlugin',
];

// The C and C++ runtime that Emscripten compiles in, and its JavaScript glue (MuseScoreStudio.js, MuseAudio.js).
export const EMSCRIPTEN = [
  { name: 'Emscripten runtime and JavaScript glue', version: '4.0.7', license: 'MIT OR NCSA', file: 'LICENSE' },
  { name: 'musl libc', version: 'as in Emscripten 4.0.7', license: 'MIT', file: 'system/lib/libc/musl/COPYRIGHT' },
  { name: 'libc++', version: 'as in Emscripten 4.0.7', license: 'Apache-2.0 WITH LLVM-exception', file: 'system/lib/libcxx/LICENSE.TXT' },
  { name: 'libc++abi', version: 'as in Emscripten 4.0.7', license: 'Apache-2.0 WITH LLVM-exception', file: 'system/lib/libcxxabi/LICENSE.TXT' },
  { name: 'compiler-rt', version: 'as in Emscripten 4.0.7', license: 'Apache-2.0 WITH LLVM-exception', file: 'system/lib/compiler-rt/LICENSE.TXT' },
];

const QT_MODULE_LICENSE = 'LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only';

// SPDX ids in an expression, without the operators, the parentheses and the "WITH" exceptions' own word.
export function licenseIds(expression) {
  return [...new Set(String(expression).replace(/[()]/g, ' ').split(/\s+/)
    .filter((t) => t && !['AND', 'OR', 'WITH'].includes(t)))];
}

// The Qt packages to list, from the SBOM documents: the chosen modules and their attributions.
export function qtRows(sboms) {
  const wanted = new Set(QT_PACKAGES);
  const rows = [];
  for (const doc of sboms) {
    for (const p of doc.packages ?? []) {
      const owner = p.name.split('_Attribution_')[0];
      if (!wanted.has(p.name) && !(p.name.includes('_Attribution_') && wanted.has(owner))) continue;
      const license = p.licenseConcluded && p.licenseConcluded !== 'NOASSERTION' ? p.licenseConcluded : p.licenseDeclared;
      rows.push({ name: p.name, version: p.versionInfo, license, copyright: p.copyrightText && p.copyrightText !== 'NOASSERTION' ? p.copyrightText : '', module: doc.name });
    }
  }
  return rows;
}

// The license texts the Qt rows need. Qt's own modules are used under GPL-3.0-only: the WebAssembly
// platform plugin is offered only under GPL-3.0 (or a commercial license), so the whole program is GPL-3.0.
export function qtLicenseIds(rows) {
  const ids = new Set();
  for (const row of rows) {
    if (row.license === QT_MODULE_LICENSE || row.license === 'LicenseRef-Qt-Commercial OR GPL-3.0-only') {
      ids.add('GPL-3.0-only');
      continue;
    }
    for (const id of licenseIds(row.license)) {
      // FreeType's "FTL OR GPL-2.0-only": FTL is the one compatible with GPL-3.0
      if (id === 'GPL-2.0-only' && /FTL/.test(row.license)) continue;
      ids.add(id);
    }
  }
  return [...ids].sort();
}

const rule = (char = '=') => char.repeat(78);

// Builds the text. readTree(path) and readEmscripten(path) give file contents; licenseText(id) gives an SPDX
// license text or null. Throws if a text is missing, so a new library can't go out without its license.
export function buildNotices({ components = COMPONENTS, emscripten = EMSCRIPTEN, sboms, readTree, readEmscripten, licenseText, headerNotice }) {
  const qt = qtRows(sboms);
  const missing = [];
  const out = [];
  out.push('THIRD-PARTY NOTICES', rule(),
    'This web app, Notavia, is built from MuseScore Studio 4.7.6, free and open source music notation',
    'software, for the browser (WebAssembly) with a patch by this project. It is not made, endorsed or',
    'supported by MuseScore Limited or Muse Group; MuseScore is a trademark of MuseScore Limited. The whole',
    'program is distributed under the GNU General Public License version 3 (GPL-3.0-only); its complete',
    'source code is offered on the page "source.html" next to this file.',
    '',
    'Below: every library, font and sound inside the program, with its version, license and copyright, then',
    'the full text of each license. "app" means MuseScoreStudio.wasm, "audio" the audio engine MuseAudio.js,',
    'and "served" a file the page downloads on its own.', '');

  out.push(rule(), '1. MuseScore Studio and the libraries in its source tree', rule(), '');
  for (const c of components) {
    out.push(`* ${c.name}`, `  Version: ${c.version}`, `  License: ${c.license}`, `  In: ${c.where}`);
    if (c.note) out.push(`  ${c.note}`);
    out.push('');
  }

  out.push(rule(), '2. Qt 6.10.2 (wasm_singlethread), from The Qt Company\'s SBOM', rule(), '',
    'Qt\'s own modules are offered under "LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR',
    'GPL-3.0-only", and its WebAssembly platform plugin only under "LicenseRef-Qt-Commercial OR',
    'GPL-3.0-only". This program uses Qt under GPL-3.0-only. Code Qt took from other projects is listed',
    'under the module that carries it, with its own license.', '');
  for (const row of qt) {
    out.push(`* ${row.name} ${row.version ?? ''} (${row.module})`.replace(/\s+\(/, ' ('), `  License: ${row.license}`);
    if (row.copyright) out.push(`  Copyright: ${row.copyright.replace(/\s*\n\s*/g, '; ')}`);
    out.push('');
  }

  out.push(rule(), '3. The Emscripten runtime compiled into the program', rule(), '');
  for (const e of emscripten) out.push(`* ${e.name}`, `  Version: ${e.version}`, `  License: ${e.license}`, '');

  out.push(rule(), '4. License texts and copyright notices', rule(), '');
  for (const c of components) {
    const texts = c.files.map((f) => ({ f, text: readTree(f) }));
    for (const { f, text } of texts) {
      if (text == null) missing.push(`${c.name}: ${f}`);
      else out.push(rule('-'), `${c.name}: ${f}`, rule('-'), text.trimEnd(), '');
    }
    if (c.header) {
      const text = headerNotice(c.header, c.tail);
      if (!text) missing.push(`${c.name}: notice in ${c.header}`);
      else out.push(rule('-'), `${c.name}: the notice in ${c.header}`, rule('-'), text.trimEnd(), '');
    }
  }
  for (const e of emscripten) {
    const text = readEmscripten(e.file);
    if (text == null) missing.push(`${e.name}: ${e.file}`);
    else out.push(rule('-'), `${e.name}: ${e.file}`, rule('-'), text.trimEnd(), '');
  }
  // Standard texts: the Qt ones, and those the components above name without carrying the text.
  const ids = new Set(qtLicenseIds(qt));
  for (const id of ['GPL-3.0-only', 'LGPL-3.0-only', 'OFL-1.1', 'MIT', 'BSD-3-Clause']) ids.add(id);
  for (const id of [...ids].sort()) {
    const text = licenseText(id);
    if (text == null) missing.push(`license text ${id}`);
    else out.push(rule('-'), `License text: ${id}`, rule('-'), text.trimEnd(), '');
  }
  if (missing.length) throw new Error(`Missing license texts:\n  ${missing.join('\n  ')}`);
  return `${out.join('\n')}\n`;
}

// The copyright and license comment of a source file: the first block that says "Copyright" or, with
// tail, the license block at the end (stb_vorbis keeps it there).
export function noticeFromSource(text, tail = false) {
  if (tail) {
    const start = text.lastIndexOf('This software is available under');
    return start < 0 ? null : text.slice(start).replace(/\*\/\s*$/, '').trim();
  }
  const blocks = text.match(/\/\*[\s\S]*?\*\//g) ?? [];
  const block = blocks.find((b) => /copyright/i.test(b) && /permission|redistribution/i.test(b));
  return block ? block.replace(/^\/\*+|\*+\/$/g, '').split('\n').map((l) => l.replace(/^\s*\*\s?/, '')).join('\n').trim() : null;
}

function main() {
  const outFile = process.argv[2] ?? '/out/THIRD-PARTY-NOTICES.txt';
  const tree = process.env.TREE ?? '/work/ms';
  const qtlic = process.env.QT_LICENSES ?? '/qtlic';
  const sbomDir = process.env.QT_SBOM ?? '/opt/qt/6.10.2/wasm_singlethread/sbom';
  const emsdk = process.env.EMSCRIPTEN_DIR ?? '/emsdk/upstream/emscripten';
  const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);
  const sboms = ['qtbase', 'qtdeclarative', 'qtsvg', 'qtshadertools', 'qt5compat']
    .map((m) => JSON.parse(readFileSync(join(sbomDir, `${m}-6.10.2.spdx.json`), 'utf8')));
  const licenseText = (id) => {
    for (const repo of ['qtbase', 'qtdeclarative', 'qtsvg', 'qtshadertools', 'qt5compat']) {
      const text = read(join(qtlic, repo, 'LICENSES', `${id}.txt`));
      if (text != null) return text;
    }
    // OFL-1.1 is also in every OFL font's own license file
    if (id === 'OFL-1.1') return read(join(tree, 'fonts/petaluma/OFL.txt'));
    return null;
  };
  const text = buildNotices({
    sboms,
    readTree: (p) => read(join(tree, p)),
    readEmscripten: (p) => read(join(emsdk, p)),
    licenseText,
    headerNotice: (p, tail) => {
      const source = read(join(tree, p));
      return source == null ? null : noticeFromSource(source, tail);
    },
  });
  writeFileSync(outFile, text);
  console.log(`${outFile}: ${text.length} characters`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
