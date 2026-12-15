// Item L10q (Plugins): what the light version takes from MuseScore Studio 4.7.6 for its plugins.
//  1. tools/leve/engine/leveapiproperties.h: the plugin API's properties that are a property of the element
//     (API_PROPERTY, API_PROPERTY_T, API_PROPERTY_ENUM and the read-only ones of src/engraving/api/v1/elements.h), each
//     with its wrapper class (EngravingItem, Note, Chord...) and its Pid, and the wrapper classes' parents: the engine's
//     plugin runtime (leveplugins.cpp) looks a property up by its name as the desktop's QJSEngine does, in the element's
//     wrapper class (apiv1::wrap) and then in its parents.
//  2. leve/src/pluginCatalog.ts: the seven plugins the desktop lists (share/extensions and share/plugins), with the
//     scripts the app runs; and leve/src/plugins/<name>.webp, their pictures at twice the card's size (256 × 144) in
//     WebP, which the Plugins page downloads when it first shows.
// Usage: node tools/leve/plugins.mjs [--check] [--no-pictures] [<share folder>]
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

// Item L10q2: the enumerations the plugins see (PluginAPI's DECLARE_API_ENUM in qmlpluginapi.h: Element, Accidental,
// NoteType, Tid...), each the QMetaEnum of an enum of apitypes.h, whose keys are in the file's order and whose values
// are those of the engine's own enums (int(mu::engraving::...)): the C++ keeps those expressions, so the numbers are the
// compiler's. SymId's keys are the engine's symbol names (SymNames), read when a plugin asks; Cursor's two enums are
// Cursor::RewindMode and Cursor::InputStateMode (cursor.h).
const API = join(ROOT, '.cache/leve/ms/src/engraving/api/v1');
const apiTypes = readFileSync(join(API, 'apitypes.h'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const enumBodies = new Map();
for (const m of apiTypes.matchAll(/enum class (\w+)(?:\s*:\s*[\w ]+)?\s*\{([^}]*)\}/g)) enumBodies.set(m[1], m[2]);
const enumEntries = (name) => {
  const body = enumBodies.get(name);
  if (body === undefined) throw new Error(`no enum ${name} in apitypes.h`);
  const out = [];
  let previous = null;
  for (const item of body.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [key, expr] = item.split('=').map((s) => s.trim());
    if (!/^\w+$/.test(key)) throw new Error(`enum ${name}: odd key ${key}`);
    let value;
    if (expr === undefined) value = previous === null ? '0' : `(${previous}) + 1`;
    else if (/\b(?:mu|muse)::/.test(expr) || /^-?\d+$/.test(expr)) value = expr;
    else {
      // Another key of the same enum (Align's CENTER = Align::HCENTER | Align::VCENTER)
      value = expr.replace(new RegExp(String.raw`(?:${name}::)?\b([A-Z_][A-Z_0-9]*)\b`, 'g'), (_, k) => {
        const known = out.find((e) => e.key === k);
        if (!known) throw new Error(`enum ${name}: ${k} unknown in ${expr}`);
        return `(${known.value})`;
      });
    }
    out.push({ key, value });
    previous = value;
  }
  return out;
};
const qmlApi = readFileSync(join(API, 'qmlpluginapi.h'), 'utf8');
const apiEnums = [];
for (const m of qmlApi.matchAll(/^\s*DECLARE_API_ENUM2?\(\s*(\w+)\s*,\s*\w+\s*,\s*([\w:]+)(?:\s*,\s*([\w:]+))?\s*\)/gm)) {
  const [, qml, first] = m;
  if (qml === 'qmlName') continue;
  if (qml === 'Cursor') {
    apiEnums.push({ qml, entries: [['SCORE_START', '0'], ['SELECTION_START', '1'], ['SELECTION_END', '2'], ['INPUT_STATE_INDEPENDENT', '0'], ['INPUT_STATE_SYNC_WITH_SCORE', '1']].map(([key, value]) => ({ key, value })) });
    continue;
  }
  const name = first.split('::').at(-1);
  apiEnums.push({ qml, entries: name === 'SymId' ? null : enumEntries(name) });
}
if (apiEnums.length < 100) throw new Error(`only ${apiEnums.length} enums read from qmlpluginapi.h`);
const enumCount = apiEnums.reduce((n, e) => n + (e.entries?.length ?? 0), 0);
const enumsHeader = `// Written by tools/leve/plugins.mjs from src/engraving/api/v1/apitypes.h and qmlpluginapi.h of MuseScore Studio 4.7.6;
// do not edit by hand. Item L10q2: the enumerations of the plugin API (PluginAPI's DECLARE_API_ENUM), each key with its
// value as the desktop's QMetaEnum has it; SymId's keys are the engine's symbol names (an enum with no keys here).
#pragma once

#include "engraving/dom/accidental.h"
#include "engraving/dom/chord.h"
#include "engraving/dom/guitarbend.h"
#include "engraving/dom/hairpin.h"
#include "engraving/dom/harmony.h"
#include "engraving/dom/mmrestrange.h"
#include "engraving/dom/ottava.h"
#include "engraving/dom/part.h"
#include "engraving/dom/spacer.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/textbase.h"
#include "engraving/dom/timesig.h"
#include "engraving/dom/tremolobar.h"
#include "engraving/dom/tripletfeel.h"
#include "engraving/types/types.h"
#include "engraving/rendering/layoutoptions.h"

namespace leve::api {
struct ApiEnumKey {
    const char* key;
    int value;
};
struct ApiEnum {
    const char* name;
    const ApiEnumKey* keys;
    int count;
};

${apiEnums.filter((e) => e.entries).map((e, i) => `inline const ApiEnumKey API_ENUM_${i}[] = {\n${e.entries.map((k) => `    { "${k.key}", static_cast<int>(${k.value}) },`).join('\n')}\n};`).join('\n')}

inline const ApiEnum API_ENUMS[] = {
${(() => {
  let i = 0;
  return apiEnums.map((e) => (e.entries ? `    { "${e.qml}", API_ENUM_${i++}, ${e.entries.length} },` : `    { "${e.qml}", nullptr, 0 },`)).join('\n');
})()}
};
}
`;
const enumsFile = join(ROOT, 'tools/leve/engine/leveapienums.h');

// The plugins the desktop lists (ExtensionsProvider::reloadExtensions): the manifests of share/extensions and the QML
// plugins of share/plugins (ExtPluginsLoader: the properties of the QML's head), less the development ones a release
// leaves out ("extensions/dev/" in the address, "dev_test_" in the path), sorted by title (ExtensionsListModel::load).
const shareArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const share = [shareArg, join(ROOT, '.cache/leve/ms/share'), 'C:/Program Files/MuseScore 4'].find((d) => d && existsSync(join(d, 'plugins/note_names')));
if (!share) throw new Error('no share folder with the plugins (give MuseScore 4.7.6\'s share/)');
// The plugins whose script the light version runs so far (pluginRuntime.ts; a QML plugin without a window read as a
// script, item L10q2); the others wait for items L10q3 and L10q5. Their scripts go to pluginScripts.ts, downloaded when
// a plugin first runs.
const RUNNABLE = new Set([
  'musescore://extensions/colornotes#0',
  'musescore://extensions/courtesy_accidentals#add',
  'musescore://extensions/courtesy_accidentals#remove',
  'musescore://extensions/v1/note_names/notenames.qml#main',
  'musescore://extensions/v1/new_retrograde/newretrograde.qml#main',
]);
// Item L10q3: the plugins with a window that the app shows (pluginWindows.ts draws each window), with the button of the
// window that acts: its onClicked block is the function the app calls (its "accept"), with the window's controls given
// to the script by their ids. Item L10q7: Tuning and temperaments, whose Apply also gets the root object's properties
// as its window left them (PluginRun.root).
const WINDOWS = new Map([
  ['musescore://extensions/v1/intervals/mirror-intervals-3.qml#main', /text:\s*qsTranslate\("PrefsDialogBase", "Apply"\)/],
  ['musescore://extensions/courtesy_accidentals#configure', /text:\s*"Add accidentals"/],
  ['musescore://extensions/v1/tuning/tuning.qml#main', /text:\s*qsTranslate\("PrefsDialogBase", "Apply"\)/],
]);
// Item L10q6: a window that stays open (Lilypond Lyrics: a "dialog" plugin, not modal), whose buttons each run their own
// onClicked ("buttons", by the button's id) with the window's controls, which the script changes (its text, its spin
// boxes); "open", its controls' starting bindings that read the score (spinStaff's "to" and the spin boxes' "value").
// Its Cancel is quit(): the page closes the window. Its "~" button has no onClicked (only a tooltip).
const LILYRICS = 'musescore://extensions/v1/lilyrics/lilyrics.qml#main';
const WINDOW_BUTTONS = new Map([
  [LILYRICS, ['buttonPaste', 'buttonDump', 'buttonMerge', 'buttonClean', 'buttonTies', 'buttonTiesAll', 'buttonCondense', 'buttonExpand']],
]);
/** The bindings of a window's controls that read the score when it opens, as one script (they are evaluated once: the
 *  score's selection notifies no change, and onScoreStateChanged never comes in 4.7.6, as PluginAPI::endCmd is not
 *  called) */
const OPEN_BINDINGS = new Map([
  [
    LILYRICS,
    [
      ['spinStaff', 'to', 'Boolean(curScore) ? curScore.ntracks/4 : 0'],
      ['spinStaff', 'value', 'staffSelection()'],
      ['spinVoice', 'value', 'voiceSelection()'],
      ['spinVerse', 'value', 'verseSelection()'],
    ],
  ],
]);
/** The code that sets the bindings `bindings` of the QML, each checked to be there as written */
const openCode = (qml, bindings) =>
  bindings
    .map(([id, property, expr]) => {
      const block = qml.slice(qml.search(new RegExp(String.raw`id\s*:\s*${id}\b`)));
      const at = block.search(new RegExp(String.raw`^\s*${property}\s*:`, 'm'));
      const line = block.slice(at).split('\n').find((l) => l.trim()).trim().replace(/;$/, '');
      if (at < 0 || line !== `${property}: ${expr}`) throw new Error(`${id}.${property}: ${line}, not ${expr}`);
      return `${id}.${property} = ${expr};`;
    })
    .join('\n');
/** The code inside the onClicked block of the button whose text `button` finds, without its braces */
const buttonCode = (qml, button) => {
  const at = qml.search(button);
  const on = at < 0 ? -1 : qml.indexOf('onClicked:', at);
  const open = on < 0 ? -1 : qml.indexOf('{', on);
  if (open < 0) throw new Error(`no onClicked block after ${button}`);
  let depth = 0;
  for (let i = open; i < qml.length; i++) {
    const c = qml[i];
    if (c === '"' || c === "'") {
      for (i++; i < qml.length && qml[i] !== c; i++) if (qml[i] === '\\') i++;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      const lines = qml.slice(open + 1, i).replace(/^\n+|\s+$/g, '').split('\n');
      const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
      return lines.map((l) => l.slice(indent)).join('\n');
    }
  }
  throw new Error(`no end of the onClicked block after ${button}`);
};
const plugins = [];
const scripts = {};
// (item L14: the one text of a plugin's window that has the name MuseScore, "1: MuseScore elision", is "1: Lyrics elision")
const text = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace('1: MuseScore elision', '1: Lyrics elision');
/** The script of an action the app runs: a window's has the code of its button that acts */
const scriptOf = (key, source) => {
  if (WINDOWS.has(key)) return { source, qml: true, accept: buttonCode(source, WINDOWS.get(key)) };
  if (WINDOW_BUTTONS.has(key)) {
    const buttons = Object.fromEntries(WINDOW_BUTTONS.get(key).map((id) => [id, buttonCode(source, new RegExp(String.raw`id\s*:\s*${id}\b`))]));
    return { source, qml: true, open: openCode(source, OPEN_BINDINGS.get(key)), buttons };
  }
  return { source, qml: true };
};
const hasWindow = (key) => WINDOWS.has(key) || WINDOW_BUTTONS.has(key);
for (const dir of readdirSync(join(share, 'extensions')).sort()) {
  const file = join(share, 'extensions', dir, 'manifest.json');
  if (!existsSync(file)) continue;
  const m = JSON.parse(readFileSync(file, 'utf8'));
  if (new URL(m.uri.replace('musescore://', 'http://x/')).pathname.startsWith('/extensions/dev/')) continue;
  const actions = (m.actions ?? []).map((a, i) => {
    const code = a.code ?? String(i);
    const key = `${m.uri}#${code}`;
    const runnable = RUNNABLE.has(key) || hasWindow(key);
    const source = runnable ? text(join(share, 'extensions', dir, a.path)) : '';
    if (runnable) scripts[key] = a.path.endsWith('.qml') ? scriptOf(key, source) : { source, qml: false };
    return { code, title: a.title ?? '', type: a.type ?? m.type, func: a.func ?? 'main', ...(runnable ? { runs: true } : {}) };
  });
  plugins.push({ uri: m.uri, title: m.title, description: m.description ?? '', version: m.version ?? '', category: m.category ?? '', picture: dir, actions });
}
for (const dir of readdirSync(join(share, 'plugins')).sort()) {
  for (const name of readdirSync(join(share, 'plugins', dir)).filter((n) => n.endsWith('.qml')).sort()) {
    if (join(dir, name).includes('dev_test_')) continue;
    const qml = readFileSync(join(share, 'plugins', dir, name), 'utf8');
    // The MuseScore {} object's properties, as plain texts (qsTr("…") read as its text)
    const prop = (key) => qml.match(new RegExp(String.raw`^\s*${key}\s*:\s*(?:qsTr\()?"((?:[^"\\]|\\.)*)"`, 'm'))?.[1] ?? '';
    const uri = `musescore://extensions/v1/${dir}/${name}`.toLowerCase();
    const runnable = RUNNABLE.has(`${uri}#main`) || hasWindow(`${uri}#main`);
    if (runnable) scripts[`${uri}#main`] = scriptOf(`${uri}#main`, text(join(share, 'plugins', dir, name)));
    plugins.push({
      uri,
      title: prop('title'),
      description: prop('description'),
      version: prop('version'),
      category: prop('categoryCode'),
      picture: dir,
      actions: [{ code: 'main', title: '', type: prop('pluginType') === 'dialog' ? 'form' : 'macros', func: 'main', ...(runnable ? { runs: true } : {}) }],
    });
  }
}
// Item L10q5: the order the desktop loads them in (the extensions, then the QML plugins, each by its folder), which the
// Plugins menu keeps inside a category (AppMenuModel::makePluginsItems sorts only the categories)
plugins.forEach((p, i) => (p.loaded = i));
plugins.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
if (plugins.length !== 7) throw new Error(`${plugins.length} plugins, not the seven the desktop lists`);
const catalog = `// Written by tools/leve/plugins.mjs from share/extensions and share/plugins of MuseScore Studio 4.7.6; do not edit by hand.
// Item L10q: the plugins the app installs (the desktop's ExtensionsProvider without the development ones), sorted by
// title as ExtensionsListModel::load sorts them, with the order the desktop loads them in ("loaded"): each one's address, title, description, version, category and picture
// (leve/src/plugins/<picture>.webp), and its actions; "runs" when the app runs the action (pluginRuntime.ts), with its
// script in pluginScripts.ts.
export interface PluginAction {
  code: string;
  /** The action's own title (a plugin with more than one action has a submenu of them), or "" */
  title: string;
  /** "macros": a script that runs; "form": a window of its own */
  type: string;
  func: string;
  /** The app runs it; a "form" one opens its window first (pluginWindows.ts) */
  runs?: true;
}
export interface Plugin {
  uri: string;
  title: string;
  description: string;
  version: string;
  category: string;
  picture: string;
  /** The order the desktop loads it in (ExtensionsProvider's list: the extensions, then the QML plugins, by folder) */
  loaded: number;
  actions: PluginAction[];
}

export const PLUGINS: Plugin[] = ${JSON.stringify(plugins, null, 2)};
`;
const catalogFile = join(ROOT, 'leve/src/pluginCatalog.ts');
const scriptsFile = join(ROOT, 'leve/src/pluginScripts.ts');
const scriptsModule = `// Written by tools/leve/plugins.mjs from share/extensions and share/plugins of MuseScore Studio 4.7.6; do not edit by hand.
// Items L10q and L10q2: the scripts of the plugins' actions the app runs (pluginCatalog.ts's "runs"), by the plugin's
// address and the action's code; "qml" for a QML plugin (read as a script by pluginRuntime.ts); item L10q3: "accept",
// for a plugin with a window, the code of the window's button that acts; item L10q6: "buttons", for a window that stays
// open, the code of each of its buttons by the button's id, and "open", its controls' bindings read when it opens.
// Downloaded when a plugin first runs.
export const SCRIPTS: Record<string, { source: string; qml: boolean; accept?: string; open?: string; buttons?: Record<string, string> }> =${JSON.stringify(scripts, null, 2)};
`;
const outputs = { [headerFile]: header, [enumsFile]: enumsHeader, [catalogFile]: catalog, [scriptsFile]: scriptsModule };
const stale = Object.entries(outputs).filter(([file, text]) => !existsSync(file) || readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text);
const pictures = !process.argv.includes('--no-pictures');
if (check) {
  if (stale.length) throw new Error(`${stale.map(([f]) => f).join(', ')} out of date: run node tools/leve/plugins.mjs`);
  console.log(`up to date: ${properties.length} properties in ${classes.length} classes, ${apiEnums.length} enums (${enumCount} keys), ${plugins.length} plugins`);
  process.exit(0);
}
for (const [file, text] of Object.entries(outputs)) writeFileSync(file, text);
console.log(`leveapiproperties.h: ${properties.length} properties in ${classes.length} classes; leveapienums.h: ${apiEnums.length} enums (${enumCount} keys); pluginCatalog.ts: ${plugins.length} plugins`);

// The pictures: the plugins' thumbnails (each manifest's "thumbnail", each QML's thumbnailName)
if (!pictures) process.exit(0);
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
// Item L10q4: the picture of a plugin that has none (ExtensionsListModel's placeholder.png), for the user's plugins
const placeholder = await sharp(join(ROOT, '.cache/leve/ms/src/framework/extensions/qml/Muse/Extensions/internal/resources/placeholder.png'))
  .resize(512, 288, { fit: 'cover' })
  .webp({ quality: 80, effort: 6 })
  .toBuffer();
writeFileSync(join(outDir, 'placeholder.webp'), placeholder);
total += placeholder.length;
console.log(`${plugins.length} pictures, ${total} bytes, from ${share}`);
