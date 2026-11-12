// Item 2j of docs/PARIDADE.md: the app's score templates, for the web site.
//
// The desktop installs its templates next to the app (C:\Program Files\MuseScore 4\templates, 6 MB): the files and
// folders listed by install(FILES …) and install(DIRECTORY …) in share/templates/CMakeLists.txt, that is categories.json
// (the eight categories of File > New > Create from template and their 41 templates), My_First_Score.mscx (the default
// score of Preferences > General > "Start with score"), six drumset files and one folder per template (an uncompressed
// score: the .mscx, META-INF/container.xml, Thumbnails/thumbnail.png, audiosettings.json, score_style.mss and
// viewsettings.json). The app reads them from appTemplatesPath() (ProjectConfiguration), which on the web is
// /files/share/templates.
//
// The web build doesn't embed them: they are put in one file, <out>/templates/templates.json, which the page downloads
// when the app first needs a template (distr/apptemplates.js) and writes into that folder:
//   { "files": [ { "path": "<path in the folder>", "text": "<UTF-8 text>" } | { "path": …, "base64": "<bytes>" } ] }
// A file is kept as text when it is valid UTF-8 (every file but the thumbnails), so that the compressed copy of the
// site (precompress.mjs) stays small; the bytes written by the page are the tag's bytes, with LF line ends, as the
// Linux and macOS apps install them (the Windows app's text files have CRLF: its build checks the tag out with Git's
// autocrlf).
//
// Usage: node make-templates.mjs <MuseScore source folder> <out folder>
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The installed entries of share/templates/CMakeLists.txt: { files: [names], dirs: [relative folders] }. A folder's
// name has CMake's escapes ("\(" for "(") taken out.
export function installedEntries(cmakeText) {
  const files = [];
  const dirs = [];
  const text = cmakeText.replace(/#.*$/gm, '');
  for (const match of text.matchAll(/install\s*\(\s*(FILES|DIRECTORY)([\s\S]*?)DESTINATION/g)) {
    const names = match[2].split(/\s+/).filter(Boolean).map((name) => name.replace(/\\(.)/g, '$1'));
    (match[1] === 'FILES' ? files : dirs).push(...names);
  }
  return { files, dirs };
}

// True when the bytes are UTF-8 that decodes and encodes back to the same bytes
export function isUtf8Text(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return Buffer.from(text, 'utf8').equals(Buffer.from(bytes));
  } catch {
    return false;
  }
}

// One entry of templates.json for a file's bytes
export function packEntry(path, bytes) {
  if (isUtf8Text(bytes)) return { path, text: new TextDecoder('utf-8').decode(bytes) };
  return { path, base64: Buffer.from(bytes).toString('base64') };
}

function walk(root, dir, out) {
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(root, rel, out);
    else out.push(rel);
  }
}

// Every installed file's path in the templates folder, sorted: the FILES by name, and every file under each DIRECTORY
export function installedPaths(templatesDir, entries) {
  const out = [...entries.files];
  for (const dir of entries.dirs) {
    if (!statSync(join(templatesDir, dir)).isDirectory()) throw new Error(`not a folder: ${dir}`);
    walk(templatesDir, dir, out);
  }
  return out.sort();
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) {
    console.error('Usage: node make-templates.mjs <MuseScore source folder> <out folder>');
    process.exit(2);
  }
  const templatesDir = join(src, 'share/templates');
  const entries = installedEntries(readFileSync(join(templatesDir, 'CMakeLists.txt'), 'utf8'));
  const paths = installedPaths(templatesDir, entries);
  const files = paths.map((path) => packEntry(path, readFileSync(join(templatesDir, path))));
  const target = join(out, 'templates');
  mkdirSync(target, { recursive: true });
  const json = JSON.stringify({ files });
  writeFileSync(join(target, 'templates.json'), json);
  const bytes = paths.reduce((sum, path) => sum + statSync(join(templatesDir, path)).size, 0);
  console.log(`templates: ${paths.length} files (${entries.dirs.length} templates), ${bytes} bytes, templates.json ${json.length} bytes`);
}
