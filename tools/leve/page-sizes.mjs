// Item L10k: writes leve/src/pageSizeData.ts, the page sizes of Format > Page settings, from Qt's own QPageSize (the
// list the desktop's PageSettings fills its "Page size" box with: QPageSize::name of each PageSizeId up to LastPageSize,
// and QPageSize::size in inches; QPageSize::id matches a size by its points). Qt 6.10.2, as the protótipo builds it.
// Usage: node tools/leve/page-sizes.mjs [--check]   (reads .cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const tarball = '.cache/qt-src/qtbase-everywhere-src-6.10.2.tar.xz';
const inside = 'qtbase-everywhere-src-6.10.2/src/gui/painting/qpagesize';
const read = (suffix) => execFileSync('tar', ['-xJOf', tarball, `${inside}.${suffix}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
const cpp = read('cpp');
const header = read('h');

// The aliases after LastPageSize (EnvelopeC5 = C5E): the switch of QPageSize::name names some sizes by them
const aliases = Object.fromEntries([...header.matchAll(/^\s*(\w+) = (\w+),?$/gm)].filter(([, name]) => name !== 'LastPageSize').map(([, alias, name]) => [alias, name]));

// qt_pageSizes: id, windows id, unit, points, millimeters, inches, key
const table = cpp.match(/static const StandardPageSize qt_pageSizes\[\] = \{([\s\S]*?)\n\};/)[1];
const rows = [...table.matchAll(/\{QPageSize::(\w+)\s*,[^,]+,[^,]+,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,/g)].map(
  ([, id, wPt, hPt, , , wIn, hIn]) => ({ id, points: [Number(wPt), Number(hPt)], inches: [Number(wIn), Number(hIn)] }),
);

// QPageSize::name: each case's text ("%1 x %2 in" for the imperial ones)
const body = cpp.match(/QString QPageSize::name\(PageSizeId pageSizeId\)\n\{([\s\S]*?)\n\}/)[1];
const names = new Map();
for (const [, id, text] of body.matchAll(/case (\w+):[^\n]*\n\s*return (.*);/g)) {
  const plain = text.match(/translate\("QPageSize", "([^"]+)"\)/);
  const inch = text.match(/msgImperialPageSizeInch\((\d+), (\d+)\)/);
  names.set(aliases[id] ?? id, plain ? plain[1] : `${inch[1]} x ${inch[2]} in`);
}
const last = header.match(/LastPageSize = (\w+)/)[1];
const count = rows.findIndex((row) => row.id === last) + 1;
if (count !== rows.length) throw new Error(`${rows.length} sizes, the last at ${count}`);
const sizes = rows.map(({ id, points, inches }) => {
  if (!names.has(id)) throw new Error(`no name for ${id}`);
  return [names.get(id), ...inches, ...points];
});
const custom = rows.findIndex((row) => row.id === 'Custom');

const out = 'leve/src/pageSizeData.ts';
const text = `// Written by tools/leve/page-sizes.mjs from Qt 6.10.2's QPageSize; do not edit by hand.
// Item L10k: the sizes of Format > Page settings' list, by their PageSizeId: [QPageSize::name, width and height in inches
// (QPageSize::size), width and height in points (what QPageSize::id matches)]. CUSTOM is QPageSize::Custom's place.
export const PAGE_SIZES: [string, number, number, number, number][] = ${JSON.stringify(sizes)};

export const CUSTOM = ${custom};
`;
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== text) {
    console.error(`${out} is not up to date`);
    process.exit(1);
  }
} else {
  writeFileSync(out, text);
}
console.log(`${sizes.length} page sizes`);
