// Item L37 of docs/LEVE.md: a score file whose name does not say what it is, recognized by what is inside. Android and
// its browsers may give a file without its suffix, or with another one after it (partitura.mxl.zip: an .mxl is a zip).
// Downloaded when a file comes with a name the app does not open.
import { KEPT_SUFFIX } from './addresses';
import { suffixOf } from './protocol';
import { zipEntries } from './scoreVersion';

/** The suffix of the format the bytes are in, or null when they are not a score this knows. */
export function suffixOfContent(bytes: Uint8Array): string | null {
  const latin = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const start = latin(0, 4);
  if (start === 'PK\x03\x04') {
    const names = zipEntries(bytes).map((entry) => entry.name);
    if (names.includes('melodraft.json')) return KEPT_SUFFIX;
    if (names.some((name) => /^[^/]+\.mscx$/i.test(name))) return 'mscz';
    if (names.includes('Content/score.gpif')) return 'gp';
    if (names.includes('META-INF/container.xml') && names.some((name) => !name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(name))) return 'mxl';
    return null;
  }
  if (start === 'MThd') return 'mid';
  if (start === 'BCFZ' || start === 'BCFS') return 'gpx';
  const guitarPro = /^FICHIER GUITAR PRO v([345])/.exec(latin(1, 24));
  if (guitarPro) return `gp${guitarPro[1]}`;

  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  const text = new TextDecoder(encoding).decode(bytes.subarray(0, 16384)).trimStart();
  if (text.startsWith('<')) {
    // The first element, after the declaration, the comments and the document type
    const root = /<([A-Za-z][\w:.-]*)/.exec(text.replace(/<!--[\s\S]*?-->/g, ''))?.[1];
    if (root === 'score-partwise' || root === 'score-timewise') return 'musicxml';
    if (root === 'mei' || root === 'mei:mei') return 'mei';
    if (root === 'museScore') return 'mscx';
  }
  if (text.startsWith('{') && /"mnx"\s*:\s*\{/.test(text)) return 'mnx';
  return null;
}

/** The name with the suffix its content asks for: without what was put after it, or with it added. */
export function nameForSuffix(name: string, suffix: string): string {
  if (suffixOf(name) === suffix) return name;
  const bare = name.replace(/\.(zip|xml|json|txt|bin)$/i, '');
  return suffixOf(bare) === suffix ? bare : `${bare}.${suffix}`;
}
