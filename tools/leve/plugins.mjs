// Item L10q (Plugins): what the light version takes from MuseScore Studio 4.7.6 for its plugins.
//  1. tools/leve/engine/leveapiproperties.h: the plugin API's properties that are a property of the element
//     (API_PROPERTY, API_PROPERTY_T, API_PROPERTY_ENUM and the read-only ones of src/engraving/api/v1/elements.h), each
//     with its wrapper class (EngravingItem, Note, Chord...) and its Pid, and the wrapper classes' parents: the engine's
//     plugin runtime (leveplugins.cpp) looks a property up by its name as the desktop's QJSEngine does, in the element's
//     wrapper class (apiv1::wrap) and then in its parents.
//  2. leve/src/pluginCatalog.ts: the seven plugins the desktop lists (share/extensions and share/plugins), with the
//     scripts the app runs; and leve/src/plugins/<name>.webp, their pictures at twice the card's size (256 × 144) in
//     WebP, which the Plugins page downloads when it first shows.
// Usage: node tools/leve/plugins.mjs [--check] [<share folder>]
//   <share folder>: MuseScore's share/ with extensions/ and plugins/ (default .cache/leve/ms/share, else the installed
//   app's C:/Program Files/MuseScore 4). --check: only compare leveapiproperties.h and pluginCatalog.ts with the files
//   written before (the pictures are not compared).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const check = process.argv.includes('--check');
const elements = readFileSync(join(ROOT, '.cache/leve/ms/src/engraving/api/v1/elements.h'), 'utf8');

// The wrapper classes, in the file's order, with their parents (ScoreElement is the root, none)
const classes = [];
const classRe = /^class (\w+) : public (?:apiv1::)?(\w+)/gm;
for (let m; (m = classRe.exec(elements)); ) classes.push({ name: m[1], parent: m[2], at: m.index });
const classAt = (index) => classes.filter((c) => c.at < index).at(-1);

const properties = [];
const propertyRe = /^\s*API_PROPERTY(_T|_ENUM|_READ_ONLY|_READ_ONLY_T)?\(\s*(?:([\w:<>]+)\s*,\s*)?(\w+)\s*,\s*(\w+)\s*\)/gm;
for (let m; (m = propertyRe.exec(elements)); ) {
  const owner = classAt(m.index);
  if (!owner) throw new Error(`no class for ${m[3]}`);
  properties.push({ cls: owner.name, name: m[3], pid: m[4], readOnly: (m[1] ?? '').startsWith('_READ_ONLY'), isEnum: m[1] === '_ENUM' });
}
if (properties.length < 380) throw new Error(`only ${properties.length} properties read from elements.h`);

const header = `// Written by tools/leve/plugins.mjs from src/engraving/api/v1/elements.h of MuseScore Studio 4.7.6; do not edit by hand.
// Item L10q: the plugin API's properties that are an element's property (API_PROPERTY and its kinds), by wrapper class.
#pragma once

#include "engraving/types/types.h"

namespace leve::api {
enum class ApiClass {
${classes.map((c) => `    ${c.name},`).join('\n')}
    ScoreElement,
};

//! Each wrapper class's parent (ScoreElement has none)
inline ApiClass apiParent(ApiClass cls)
{
    switch (cls) {
${classes.map((c) => `    case ApiClass::${c.name}: return ApiClass::${c.parent};`).join('\n')}
    case ApiClass::ScoreElement: break;
    }
    return ApiClass::ScoreElement;
}

struct ApiProperty {
    ApiClass cls;
    const char* name;
    mu::engraving::Pid pid;
    bool readOnly;
    //! API_PROPERTY_ENUM: with API 1 the value is the enum's number
    bool isEnum;
};

inline const ApiProperty API_PROPERTIES[] = {
${properties.map((p) => `    { ApiClass::${p.cls}, "${p.name}", mu::engraving::Pid::${p.pid}, ${p.readOnly}, ${p.isEnum} },`).join('\n')}
};
}
`;

const headerFile = join(ROOT, 'tools/leve/engine/leveapiproperties.h');

// The plugins the desktop lists (ExtensionsProvider::reloadExtensions): the manifests of share/extensions and the QML
// plugins of share/plugins (ExtPluginsLoader: the properties of the QML's head), less the development ones a release
// leaves out ("extensions/dev/" in the address, "dev_test_" in the path), sorted by title (ExtensionsListModel::load).
const shareArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const share = [shareArg, join(ROOT, '.cache/leve/ms/share'), 'C:/Program Files/MuseScore 4'].find((d) => d && existsSync(join(d, 'plugins/note_names')));
if (!share) throw new Error('no share folder with the plugins (give MuseScore 4.7.6\'s share/)');
// The plugins whose script the light version runs so far (pluginRuntime.ts); the others wait for item L10q2 and L10q3
const RUNNABLE = new Set(['musescore://extensions/colornotes#0']);
const plugins = [];
for (const dir of readdirSync(join(share, 'extensions'))) {
  const file = join(share, 'extensions', dir, 'manifest.json');
  if (!existsSync(file)) continue;
  const m = JSON.parse(readFileSync(file, 'utf8'));
  if (new URL(m.uri.replace('musescore://', 'http://x/')).pathname.startsWith('/extensions/dev/')) continue;
  const actions = (m.actions ?? []).map((a, i) => {
    const code = a.code ?? String(i);
    const runnable = RUNNABLE.has(`${m.uri}#${code}`);
    return { code, title: a.title ?? '', type: a.type ?? m.type, func: a.func ?? 'main', ...(runnable ? { source: readFileSync(join(share, 'extensions', dir, a.path), 'utf8').replace(/\r\n/g, '\n') } : {}) };
  });
  plugins.push({ uri: m.uri, title: m.title, description: m.description ?? '', version: m.version ?? '', category: m.category ?? '', picture: dir, actions });
}
for (const dir of readdirSync(join(share, 'plugins'))) {
  for (const name of readdirSync(join(share, 'plugins', dir)).filter((n) => n.endsWith('.qml'))) {
    if (join(dir, name).includes('dev_test_')) continue;
    const qml = readFileSync(join(share, 'plugins', dir, name), 'utf8');
    // The MuseScore {} object's properties, as plain texts (qsTr("…") read as its text)
    const prop = (key) => qml.match(new RegExp(String.raw`^\s*${key}\s*:\s*(?:qsTr\()?"((?:[^"\\]|\\.)*)"`, 'm'))?.[1] ?? '';
    plugins.push({
      uri: `musescore://extensions/v1/${dir}/${name}`.toLowerCase(),
      title: prop('title'),
      description: prop('description'),
      version: prop('version'),
      category: prop('categoryCode'),
      picture: dir,
      actions: [{ code: 'main', title: '', type: prop('pluginType') === 'dialog' ? 'form' : 'macros', func: 'main' }],
    });
  }
}
plugins.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
if (plugins.length !== 7) throw new Error(`${plugins.length} plugins, not the seven the desktop lists`);
const catalog = `// Written by tools/leve/plugins.mjs from share/extensions and share/plugins of MuseScore Studio 4.7.6; do not edit by hand.
// Item L10q: the plugins the app installs (the desktop's ExtensionsProvider without the development ones), sorted by
// title as ExtensionsListModel::load sorts them: each one's address, title, description, version, category and picture
// (leve/src/plugins/<picture>.webp), and its actions; an action's script is here when the app runs it (pluginRuntime.ts).
export interface PluginAction {
  code: string;
  /** The action's own title (a plugin with more than one action has a submenu of them), or "" */
  title: string;
  /** "macros": a script that runs; "form": a window of its own */
  type: string;
  func: string;
  source?: string;
}
export interface Plugin {
  uri: string;
  title: string;
  description: string;
  version: string;
  category: string;
  picture: string;
  actions: PluginAction[];
}

export const PLUGINS: Plugin[] = ${JSON.stringify(plugins, null, 2)};
`;
const catalogFile = join(ROOT, 'leve/src/pluginCatalog.ts');
const outputs = { [headerFile]: header, [catalogFile]: catalog };
const stale = Object.entries(outputs).filter(([file, text]) => !existsSync(file) || readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text);
if (check) {
  if (stale.length) throw new Error(`${stale.map(([f]) => f).join(', ')} out of date: run node tools/leve/plugins.mjs`);
  console.log(`up to date: ${properties.length} properties in ${classes.length} classes, ${plugins.length} plugins`);
  process.exit(0);
}
for (const [file, text] of Object.entries(outputs)) writeFileSync(file, text);
console.log(`leveapiproperties.h: ${properties.length} properties in ${classes.length} classes; pluginCatalog.ts: ${plugins.length} plugins`);

// The pictures: the plugins' thumbnails (each manifest's "thumbnail", each QML's thumbnailName)
const sharp = (await import('sharp')).default;
const outDir = join(ROOT, 'leve/src/plugins');
mkdirSync(outDir, { recursive: true });
let total = 0;
for (const plugin of plugins) {
  const dir = join(share, plugin.uri.includes('/v1/') ? 'plugins' : 'extensions', plugin.picture);
  const manifest = join(dir, 'manifest.json');
  const thumbnail = existsSync(manifest)
    ? JSON.parse(readFileSync(manifest, 'utf8')).thumbnail
    : readdirSync(dir).filter((n) => n.endsWith('.qml')).map((n) => readFileSync(join(dir, n), 'utf8').match(/thumbnailName\s*:\s*"([^"]+)"/)?.[1]).find(Boolean);
  // ExtensionItem.qml: Image.PreserveAspectCrop in 256 × 144 (the pictures are 1024 × 576, the same shape), here at
  // twice that, in WebP
  const bytes = await sharp(join(dir, thumbnail)).resize(512, 288, { fit: 'cover' }).webp({ quality: 80, effort: 6 }).toBuffer();
  writeFileSync(join(outDir, `${plugin.picture}.webp`), bytes);
  total += bytes.length;
}
console.log(`${plugins.length} pictures, ${total} bytes, from ${share}`);
