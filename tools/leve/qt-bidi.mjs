// The Unicode properties Qt 6.10.2's QTextEngine::itemize reads to divide a text into items besides the script (item
// L2u3 of docs/LEVE.md): each code point's bidi class (QChar::Direction, for QBidiAlgorithm) and emoji flags (for the
// emoji segmenter), and the brackets the bidi algorithm pairs (rule N0), from Qt's own tables
// (src/corelib/text/qunicodetables.cpp, Unicode 16.0). Writes tools/leve/engine/levebididata.h, which
// tools/leve/engine/levebidi.cpp reads. Qt's files are LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR
// GPL-3.0-only, the tables Unicode-3.0; here under GPL-3.0. The source: .cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz
// (tools/engine-probe/fetch-qt-source.sh), or https://raw.githubusercontent.com/qt/qtbase/v6.10.2/src/corelib/text/qunicodetables.cpp.
//   node tools/leve/qt-bidi.mjs [qunicodetables.cpp] [--check]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const out = 'tools/leve/engine/levebididata.h';
let file = args.find((a) => !a.startsWith('--'));
if (!file) {
  const member = 'qtbase-everywhere-src-6.10.2/src/corelib/text/qunicodetables.cpp';
  const tarball = '.cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz';
  if (!existsSync(tarball)) throw new Error(`no ${tarball}: run tools/engine-probe/fetch-qt-source.sh, or pass qunicodetables.cpp`);
  const dir = mkdtempSync(join(tmpdir(), 'qt-bidi-'));
  execFileSync('tar', ['-xJf', tarball, '-C', dir, member]);
  file = join(dir, member);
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

const DIR_ON = 10;
const PUNCTUATION_OPEN = 21;
const PUNCTUATION_CLOSE = 22;
// Each property as runs: for each run, how far it starts after the one before (LEB128: 7 bits a byte, the low ones
// first, the high bit set on all but the last), then its value; the first run starts at U+0000.
const runsOf = (valueOf) => {
  const bytes = [];
  let last = -1;
  let start = 0;
  let count = 0;
  for (let c = 0; c <= 0x10ffff; c += 1) {
    const v = valueOf(c);
    if (v === last) continue;
    let d = c - start;
    while (d >= 128) {
      bytes.push((d & 127) | 128);
      d >>>= 7;
    }
    bytes.push(d, v);
    start = c;
    last = v;
    count += 1;
  }
  return { bytes, count };
};
// The direction, and the emoji flags Emoji, Emoji_Presentation, Emoji_Modifier and Emoji_Modifier_Base (Emoji_Component,
// Qt's fifth, is not read by itemize).
const directions = runsOf((c) => prop(c)[1]);
const emoji = runsOf((c) => prop(c)[2] & 15);
// QBidiAlgorithm::resolveN0: a character of bidi class ON with a mirror (BMP only, "util/unicode guarantees this") is
// an opening bracket when Ps, and pairs with itself plus mirrorDiff; a closing one when Pe.
const brackets = [];
for (let c = 0; c <= 0xffff; c += 1) {
  const [category, direction, , , , , mirrorDiff] = prop(c);
  if (direction !== DIR_ON || !mirrorDiff) continue;
  if (category === PUNCTUATION_OPEN) brackets.push([c, c + mirrorDiff, 1]);
  else if (category === PUNCTUATION_CLOSE) brackets.push([c, 0, 0]);
}
const hex = (n) => `0x${n.toString(16)}`;
const lines = (items, per) => {
  const rows = [];
  for (let i = 0; i < items.length; i += per) rows.push(`    ${items.slice(i, i + per).join(', ')},`);
  return rows.join('\n');
};
const h = `// Written by tools/leve/qt-bidi.mjs from Qt 6.10.2's src/corelib/text/qunicodetables.cpp (Unicode 16.0): the
// properties QTextEngine::itemize reads to divide a text besides the script (item L2u3 of docs/LEVE.md). Do not edit.
// SPDX-License-Identifier: GPL-3.0-only (Qt: LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only; the data Unicode-3.0)
#pragma once

#include <cstdint>

namespace leve::bididata {
//! The code points in runs of one value, from U+0000: for each run, how far it starts after the one before (LEB128: 7
//! bits a byte, the low ones first, the high bit set on all but the last), then the value.
//! Each code point's bidi class (QChar::Direction), in ${directions.count} runs.
static const uint8_t DIRECTIONS[] = {
${lines(directions.bytes, 24)}
};
//! Each code point's emoji flags: Emoji (1), Emoji_Presentation (2), Emoji_Modifier (4), Emoji_Modifier_Base (8), in
//! ${emoji.count} runs.
static const uint8_t EMOJI[] = {
${lines(emoji.bytes, 24)}
};
//! The brackets QBidiAlgorithm::resolveN0 pairs (bidi class ON, mirrored, Ps or Pe; all in the BMP), by character: an
//! opening one with the character it closes with, a closing one with 0.
struct Bracket {
    uint16_t ch;
    uint16_t closing;
};
static const Bracket BRACKETS[] = {
${lines(brackets.map(([c, closing]) => `{ ${hex(c)}, ${hex(closing)} }`), 6)}
};
}
`;
if (check) {
  if (readFileSync(out, 'utf8').split(String.fromCharCode(13)).join('') !== h) {
    console.error(`${out} is not up to date`);
    process.exit(1);
  }
  console.log(`${out} is up to date`);
} else {
  writeFileSync(out, h);
  console.log(`${out}: ${directions.count} + ${emoji.count} runs (${directions.bytes.length + emoji.bytes.length} bytes), ${brackets.length} brackets, ${h.length} bytes`);
}
