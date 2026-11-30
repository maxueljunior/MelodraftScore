// The Unicode properties Qt 6.10.2's QUnicodeTools reads to break a text into lines (getLineBreaks, getGraphemeBreaks
// and getWhiteSpaces of src/corelib/text/qunicodetools.cpp), from its own tables (src/corelib/text/qunicodetables.cpp,
// Unicode 16.0), for the textArea of an SVG image (items L4y and L4z of docs/LEVE.md, leve/src/svgImage.ts). Writes
// leve/src/qtLineBreakData.ts: every code point's properties as runs, each a key into KEYS:
//   bits 0-5   the line break class (QUnicodeTables::LineBreakClass, in its order)
//   bits 6-9   the grapheme break class (QUnicodeTables::GraphemeBreakClass)
//   bit 10     East Asian width F, W or H
//   bits 11-13 the general category, as far as getLineBreaks asks: 1 Pi, 2 Pf, 3 Mn or Mc, 4 Cn, 5 Zs, Zl or Zp
//   bit 14     a script whose characters QUnicodeTools tailors (Tailored::charAttributeFunction: Indic, Tibetan,
//              Myanmar, Khmer; Thai only with libthai); not read since item L4z4, which tailors by the item's script
// and leve/src/qtIndicData.ts: Tailored::indicForms of qunicodetools.cpp, the form of each code point from U+0900 to
// U+0DFF that indicAttributes reads to find a syllable (item L4z4), one character each ('0' + the Form).
// Qt's files are LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only, the tables Unicode-3.0;
// here under GPL-3.0. The source: .cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz (tools/engine-probe/
// fetch-qt-source.sh), or https://raw.githubusercontent.com/qt/qtbase/v6.10.2/src/corelib/text/qunicodetables.cpp.
//   node tools/leve/qt-linebreak.mjs [qunicodetables.cpp qunicodetools.cpp] [--check]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const out = 'leve/src/qtLineBreakData.ts';
const indicOut = 'leve/src/qtIndicData.ts';
let [file, toolsFile] = args.filter((a) => !a.startsWith('--'));
if (!file || !toolsFile) {
  const members = ['qunicodetables.cpp', 'qunicodetools.cpp'].map((n) => `qtbase-everywhere-src-6.10.2/src/corelib/text/${n}`);
  const tarball = '.cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz';
  if (!existsSync(tarball)) throw new Error(`no ${tarball}: run tools/engine-probe/fetch-qt-source.sh, or pass qunicodetables.cpp and qunicodetools.cpp`);
  const dir = mkdtempSync(join(tmpdir(), 'qt-lb-'));
  execFileSync('tar', ['-xJf', tarball, '-C', dir, ...members]);
  [file, toolsFile] = members.map((m) => join(dir, m));
}
const source = readFileSync(file, 'utf8');

function body(name) {
  const at = source.search(new RegExp(`\\b${name}\\s*\\[\\]\\s*=\\s*\\{`));
  if (at < 0) throw new Error(`no array ${name}`);
  const open = source.indexOf('{', at);
  const close = source.indexOf('};', open);
  return source.slice(open + 1, close).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}
const trie = body('uc_property_trie').match(/\d+/g).map(Number);
// struct Properties: category, direction, emojiFlags, combiningClass, joining, digitValue, mirrorDiff, unicodeVersion,
// eastAsianWidth, nfQuickCheck, caseIndex, graphemeBreakClass, wordBreakClass, lineBreakClass, sentenceBreakClass,
// idnaStatus, script, reserved.
const props = [...body('uc_properties').matchAll(/\{([^}]*)\}/g)].map((m) => m[1].split(',').map((s) => Number(s.trim())));
if (props.some((p) => p.length !== 18)) throw new Error('a Properties row without 18 fields');
const prop = (c) => props[c < 0x11000 ? trie[trie[c >> 5] + (c & 0x1f)] : trie[trie[((c - 0x11000) >> 8) + 0x880] + (c & 0xff)]];

const EAW_F = 1, EAW_H = 2, EAW_W = 5;
// QChar::Script: Devanagari (11) to Sinhala (20) indicAttributes, Tibetan (23), Myanmar (24), Khmer (32). Not Thai
// (21): thaiAttributes needs libthai, which the desktop app has not (item L4z2), so Qt breaks it untailored.
const TAILORED = new Set([11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 32]);
const keyOf = (c) => {
  const p = prop(c);
  const [category, , , , , , , , eaw, , , gb, , lb, , , script] = p;
  const cat = category === 23 ? 1 : category === 24 ? 2 : category <= 1 ? 3 : category === 13 ? 4 : category >= 6 && category <= 8 ? 5 : 0;
  const wide = eaw === EAW_F || eaw === EAW_H || eaw === EAW_W ? 1 : 0;
  return lb | (gb << 6) | (wide << 10) | (cat << 11) | ((TAILORED.has(script) ? 1 : 0) << 14);
};

// Runs: each code point range with one key.
const keys = [];
const keyIndex = new Map();
const runs = [];
let last = -1;
for (let c = 0; c <= 0x10ffff; c += 1) {
  const k = keyOf(c);
  if (k === last) {
    runs[runs.length - 1][0] += 1;
    continue;
  }
  if (!keyIndex.has(k)) {
    keyIndex.set(k, keys.length);
    keys.push(k);
  }
  runs.push([1, keyIndex.get(k)]);
  last = k;
}
const DIGITS = '0123456789abcdefghijklmnopqrstuv';
// A number: big-endian groups of 5 bits; every group but the last is one of HIGH, the last a base 32 digit.
const HIGH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&*';
const encode = (n) => {
  const groups = [];
  do {
    groups.unshift(n & 31);
    n >>>= 5;
  } while (n);
  return groups.map((g, i) => (i === groups.length - 1 ? DIGITS[g] : HIGH[g])).join('');
};
const text = runs.map(([length, key]) => encode(length - 1) + encode(key)).join('');

const ts = `// Written by tools/leve/qt-linebreak.mjs from Qt 6.10.2's src/corelib/text/qunicodetables.cpp (Unicode 16.0): the
// properties QUnicodeTools reads to break a line, for every code point (item L4z of docs/LEVE.md). Do not edit.
// SPDX-License-Identifier: GPL-3.0-only (Qt: LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only; the data Unicode-3.0)

/** Each run's key: line break class (bits 0-5), grapheme break class (6-9), East Asian F/W/H (10), category (11-13:
 *  1 Pi, 2 Pf, 3 Mn or Mc, 4 Cn, 5 Zs, Zl or Zp), a script Qt tailors (14). */
export const KEYS = [${keys.join(',')}];
/** The runs from U+0000: length less one, then the index of its key; a number in groups of 5 bits, high groups as
 *  one of ${JSON.stringify(HIGH)}, the last as a base 32 digit. */
export const RUNS = ${JSON.stringify(text)};
`;
// Tailored::indicForms, by the names of its enum Form.
const FORMS = ['Invalid', 'Consonant', 'Nukta', 'Halant', 'Matra', 'VowelMark', 'StressMark', 'IndependentVowel', 'LengthMark', 'Control', 'Other'];
const tools = readFileSync(toolsFile, 'utf8');
const formsAt = tools.indexOf('indicForms[0xe00-0x900] = {');
if (formsAt < 0) throw new Error('no indicForms');
const formsBody = tools.slice(tools.indexOf('{', formsAt) + 1, tools.indexOf('};', formsAt)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const forms = formsBody.match(/\w+/g).map((name) => {
  // UnknownForm = Invalid.
  const v = name === 'UnknownForm' ? 0 : FORMS.indexOf(name);
  if (v < 0) throw new Error(`indicForms: ${name}`);
  return v;
});
if (forms.length !== 0xe00 - 0x900) throw new Error(`indicForms: ${forms.length} forms`);
const indicTs = `// Written by tools/leve/qt-linebreak.mjs from Qt 6.10.2's src/corelib/text/qunicodetools.cpp: Tailored::indicForms,
// the form of each code point from U+0900 to U+0DFF, for the syllables of indicAttributes (item L4z4 of docs/LEVE.md).
// Downloaded only with Indic text in a textArea. Do not edit.
// SPDX-License-Identifier: GPL-3.0-only (Qt: LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only)

/** One character a code point: '0' + its Form (${FORMS.map((f, i) => `${i} ${f}`).join(', ')}). */
export const INDIC_FORMS = ${JSON.stringify(forms.map((v) => String.fromCharCode(48 + v)).join(''))};
`;

for (const [path, text, what] of [[out, ts, `${runs.length} runs, ${keys.length} keys`], [indicOut, indicTs, `${forms.length} forms`]]) {
  if (check) {
    // A checkout with CRLF line ends is the same file.
    if (!existsSync(path) || readFileSync(path, 'utf8').split(String.fromCharCode(13)).join('') !== text) {
      console.error(`${path} is not up to date`);
      process.exit(1);
    }
    console.log(`${path} is up to date`);
  } else {
    writeFileSync(path, text);
    console.log(`${path}: ${what}, ${text.length} bytes`);
  }
}
