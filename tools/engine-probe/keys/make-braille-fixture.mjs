// Item 2e3e: tests/fixtures/braille/lyrics-tables.mscz, the score whose lyrics the braille tables are compared on.
// It is tests/fixtures/editor/real-lyrics.mscz (item 5c, saved by the real app) with other words in its nine lyrics:
// English words that the contracted tables shorten ("the", "and", "with", "knowledge"), Portuguese and German letters
// ("ção", "über", "Straße") and digits, so that tables of different languages and grades give different braille.
// Usage: node tools/engine-probe/keys/make-braille-fixture.mjs
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const WORDS = ['The', 'Ou', 'ção', 'knowledge', 'and', 'über', 'with', 'Straße 12'];
const files = unzipSync(readFileSync('tests/fixtures/editor/real-lyrics.mscz'));
const name = Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'));
let i = 0;
const text = strFromU8(files[name]).replace(/<Lyrics>[\s\S]*?<\/Lyrics>/g, (block) =>
  block.replace(/<text>[^<]*<\/text>/, () => `<text>${WORDS[Math.min(i++, WORDS.length - 1)]}</text>`));
files[name] = strToU8(text);
mkdirSync('tests/fixtures/braille', { recursive: true });
writeFileSync('tests/fixtures/braille/lyrics-tables.mscz', zipSync(files));
console.log(`${i} lyrics in tests/fixtures/braille/lyrics-tables.mscz`);
