// Item 7f: the texts of the overlay that no language translates. The app translates a text through its context and
// source (qtrc("context", "text"), qsTrc in QML); the .qm files of the site are the tag's, so a text the overlay
// added, or changed, has no translation and shows in English whatever the language. Lists every translatable text of
// the overlay that the tag's share/locale/musescore_en.ts does not have.
// Usage: node tools/engine-probe/keys/untranslated-texts.mjs [<musescore_en.ts>] [<overlay dir>]
//   (default: the tag's file from the clone in .cache/ms, and tools/engine-probe/overlay)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const tsText = process.argv[2]
  ? readFileSync(process.argv[2], 'utf8')
  : execFileSync('git', ['-C', '.cache/ms', 'show', 'HEAD:share/locale/musescore_en.ts'], { encoding: 'utf8', maxBuffer: 64 << 20 });
const overlay = process.argv[3] ?? 'tools/engine-probe/overlay';

const unescapeXml = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const known = new Set();
let context = '';
for (const m of tsText.matchAll(/<name>([^<]*)<\/name>|<source>([\s\S]*?)<\/source>/g)) {
  if (m[1] !== undefined) context = unescapeXml(m[1]);
  else known.add(`${context}\u0000${unescapeXml(m[2])}`);
}

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(cpp|h|qml|js)$/.test(name)) files.push(path);
  }
};
walk(overlay);

// qtrc("context", "text"), muse::trc(...), qsTrc(...), mtrc(...); the text may be C++ literals one after another
const CALL = /\b(?:muse::)?(?:qtrc|trc|qsTrc|mtrc)\(\s*"([^"]+)"\s*,\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g;
const LITERAL = /"((?:[^"\\]|\\.)*)"/g;
const unescapeLiteral = (s) => [...s.matchAll(LITERAL)].map((m) => m[1]).join('')
  .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\(["'\\])/g, '$1');

let seen = 0;
const missing = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(CALL)) {
    seen++;
    const source = unescapeLiteral(m[2]);
    if (!known.has(`${m[1]}\u0000${source}`)) {
      missing.push({ file: relative(overlay, file).replace(/\\/g, '/'), context: m[1], text: source });
    }
  }
}
for (const m of missing) console.log(`${m.file}: ${m.context} | ${m.text}`);
console.log(`${seen} translatable texts in the overlay, ${missing.length} without a translation in the tag`);
