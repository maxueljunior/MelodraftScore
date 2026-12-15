// Writes leve/src/menuData.ts, leve/src/actionData.ts and leve/src/preferencesData.ts (Edit > Preferences, near the
// end): the app's eight menus (File to Help) as MuseScore Studio 4.7.6 builds them in
// src/appshell/qml/MuseScore/AppShell/appmenumodel.cpp, with each item's title from the *uiactions.cpp files
// (or the title appmenumodel.cpp gives it), its Brazilian Portuguese title from share/locale/musescore_pt_BR.ts,
// and its shortcut from src/app/configs/data/shortcuts.xml; and the same for the buttons of the toolbars, the
// panels and the status bar (actionData.ts, which the page needs at once, while the menus come when first opened),
// and the playback toolbar's settings menu; and for each of the app's other languages (Spanish, French, German, Japanese
// and Chinese, item L3d) leve/src/locales/<code>.data.ts, with all of these titles and the app's messages that are
// MuseScore's texts in MuseScore's translation of it. Needs the MuseScore source that tools/leve/setup.sh
// puts in .cache/leve/ms/.  Usage: node tools/leve/menus.mjs [--check]
//   --check: only compare with the file written before, and fail if it differs.
import { stylePages } from './style-pages.mjs';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brailleTableList } from './braille-tables.mjs';
import { unbrand, unbrandText } from './unbrand.mjs';

const ms = '.cache/leve/ms';
const out = 'leve/src/menuData.ts';
const outActions = 'leve/src/actionData.ts';
const appMenu = readFileSync(join(ms, 'src/appshell/qml/MuseScore/AppShell/appmenumodel.cpp'), 'utf8');

// The structure, in the order of appmenumodel.cpp. A string is an action; '-' a separator;
// [code, ctx, title] an action with the title the menu gives it; { id, t: [ctx, title], items } a submenu.
// Left out, as in the desktop app without developer mode: the Diagnostics menu's developer submenus, and
// the MuseSampler items (MuseSampler does not exist in a browser, docs/LEVE.md and PRODUCT.md), and (item L14) the two
// that only speak of MuseScore: Publish to MuseScore.com and About MuseScore Studio (decision of the user, 2026-12-11).
const sub = (id, ctx, title, items) => ({ id, t: [ctx, title], items });
const MENUS = [
  sub('menu-file', 'appshell/menu/file', '&File', [
    'file-new', 'file-open',
    sub('menu-file-open', 'appshell/menu/file', 'Open &recent', 'recent'),
    'file-close', '-',
    'file-save', 'file-save-as', 'file-save-to-cloud',
    sub('menu-save-other', 'appshell/menu/file', 'Save o&ther', ['file-save-a-copy', 'file-save-selection']),
    sub('menu-publish-online', 'appshell/menu/file', 'Pu&blish online', ['file-share-audio']),
    '-', 'file-convert-to-score', 'file-export', '-',
    'project-properties', ['parts', 'action', 'Parts…'], '-',
    'print', '-', 'quit',
  ]),
  sub('menu-edit', 'appshell/menu/edit', '&Edit', [
    'action://notation/undo', 'action://notation/redo', 'toggle-undo-history-panel', '-',
    'action://notation/cut', 'action://notation/copy', 'action://notation/paste', 'notation-paste-half',
    'notation-paste-double', 'notation-swap', 'action://notation/delete', '-',
    'notation-select-all', 'notation-select-section', 'find', '-', 'preference-dialog',
  ]),
  sub('menu-view', 'appshell/menu/view', '&View', [
    'fullscreen', 'toggle-palettes', 'masterpalette', 'toggle-instruments', 'inspector', 'toggle-selection-filter',
    'toggle-undo-history-panel', 'toggle-navigator', 'toggle-braille-panel', 'toggle-timeline', 'toggle-mixer',
    'toggle-piano-keyboard', 'toggle-percussion-panel', 'playback-setup', '-',
    sub('menu-toolbars', 'appshell/menu/view', '&Toolbars', ['toggle-transport', 'toggle-noteinput', 'toggle-statusbar']),
    sub('menu-workspaces', 'appshell/menu/view', 'W&orkspaces', []),
    '-',
    sub('menu-show', 'appshell/menu/view', '&Show', [
      'show-invisible', 'show-unprintable', 'show-frames', 'show-pageborders', 'show-irregular', 'show-soundflags',
    ]),
    '-', 'dock-restore-default-layout',
  ]),
  sub('menu-add', 'appshell/menu/add', '&Add', [
    sub('menu-notes', 'appshell/menu/add', '&Notes', [
      'note-input', '-', 'note-c', 'note-d', 'note-e', 'note-f', 'note-g', 'note-a', 'note-b', '-',
      'chord-c', 'chord-d', 'chord-e', 'chord-f', 'chord-g', 'chord-a', 'chord-b',
    ]),
    sub('menu-intervals', 'appshell/menu/add', '&Intervals', [
      'interval1', 'interval2', 'interval3', 'interval4', 'interval5', 'interval6', 'interval7', 'interval8',
      'interval9', 'interval10', '-', 'interval-2', 'interval-3', 'interval-4', 'interval-5', 'interval-6',
      'interval-7', 'interval-8', 'interval-9', 'interval-10',
    ]),
    sub('menu-tuplets', 'appshell/menu/add', 'T&uplets', [
      'duplet', 'triplet', 'quadruplet', 'quintuplet', 'sextuplet', 'septuplet', 'octuplet', 'nonuplet', 'tuplet-dialog',
    ]),
    '-',
    sub('menu-measures', 'appshell/menu/add', '&Measures', [
      ['insert-measure', 'notation', '&Insert one measure before selection'],
      ['append-measure', 'notation', 'Insert &one measure at end of score'], '-',
      ['insert-measures', 'notation', 'Insert &before selection…'],
      ['insert-measures-after-selection', 'notation', 'Insert &after selection…'], '-',
      ['insert-measures-at-start-of-score', 'notation', 'Insert at &start of score…'],
      ['append-measures', 'notation', 'Insert at &end of score…'],
    ]),
    sub('menu-frames', 'appshell/menu/add', '&Frames', [
      'insert-hbox', 'insert-vbox', 'insert-textframe', 'insert-fretframe', '-',
      sub('menu-frames-append', 'notation', 'Insert at end of score', ['append-hbox', 'append-vbox', 'append-textframe', 'append-fretframe']),
    ]),
    sub('menu-text', 'appshell/menu/add', '&Text', [
      'title-text', 'subtitle-text', 'composer-text', 'poet-text', 'part-text', '-',
      'system-text', 'staff-text', 'add-dynamic', 'expression-text', 'rehearsalmark-text', 'instrument-change-text',
      'fingering-text', '-', 'sticking-text', 'chord-text', 'roman-numeral-text', 'nashville-number-text', 'lyrics',
      'figured-bass', 'tempo',
    ]),
    sub('menu-lines', 'appshell/menu/add', '&Lines', ['add-slur', 'add-hairpin', 'add-hairpin-reverse', 'add-8va', 'add-8vb', 'add-noteline']),
    sub('menu-chord-and-frets', 'appshell/menu/add', '&Chords and fretboard diagrams', [
      'chord-text', 'add-fretboard-diagram', '-', ['insert-fretframe', 'appshell/menu/add/chordandfret', 'Fretboard diagram legend'],
    ]),
  ]),
  sub('menu-format', 'appshell/menu/format', 'F&ormat', [
    'edit-style', 'page-settings', '-', 'measures-per-system',
    sub('menu-stretch', 'appshell/menu/format', 'Str&etch', ['stretch+', 'stretch-', 'reset-stretch']),
    '-', 'reset-text-style-overrides', 'reset-beammode', 'reset', 'reset-to-default-layout', '-', 'load-style', 'save-style',
  ]),
  sub('menu-tools', 'appshell/menu/tools', '&Tools', [
    'transpose', '-', 'explode', 'implode', 'realize-chord-symbols',
    sub('menu-voices', 'appshell/menu/tools', '&Voices', ['voice-x12', 'voice-x13', 'voice-x14', 'voice-x23', 'voice-x24', 'voice-x34']),
    sub('menu-tools-measures', 'appshell/menu/tools', '&Measures', ['split-measure', 'join-measures']),
    'time-delete', '-', 'slash-fill', 'slash-rhythm', '-', 'pitch-spell-sharps', 'pitch-spell-flats',
    sub('menu-enharmonic-spelling', 'appshell/menu/tools', 'Enharmonic spelling', ['enh-both', 'enh-current', 'pitch-spell']),
    '-', 'reset-groupings', 'resequence-rehearsal-marks', '-', 'copy-lyrics-to-clipboard', 'del-empty-measures',
  ]),
  sub('menu-plugins', 'appshell/menu/plugins', '&Plugins', ['manage-plugins']),
  sub('menu-help', 'appshell/menu/help', '&Help', [
    'check-update', '-', 'online-handbook', 'ask-help', '-',
    sub('menu-diagnostic', 'appshell/menu/diagnostics', '&Diagnostics', [
      'diagnostic-save-diagnostic-files', 'playback-reload-cache',
      sub('menu-system', 'appshell/menu/diagnostics', '&System', ['diagnostic-show-paths', 'diagnostic-show-graphicsinfo', 'diagnostic-show-profiler']),
    ]),
    '-', 'about-qt', 'about-musicxml', 'accessibility-statement', '-', 'revert-factory',
  ]),
];

// --- MuseScore's own translations: "context\0source" to the finished translation. A message without one (unfinished,
// or a plural form) is left out, and the app shows its English, as Qt does.
const entity = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** Every "context\0source" the translations have, translated or not. */
const knownSources = new Set();
function readTranslation(code) {
  const text = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
  const map = new Map();
  for (const ctx of text.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
    // Each message on its own: an unfinished one has an empty <translation type="unfinished"/>.
    for (const msg of ctx[2].matchAll(/<message>([\s\S]*?)<\/message>/g)) {
      const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
      const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
      if (source && !/obsolete|vanished/.test(tr?.[1] ?? '')) knownSources.add(`${entity(ctx[1])}\u0000${entity(source[1])}`);
      if (!source || !tr || /unfinished|obsolete|vanished/.test(tr[1]) || !tr[2]?.trim()) continue;
      map.set(`${entity(ctx[1])}\u0000${entity(source[1])}`, entity(tr[2]));
    }
  }
  return map;
}
// Brazilian Portuguese is written next to the English in each file; the other languages of the app (item L3d), by
// their code in the app (i18n.ts) and MuseScore's, each in a file of its own (leve/src/locales/<code>.data.ts).
const pt = readTranslation('pt_BR');
const LOCALES = { es: 'es', fr: 'fr', de: 'de', ja: 'ja', zh: 'zh_CN' };
const other = Object.fromEntries(Object.entries(LOCALES).map(([l, code]) => [l, readTranslation(code)]));
/** A text in each of the other languages: { es: …, fr: … }. */
const xOf = (ctx, en) => Object.fromEntries(Object.keys(LOCALES).map((l) => [l, other[l].get(`${ctx}\u0000${en}`) ?? en]));

// --- Titles of the actions, from every *uiactions.cpp, in English and Portuguese. A title is a
// TranslatableString("ctx", "text"), or a named one (noteC), or a named one with an argument (Add_X_to_chord.arg(noteC)).
const cString = String.raw`"((?:[^"\\]|\\.)*)"`;
const unescape = (s) => s.replace(/\\(.)/g, '$1');
const missing = [];
const ptOf = (ctx, en) => pt.get(`${ctx}\u0000${en}`) ?? (missing.push(`${ctx}: ${en}`), en);
/** A text in every language: en, pt, and x (the other languages). */
const words = (ctx, en) => ({ en, pt: ptOf(ctx, en), x: xOf(ctx, en) });
const mapX = (f) => Object.fromEntries(Object.keys(LOCALES).map((l) => [l, f(l)]));
const titles = new Map();
const checkable = new Set();
const files = readdirSync(join(ms, 'src'), { recursive: true })
  .filter((f) => /(uiactions|diagnosticsactions)\.cpp$/.test(f) && !f.split(/[\\/]/).includes('web'))
  .map((f) => join(ms, 'src', f));
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  // Some codes are named constants: static const ActionCode FULL_SCREEN_CODE("fullscreen");
  const named = new Map([...text.matchAll(new RegExp(String.raw`ActionCode\s+(\w+)\s*(?:\(|=)\s*${cString}`, 'g'))].map((m) => [m[1], unescape(m[2])]));
  const strings = new Map(
    [...text.matchAll(new RegExp(String.raw`TranslatableString\s+(\w+)\s*=\s*TranslatableString\(\s*${cString}\s*,\s*${cString}`, 'g'))].map((m) => [
      m[1],
      words(unescape(m[2]), unescape(m[3])),
    ]),
  );
  const starts = [...text.matchAll(new RegExp(String.raw`UiAction\(\s*(?:${cString}|(\w+)\s*,)`, 'g'))];
  starts.forEach((m, i) => {
    const code = m[1] !== undefined ? unescape(m[1]) : named.get(m[2]);
    if (!code) return;
    const body = text.slice(m.index + m[0].length, starts[i + 1]?.index ?? text.length);
    const found = [];
    const t = body.match(new RegExp(String.raw`TranslatableString\(\s*${cString}\s*,\s*${cString}`));
    if (t) found.push([t.index, () => words(unescape(t[1]), unescape(t[2]))]);
    // (item L9r5: or with a number, fret_X_TAB.arg(0), or a text, X_TAB.arg(TranslatableString("action", "Rest")))
    const argText = String.raw`TranslatableString\(\s*${cString}\s*,\s*${cString}\s*\)`;
    for (const w of body.matchAll(new RegExp(String.raw`\b(\w+)(?:\.arg\((?:(\w+)|${argText})\))?`, 'g'))) {
      const base = strings.get(w[1]);
      if (!base) continue;
      const number = w[2] && /^\d+$/.test(w[2]) ? { en: w[2], pt: w[2], x: mapX(() => w[2]) } : undefined;
      const arg = w[3] !== undefined ? words(unescape(w[3]), unescape(w[4])) : number ?? (w[2] && strings.get(w[2]));
      found.push([
        w.index,
        () => (arg ? { en: base.en.replace('%1', arg.en), pt: base.pt.replace('%1', arg.pt), x: mapX((l) => base.x[l].replace('%1', arg.x[l])) } : base),
      ]);
      break;
    }
    found.sort((a, b) => a[0] - b[0]);
    if (found.length && !titles.has(code)) titles.set(code, found[0][1]());
    if (/Checkable::Yes/.test(body)) checkable.add(code);
  });
}

// --- Shortcuts. <std> is Qt's QKeySequence::StandardKey, as Qt sets it on Windows and Linux.
const STD = { 3: 'Ctrl+O', 4: 'Ctrl+W', 5: 'Ctrl+S', 11: 'Ctrl+Z', 12: 'Ctrl+Shift+Z', 22: 'Ctrl+F' };
const shortcuts = new Map();
const allShortcuts = new Map();
const scText = readFileSync(join(ms, 'src/app/configs/data/shortcuts.xml'), 'utf8');
for (const sc of scText.matchAll(/<SC>([\s\S]*?)<\/SC>/g)) {
  const key = sc[1].match(/<key>([^<]*)<\/key>/)?.[1];
  const seq = sc[1].match(/<seq>([^<]*)<\/seq>/)?.[1] ?? STD[sc[1].match(/<std>(\d+)<\/std>/)?.[1]];
  if (key && seq && !shortcuts.has(key)) shortcuts.set(entity(key), entity(seq));
  // (item L10i: every key of an action, as the score's context menu shows them, "; " between them)
  const seqs = [...sc[1].matchAll(/<seq>([^<]*)<\/seq>|<std>(\d+)<\/std>/g)].map((m) => m[1] ?? STD[m[2]]).filter(Boolean).map(entity);
  if (key && seqs.length && !allShortcuts.has(entity(key))) allShortcuts.set(entity(key), seqs.join('; '));
}
// The menu's undo and redo are the notation's; their shortcuts are set on the app-wide actions they stand for.
const SHORTCUT_OF = { 'action://notation/undo': 'action://undo', 'action://notation/redo': 'action://redo' };
// The keys of the notation's Delete (item L9c): the app-wide action's, which the notation's stands for
// (NotationActionController registers action://notation/delete for it); its menu item shows none, as above.
// Item L9g: the same for Cut, Copy and Paste (ApplicationActionController's doGlobalCut, doGlobalCopy and doGlobalPaste
// dispatch the notation's).
const KEY_OF = {
  ...SHORTCUT_OF,
  'action://notation/delete': 'action://delete',
  'action://notation/cut': 'action://cut',
  'action://notation/copy': 'action://copy',
  'action://notation/paste': 'action://paste',
};

function build(node, inAppMenu = true) {
  if (node === '-') return 0;
  if (typeof node === 'string' || Array.isArray(node)) {
    const code = typeof node === 'string' ? node : node[0];
    const title = typeof node === 'string' ? titles.get(code) : words(node[1], node[2]);
    if (!title) throw new Error(`no title for ${code}`);
    if (inAppMenu && !appMenu.includes(`"${code}"`) && code !== 'toggle-undo-history-panel') throw new Error(`${code} is not in appmenumodel.cpp`);
    const item = { c: code, en: title.en, pt: title.pt };
    if (checkable.has(code)) item.check = 1;
    const k = shortcuts.get(SHORTCUT_OF[code] ?? code);
    if (k) item.k = k;
    menuX.set(item, title.x);
    return item;
  }
  const [ctx, en] = node.t;
  if (inAppMenu && !appMenu.includes(`"${en}"`)) throw new Error(`menu "${en}" is not in appmenumodel.cpp`);
  const title = words(ctx, en);
  const item = { c: node.id, en, pt: title.pt };
  menuX.set(item, title.x);
  item.sub = node.items === 'recent' ? 'recent' : node.items.map((child) => build(child, inAppMenu));
  return item;
}
/** Each menu item's title in the other languages, kept out of menuData.ts. */
const menuX = new Map();
const data = MENUS.map((node) => build(node));

// The playback toolbar's "Playback settings" menu, as PlaybackToolBarModel::updateActions builds it with the toolbar
// docked (src/playback/qml/MuseScore/Playback/playbacktoolbarmodel.cpp, the lists in playbackuiactions.cpp).
const toolbarModel = readFileSync(join(ms, 'src/playback/qml/MuseScore/Playback/playbacktoolbarmodel.cpp'), 'utf8');
for (const text of ['"Playback settings"', '"MIDI input pitch"']) {
  if (!toolbarModel.includes(text)) throw new Error(`${text} is not in playbacktoolbarmodel.cpp`);
}
const playbackSettings = [
  'midi-on',
  sub('menu-midi-input-pitch', 'notation', 'MIDI input pitch', ['midi-input-written-pitch', 'midi-input-sounding-pitch']),
  '-', 'repeat', 'play-chord-symbols', 'toggle-hear-playback-when-editing', 'pan', 'countin', '-', 'loop-in', 'loop-out',
].map((node) => build(node, false));

// The note input toolbar (item L9c): its buttons and their order, as NotationUiActions::defaultNoteInputBarConfig
// lists them (src/notationscene/internal/notationuiactions.cpp; the ones it shows, "" a separator), then the "Add"
// button (NoteInputBarModel::makeAddItem); and the menus of its tuplet button and of "Add" (makeTupletItems,
// makeAddItems), each checked against noteinputbarmodel.cpp.
const uiActionsSource = readFileSync(join(ms, 'src/notationscene/internal/notationuiactions.cpp'), 'utf8');
const barStart = uiActionsSource.indexOf('NotationUiActions::defaultNoteInputBarConfig()');
const barConfig = uiActionsSource.slice(barStart, uiActionsSource.indexOf('};', barStart));
// Item L9r7: all of them, the hidden ones too, which "Customize toolbar" shows (NoteInputBarCustomiseModel)
const noteInputBarConfig = [...barConfig.matchAll(/\{\s*"([^"]*)"\s*,\s*(true|false)\s*\}/g)].map((m) => [m[1], m[2] === 'true']);
const noteInputBar = noteInputBarConfig.filter(([, show]) => show).map(([code]) => (code ? code : 0));
if (noteInputBar.length < 30 || !noteInputBar.includes('pad-note-4')) throw new Error('defaultNoteInputBarConfig was not found');
const barModel = readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/noteinputbarmodel.cpp'), 'utf8');
const NOTE_INPUT_MENUS = [
  // (item L9r7: the hidden cross-staff beaming button, with makeCrossStaffBeamingItems' menu)
  sub('cross-staff-beaming', 'action', 'Cross-staff beaming', ['move-up', 'move-down']),
  sub('tuplet', 'action', 'Tuplet', ['duplet', 'triplet', 'quadruplet', 'quintuplet', 'sextuplet', 'septuplet', 'octuplet', 'nonuplet', 'tuplet-dialog']),
  sub('add', 'global', 'Add', [
    sub('add-notes', 'notation', 'Notes', ['note-c', 'note-d', 'note-e', 'note-f', 'note-g', 'note-a', 'note-b', '-', 'chord-c', 'chord-d', 'chord-e', 'chord-f', 'chord-g', 'chord-a', 'chord-b']),
    sub('add-intervals', 'notation', 'Intervals', [
      'interval1', 'interval2', 'interval3', 'interval4', 'interval5', 'interval6', 'interval7', 'interval8', 'interval9', 'interval10', '-',
      'interval-2', 'interval-3', 'interval-4', 'interval-5', 'interval-6', 'interval-7', 'interval-8', 'interval-9', 'interval-10',
    ]),
    sub('add-measures', 'notation', 'Measures', [
      'insert-measure', 'append-measure', '-', 'insert-measures', 'insert-measures-after-selection', '-', 'insert-measures-at-start-of-score', 'append-measures',
    ]),
    sub('add-frames', 'notation', 'Frames', [
      'insert-hbox', 'insert-vbox', 'insert-textframe', 'insert-fretframe', '-',
      sub('add-frames-append', 'notation', 'Insert at end of score', ['append-hbox', 'append-vbox', 'append-textframe', 'append-fretframe']),
    ]),
    sub('add-text', 'notation', 'Text', [
      'title-text', 'subtitle-text', 'composer-text', 'poet-text', 'part-text', '-', 'system-text', 'staff-text', 'add-dynamic',
      'expression-text', 'rehearsalmark-text', 'instrument-change-text', 'fingering-text', '-', 'sticking-text', 'chord-text',
      'roman-numeral-text', 'nashville-number-text', 'lyrics', 'figured-bass', 'tempo',
    ]),
    sub('add-lines', 'notation', 'Lines', ['add-slur', 'add-hairpin', 'add-hairpin-reverse', 'add-8va', 'add-8vb', 'add-noteline']),
    sub('add-chords', 'notation', 'Chords and fretboard diagrams', [
      'chord-text', 'add-fretboard-diagram', '-', ['insert-fretframe', 'notation', 'Fretboard diagram legend'],
    ]),
  ]),
];
for (const text of ['makeMenuItem("tuplet-dialog")', 'makeMenuItem("move-down")', 'TranslatableString("global", "Add")', 'TranslatableString("notation", "Chords and fretboard diagrams")',
  'makeMenuItem("add-noteline")', 'makeMenuItem("insert-fretframe", TranslatableString("notation", "Fretboard diagram legend"))']) {
  if (!barModel.includes(text)) throw new Error(`${text} is not in noteinputbarmodel.cpp`);
}
const noteInputMenus = NOTE_INPUT_MENUS.map((node) => build(node, false));

// Item L10i: the score's context menu (NotationContextMenuModel, notationcontextmenumodel.cpp): each item by a name, the
// action's own title or the one the model gives it, and its submenus' titles (their items are the page's, by the kind of
// element: makeItemsByElementType). Each checked in notationcontextmenumodel.cpp.
const contextModel = readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/notationcontextmenumodel.cpp'), 'utf8');
const CONTEXT_ACTIONS = [
  'action://notation/cut', 'action://notation/copy', 'action://notation/paste', 'notation-swap', 'action://notation/delete', 'time-delete',
  'customize-kit', 'staff-properties', 'measure-properties', 'edit-element', 'edit-style', 'page-settings', 'load-style',
  'staff-text-properties', 'system-text-properties', 'time-signature-properties', 'add-fretboard-diagram', 'realize-chord-symbols',
  'select-similar', 'select-similar-staff', 'select-similar-range', 'select-dialog', 'change-instrument', 'frame-text', 'title-text',
  'subtitle-text', 'composer-text', 'poet-text', 'part-text', 'add-image', 'toggle-snap-to-previous', 'toggle-snap-to-next',
];
const CONTEXT_TITLED = {
  'clear-measures': ['action://notation/delete', 'notation', 'Clear measures'],
  'delete-measures': ['time-delete', 'notation', 'Delete measures'],
  'create-system': ['make-into-system', 'notation', 'Create system from selection'],
  'insert-after': ['insert-measures-after-selection', 'notation', 'After selection…'],
  'insert-before': ['insert-measures', 'notation', 'Before selection…'],
  'insert-start': ['insert-measures-at-start-of-score', 'notation', 'At start of score…'],
  'insert-end': ['append-measures', 'notation', 'At end of score…'],
  'to-prev-system': ['move-measure-to-prev-system', 'notation', 'To previous system'],
  'to-next-system': ['move-measure-to-next-system', 'notation', 'To next system'],
  hide: ['action://notation/delete', 'notation', 'Hide'],
  'add-chord-symbol': ['chord-text', 'notation', 'Add c&hord symbol'],
};
const CONTEXT_SUBMENUS = { 'insert-measures': 'Insert measures', 'move-measures': 'Move measures', select: 'Select', add: 'Add' };
for (const code of CONTEXT_ACTIONS) {
  if (!contextModel.includes(`makeMenuItem("${code}"`)) throw new Error(`${code} is not in notationcontextmenumodel.cpp`);
}
for (const [, , en] of Object.values(CONTEXT_TITLED)) {
  if (!contextModel.includes(`TranslatableString("notation", "${en}")`)) throw new Error(`"${en}" is not in notationcontextmenumodel.cpp`);
}
for (const en of Object.values(CONTEXT_SUBMENUS)) {
  if (!contextModel.includes(`makeMenu(TranslatableString("notation", "${en}")`)) throw new Error(`menu "${en}" is not in notationcontextmenumodel.cpp`);
}
// (its items show every key of their action, the notation's Cut, Copy, Paste and Delete the app-wide ones':
// AbstractMenuModel::makeMenuItem takes the action's shortcuts)
const contextMenu = {
  ...Object.fromEntries(CONTEXT_ACTIONS.map((code) => {
    const item = build(code, false);
    const k = allShortcuts.get(KEY_OF[code] ?? code);
    if (k) item.k = k;
    return [code, item];
  })),
  ...Object.fromEntries(Object.entries(CONTEXT_TITLED).map(([name, node]) => [name, build(node, false)])),
  ...Object.fromEntries(Object.entries(CONTEXT_SUBMENUS).map(([name, en]) => [`menu-${name}`, build(sub(`menu-${name}`, 'notation', en, []), false)])),
};

// Item L10g3: the actions of the palettes' cells, as NotationActionController::init registers them (each checked there)
const CELL_ACTIONS = [
  'add-turn', 'add-turn-inverted', 'add-turn-slash', 'add-turn-up', 'add-turn-inverted-up', 'add-trill', 'add-short-trill',
  'add-mordent', 'add-haydn', 'add-tremblement', 'add-prall-mordent', 'add-shake', 'add-shake-muffat', 'add-tremblement-couperin',
  'add-up-bow', 'add-down-bow',
  'acciaccatura', 'appoggiatura', 'grace4', 'grace16', 'grace32', 'grace8after', 'grace16after', 'grace32after',
  'beam-auto', 'beam-none', 'beam-break-left', 'beam-break-inner-8th', 'beam-break-inner-16th', 'beam-join',
  'add-brackets', 'add-braces', 'add-parentheses', 'clef-violin', 'clef-bass',
  'sharp2-post', 'sharp-post', 'nat-post', 'flat-post', 'flat2-post',
  'standard-bend', 'pre-bend', 'grace-note-bend', 'slight-bend', 'dive', 'pre-dive', 'dip', 'scoop',
];
{
  const controller = readFileSync(join(ms, 'src/notationscene/internal/notationactioncontroller.cpp'), 'utf8');
  for (const code of CELL_ACTIONS) {
    if (!controller.includes(`registerAction("${code}",`)) throw new Error(`${code} is not registered in notationactioncontroller.cpp`);
  }
}

// The actions the toolbars, the panels' rail and the status bar show, and the commands the page runs by their
// shortcut (File > Save, Save as, Save a copy), by the code MuseScore gives them.
const TOOLBAR = [
  'play', 'play-from-selection', 'rewind', 'loop', 'metronome', 'action://notation/undo', 'action://notation/redo', 'print', 'file-export', 'file-new',
  'file-open', 'file-close', 'note-input', 'pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1', 'pad-dot',
  'pad-rest', 'sharp', 'flat', 'nat', 'tie', 'add-slur', 'add-sforzato', 'add-tenuto', 'add-marcato', 'triplet',
  'voice-1', 'voice-2', 'voice-3', 'voice-4', 'zoomin', 'zoomout', 'toggle-palettes', 'toggle-instruments', 'inspector',
  'toggle-selection-filter', 'toggle-undo-history-panel', 'toggle-mixer', 'toggle-piano-keyboard', 'toggle-navigator', 'toggle-timeline', 'toggle-braille-panel', 'toggle-percussion-panel', 'clear-recent', 'zoom100', 'fullscreen',
  'file-save', 'file-save-as', 'file-save-a-copy',
  // The selection's keys (item L5j2: NotationActionController)
  'notation-move-right', 'notation-move-left', 'notation-move-right-quickly', 'notation-move-left-quickly', 'up-chord',
  'down-chord', 'top-chord', 'bottom-chord', 'first-element', 'last-element', 'next-element', 'prev-element',
  'next-segment-element', 'prev-segment-element', 'select-next-chord', 'select-prev-chord', 'select-next-measure',
  'select-prev-measure', 'select-staff-above', 'select-staff-below', 'select-begin-line', 'select-end-line',
  'select-begin-score', 'select-end-score', 'notation-select-all',
  // The note input toolbar's buttons (item L9c), and the keys of note input: the letters (Add > Notes), the durations
  // the toolbar does not show, and Delete
  ...noteInputBarConfig.map(([code]) => code).filter((code) => code),
  'note-c', 'note-d', 'note-e', 'note-f', 'note-g', 'note-a', 'note-b', 'note-breve', 'note-longa', 'action://notation/delete',
  // Item L9d: the rest (0), the pitch (the arrows up and down, and with Ctrl an octave) and the notes added to the chord
  // (Shift and the letter, Add > Notes)
  'rest', 'pitch-up', 'pitch-down', 'pitch-up-octave', 'pitch-down-octave', 'chord-c', 'chord-d', 'chord-e', 'chord-f', 'chord-g',
  'chord-a', 'chord-b',
  // Item L9e: the duration doubled and halved (W and Q)
  'double-duration', 'half-duration',
  // Item L9f: the tuplets (Ctrl+2 to Ctrl+9; the triplet is the toolbar's already)
  'duplet', 'quadruplet', 'quintuplet', 'sextuplet', 'septuplet', 'octuplet', 'nonuplet',
  // Item L9g: cut, copy and paste (Ctrl+X, Ctrl+C and Ctrl+V)
  'action://notation/cut', 'action://notation/copy', 'action://notation/paste',
  // Item L9r: the intervals (Alt+number, Add > Intervals), flip (X), the enharmonic spellings (J and Ctrl+J) and repeat (R);
  // the four articulations are the toolbar's already
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, -2, -3, -4, -5, -6, -7, -8, -9, -10].map((n) => `interval${n}`),
  'flip', 'enh-both', 'enh-current', 'repeat-sel',
  // Item L10h: the visibility (V)
  'toggle-visible',
  // Item L10h4: the Measures section's, by their keys (Alt+Up, Alt+Down, Alt+L and Alt+S)
  'move-measure-to-prev-system', 'move-measure-to-next-system', 'toggle-system-lock', 'make-into-system',
  // Item L10k: the breaks (Return and Ctrl+Return; the section break has no key) and the system locks (Alt+Return and
  // Ctrl+Alt+L), which no menu has
  'system-break', 'page-break', 'section-break', 'apply-system-lock', 'toggle-score-lock',
  // Item L9r2: the other note input methods (M, Ctrl+Shift+I; the others have no key, and their buttons are hidden in
  // the toolbar's default configuration), Insert/overwrite (Ctrl+I), the real-time advance (Enter on the number pad)
  // and the notes inserted (Ctrl+Shift and the letter)
  'note-input-rhythm', 'note-input-repitch', 'note-input-realtime-auto', 'note-input-realtime-manual', 'note-input-timewise',
  'toggle-insert-mode', 'realtime-advance', 'insert-c', 'insert-d', 'insert-e', 'insert-f', 'insert-g', 'insert-a', 'insert-b',
  // Item L9r3: the other actions on notes (the tie to a chord, Alt++; laissez vibrer; the double, triple and quadruple
  // dots; Shift+W and Shift+Q; Alt+W; Alt+X; Shift+X; Ctrl+Shift+Del; Alt+Shift+Up and Down; the alterations kept and the
  // semitones, without a key; Ctrl+Shift+Up and Down; Ctrl+Alt+0 and Ctrl+Alt+-)
  'chord-tie', 'lv', 'pad-dot2', 'pad-dot3', 'pad-dot4', 'inc-duration-dotted', 'dec-duration-dotted', 'extend-to-next-note',
  'flip-horizontally', 'mirror-note', 'full-measure-rest', 'pitch-up-diatonic', 'pitch-down-diatonic', 'pitch-up-diatonic-alterations',
  'pitch-down-diatonic-alterations', 'transpose-up', 'transpose-down', 'move-up', 'move-down', 'voice-assignment-all-in-instrument',
  'voice-assignment-all-in-staff',
  // Item L9r4: paste half and double duration (Ctrl+Shift+Q and Ctrl+Shift+W), paste special (no key, in no menu) and swap
  // with the clipboard (Ctrl+Shift+X)
  'notation-paste-half', 'notation-paste-double', 'notation-paste-special', 'notation-swap',
  // Item L9r5: the tablature's keys (the frets 0 to 13, registered up to MAX_FRET; the strings; its durations and rest)
  ...Array.from({ length: 14 }, (_, n) => `fret-${n}`), 'string-above', 'string-below',
  ...['1', '2', '4', '8', '16', '32', '64', '128', '256', '512', '1024'].map((n) => `pad-note-${n}-TAB`), 'rest-TAB',
  // Item L10c2: the formatting of the text edited (Ctrl+B, Ctrl+I and Ctrl+U; the others have no key)
  'text-b', 'text-i', 'text-u', 'text-s', 'text-sub', 'text-sup',
  // Item L10c4: Insert special characters (Shift+F2, the text edited's; the Properties panel's button)
  'show-keys',
  // Item L10f: the chord symbols (Ctrl+K) and the figured bass (Ctrl+G), and the keys that move between them
  'chord-text', 'figured-bass', 'next-word', 'next-text-element', 'prev-text-element', 'next-beat-TEXT', 'prev-beat-TEXT',
  ...['longa', 'breve', '1', '2', '4', '8', '16', '32', '64'].map((n) => `advance-${n}`),
  // Item L10e: the keys of the lyric edited (-, Shift+-, Return, Down and Up)
  'next-syllable', 'add-melisma', 'add-lyric-verse', 'next-lyric-verse', 'prev-lyric-verse',
  // Item L10g2: the palettes' search (Ctrl+F9) and the cell chosen applied (PaletteRootModel)
  'palette-search', 'apply-current-palette-element',
  // Item L10g3: the actions of the palettes' cells (the ornaments, the bowings, the grace notes, the beams, the
  // brackets, the two clefs, the accidentals after and the guitar bends; NotationActionController::init): their keys
  // (/, Shift+9, Alt+B and Ctrl+Alt+B) and the ones a user gives the others
  ...CELL_ACTIONS,
  // Item L10i: select similar (no key; a user's may be given); the context menu's own (Shift+F10) is below, untitled there
  'select-similar', 'select-similar-staff', 'select-similar-range',
  // Item L10i6: the other navigation keys (NotationActionController and NotationViewInputController; only Shift+L, PgUp,
  // PgDown, Ctrl+PgUp, Ctrl+PgDown, Home and End have one, the others a user's may be given)
  'next-track', 'prev-track', 'next-frame', 'prev-frame', 'next-system', 'prev-system', 'top-staff', 'empty-trailing-measure',
  'get-location', 'scr-prev', 'scr-next', 'page-prev', 'page-next', 'page-top', 'page-end',
  // Item L10m: the status bar's Concert pitch and the zoom list's fits (NotationStatusBarModel)
  'concert-pitch', 'zoom-page-width', 'zoom-whole-page', 'zoom-two-pages',
  // Item L10m2: the status bar's view modes (NotationStatusBarModel's ALL_VIEW_MODE_MAP but the developers' Floating)
  'view-mode-page', 'view-mode-continuous', 'view-mode-single',
].filter((code, index, list) => list.indexOf(code) === index);
const actionX = {};
const actions = Object.fromEntries(
  TOOLBAR.map((code) => {
    const title = titles.get(code);
    if (!title) throw new Error(`no title for ${code}`);
    const item = { en: title.en, pt: title.pt };
    const k = shortcuts.get(KEY_OF[code] ?? code);
    if (k) item.k = k;
    actionX[code] = title.x;
    return [code, item];
  }),
);
// (item L10m: the status bar's zoom list titles its fits by zoomTypeTitle, notationtypes.h, under codes of the page's)
for (const [code, ctx, en] of [['customize-toolbar', 'notation', 'Customize toolbar'], ['playback-settings', 'action', 'Playback settings'], ['notation-context-menu', 'notation/timeline', 'Context menu'],
  ['zoom-type-page-width', 'notation', 'Page width'], ['zoom-type-whole-page', 'notation', 'Whole page'], ['zoom-type-two-pages', 'notation', 'Two pages'],
  // (item L10m2: the status bar titles either continuous view so, NotationStatusBarModel::currentViewMode)
  ['view-mode-continuous-any', 'notation', 'Continuous view']]) {
  const title = words(ctx, en);
  actions[code] = { en, pt: title.pt, ...(shortcuts.get(code) && { k: shortcuts.get(code) }) };
  actionX[code] = title.x;
}

// Edit > Undo and Redo with the name of the change, as AppMenuModel::updateUndoRedoItems titles them, and the names of
// the changes the engine makes (the actionName of each undoable change, TranslatableString("undoableAction", …)).
const UNDOABLE = ['Add/remove parts', 'Rename part', 'Reset part', 'Hide instrument', 'Show instrument', 'Hide staff', 'Show staff', 'Add staff',
  'Move instruments', 'Move staves', 'Remove instruments', 'Remove staves', 'Add instrument',
  // The Layout panel's settings (item L5l4): NotationParts, and the two settings models of the popups
  'Set instrument name', 'Set abbreviated instrument name', 'Change instrument settings', 'Reset instrument formatting', 'Set staff type',
  'Edit staff properties', 'Change staff settings', 'Show voice %1', 'Hide voice %1', 'Add linked staff',
  // The system markings (item L5l5): NotationParts, and the model of their popup
  'Add system markings', 'Remove system markings', 'Move system markings', 'Add system object layer below the bottom staff',
  'Remove system object layer below the bottom staff', 'Make system marking(s) visible', 'Make system marking(s) invisible',
  // The Instruments dialog (item L5l6): NotationParts::setParts and replaceInstrument
  'Add/remove instruments', 'Replace instrument',
  // The Layout panel's "More options" > "Instrument ordering" (item L5l9): NotationParts::setScoreOrder
  'Set score order',
  // The Braille panel's six-key input and Delete (item L3f2): NotationNoteInput, NotationInteraction, NotationBraille
  // and the engraving's Score::cmdEnterRest
  'Enter note', 'Add note to chord', 'Enter rest', 'Add tuplet', 'Double note input duration', 'Halve note input duration',
  'Change pitch', 'Change vertical position', 'Increase duration', 'Decrease duration', 'Delete', 'Add tie', 'Add slur',
  'Add long slur',
  // The actions that write the score (item L9a): NotationNoteInput::padNote and NotationInteraction::toggleDotsForSelection
  'Pad note', 'Toggle augmentation dots',
  // Item L9d: NotationInteraction::toggleAccidentalForSelection and changeSelectedElementsVoice
  'Toggle accidental', 'Change voice',
  // Item L9e: Score::cmdToggleTie, a tie taken off the selection
  'Remove tie',
  // Item L9g: NotationInteraction::pasteSelection (a cut is a copy and "Delete")
  'Paste',
  // Item L9h: NotationNoteInput::removeNote, the right button in note input (putNote is "Enter note")
  'Delete note',
  // Item L9r: NotationInteraction::addIntervalToSelectedNotes, toggleArticulationForSelection, flipSelection,
  // changeEnharmonicSpelling and repeatSelection
  'Add interval', 'Toggle articulation', 'Flip direction', 'Change enharmonic spelling', 'Repeat selection',
  // Item L9r2: NotationNoteInput::addNote with NoteAddingMode::InsertChord, and NotationMidiInput::doRealtimeAdvance
  'Insert note', 'Realtime advance',
  // Item L9r3: Score::cmdToggleLaissezVib, NotationInteraction (extendToNextNote, flipSelectionHorizontally,
  // transposeDiatonicAlterations, transposeSemitone, moveChordRestToStaff, changeSelectedElementsVoiceAssignment) and
  // NotationActionController (mirror-note and full-measure-rest)
  'Toggle laissez vibrer', 'Extend to next note', 'Flip horizontally', 'Mirror notehead', 'Enter full-measure rest',
  'Transpose diatonically', 'Transpose semitone', 'Move chord/rest to staff', 'Change voice assignment',
  // Item L9r5: NotationInteraction::addFret (the frets of the tablature)
  'Enter note at fret %1',
  // Item L9r6: NotationInteraction::moveLyrics and nudge (the arrows on a lyric, a text or an articulation)
  'Move lyrics', 'Nudge element',
  // Item L9r12: the grips (handleKeyPress, nudgeAnchors, and startDrag with one element: its plural, n 1)
  'Keystroke edit', 'Nudge', 'Drag element(s)',
  // Item L9r17: NotationParts::replaceDrumset (the Percussion panel's Layout menu, Edit layout and each pad's menu)
  'Edit drumset',
  // Item L10b: NotationInteraction::addBoxes (the frames; the measures are COUNTED_UNDOABLE's), splitSelectedMeasure,
  // joinSelectedMeasures, removeSelectedRange, removeEmptyTrailingMeasures and addImageToItem
  'Add horizontal frame', 'Add vertical frame', 'Add text frame', 'Add fretboard diagram legend', 'Split measure', 'Join measures',
  'Delete range', 'Remove empty trailing measures', 'Add image',
  // Item L10g (and L10c4's text-insert): NotationInteraction::applyPaletteElement, with the element's type (UNDO_TYPES)
  'Apply palette element: %1',
  // Item L10g4: NotationInteraction::dropSingle (a cell dragged to the score), with the element's type too
  'Drop element: %1',
  // Item L10g3: the actions of the palettes' cells (NotationInteraction's toggleOrnament, addGraceNotesToSelectedNotes,
  // addBeamToSelectedChordRests, addBracketsToSelection, insertClef, changeAccidental and addGuitarBend)
  'Toggle ornament', 'Add grace note', 'Set beam type', 'Add brackets', 'Add braces', 'Add parentheses', 'Add clef', 'Add accidental',
  'Enter guitar bend',
  // Item L10d: NotationInteraction::addHairpinsToSelection, addOttavaToSelection and addAnchoredLineToSelectedNotes
  'Add hairpin', 'Add ottava', 'Add note-anchored line',
  // Item L10f: NotationInteraction::addFiguredBass, addFretboardDiagram, realizeSelectedChordSymbols and the navigation of
  // the chord symbols and of the figured bass
  'Add figured bass', 'Add fretboard diagram', 'Add chord symbol to fretboard diagram', 'Realize chord symbols',
  'Navigate to next chord symbol', 'Navigate to chord symbol', 'Navigate to next figured bass', 'Navigate to figured bass',
  // Item L10f2: FretCanvas
  'Edit fretboard diagram', 'Clear fretboard diagram',
  // Item L10h4: the Properties panel's (AbstractInspectorModel, where "Edit %1" and "Reset %1" have a property's name,
  // propertiesData.ts's PROPERTY_NAMES; the Measures and Empty staves sections), and the visibility's
  'Edit %1', 'Reset %1', 'Edit style', 'Load style', 'Change voice', 'Make element(s) visible', 'Make element(s) invisible', 'Toggle visible',
  'Toggle automatic placement', 'Move measure to previous system', 'Move measure to next system', 'Lock/unlock selected system(s)',
  'Create system from selection', 'Hide empty staves', 'Show empty staves', 'Reset empty staves visibility',
  // Item L10h5: the properties dialogs (EditStaff's prefer sharps or flats too: NotationParts::setPartSharpFlat)
  'Edit measure properties', 'Edit staff text properties', 'Edit time signature properties', 'Set sharps/flats no preference',
  'Set prefer flats', 'Set prefer sharps', 'Set sharps/flats automatic',
  // Item L10e: NotationInteraction::addText (Add > Text, which the Undo button showed in English since item L10c), and
  // the lyrics' (navigateToLyrics, navigateToNextSyllable, addMelisma, navigateToLyricsVerse and addLyricsVerse)
  'Add text', 'Navigate to lyrics', 'Navigate to next syllable', 'Add partial lyrics dash', 'Enter lyrics extension line',
  'Navigate to verse', 'Add lyrics verse',
  // Item L10i8 (HarpPedalPopupModel, which showed in English) and item L10i10 (StringTuningsSettingsModel)
  'Edit harp pedal diagram', 'Load string tunings preset', 'Set number of strings', 'Set string tuning',
  // Item L10k: the breaks, the system locks, Format's layout (NotationInteraction) and Page settings (PageSettings)
  'Toggle layout break', 'Apply system lock to selection', 'Lock/unlock all systems', 'Measures per system', 'Increase layout stretch',
  'Decrease layout stretch', 'Reset layout stretch', 'Reset text style overrides', 'Reset beams', 'Reset shapes and positions',
  'Reset to default layout', 'Edit page settings',
  // Item L10l: Tools (NotationInteraction: transpose, swapVoices, explode, implode, the slashes, the spellings, regroup)
  'Transposition', 'Swap voices', 'Explode', 'Implode', 'Fill with slashes', 'Toggle rhythmic slash notation',
  'Optimize enharmonic spelling', 'Respell pitches with sharps', 'Respell pitches with flats', 'Regroup rhythms',
  'Resequence rehearsal marks',
  // Item L10m: NotationActionController::toggleConcertPitch
  'Display concert pitch', 'Display transposed',
  // Item L10o: NotationProject::setMetaInfo (File > Project properties)
  'Edit project properties',
  // Item L10q: apiv1::Score::startCmd without a name (a plugin's change)
  'Plugin edit'];
// Item L10b: the names with a count (TranslatableString("undoableAction", "Add %Ln measure(s)", nullptr, count), a
// <message numerus="yes">): every plural form of each translation, as Qt's tr picks one by the count (undoTitle on the
// page); a language without a translation has the source's text, its %Ln the count
const COUNTED_UNDOABLE = ['Add %Ln measure(s)', 'Delete %Ln measure(s)'];
// Item L10i11: the staff visibility popup's (EmptyStavesVisibilityModel, in the context "notation/staffvisibilitypopup";
// %1 a part's or a staff's name)
const STAVES_POPUP = 'notation/staffvisibilitypopup';
const STAVES_UNDOABLE = ['Change part visibility: %1', 'Change staff visibility: %1', 'Reset all staff visibility'];
const stavesPopupSource = readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/elementpopups/staffvisibilitypopupmodel.cpp'), 'utf8');
for (const name of STAVES_UNDOABLE) {
  if (!stavesPopupSource.includes(`TranslatableString("${STAVES_POPUP}", "${name}")`)) throw new Error(`"${name}" is not in staffvisibilitypopupmodel.cpp`);
}
// Item L10i12: the partial tie popup's (TieJumpPointList::toggleJumpPoint and PartialTiePopupModel::onClosed, in the
// context "engraving")
const TIE_UNDOABLE = ['Toggle partial tie', 'Remove partial tie'];
const tieUndoSource = readFileSync(join(ms, 'src/engraving/dom/tiejumppointlist.cpp'), 'utf8')
  + readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/elementpopups/partialtiepopupmodel.cpp'), 'utf8');
for (const name of TIE_UNDOABLE) {
  if (!tieUndoSource.includes(`TranslatableString("engraving", "${name}")`)) throw new Error(`"${name}" is not in the partial tie's files`);
}
const settingsModels = 'src/instrumentsscene/qml/MuseScore/InstrumentsScene/internal';
const notationSrc = [
  ...['masternotation.cpp', 'excerptnotation.cpp', 'notationparts.cpp', 'notationnoteinput.cpp', 'notationinteraction.cpp', 'notationmidiinput.cpp'].map((file) =>
    join('src/notation/internal', file),
  ),
  'src/braille/internal/notationbraille.cpp',
  // (item L10j: load-style)
  'src/notation/internal/notationstyle.cpp',
  // (item L9r3: mirror-note and full-measure-rest)
  'src/notationscene/internal/notationactioncontroller.cpp',
  'src/engraving/editing/edit.cpp',
  // (item L10h5: the properties dialogs)
  'src/notationscene/widgets/measureproperties.cpp',
  'src/notationscene/widgets/stafftextpropertiesdialog.cpp',
  'src/palette/widgets/timesignaturepropertiesdialog.cpp',
  // (item L10k: Page settings)
  'src/notationscene/widgets/pagesettings.cpp',
  // (item L10o: Project properties)
  'src/project/internal/notationproject.cpp',
  // (item L10q: a plugin's change)
  'src/engraving/api/v1/score.cpp',
  // (items L10i8 and L10i10: the element popups' models)
  ...['harppedalpopupmodel.cpp', 'stringtuningssettingsmodel.cpp'].map((file) => join('src/notationscene/qml/MuseScore/NotationScene/elementpopups', file)),
  // (item L10f2: FretCanvas's "Edit fretboard diagram" and "Clear fretboard diagram")
  ...['abstractinspectormodel.cpp', 'inspectormodelwithvoiceandpositionoptions.cpp', 'general/generalsettingsmodel.cpp', 'emptystaves/emptystavesvisiblitysettingsmodel.cpp',
    'notation/fretdiagrams/internal/fretcanvas.cpp'].map((file) =>
    join('src/inspector/qml/MuseScore/Inspector', file),
  ),
  ...['instrumentsettingsmodel.cpp', 'staffsettingsmodel.cpp', 'systemobjectslayersettingsmodel.cpp'].map((file) => join(settingsModels, file)),
].map((file) => readFileSync(join(ms, file), 'utf8')).join('');
for (const name of [...UNDOABLE, ...COUNTED_UNDOABLE]) {
  // (item L9r12: a name with a number, "Drag element(s)", has more arguments)
  const call = `TranslatableString("undoableAction", "${name}"`;
  if (!notationSrc.includes(`${call})`) && !notationSrc.includes(`${call}, nullptr, `)) throw new Error(`"${name}" is not an undoable action of the notation`);
}
for (const text of ['"Undo ‘%1’"', '"Redo ‘%1’"']) {
  if (!appMenu.includes(text)) throw new Error(`${text} is not in appmenumodel.cpp`);
}
// Item L9r12: a name with a number ("Drag element(s)", a <message numerus="yes">, which readTranslation skips) as the
// desktop shows it for one element: the first <numerusform> of each translation (en_US's in English; without one, the
// source's text)
const numerusNames = (code) => {
  const text = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
  const map = new Map();
  for (const msg of text.matchAll(/<message numerus="yes">([\s\S]*?)<\/message>/g)) {
    const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
    const first = msg[1].match(/<translation(?![^>]*(?:unfinished|obsolete|vanished))[^>]*>\s*<numerusform>([\s\S]*?)<\/numerusform>/);
    if (source && first && first[1].trim()) map.set(entity(source[1]), entity(first[1]));
  }
  return map;
};
const numerusUndo = Object.fromEntries(['en_US', 'pt_BR', ...Object.values(LOCALES)].map((code) => [code, numerusNames(code)]));
const undoName = (code, name, fallback) => numerusUndo[code].get(name) ?? fallback();
// Item L10b: each translation's plural forms (its <numerusform>s), or the source's text alone without one
const numerusForms = (code) => {
  const text = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
  const map = new Map();
  for (const msg of text.matchAll(/<message numerus="yes">([\s\S]*?)<\/message>/g)) {
    const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
    const tr = msg[1].match(/<translation(?![^>]*(?:unfinished|obsolete|vanished))[^>]*>([\s\S]*?)<\/translation>/);
    const forms = tr ? [...tr[1].matchAll(/<numerusform>([\s\S]*?)<\/numerusform>/g)].map((f) => entity(f[1])) : [];
    if (source && forms.length && forms.every((f) => f.trim())) map.set(entity(source[1]), forms);
  }
  return map;
};
const countedForms = Object.fromEntries(['en_US', 'pt_BR', ...Object.values(LOCALES)].map((code) => [code, numerusForms(code)]));
const countedName = (code, name) => countedForms[code].get(name) ?? [name];
// Item L10g: the elements' types a name puts in ("Apply palette element: %1" with EngravingItem::typeUserName, a
// TranslatableString("engraving", "Clef(s)", nullptr, 1) of typesconv.cpp): their form for one, in each language
const typesSource = readFileSync(join(ms, 'src/engraving/types/typesconv.cpp'), 'utf8');
const UNDO_TYPES = [...new Set([...typesSource.matchAll(/TranslatableString\("engraving",\s*"([^"]+)",\s*nullptr,\s*1\)/g)].map((m) => m[1]))];
if (UNDO_TYPES.length < 80 || !UNDO_TYPES.includes('Clef(s)')) throw new Error(`typesconv.cpp: ${UNDO_TYPES.length} types`);
const undoTitles = {
  undo: { en: 'Undo ‘%1’', pt: ptOf('action', 'Undo ‘%1’') },
  redo: { en: 'Redo ‘%1’', pt: ptOf('action', 'Redo ‘%1’') },
  names: Object.fromEntries([
    ...UNDOABLE.map((name) => [name, { en: undoName('en_US', name, () => name), pt: undoName('pt_BR', name, () => ptOf('undoableAction', name)) }]),
    ...STAVES_UNDOABLE.map((name) => [name, { en: name, pt: ptOf(STAVES_POPUP, name) }]),
    ...TIE_UNDOABLE.map((name) => [name, { en: name, pt: ptOf('engraving', name) }]),
  ]),
  counted: Object.fromEntries(COUNTED_UNDOABLE.map((name) => [name, { en: countedName('en_US', name), pt: countedName('pt_BR', name) }])),
  types: Object.fromEntries(UNDO_TYPES.map((name) => [name, { en: undoName('en_US', name, () => name), pt: undoName('pt_BR', name, () => name) }])),
};
const undoX = mapX((l) => ({
  undo: xOf('action', 'Undo ‘%1’')[l],
  redo: xOf('action', 'Redo ‘%1’')[l],
  names: Object.fromEntries([
    ...UNDOABLE.map((name) => [name, undoName(LOCALES[l], name, () => xOf('undoableAction', name)[l])]),
    ...STAVES_UNDOABLE.map((name) => [name, xOf(STAVES_POPUP, name)[l]]),
    ...TIE_UNDOABLE.map((name) => [name, xOf('engraving', name)[l]]),
  ]),
  counted: Object.fromEntries(COUNTED_UNDOABLE.map((name) => [name, countedName(LOCALES[l], name)])),
  types: Object.fromEntries(UNDO_TYPES.map((name) => [name, undoName(LOCALES[l], name, () => name)])),
}));
const actionsText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The titles (en, pt, with & before the letter that opens it from the keyboard) and shortcuts (k) of the actions
// on the toolbars, the panels' rail and the status bar, and of the commands run by their shortcut.
export const ACTIONS: Record<string, { en: string; pt: string; k?: string }> = ${JSON.stringify(actions)};

/** The note input toolbar's buttons in order, each with whether it is shown, "" a separator
 *  (NotationUiActions::defaultNoteInputBarConfig, which "Customize toolbar" changes); "Add" comes after those shown. */
export const NOTE_INPUT_BAR: [string, boolean][] = ${JSON.stringify(noteInputBarConfig)};

/** Item L10g3: the actions of the palettes' cells by their codes (NotationActionController::init), which the engine
 *  runs (leve_action) */
export const CELL_ACTIONS: string[] = ${JSON.stringify(CELL_ACTIONS)};

/** Undo and Redo with the name of the change (%1), and the names of the changes the engine undoes (by their English
 *  name, as the engine gives them). */
export const UNDO_TITLES: {
  undo: { en: string; pt: string };
  redo: { en: string; pt: string };
  names: Record<string, { en: string; pt: string }>;
  /** Item L10b: the names with a count (%Ln): each language's plural forms (Qt's numerus), picked by the count */
  counted: Record<string, { en: string[]; pt: string[] }>;
  /** Item L10g: the elements' types a name puts in ("Apply palette element: %1"), their form for one */
  types: Record<string, { en: string; pt: string }>;
} = ${JSON.stringify(undoTitles)};
`;

// Edit > Preferences (item L4e): the dialog's pages as PreferencesModel::load lists them, and the texts of the Import
// page (ImportPreferencesPage.qml and its sections, ImportPreferencesModel), each checked against the source.
const prefsDir = join(ms, 'src/preferences/qml/MuseScore/Preferences');
const prefsModel = readFileSync(join(prefsDir, 'preferencesmodel.cpp'), 'utf8');
const pagesX = mapX(() => ({}));
const pages = [...prefsModel.matchAll(new RegExp(String.raw`makeItem\(${cString},\s*QT_TRANSLATE_NOOP\(${cString},\s*${cString}\)`, 'g'))].map((m) => {
  const title = words(unescape(m[2]), unescape(m[3]));
  for (const l of Object.keys(LOCALES)) pagesX[l][unescape(m[1])] = title.x[l];
  return { id: unescape(m[1]), en: title.en, pt: title.pt };
});
if (!pages.some((page) => page.id === 'import')) throw new Error('no Import page in preferencesmodel.cpp');
const prefsSources = ['PreferencesDialog.qml', 'importpreferencesmodel.cpp', 'internal/PreferencesButtonsPanel.qml', 'internal/ImportStyleSection.qml',
  'internal/CharsetsSection.qml', 'internal/MusicXmlSection.qml', 'internal/MidiSection.qml', 'internal/MeiSection.qml', 'internal/MnxSection.qml',
  // General, Canvas and Video (item L3g)
  'generalpreferencesmodel.cpp', 'internal/LanguagesSection.qml', 'internal/ProgramStartSection.qml', 'internal/WelcomeDialogSection.qml',
  'internal/ZoomSection.qml', 'internal/ScrollPagesSection.qml', 'internal/MiscellaneousSection.qml', 'internal/FFmpegSection.qml',
  // Score (item L3h)
  'internal/DefaultStyleSection.qml',
  // Audio & MIDI (item L3i), with the device lists' first entries (the Windows drivers')
  'internal/AudioApiSection.qml', 'internal/CommonAudioApiConfiguration.qml', 'internal/MidiDevicesSection.qml',
  'internal/PlaybackQualitySection.qml', 'internal/MixerSection.qml',
  // the Audio device's error (item L3k)
  'commonaudioapiconfigurationmodel.cpp',
  // Braille (item L3f3)
  'internal/BrailleSection.qml', 'internal/BrailleAdvancedSection.qml', 'braillepreferencesmodel.cpp',
  // Note input (item L9r7)
  'internal/NoteInput/NoteInputSection.qml', 'internal/NoteInput/MidiInputSection.qml', 'internal/NoteInput/NotePreviewSection.qml',
  'internal/NoteInput/VoiceAssignmentSection.qml', 'internal/NoteInput/FretboardDiagramsSection.qml', 'internal/NoteInput/NoteColorsSection.qml',
  // Percussion (item L9r22)
  'PercussionPreferencesPage.qml', 'percussionpreferencesmodel.cpp',
  // Shortcuts, Folders and Advanced (item L10r)
  '../../../../framework/shortcuts/qml/Muse/Shortcuts/internal/ShortcutsTopPanel.qml', '../../../../framework/shortcuts/qml/Muse/Shortcuts/internal/ShortcutsBottomPanel.qml',
  '../../../../framework/shortcuts/qml/Muse/Shortcuts/internal/ShortcutsList.qml', 'internal/AdvancedTopSection.qml', 'AdvancedPreferencesPage.qml',
  'internal/FoldersSection.qml', 'folderspreferencesmodel.cpp', '../../../../palette/internal/paletteconfiguration.cpp',
  // Appearance (item L10r2)
  'AppearancePreferencesPage.qml', 'internal/ThemesSection.qml', 'internal/AccentColorsSection.qml', 'internal/PageSection.qml', 'internal/ColorAndWallpaperSection.qml',
  // Save & publish (item L10r3: only the Auto save section)
  'internal/AutoSaveSection.qml',
  'internal/UiFontSection.qml', 'internal/UiColorsSection.qml', 'internal/ThemeAdditionalOptionsSection.qml', '../../../../framework/ui/internal/themeconverter.cpp']
  .map((file) => readFileSync(join(prefsDir, file), 'utf8'))
  .join('\n')
  .concat(prefsModel, readFileSync(join(ms, 'src/framework/global/internal/interactive.cpp'), 'utf8'), readFileSync(join(ms, 'src/notation/notationtypes.h'), 'utf8'),
    readFileSync(join(ms, 'src/framework/audio/driver/platform/win/wasapiaudiodriver.cpp'), 'utf8'),
    readFileSync(join(ms, 'src/framework/midi/internal/platform/win/winmidioutport.cpp'), 'utf8'))
  // Adjacent C string literals are one string
  .replace(/"\s*\n\s*"/g, '');
const PREFS_TEXTS = {
  title: ['preferences', 'Preferences'],
  reset: ['preferences', 'Reset preferences'],
  ok: ['global', 'OK'],
  resetButton: ['global', 'Reset'],
  resetAsk: ['appshell', 'Are you sure you want to reset preferences?'],
  resetText: ['appshell', 'This action will reset all your app preferences and delete all custom shortcuts. It will not delete any of your scores.\n\nThis action cannot be undone.'],
  styleSection: ['preferences', 'Style used for import'],
  builtInStyle: ['preferences', 'Built-in style'],
  useStyleFile: ['preferences', 'Use style file'],
  chooseStyle: ['preferences', 'Choose default style for imports'],
  styleFilter: ['preferences', 'MuseScore style file'],
  charsets: ['preferences', 'Character set used when importing binary files'],
  overtureCharset: ['preferences', 'Overture import character set'],
  musicXml: ['preferences', 'MusicXML'],
  importLayout: ['preferences', 'Import layout'],
  importBreaks: ['preferences', 'Import system and page breaks'],
  defaultFont: ['preferences', 'Apply default typeface (Edwin) to imported scores'],
  inferText: ['preferences', 'Infer text type based on content where possible'],
  midi: ['preferences', 'MIDI'],
  shortestNote: ['preferences', 'Shortest note'],
  roundTempo: ['appshell/preferences', 'Round tempos to nearest whole number'],
  mei: ['preferences', 'MEI'],
  meiLayout: ['preferences', 'Import MEI layout'],
  mnx: ['preferences', 'MNX'],
  mnxExact: ['preferences', 'Require exact schema validation'],
  mnxExactTip: ['preferences', 'Disabling this may cause errors. Try only for files that fail to import otherwise.'],
  // General (GeneralPreferencesPage.qml)
  language: ['preferences', 'Language'],
  systemDefault: ['preferences', 'System default'],
  restartRequired: ['preferences', 'Restart required'],
  programStart: ['preferences', 'Program start'],
  startEmpty: ['preferences', 'Start empty'],
  continueSession: ['preferences', 'Continue last session'],
  startNewScore: ['preferences', 'Start with new score'],
  startWithScore: ['preferences', 'Start with score'],
  welcome: ['preferences', 'Welcome screen'],
  showWelcome: ['preferences', 'Show welcome screen when MuseScore Studio launches'],
  // Canvas (CanvasPreferencesPage.qml), with the zoom types of notationtypes.h
  zoom: ['preferences', 'Zoom'],
  defaultZoom: ['preferences', 'Default zoom'],
  zoomPercentage: ['notation', 'Percentage'],
  zoomPageWidth: ['notation', 'Page width'],
  zoomWholePage: ['notation', 'Whole page'],
  zoomTwoPages: ['notation', 'Two pages'],
  mouseZoomPrecision: ['preferences', 'Mouse zoom precision'],
  scrollPages: ['preferences', 'Scroll pages'],
  horizontal: ['preferences', 'Horizontal'],
  vertical: ['preferences', 'Vertical'],
  limitScroll: ['preferences', 'Limit scroll area to page borders'],
  misc: ['preferences', 'Miscellaneous'],
  proximity: ['preferences', 'Proximity for selecting elements'],
  px: ['global', 'px'],
  // Video (VideoPreferencesPage.qml)
  videoConverter: ['preferences', 'Video converter'],
  ffmpegVersion: ['preferences', 'FFmpeg library version:'],
  ffmpegLocate: ['preferences', 'Locate existing installation'],
  ffmpegDownload: ['preferences', 'Download FFmpeg'],
  // Score (ScorePreferencesPage.qml, DefaultStyleSection.qml)
  defaultStyle: ['preferences', 'Default style'],
  scoreStyle: ['preferences/score', 'Style for full score'],
  chooseScoreStyle: ['preferences/score', 'Choose default style for full score'],
  partStyle: ['preferences', 'Style for parts'],
  choosePartStyle: ['preferences', 'Choose default style for parts'],
  // Audio & MIDI (AudioMidiPreferencesPage.qml)
  audio: ['preferences', 'Audio'],
  audioDevice: ['preferences', 'Audio device'],
  audioSystemDefault: ['audio', 'System default'],
  driverNotOpened: ['appshell/preferences', 'The driver for this device could not be opened.'],
  bufferSize: ['preferences', 'Buffer size'],
  midiInput: ['preferences', 'MIDI input'],
  midiOutput: ['preferences', 'MIDI output'],
  noDevice: ['midi', 'No device'],
  playbackQuality: ['preferences', 'Playback quality'],
  warmerSound: ['preferences', 'Use warmer instrument sound (MS Basic/SoundFont only)'],
  mixer: ['preferences', 'Mixer'],
  muteHidden: ['preferences', 'Toggle track mute by showing/hiding instruments in the Layout panel'],
  // Braille (BraillePreferencesPage.qml, BrailleSection.qml, BrailleAdvancedSection.qml, braillepreferencesmodel.cpp)
  brailleEnable: ['preferences', 'Enable/disable'],
  showBraillePanel: ['preferences', 'Show braille panel'],
  brailleAdvanced: ['preferences', 'Advanced options'],
  brailleTable: ['preferences', 'Braille table for lyrics'],
  brailleDirection: ['preferences', 'Interval direction'],
  brailleAuto: ['preferences', 'Auto'],
  brailleUp: ['preferences', 'Up'],
  brailleDown: ['preferences', 'Down'],
  // Note input (NoteInputPreferencesPage.qml and its sections, item L9r7)
  noteInputSection: ['preferences', 'Note input'],
  defaultInputMode: ['preferences', 'Default input mode'],
  applyAccidentals: ['preferences', 'Apply accidentals, augmentation dots, and articulations'],
  toNextNote: ['preferences', 'To next note entered'],
  toPreviousNote: ['preferences', 'To previous note entered'],
  durationCursor: ['preferences', 'Input by duration mode cursor'],
  aboveStaff: ['preferences', 'Above staff'],
  onStaff: ['preferences', 'On staff'],
  midiDevices: ['preferences', 'MIDI devices'],
  enableMidiInput: ['preferences', 'Enable MIDI input'],
  startOnKey: ['preferences', 'When pressing a key, begin note input at the selected measure, note, or rest'],
  realtimeModes: ['preferences', 'Real-time input modes'],
  advanceOnRelease: ['preferences', 'Advance to next note on key release'],
  delayBetweenNotes: ['preferences', 'Delay between notes'],
  ms: ['global', 'ms'],
  notePreview: ['preferences', 'Note preview'],
  hearPlayback: ['preferences', 'Hear playback when adding, editing, and selecting notes'],
  playbackDuration: ['preferences', 'Playback duration'],
  playChordEditing: ['preferences', 'Play chord when editing'],
  playChordSymbols: ['preferences', 'Play chord symbols and Nashville numbers'],
  playWhenPitch: ['preferences', 'Play when setting pitch (input by duration mode only)'],
  playWithDynamics: ['preferences', 'Play preview notes with score dynamics'],
  playMidiInput: ['preferences', 'Play MIDI input'],
  playMidiVelocity: ['preferences', 'Play MIDI notes with velocity and duration during note input'],
  voiceAssignment: ['preferences', 'Voice assignment'],
  dynamicsAffect: ['preferences', 'When entered, dynamics and hairpins should affect'],
  allVoices: ['preferences', 'All voices on the instrument'],
  onlyVoice: ['preferences', 'Only the voice they are applied to'],
  fretboardDiagrams: ['preferences', 'Fretboard diagrams'],
  neverAutofill: ['preferences', 'Never autofill fretboard diagrams when changing chord symbols'],
  noteColors: ['preferences', 'Note colors'],
  colorOutside: ['preferences', 'Color notes outside of usable pitch range'],
  colorBends: ['preferences', 'Color guitar bends and hammer-ons/pull-offs outside of playable range'],
  // Percussion (PercussionPreferencesPage.qml, PercussionPreferencesModel::autoShowModes, item L9r22)
  percTriggering: ['notation/percussion', 'Triggering the percussion panel'],
  percOpenAuto: ['notation/percussion', 'Open the panel automatically'],
  percWhenSelected: ['notation/percussion', 'When an unpitched percussion staff is selected'],
  percWhenInput: ['notation/percussion', 'When inputting notation on an unpitched percussion staff'],
  percNever: ['notation/percussion', 'Never'],
  percCloseAuto: ['notation/percussion', 'Close the panel automatically'],
  legacyPanel: ['preferences', 'Legacy panel'],
  useLegacyPanel: ['notation/percussion', 'Use legacy percussion panel'],
  // Shortcuts (ShortcutsPage.qml and its panels), Folders (FoldersSection.qml, FoldersPreferencesModel::load) and Advanced
  // (AdvancedPreferencesPage.qml, with the one setting the app has: PaletteConfiguration's "Palette scale"), item L10r
  scDefine: ['shortcuts', 'Define…'],
  scClear: ['global', 'Clear'],
  scSearch: ['shortcuts', 'Search shortcut'],
  scImport: ['shortcuts', 'Import'],
  scExport: ['shortcuts', 'Export'],
  scResetDefault: ['shortcuts', 'Reset to default'],
  scActionHead: ['shortcuts', 'action'],
  scShortcutHead: ['shortcuts', 'shortcut'],
  foldersSection: ['preferences', 'Folders'],
  folderScores: ['preferences', 'Scores'],
  folderStyles: ['preferences', 'Styles'],
  folderInstruments: ['preferences', 'Instruments and score orders'],
  folderTemplates: ['preferences', 'Templates'],
  folderPlugins: ['preferences', 'Plugins'],
  folderSoundFonts: ['preferences', 'SoundFonts'],
  folderMusicFonts: ['preferences', 'Musical symbol fonts'],
  folderChoose: ['preferences', 'Choose %1 folder'],
  advResetDefault: ['preferences', 'Reset to default'],
  advSearch: ['preferences', 'Search advanced'],
  advPreference: ['preferences', 'Preference'],
  advValue: ['preferences', 'Value'],
  paletteScale: ['palette', 'Palette scale'],
  // Appearance (AppearancePreferencesPage.qml and its sections: ThemesSection, PageSection, ColorAndWallpaperSection, UiFontSection;
  // the themes' names are UiConfiguration's), item L10r2
  apTheme: ['preferences', 'Theme'],
  apHighContrastTheme: ['preferences', 'High-contrast theme'],
  apFollowSystem: ['preferences', 'Follow system theme'],
  apEnableHighContrast: ['preferences', 'Enable high-contrast'],
  apAccentColor: ['preferences', 'Accent color'],
  apUiColors: ['preferences', 'UI colors'],
  apTextIcons: ['preferences', 'Text and icons'],
  apDisabledText: ['preferences', 'Disabled text'],
  apBorderColor: ['preferences', 'Border color'],
  apPage: ['preferences', 'Page'],
  apInvert: ['preferences', 'Invert score colors'],
  apInvertDark: ['preferences', 'Only invert colors in dark theme'],
  apColor: ['preferences', 'Color'],
  apImage: ['preferences', 'Image'],
  apBackground: ['preferences', 'Background'],
  apAppText: ['preferences', 'App text'],
  apTypeface: ['preferences', 'Typeface'],
  apBodySize: ['preferences', 'Body text size'],
  apPoints: ['global', 'pt'],
  apReset: ['preferences', 'Reset appearance to default'],
  apLight: ['ui', 'Light'],
  apDark: ['ui', 'Dark'],
  apWhite: ['ui', 'White'],
  apBlack: ['ui', 'Black'],
  // Save & publish > Auto save (AutoSaveSection.qml), item L10r3
  asSection: ['preferences', 'Auto save'],
  asEvery: ['preferences', 'Auto save every'],
  asMin: ['global', 'min'],
};
/** The app in English (US) shows MuseScore's en_US translation, which renames a few of the source's texts (the
 *  Audio & MIDI page's "Playback quality" is "Sound equalizer" there; the other pages' texts are the same in both).
 *  The Portuguese, without a translation, falls back to the source's text, as Qt does. */
const enUs = readTranslation('en_US');
const cQuote = (s) => JSON.stringify(s).slice(1, -1);
/** Appearance's texts that MuseScore's Brazilian Portuguese does not have (item L10r2): written here, as the other pages' own notes are */
const PT_GAPS = {
  apHighContrastTheme: 'Tema de alto contraste',
  apAccentColor: 'Cor de destaque',
  apInvert: 'Inverter as cores da partitura',
  apInvertDark: 'Inverter as cores só no tema escuro',
  apAppText: 'Texto do app',
  apTextIcons: 'Texto e ícones',
  apDisabledText: 'Texto desabilitado',
  apTypeface: 'Fonte',
  apBodySize: 'Tamanho do texto',
  apReset: 'Restaurar a aparência padrão',
  asEvery: 'Salvar automaticamente a cada',
  folderInstruments: 'Instrumentos e ordens da partitura',
};
const prefsTextsX = mapX(() => ({}));
const prefsTexts = Object.fromEntries(
  Object.entries(PREFS_TEXTS).map(([key, [ctx, en]]) => {
    if (!prefsSources.includes(`"${ctx}", "${cQuote(en)}"`) && !prefsSources.includes(`"${cQuote(en)}"`)) throw new Error(`"${en}" is not in the preferences' source`);
    for (const [l, text] of Object.entries(xOf(ctx, en))) prefsTextsX[l][key] = text;
    return [key, { en: enUs.get(`${ctx}\u0000${en}`) ?? en, pt: PT_GAPS[key] ?? ptOf(ctx, en) }];
  }),
);
const importModel = readFileSync(join(prefsDir, 'importpreferencesmodel.cpp'), 'utf8');
const shortestX = mapX(() => []);
const shortestNotes = [...importModel.matchAll(new RegExp(String.raw`qtrc\(${cString},\s*${cString}\)\s*\}\s*,\s*\{\s*"value",\s*division(?:\s*/\s*(\d+))?\s*\}`, 'g'))].map((m) => {
  const title = words(unescape(m[1]), unescape(m[2]));
  for (const l of Object.keys(LOCALES)) shortestX[l].push(title.x[l]);
  return { value: 480 / Number(m[3] ?? 1), en: title.en, pt: title.pt };
});
if (shortestNotes.length !== 9) throw new Error(`importpreferencesmodel.cpp: ${shortestNotes.length} shortest notes, not 9`);
// General > Language (items L3g, L3d): the languages the app has, by MuseScore's code, named as share/locale/languages.json
// names them, sorted by code as GeneralPreferencesModel::languages sorts them.
const languageNames = JSON.parse(readFileSync(join(ms, 'share/locale/languages.json'), 'utf8'));
const languages = ['en_US', 'pt_BR', ...Object.values(LOCALES)].sort().map((code) => {
  if (!languageNames[code]) throw new Error(`no ${code} in languages.json`);
  return { code, name: languageNames[code] };
});
// Braille > "Braille table for lyrics" (item L3f3): BrailleConfiguration::brailleTableList, in its order (the desktop
// shows them untranslated)
const brailleTables = brailleTableList(ms);
const prefsText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Edit > Preferences (items L4e, L3g, L3h and L3f3): the pages in PreferencesModel's order (id, en, pt), the texts of the
// dialog and of its pages, the import page's "Shortest note" choices (value in ticks, a quarter is 480), the languages
// the app has (their names as languages.json gives them, each in its own language), and the Braille page's tables for
// lyrics (BrailleConfiguration::brailleTableList, untranslated as there).
export const PREFERENCE_PAGES: { id: string; en: string; pt: string }[] = ${JSON.stringify(pages)};

export const PREFERENCE_TEXTS: Record<${Object.keys(PREFS_TEXTS).map((key) => `'${key}'`).join(' | ')}, { en: string; pt: string }> = ${JSON.stringify(prefsTexts)};

export const SHORTEST_NOTES: { value: number; en: string; pt: string }[] = ${JSON.stringify(shortestNotes)};

export const LANGUAGES: { code: string; name: string }[] = ${JSON.stringify(languages)};

export const BRAILLE_TABLES: string[] = ${JSON.stringify(brailleTables)};
`;
const outPrefs = 'leve/src/preferencesData.ts';

// The other languages (item L3d). The app's messages that are MuseScore's texts (i18n.ts, by its key: the context
// and the English), checked against the English of i18n.ts; the other messages are the app's own, translated by
// hand in leve/src/locales/<code>.ts.
const MS_MESSAGES = {
  menu: ['ui', 'Menu'],
  menuFile: ['appshell/menu/file', '&File'],
  menuEdit: ['appshell/menu/edit', '&Edit'],
  menuView: ['appshell/menu/view', '&View'],
  menuAdd: ['appshell/menu/add', '&Add'],
  menuFormat: ['appshell/menu/format', 'F&ormat'],
  menuTools: ['appshell/menu/tools', '&Tools'],
  menuPlugins: ['appshell/menu/plugins', '&Plugins'],
  menuHelp: ['appshell/menu/help', '&Help'],
  home: ['appshell', 'Home'],
  score: ['appshell', 'Score'],
  publish: ['appshell', 'Publish'],
  partsMenu: ['action', 'Parts…'],
  partsTitle: ['notation', 'Parts'],
  createNewPart: ['notation', 'Create new part'],
  partName: ['notation', 'Name'],
  openAll: ['global', 'Open all'],
  openSelected: ['global', 'Open selected'],
  partBaseName: ['notation', 'Part'],
  partCopyWord: ['notation', '(copy)'],
  duplicate: ['notation', 'Duplicate'],
  rename: ['notation', 'Rename'],
  reset: ['notation', 'Reset'],
  delete: ['notation', 'Delete'],
  resetPartAsk: ['notation', 'Are you sure you want to reset this part?'],
  deletePartAsk: ['notation', 'Are you sure you want to delete this part?'],
  yes: ['global', 'Yes'],
  no: ['global', 'No'],
  nameExists: ['notation', 'Name already exists'],
  notSaved: ['notation', 'Not saved'],
  saveBeforeClosing: ['project', 'Do you want to save changes to the score “%1” before closing?'],
  changesLost: ['project', 'Your changes will be lost if you don’t save them.'],
  dontSave: ['global', 'Don’t save'],
  save: ['global', 'Save'],
  playback: ['appshell', 'Playback controls'],
  noteInput: ['appshell', 'Note input'],
  // Item L9c: what the desktop tells the screen reader when the note input starts and ends (NotationNoteInput)
  inputByNoteNameMode: ['noteInputMethod', 'Input by note name mode'],
  normalMode: ['noteInputMethod', 'Normal mode'],
  // Item L9r2: the other methods' names (nameOfNoteInputMethod)
  inputByDurationMode: ['noteInputMethod', 'Input by duration mode'],
  repitchMode: ['noteInputMethod', 'Re-pitch existing notes mode'],
  rhythmMode: ['noteInputMethod', 'Rhythm-only input mode'],
  realtimeAutoMode: ['noteInputMethod', 'Metronome real-time input mode'],
  realtimeManualMode: ['noteInputMethod', 'Pedal real-time input mode'],
  timewiseMode: ['noteInputMethod', 'Insert mode (grow measures)'],
  // Item L9r7: the "Customize toolbar" popup (NoteInputBarCustomisePopup.qml, CustomiseControlPanel.qml, noteinputbarcustomisemodel.cpp)
  customizeActions: ['notation', 'Customization actions'],
  addSeparatorLine: ['notation', 'Add separator line'],
  separatorLine: ['notation', 'Separator line'],
  moveUp: ['notation', 'Move up'],
  moveDown: ['notation', 'Move down'],
  tempo: ['engraving', 'Tempo'],
  pause: ['action', 'Pause'],
  speed: ['playback', 'Speed'],
  speedReset: ['global', 'Reset'],
  exportShort: ['action', 'Export'],
  more: ['palette', 'More'],
  palettes: ['appshell', 'Palettes'],
  layout: ['appshell', 'Layout'],
  properties: ['appshell', 'Properties'],
  selectionFilter: ['appshell', 'Selection filter'],
  // Item L10i3: the History panel's title (NotationPage.qml) and its first row (UndoHistoryModel::data)
  history: ['notation', 'History'],
  fileOpened: ['notation/undohistory', 'File opened'],
  mixer: ['appshell', 'Mixer'],
  pianoKeyboard: ['appshell', 'Piano keyboard'],
  timeline: ['appshell', 'Timeline'],
  percussion: ['appshell', 'Percussion'],
  percWrite: ['notation/percussion', 'Write'],
  percPreview: ['notation/percussion', 'Preview'],
  percLayout: ['notation/percussion', 'Layout'],
  percCustomizeKit: ['notation/percussion', 'Customize kit'],
  percNoDrumset: ['notation/percussion', 'Select an unpitched percussion staff to see available sounds'],
  // Item L9r23: the legacy panel, Drumset tools (NotationPage.qml's drumsetPanel, DrumsetPanel.qml)
  drumsetTools: ['appshell', 'Drumset tools'],
  drumsetCustomizeKit: ['palette', 'Customize kit'],
  percMidi: ['notation/percussion', 'MIDI %1'],
  percShortcut: ['notation/percussion', 'Shortcut %1'],
  percEmptyPad: ['notation/percussion', 'Empty pad'],
  // Item L9r17: the Layout menu (PercussionPanelModel::layoutMenuItems), Edit layout (PercussionPanel.qml), each pad's
  // menu (PercussionPanelPadModel::contextMenuItems) and its shortcut's dialog (EditPercussionShortcutDialog.qml,
  // EditShortcutDialogContent.qml and editpercussionshortcutmodel.cpp)
  percPadNames: ['notation/percussion', 'Pad names'],
  percNotationPreview: ['notation/percussion', 'Notation preview'],
  percColumns: ['notation/percussion', '%1 columns'],
  percEditLayout: ['notation/percussion', 'Edit layout'],
  percFinishEditing: ['notation/percussion', 'Finish editing'],
  percResetLayout: ['notation/percussion', 'Reset layout'],
  percAddRow: ['notation/percussion', 'Add row'],
  percDeletePad: ['notation/percussion', 'Delete pad'],
  percRow: ['notation/percussion', 'Row %1'],
  percColumn: ['notation/percussion', 'Column %1'],
  percOptions: ['notation/percussion', 'options'],
  percDefineShortcut: ['shortcuts', 'Define keyboard shortcut…'],
  scEnterShortcut: ['shortcuts', 'Enter shortcut'],
  scDefinePercussion: ['shortcuts', 'Define percussion keyboard shortcut'],
  scOld: ['shortcuts', 'Old shortcut:'],
  scNew: ['shortcuts', 'New shortcut:'],
  scTypeToSet: ['shortcuts', 'Type to set shortcut'],
  scAssignedTo: ['shortcuts', 'This shortcut is already assigned to: <b>%1</b>'],
  scReassign: ['shortcuts', 'Reassign shortcut for <b>%1</b>'],
  scSureAssign: ['shortcuts', 'Are you sure you want to assign it to <b>%1</b> instead?'],
  scNoLongerRun: ['shortcuts', 'When this instrument is selected, <b>%1</b> will no longer run <b>%2</b>.'],
  clear: ['global', 'Clear'],
  pageView: ['action', 'Page view'],
  scores: ['appshell', 'Scores'],
  plugins: ['appshell', 'Plugins'],
  learn: ['appshell', 'Learn'],
  homeNav: ['appshell', 'Home'],
  search: ['ui', 'Search'],
  newScore: ['project', 'New score'],
  openOther: ['project', 'Open other…'],
  name: ['project', 'Name'],
  modified: ['project', 'Modified'],
  cannotRead: ['project', 'Cannot read file %1'],
  readError: ['project', 'An error occurred while reading this file.'],
  notFoundBody: ['project', 'This file does not exist or cannot be accessed at the moment.'],
  openErrorBody: ['project', 'This file could not be opened. Please make sure that MuseScore Studio has permission to read this file.'],
  // The importers' errors (engravingerrors.h, item L4o)
  errUnknown: ['engraving', 'Unknown error'],
  errBadFormat: ['engraving', 'Bad format'],
  errUnknownType: ['engraving', 'Unknown filetype'],
  errOld300: ['engraving', 'This file was last saved in a development version of 3.0.'],
  errCorrupted: ['engraving', 'File “%1” is corrupted.'],
  errCriticallyCorrupted: ['engraving', 'File “%1” is critically corrupted and cannot be processed.'],
  // The window for a file critically corrupted and the details of a window (item L4o2)
  corruptedTitle: ['project', 'File “%1” is corrupted and cannot be opened'],
  corruptedHelp: ['project', 'Get help for this issue on MuseScore.org.'],
  getHelp: ['project', 'Get help'],
  showDetails: ['global', 'Show details'],
  hideDetails: ['global', 'Hide details'],
  copyDetails: ['global', 'Copy'],
  detailsCopied: ['global', 'Error details have been copied to the clipboard.'],
  ok: ['global', 'OK'],
  importCapella: ['iex_capella', 'Import Capella'],
  importFailed: ['iex_capella', 'Import failed: %1'],
  tupletBadRatio: ['engraving', 'Cannot create tuplet with ratio %1 for duration %2'],
  exportTitle: ['project/export', 'Export'],
  selectParts: ['project/export', 'Select parts to export'],
  mainScore: ['project/export', 'Main score'],
  unitPerPart: ['project/export', 'Each part to a separate file'],
  unitMultiPart: ['project/export', 'All parts combined in one file'],
  scoreAndPartsFile: ['project/export', 'Score_and_Parts'],
  partsFile: ['project/export', 'Parts'],
  selectAll: ['project/export', 'Select all'],
  clearSelection: ['project/export', 'Clear selection'],
  exportSettings: ['project/export', 'Export settings'],
  formatLabel: ['project/export', 'Format:'],
  fileTypeLabel: ['project/export', 'File type:'],
  expandRepeats: ['project/export', 'Expand repeats'],
  exportRpns: ['project/export', 'Export RPNs'],
  meiLayout: ['project/export', 'Include page and system breaks'],
  meiIds: ['project/export', 'Use MuseScore element IDs'],
  lrcEnhanced: ['project/export', 'LRC enhanced format'],
  jsonIndent: ['project/export', 'JSON indent:'],
  noLineBreaks: ['project/export', 'No line breaks'],
  mnxBeams: ['project/export', 'Export beams'],
  mnxBeamsHint: ['project/export', 'Disable to let the importing app choose beam groupings.'],
  mnxRests: ['project/export', 'Export rest positions'],
  mnxRestsHint: ['project/export', 'Enable to export the staff line of every rest. Disable to let the importing app decide.'],
  midiNote: ['project/export', 'Each selected part will be exported as a separate MIDI file.'],
  resolution: ['project/export', 'Resolution:'],
  dpi: ['global', 'dpi'],
  transparentBg: ['project/export', 'Transparent background'],
  grayscale: ['project/export', 'Grayscale'],
  illustratorCompat: ['project/export', 'Masking compatibility (Adobe Illustrator only)'],
  pagesNote: ['project/export', 'Each page of the selected parts will be exported as a separate %1 file.'],
  sampleRate: ['project/export', 'Sample rate:'],
  bitRate: ['project/export', 'Bit rate:'],
  sampleFormat: ['project/export', 'Sample format:'],
  hz: ['project/export', '%1 Hz'],
  kbits: ['project/export', '%1 kBit/s'],
  int16: ['project/export', '16-bit integer'],
  int24: ['project/export', '24-bit integer'],
  float32: ['project/export', '32-bit float'],
  audioNote: ['project/export', 'Each selected part will be exported as a separate audio file.'],
  videoResolution: ['project/export', 'Video resolution'],
  usePageLayout: ['project/export', 'Use page layout'],
  reflowVideo: ['project/export', 'Reflow to fit video resolution'],
  videoNote: ['project/export', 'Each selected part will be exported as a separate video file.'],
  exportingAudio: ['project/export', 'Exporting audio…'],
  fileExists: ['project/export', 'File already exists'],
  fileExistsAsk: ['project/export', 'A file already exists with the filename %1. Do you want to replace it?'],
  replace: ['project/export', 'Replace'],
  replaceAll: ['project/export', 'Replace all'],
  skip: ['project/export', 'Skip'],
  skipAll: ['project/export', 'Skip all'],
  exportGo: ['project/export', 'Export…'],
  exporting: ['project/export', 'Exporting…'],
  cancel: ['global', 'Cancel'],
  close: ['global', 'Close'],
  scoreFile: ['project', 'MuseScore file'],
  scoreFolder: ['project', 'Uncompressed MuseScore folder (experimental)'],
  copySuffix: ['project/save', 'copy'],
  // Item L10o: Save selection (OpenSaveProjectScenario::askLocalPath's name, and the window of an empty selection:
  // warnScoreCouldnotBeSaved with notation::Err::EmptySelection) and Project properties (ProjectPropertiesDialog.qml,
  // PropertyItem.qml, ProjectPropertiesFileInfoPanel.qml and projectpropertiesmodel.cpp; "MuseScore Studio version:" is
  // the About dialog's "Version:", decision of item L10o)
  selectionSuffix: ['project/save', 'selection'],
  scoreNotSaved: ['project/save', 'Your score could not be saved'],
  selectionEmpty: ['notation', 'The selection is empty'],
  ppTitle: ['project/properties', 'Project properties'],
  ppWorkTitle: ['project', 'Work title'],
  ppSubtitle: ['project', 'Subtitle'],
  ppComposer: ['project', 'Composer'],
  ppArranger: ['project', 'Arranger'],
  ppLyricist: ['project', 'Lyricist'],
  ppTranslator: ['project', 'Translator'],
  ppCopyright: ['project', 'Copyright'],
  ppWorkNumber: ['project', 'Work number'],
  ppMovementTitle: ['project', 'Movement title'],
  ppMovementNumber: ['project', 'Movement number'],
  ppCreationDate: ['project', 'Creation date'],
  ppPlatform: ['project', 'Platform'],
  ppSource: ['project', 'Source'],
  ppAudioComUrl: ['project', 'Audio.com URL'],
  ppProperty: ['project/properties', 'Property'],
  ppValue: ['project/properties', 'Value'],
  ppNewProperty: ['project', 'New property'],
  ppFilePath: ['project/properties', 'File path:'],
  ppVersion: ['appshell/about', 'Version:'],
  ppRevision: ['project/properties', 'Revision:'],
  ppApiLevel: ['project/properties', 'API-Level:'],
  openAllTypes: ['project', 'All supported files'],
  openScoreFiles: ['project', 'MuseScore files'],
  openMusicXml: ['project', 'MusicXML files'],
  openMidi: ['project', 'MIDI files'],
  openMuseData: ['project', 'MuseData files'],
  openBb: ['project', 'BB files (experimental)'],
  openBww: ['project', 'Bagpipe Music Writer files (experimental)'],
  openCapella: ['project', 'Capella files'],
  openMnx: ['project', 'MNX files (experimental)'],
  openOverture: ['project', 'Overture / Score Writer files (experimental)'],
  openGuitarPro: ['project', 'Guitar Pro files'],
  openPowerTab: ['project', 'Power Tab Editor files (experimental)'],
  openMei: ['project', 'MEI files'],
  openTablEdit: ['project', 'TablEdit files (experimental)'],
  openFolders: ['project', 'Uncompressed MuseScore folders (experimental)'],
  openDeveloper: ['project', 'MuseScore developer files'],
  mxMute: ['playback', 'Mute'],
  mxSolo: ['playback', 'Solo'],
  mxVolume: ['playback', 'Volume'],
  mxPan: ['playback', 'Pan'],
  mxAuxSends: ['playback', 'Aux sends'],
  mxMaster: ['playback', 'Master'],
  mxMetronome: ['playback', 'Metronome'],
  mxChords: ['playback', 'Chords'],
  mxReverb: ['playback', 'Reverb'],
  mxAux: ['playback', 'Aux %1'],
  mxSound: ['playback', 'Sound'],
  mxLabels: ['playback', 'Labels'],
  mxFader: ['playback', 'Fader'],
  mxMuteSolo: ['playback', 'Mute and solo'],
  mxName: ['playback', 'Name'],
  mxView: ['playback', 'View'],
  mxPlaybackSetup: ['playback', 'Playback setup'],
  mxChooseAuto: ['playback', 'Choose automatically'],
  mxSoundFonts: ['playback', 'SoundFonts'],
  mxMoreSounds: ['playback', 'Get more sounds'],
  mxBank: ['playback', 'Bank %1'],
  mxBankPreset: ['playback', 'Bank %1, preset %2'],
  mxAudioFx: ['playback', 'Audio FX'],
  mxNoFx: ['playback', 'No effect'],
  mxMoreFx: ['playback', 'Get more effects'],
  mxChangeSoundAsk: ['playback', 'Are you sure you want to change this sound?'],
  mxChangeSoundText: ['playback', 'Sound flags on this instrument may be reset, but staff text will remain. This action can’t be undone.'],
  mxChangeSound: ['playback', 'Change sound'],
  dontShowAgain: ['global', 'Don’t show again'],
  // The Layout panel (item L5l): LayoutControlPanel.qml, VisibilityBox.qml and NotationParts::setPartVisible
  layoutAdd: ['layoutpanel', 'Add'],
  layoutMoveUp: ['layoutpanel', 'Move selected instruments up'],
  layoutMoveDown: ['layoutpanel', 'Move selected instruments down'],
  layoutRemove: ['layoutpanel', 'Remove selected instruments'],
  layoutVisible: ['ui', 'Visible'],
  layoutHidden: ['ui', 'Hidden'],
  hideInstrument: ['undoableAction', 'Hide instrument'],
  showInstrument: ['undoableAction', 'Show instrument'],
  // Its staves (item L5l2): StaffControlTreeItem, StaffTreeItem, VisibilityControls.qml, LayoutPanelItemDelegate.qml
  layoutAddStaff: ['layoutpanel', 'Add staff'],
  layoutLinked: ['layoutpanel', '[LINK] %1'],
  layoutSettings: ['layoutpanel', 'Settings'],
  layoutExpand: ['global', 'Expand'],
  layoutCollapse: ['global', 'Collapse'],
  hideStaff: ['undoableAction', 'Hide staff'],
  showStaff: ['undoableAction', 'Show staff'],
  // Its control bar and the eye in a part (item L5l3): LayoutControlPanel.qml, LayoutPanel.qml, NotationParts::insertPart
  layoutMoveUpStaves: ['layoutpanel', 'Move selected staves up'],
  layoutMoveDownStaves: ['layoutpanel', 'Move selected staves down'],
  layoutRemoveStaves: ['layoutpanel', 'Remove selected staves'],
  layoutEmpty: ['layoutpanel', 'There are no instruments in your score. To choose some, press <b>Add</b>.'],
  addInstrument: ['undoableAction', 'Add instrument'],
  // The settings (item L5l4): InstrumentSettingsPopup.qml, StaffSettingsPopup.qml and PartTreeItem::resetAllFormatting
  isNameMain: ['layoutpanel/instrumentsettingspopup', 'Name on main score'],
  isNamePart: ['layoutpanel/instrumentsettingspopup', 'Name on part score'],
  isAbbreviation: ['layoutpanel/instrumentsettingspopup', 'Abbreviated name'],
  isHideEmpty: ['layoutpanel/instrumentsettingspopup', 'Hide empty staves'],
  isAuto: ['layoutpanel/instrumentsettingspopup', 'Auto'],
  isAlwaysHide: ['layoutpanel/instrumentsettingspopup', 'Always hide'],
  isNeverHide: ['layoutpanel/instrumentsettingspopup', 'Never hide'],
  isHideTogether: ['layoutpanel/instrumentsettingspopup', 'Only hide staves on a system if the entire instrument is empty'],
  isReplace: ['layoutpanel/instrumentsettingspopup', 'Replace instrument'],
  isResetFormatting: ['layoutpanel/instrumentsettingspopup', 'Reset all formatting'],
  ssType: ['layoutpanel/staffsettingspopup', 'Staff type'],
  ssVoices: ['layoutpanel/staffsettingspopup', 'Voices visible in the score'],
  ssSmall: ['layoutpanel/staffsettingspopup', 'Small staff'],
  ssCutaway: ['layoutpanel/staffsettingspopup', 'Hide all measures that do not contain notation (cutaway)'],
  ssHideEmpty: ['layoutpanel/staffsettingspopup', 'Hide empty staves'],
  ssFollow: ['layoutpanel/staffsettingspopup', 'Follow instrument'],
  ssAlwaysHide: ['layoutpanel/staffsettingspopup', 'Always hide'],
  ssNeverHide: ['layoutpanel/staffsettingspopup', 'Never hide'],
  ssShowIfEmpty: ['layoutpanel/staffsettingspopup', 'If the entire system is empty, show this staff'],
  ssLinked: ['layoutpanel/staffsettingspopup', 'Create a linked staff'],
  ssLinkedText: ['layoutpanel/staffsettingspopup', 'Linked staves contain identical notation (e.g. for guitar tablature)'],
  resetFormattingAsk: ['layoutpanel', 'Are you sure you want to reset all formatting?'],
  resetFormattingText: ['layoutpanel', 'This action can not be undone'],
  // The system markings (item L5l5): LayoutPanelAddButton.qml, LayoutControlPanel.qml, systemobjectslayertreeitem.cpp and
  // SystemObjectsLayerSettingsPopup.qml
  layoutAddWhat: ['layoutpanel', 'Add instruments or system markings'],
  layoutNewInstrument: ['layoutpanel', 'New instrument'],
  layoutAddSystem: ['layoutpanel', 'System markings (tempo, rehearsal marks, etc.)'],
  layoutMoveUpSystem: ['layoutpanel', 'Move selected system markings up'],
  layoutMoveDownSystem: ['layoutpanel', 'Move selected system markings down'],
  layoutRemoveSystem: ['layoutpanel', 'Remove selected system markings'],
  layoutSystem: ['layoutpanel', 'System markings'],
  layoutSystemHidden: ['layoutpanel', 'System markings hidden'],
  layoutListNext: ['layoutpanel', '%1, %2'],
  layoutListLast: ['layoutpanel', '%1 & %2'],
  sysDisplayHere: ['layoutpanel', 'Display at this position on the score'],
  sysMakeVisible: ['undoableAction', 'Make system marking(s) visible'],
  sysMakeInvisible: ['undoableAction', 'Make system marking(s) invisible'],
  // The Instruments dialog (item L5l6): ChooseInstrumentsPage.qml, its views and models, and ScoreOrder::getName
  instAddRemove: ['instruments', 'Add or remove instruments'],
  instSelect: ['instruments', 'Select instrument'],
  instFamily: ['instruments', 'Family'],
  instInstruments: ['instruments', 'Instruments'],
  instYourScore: ['instruments', 'Your score'],
  instOrder: ['instruments', 'Order:'],
  instAddSelected: ['instruments', 'Add selected instruments to score'],
  instMoveUp: ['instruments', 'Move selected instruments up'],
  instMoveDown: ['instruments', 'Move selected instruments down'],
  instRemove: ['instruments', 'Remove selected instruments from score'],
  instSoloist: ['instruments', 'Soloist:'],
  instMakeSoloist: ['instruments', 'Make soloist'],
  instUndoSoloist: ['instruments', 'Undo soloist'],
  instChoose: ['instruments', 'Choose your instruments by adding them to this list'],
  instAll: ['instruments', 'All instruments'],
  instTraits: ['instruments', 'traits'],
  instCustomized: ['engraving/scoreorder', '%1 (Customized)'],
  instCustom: ['engraving/scoreorder', 'Custom'],
  // The Layout panel's "More options" (item L5l9): layoutpanelcontextmenumodel.cpp
  layoutOrdering: ['layoutpanel', 'Instrument ordering'],
  layoutExpandAll: ['layoutpanel', 'Expand all instruments'],
  layoutCollapseAll: ['layoutpanel', 'Collapse all instruments'],
  menuBack: ['global', 'Back'],
  // Item L9r11: the Inspector's section of a string tunings (StringTuningsSettingsModel, StringTuningsSettings.qml)
  frettedInstruments: ['inspector', 'Fretted instruments'],
  editStrings: ['inspector', 'Edit strings'],
  // Item L10c2: the text bar, the Properties panel's text section (TextInspectorView.qml)
  textBar: ['inspector', 'Text'],
  textFont: ['inspector', 'Font'],
  textSize: ['inspector', 'Size'],
};
// The English of i18n.ts, to check the list above against.
const i18nText = readFileSync('leve/src/i18n.ts', 'utf8');
const i18nEn = Object.fromEntries(
  [...i18nText.slice(i18nText.indexOf('const en = {'), i18nText.indexOf('\n};', i18nText.indexOf('const en = {'))).matchAll(/^\s+(\w+): '((?:[^'\\]|\\.)*)',\r?$/gm)].map((m) => [
    m[1],
    unescape(m[2]),
  ]),
);
for (const [key, [ctx, en]] of Object.entries(MS_MESSAGES)) {
  if (i18nEn[key] !== unbrandText(en)) throw new Error(`i18n.ts: the English of ${key} is not "${unbrandText(en)}"`);
  if (!knownSources.has(`${ctx}\u0000${en}`)) throw new Error(`no "${en}" in the context ${ctx} of MuseScore's translations`);
}
// File > Export's formats and the file types of its save dialog (saving.ts, ExportDialogModel), and the MusicXML
// layout's choices, by their English: [context, English, what follows it]. The MusicXML file types are the name with
// "(*.suffix)" after it, as ExportDialogModel shows them.
const EXPORT_TEXTS = [
  ...['PDF file', 'PNG images', 'SVG images', 'MP3 audio', 'WAV audio', 'OGG audio', 'FLAC audio', 'AAC audio', 'MP4 video', 'MIDI file', 'MusicXML',
    'Braille (basic bar-over-bar)', 'MEI', 'MNX (experimental)', 'LRC file', 'PDF files', 'MP3 audio files', 'WAV audio files', 'OGG audio files',
    'FLAC audio files', 'AAC audio files', 'MIDI files', 'Compressed MusicXML files', 'Uncompressed MusicXML files', 'Braille files', 'MEI files',
    'MNX files (experimental)', 'LRC files', 'All layout', 'System and page breaks', 'Manually added system and page breaks only',
    'No system or page breaks'].map((en) => ['project/export', en, '']),
  ['project/export', 'Compressed', ' (*.mxl)'],
  ['project/export', 'Uncompressed', ' (*.musicxml)'],
  ['project/export', 'Uncompressed (outdated)', ' (*.xml)'],
];
const exportSource = readFileSync(join(ms, 'src/project/qml/MuseScore/Project/internal/Export/exportdialogmodel.cpp'), 'utf8');
for (const [ctx, en] of EXPORT_TEXTS) {
  if (!exportSource.includes(`"${en}"`) || !knownSources.has(`${ctx}\u0000${en}`)) throw new Error(`"${en}" is not in exportdialogmodel.cpp`);
}
const LANGUAGE_NAMES = { es: 'Spanish', fr: 'French', de: 'German', ja: 'Japanese', zh: 'Chinese (Simplified)' };
const localeTexts = Object.fromEntries(
  Object.entries(LOCALES).map(([l, code]) => {
    const tr = (ctx, en) => xOf(ctx, en)[l];
    const menus = [];
    const walk = (list) => {
      for (const entry of list) {
        if (!entry) continue;
        menus.push(menuX.get(entry)[l]);
        if (Array.isArray(entry.sub)) walk(entry.sub);
      }
    };
    walk(data);
    walk(playbackSettings);
    walk(noteInputMenus);
    walk(Object.values(contextMenu));
    const localeData = {
      menus,
      actions: Object.fromEntries(Object.entries(actionX).map(([code, x]) => [code, x[l]])),
      undo: undoX[l],
      prefs: { pages: pagesX[l], texts: prefsTextsX[l], shortest: shortestX[l] },
      texts: Object.fromEntries(EXPORT_TEXTS.map(([ctx, en, after]) => [en + after, tr(ctx, en) + after])),
    };
    const messages = Object.fromEntries(Object.entries(MS_MESSAGES).map(([key, [ctx, en]]) => [key, tr(ctx, en)]));
    return [
      `leve/src/locales/${l}.data.ts`,
      `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// ${LANGUAGE_NAMES[l]}: MuseScore's own translation (share/locale/musescore_${code}.ts) of the menus' titles (in the order of
// menuData.ts, separators left out), the actions' (actionData.ts), Edit > Preferences' (preferencesData.ts), File > Export's
// and the app's messages that are MuseScore's texts. A text it has not translated is in English, as in the app.
import type { LocaleData, MessageKey } from '../i18n';

export const DATA: LocaleData = ${JSON.stringify(localeData)};

export const MESSAGES = ${JSON.stringify(messages)} satisfies Partial<Record<MessageKey, string>>;
`,
    ];
  }),
);

const text = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The app's menus as appmenumodel.cpp builds them. Each item: c (the action code, or the submenu's id), en and
// pt (the title, with & before the letter that opens it from the keyboard), k (the shortcut), sub (a submenu's
// items; 'recent' is the list of recent files), check (1 when the item is on or off). 0 is a separator.
export interface MenuEntry {
  c: string;
  en: string;
  pt: string;
  k?: string;
  sub?: (MenuEntry | 0)[] | 'recent';
  check?: 1;
}

export const MENUS: MenuEntry[] = ${JSON.stringify(data)};

/** The playback toolbar's "Playback settings" menu (PlaybackToolBarModel::updateActions). */
export const PLAYBACK_SETTINGS: (MenuEntry | 0)[] = ${JSON.stringify(playbackSettings)};

/** The note input toolbar's menus (item L9c): its tuplet button's and its "Add" button's (NoteInputBarModel). */
export const NOTE_INPUT_MENUS: MenuEntry[] = ${JSON.stringify(noteInputMenus)};

/** Item L10i: the score's context menu's items by name (NotationContextMenuModel): the actions' by their codes, those it
 *  titles itself, and its submenus' titles ("menu-…"), which the page puts together by the kind of element. */
export const CONTEXT_MENU: Record<string, MenuEntry> = ${JSON.stringify(contextMenu)};
`;

// The Layout panel's staff names (item L5l2): Staff::staffName is the user name of the staff's clef (TConv's
// CLEF_TYPES, "engraving/cleftype"), which the engine gives in English; in every language, downloaded with the panel.
const clefSource = readFileSync(join(ms, 'src/engraving/types/typesconv.cpp'), 'utf8');
const clefTable = clefSource.slice(clefSource.indexOf('CLEF_TYPES = {'), clefSource.indexOf('};', clefSource.indexOf('CLEF_TYPES = {')));
const clefNames = [...clefTable.matchAll(/TranslatableString\("engraving\/cleftype", "([^"]+)"\)/g)].map((m) => m[1]);
if (clefNames.length < 30) throw new Error('the clef names of typesconv.cpp were not found');
// The question before instruments are removed (item L5l3, LayoutPanelTreeModel::warnAboutRemovingInstrumentsIfNecessary):
// plural messages (numerus), which the reader above leaves out; each language's forms, the English from en_US.
const contextsOf = new Map();
const numerusOf = (code, ctx, en) => {
  if (!contextsOf.has(code)) {
    const text = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
    contextsOf.set(code, [...text.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)]);
  }
  for (const c of contextsOf.get(code)) {
    if (entity(c[1]) !== ctx) continue;
    for (const msg of c[2].matchAll(/<message numerus="yes">([\s\S]*?)<\/message>/g)) {
      const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
      if (!source || entity(source[1]) !== en) continue;
      const forms = [...msg[1].matchAll(/<numerusform>([\s\S]*?)<\/numerusform>/g)].map((m) => entity(m[1]));
      if (!forms.length || forms.some((f) => !f.trim()) || /<translation type="(unfinished|vanished|obsolete)"/.test(msg[1])) {
        throw new Error(`"${en}" has no translation in ${code}`);
      }
      return forms;
    }
  }
  throw new Error(`no plural "${en}" in the context ${ctx} of musescore_${code}.ts`);
};
const numerus = (ctx, en) => ({
  en: numerusOf('en_US', ctx, en),
  pt: numerusOf('pt_BR', ctx, en),
  ...Object.fromEntries(Object.entries(LOCALES).map(([l, code]) => [l, numerusOf(code, ctx, en)])),
});
// The staff types of the staff settings (item L5l4): StaffType::presets' names (StaffType::initStaffTypes, context
// "engraving"), in the order of the StaffTypes the engine gives.
const staffTypeSource = readFileSync(join(ms, 'src/engraving/dom/stafftype.cpp'), 'utf8');
const presetsSource = staffTypeSource.slice(staffTypeSource.indexOf('m_presets = {'), staffTypeSource.indexOf('};', staffTypeSource.indexOf('m_presets = {')));
const staffTypeNames = [...presetsSource.matchAll(/muse::mtrc\("engraving", "([^"]+)"\)/g)].map((m) => m[1]);
if (staffTypeNames.length < 20) throw new Error('the staff types of stafftype.cpp were not found');
// The names of the kinds of system markings (item L5l5: TConv::userName and capitalizedUserName of each ElementType that
// can be a system marking, the plural messages of context "engraving"), which the engine gives in English. A language
// without a translation shows the English source, as Qt does.
const SYSTEM_TYPES = ['TEMPO_TEXT', 'REHEARSAL_MARK', 'SYSTEM_TEXT', 'TRIPLET_FEEL', 'JUMP', 'MARKER', 'VOLTA', 'GRADUAL_TEMPO_CHANGE', 'TEXTLINE',
  'PLAY_COUNT_TEXT', 'TIMESIG', 'MEASURE_NUMBER', 'SYSTEM_DIVIDER'];
const systemSources = SYSTEM_TYPES.flatMap((type) => {
  const m = clefSource.match(new RegExp(String.raw`Item\{ ElementType::${type}, "[^"]*",\s*TranslatableString\("engraving", "([^"]+)", nullptr, 1\),\s*TranslatableString\("engraving", "([^"]+)", nullptr, 1\) \}`));
  if (!m) throw new Error(`no user names of ElementType::${type} in typesconv.cpp`);
  return [m[1], m[2]];
});
const numerusOr = (code, ctx, en) => {
  try {
    return numerusOf(code, ctx, en);
  } catch {
    return [en];
  }
};
const systemNames = Object.fromEntries(
  systemSources.map((en) => [
    en,
    { en: numerusOf('en_US', 'engraving', en), pt: numerusOr('pt_BR', 'engraving', en), ...mapX((l) => numerusOr(LOCALES[l], 'engraving', en)) },
  ]),
);
const removeAsk = {
  title: numerus('layoutpanel', 'Are you sure you want to delete the selected instrument(s)?'),
  text: numerus('layoutpanel', 'This will remove the instrument(s) from the full score and all part scores.'),
};
const layoutDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The Layout panel's staff names (item L5l2): Staff::staffName, the user name of the staff's clef (TConv's CLEF_TYPES,
// context "engraving/cleftype"), in English and in MuseScore's translation of each language, in the same order.
export const CLEF_NAMES: Record<string, string[]> = ${JSON.stringify({
  en: clefNames,
  pt: clefNames.map((en) => ptOf('engraving/cleftype', en)),
  ...mapX((l) => clefNames.map((en) => xOf('engraving/cleftype', en)[l])),
})};

/** The question before instruments are removed from a score with parts (item L5l3): its title and text, each a
 *  plural message in Qt's forms of each language (the first for one instrument). */
export const REMOVE_ASK: { title: Record<string, string[]>; text: Record<string, string[]> } = ${JSON.stringify(removeAsk)};

/** The staff types' names (item L5l4: StaffType::presets, context "engraving"), by their StaffTypes, in each language. */
export const STAFF_TYPE_NAMES: Record<string, string[]> = ${JSON.stringify({
  en: staffTypeNames,
  pt: staffTypeNames.map((en) => ptOf('engraving', en)),
  ...mapX((l) => staffTypeNames.map((en) => xOf('engraving', en)[l])),
})};

/** The kinds of system markings' names (item L5l5: TConv::userName and capitalizedUserName), by their English source
 *  ("Tempo(s)"), each a plural message in Qt's forms of each language. */
export const SYSTEM_NAMES: Record<string, Record<string, string[]>> = ${JSON.stringify(systemNames)};
`;
const outLayout = 'leve/src/layoutData.ts';

// The instruments' names in each language (item L5l11), for the engine: the desktop translates them as it reads
// instruments.xml and orders.xml (InstrumentTemplate::read's mtrc, contexts "engraving/instruments" and its group,
// genre and family; ScoreOrder's names, "engraving/scoreorder"), from share/locale/instruments_<code>.ts, and names a new
// instrument with notationtypes.h's and notationparts.cpp's formats (context "notation" of musescore_<code>.ts). English
// too: en_US gives the Saxhorn its abbreviation. As Qt finds a translation (QTranslator: the message with the
// disambiguation, or else the one without it, which lrelease makes of the first message translated with that source,
// or of the one that has no disambiguation; an unfinished one is left out), each line is "disambiguation\tsource\t
// translation" under its "\x01context" line, only where it changes the text: the one without a disambiguation where it
// is not the source, and one with it where it differs from that (a line end in a text is \x02, as \x03 is a carriage
// return and \x04 a tab: descriptions end with some in Spanish). One file for each language, downloaded with the
// Instruments dialog (leve/src/locales/instruments.<code>.data.ts). With them, the texts an import writes in the score
// (item L5l14): Guitar Pro's "Music by %1", "Words by %1" and "Free time" (gpconverter.cpp and importgtp.cpp, context
// "iex_guitarpro" of musescore_<code>.ts).
const INSTRUMENT_CONTEXTS = ['engraving/instruments', 'engraving/instruments/group', 'engraving/instruments/genre', 'engraving/instruments/family', 'engraving/scoreorder'];
const TITLE_FORMATS = ['%1 in %2', '%1 in %2 %3', '%1 %2', '%1 (%2)'];
const GUITAR_PRO_TEXTS = ['Music by %1', 'Words by %1', 'Free time'];
// With `numerus` (item L5j2), the messages with plural forms too: their forms joined by \x05, in Qt's order for the
// language (the first is the one for 1).
function translationLines(file, contexts, sources, numerus = false) {
  const text = readFileSync(join(ms, `share/locale/${file}`), 'utf8');
  const lines = [];
  for (const ctx of text.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
    const context = entity(ctx[1]);
    if (!contexts.includes(context)) continue;
    const exact = new Map();
    const plain = new Map();
    const messages = [];
    for (const msg of ctx[2].matchAll(numerus ? /<message(?: numerus="yes")?>([\s\S]*?)<\/message>/g : /<message>([\s\S]*?)<\/message>/g)) {
      const source = entity(msg[1].match(/<source>([\s\S]*?)<\/source>/)[1]);
      if (sources && !sources.includes(source)) continue;
      const comment = entity(msg[1].match(/<comment>([\s\S]*?)<\/comment>/)?.[1] ?? '');
      const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
      messages.push([comment, source]);
      if (!tr || /unfinished|obsolete|vanished/.test(tr[1]) || !tr[2]) continue;
      const forms = [...tr[2].matchAll(/<numerusform>([\s\S]*?)<\/numerusform>/g)].map((form) => entity(form[1]));
      if (forms.length && forms.some((form) => !form)) continue;
      const translation = forms.length ? forms.join('\u0005') : entity(tr[2]);
      exact.set(`${comment}\t${source}`, translation);
      if (comment === '') plain.set(source, translation);
      else if (!plain.has(source) && !exact.has(`\t${source}`)) plain.set(source, translation);
    }
    const body = [];
    const line = (...fields) => body.push(fields.map((f) => f.replace(/\n/g, '\u0002').replace(/\r/g, '\u0003').replace(/\t/g, '\u0004')).join('\t'));
    for (const [source, translation] of plain) if (translation !== source) line('', source, translation);
    for (const [comment, source] of messages) {
      const translation = exact.get(`${comment}\t${source}`);
      if (comment && translation !== undefined && translation !== (plain.get(source) ?? source)) line(comment, source, translation);
    }
    if (body.length) lines.push(`\u0001${context}`, ...body);
  }
  return lines;
}
const INSTRUMENT_LANGUAGES = { en: 'en_US', pt: 'pt_BR', ...LOCALES };
const instrumentTexts = Object.fromEntries(
  Object.entries(INSTRUMENT_LANGUAGES).map(([l, code]) => [
    `leve/src/locales/instruments.${l}.data.ts`,
    `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The instruments' names in ${l === 'en' ? 'English' : l === 'pt' ? 'Brazilian Portuguese' : LANGUAGE_NAMES[l]} for the engine (item L5l11): MuseScore's translation (share/locale/instruments_${code}.ts,
// and the formats of a new instrument's name and Guitar Pro's texts from musescore_${code}.ts, item L5l14), each line
// "disambiguation\\tsource\\ttranslation" under its "\\x01context" line, only where it changes the text.
export default ${JSON.stringify([...translationLines(`instruments_${code}.ts`, INSTRUMENT_CONTEXTS), ...translationLines(`musescore_${code}.ts`, ['notation'], TITLE_FORMATS), ...translationLines(`musescore_${code}.ts`, ['iex_guitarpro'], GUITAR_PRO_TEXTS)].join('\n'))};
`,
  ]),
);

// The status bar's texts in each language (item L5j2; item L10i5: English's too, the app's en_US, which gives the
// plural texts their form for one, "Rest(s)" said "Rest"), for the engine: what it writes to say the selection
// (NotationAccessibility: the engraving's accessibleInfo and formatBarsAndBeats, with their element, duration, pitch,
// symbol and other names, all in the contexts "engraving" and "engraving/..." of musescore_<code>.ts, but the property
// names and the instruments' and score orders' own files; and NotationAccessibility's own texts, context "notation"),
// in the form of the instruments' file (translationLines), downloaded at the first selection
// (leve/src/locales/status.<code>.data.ts), with the texts that have plural forms ("Barline(s)").
const STATUS_NOTATION_TEXTS = ['Staff %1', 'Range selection; %1; %2', 'List selection'];
function statusContexts(code) {
  const text = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
  const names = [...text.matchAll(/<context>\s*<name>([^<]*)<\/name>/g)].map((m) => entity(m[1]));
  return names.filter((name) => (name === 'engraving' || name.startsWith('engraving/')) && !/^engraving\/(propertyName|instruments|scoreorder)/.test(name));
}
const statusTexts = Object.fromEntries(
  Object.entries({ en: 'en_US', pt: 'pt_BR', ...LOCALES }).map(([l, code]) => [
    `leve/src/locales/status.${l}.data.ts`,
    `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The status bar's texts in ${{ en: 'English (US)', pt: 'Brazilian Portuguese' }[l] ?? LANGUAGE_NAMES[l]} for the engine (item L5j2): MuseScore's translation of what it writes
// to say the selection (share/locale/musescore_${code}.ts, the engraving's contexts and NotationAccessibility's texts),
// each line "disambiguation\\tsource\\ttranslation" under its "\\x01context" line, only where it changes the text.
export default ${JSON.stringify([...translationLines(`musescore_${code}.ts`, statusContexts(code), undefined, true), ...translationLines(`musescore_${code}.ts`, ['notation'], STATUS_NOTATION_TEXTS)].join('\n'))};
`,
  ]),
);

// The edits' errors (item L3f4): the title and message of each MsError as MScoreErrorsController::checkAndShowMScoreError
// shows them (by MScore::errorToString's name), with the dialog's "Don't show this message again" and OK
// (StandardDialogPanel.qml, Interactive), in every language, downloaded with the first error shown (leve/src/errorData.ts).
const outErrors = 'leve/src/errorData.ts';
const errorsSource = readFileSync(join(ms, 'src/notation/internal/mscoreerrorscontroller.cpp'), 'utf8').replace(/"\s*\n\s*"/g, '');
const errorNames = new Set([...readFileSync(join(ms, 'src/engraving/dom/mscore.cpp'), 'utf8').matchAll(/case MsError::(\w+): return "(\w+)";/g)].map((m) => {
  if (m[1] !== m[2]) throw new Error(`MScore::errorToString gives ${m[2]} for ${m[1]}`);
  return m[1];
}));
const inLanguages = (ctx, en) => {
  const { pt: inPt, x } = words(ctx, en);
  return { en, pt: inPt, ...x };
};
const errorTexts = {};
for (const m of errorsSource.matchAll(/case MsError::(\w+):((?:(?!case MsError::)[\s\S])*?)break;/g)) {
  if (!errorNames.has(m[1])) throw new Error(`no ${m[1]} in MScore::errorToString`);
  const text = (field) => {
    const found = m[2].match(new RegExp(String.raw`${field} = muse::trc\("notation", ${cString}\);`));
    return found ? inLanguages('notation', unescape(found[1])) : null;
  };
  const title = text('title');
  if (!title) throw new Error(`no title for ${m[1]} in mscoreerrorscontroller.cpp`);
  const message = text('message');
  errorTexts[m[1]] = message ? { title, message } : { title };
}
if (Object.keys(errorTexts).length !== errorNames.size - 1) throw new Error('mscoreerrorscontroller.cpp has not got a text for every MsError');
const standardDialog = readFileSync(join(ms, 'src/framework/ui/qml/Muse/Ui/Dialogs/StandardDialogPanel.qml'), 'utf8');
if (!standardDialog.includes('qsTrc("global", "Don’t show this message again")')) throw new Error('no "Don’t show this message again" in StandardDialogPanel.qml');
// Item L9f: the errors the actions show in a dialog of their own (interactive()->error(title, message), with OK only),
// by their English title, as the engine gives it (leveedit.cpp)
const actionController = readFileSync(join(ms, 'src/notationscene/internal/notationactioncontroller.cpp'), 'utf8');
const actionErrors = {};
for (const [title, message] of [['Cannot create tuplet', 'Note value is too short']]) {
  if (!actionController.includes(`interactive()->error(muse::trc("notation", "${title}"), muse::trc("notation", "${message}"))`)) {
    throw new Error(`no error "${title}" in notationactioncontroller.cpp`);
  }
  actionErrors[title] = { title: inLanguages('notation', title), message: inLanguages('notation', message) };
}
// Item L10h5: Staff/Part properties' (EditStaff::applyPartProperties)
actionErrors['Invalid instrument name'] = {
  title: inLanguages('notation/staffpartproperties', 'Invalid instrument name'),
  message: inLanguages('notation/staffpartproperties', 'The instrument name is invalid.'),
};
// Item L10j: Load style's (NotationActionController::loadStyle)
actionErrors['The style file could not be loaded.'] = {
  title: inLanguages('notation', 'The style file could not be loaded.'),
  message: { en: '', pt: '', es: '', fr: '', de: '', ja: '', zh: '' },
};
const errorsText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The edits' errors (item L3f4): each MsError's title and message as MScoreErrorsController::checkAndShowMScoreError
// shows them (src/notation/internal/mscoreerrorscontroller.cpp), by MScore::errorToString's name, and the info dialog's
// "Don't show this message again" and OK, in every language of the app (MuseScore's own translation; a text it has not
// translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const ERROR_TEXTS: Record<string, { title: InLanguages; message?: InLanguages }> = ${JSON.stringify(errorTexts)};

/** Item L9f: the errors an action shows in a dialog of its own (interactive()->error: the title, the message and OK), by
 *  the English title the engine gives (NotationActionController). */
export const ACTION_ERRORS: Record<string, { title: InLanguages; message: InLanguages }> = ${JSON.stringify(actionErrors)};

export const DIALOG_TEXTS: { dontShowAgain: InLanguages; ok: InLanguages } = ${JSON.stringify({
  dontShowAgain: inLanguages('global', 'Don’t show this message again'),
  ok: inLanguages('global', 'OK'),
})};
`;

// Item L9f2: the texts of the "Create tuplet" dialog (TupletDialog, tupletdialog.ui: the desktop's "Other..." of the tuplets),
// in every language, by their place in the dialog. The two "None" differ by their comment (no tuplet number style, no
// tuplet bracket style), so they are read with it, as Qt does (context, source and comment).
const outTuplet = 'leve/src/tupletData.ts';
const tupletUi = readFileSync(join(ms, 'src/notationscene/widgets/tupletdialog.ui'), 'utf8');
const tupletCodes = { pt: 'pt_BR', es: 'es', fr: 'fr', de: 'de', ja: 'ja', zh: 'zh_CN' };
const tupletTranslations = Object.fromEntries(
  Object.entries(tupletCodes).map(([l, code]) => {
    const file = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
    const context = file.match(/<context>\s*<name>TupletDialog<\/name>([\s\S]*?)<\/context>/)?.[1] ?? '';
    const found = new Map();
    for (const msg of context.matchAll(/<message>([\s\S]*?)<\/message>/g)) {
      const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
      const comment = msg[1].match(/<comment>([\s\S]*?)<\/comment>/);
      const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
      if (source && tr && !/unfinished|obsolete|vanished/.test(tr[1]) && tr[2]?.trim()) found.set(`${entity(source[1])}\u0000${comment ? entity(comment[1]) : ''}`, entity(tr[2]));
    }
    return [l, found];
  }),
);
const tupletText = (en, comment = '') => {
  const string = comment ? `<string comment="${comment}">${en}</string>` : `<string>${en}</string>`;
  if (!tupletUi.includes(string)) throw new Error(`no ${string} in tupletdialog.ui`);
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, tupletTranslations[l].get(`${en}\u0000${comment}`) ?? en])) };
};
const tupletDialog = {
  title: tupletText('Create tuplet'),
  type: tupletText('Type'),
  ratio: tupletText('Ratio:'),
  format: tupletText('Format'),
  number: tupletText('Number'),
  numberRatio: tupletText('Ratio'),
  numberNone: tupletText('None', 'no tuplet number style'),
  bracket: tupletText('Bracket'),
  bracketAuto: tupletText('Auto'),
  bracketNone: tupletText('None', 'no tuplet bracket style'),
};
const tupletDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L9f2: the texts of the "Create tuplet" dialog (TupletDialog, src/notationscene/widgets/tupletdialog.ui), in every
// language of the app (MuseScore's own translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const TUPLET_DIALOG: Record<'title' | 'type' | 'ratio' | 'format' | 'number' | 'numberRatio' | 'numberNone' | 'bracket' | 'bracketAuto' | 'bracketNone', InLanguages> = ${JSON.stringify(tupletDialog)};
`;

// Item L9r11: the texts of Edit strings (EditStringData: editstringdata.ui and editstringdata.cpp) and of its note
// selection (EditPitch: editpitch.ui), in every language, each checked in the file that has it.
const outStrings = 'leve/src/stringsData.ts';
const contextTranslations = (name) =>
  Object.fromEntries(
    Object.entries(tupletCodes).map(([l, code]) => {
      const file = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
      const found = new Map();
      for (const context of file.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
        if (context[1] !== name) continue;
        for (const msg of context[2].matchAll(/<message>([\s\S]*?)<\/message>/g)) {
          const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
          const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
          if (source && tr && !/unfinished|obsolete|vanished/.test(tr[1]) && tr[2]?.trim()) found.set(entity(source[1]), entity(tr[2]));
        }
      }
      return [l, found];
    }),
  );
const stringsSources = {
  EditStringDataBase: readFileSync(join(ms, 'src/notationscene/widgets/editstringdata.ui'), 'utf8'),
  'notation/editstringdata': readFileSync(join(ms, 'src/notationscene/widgets/editstringdata.cpp'), 'utf8'),
  EditPitchBase: readFileSync(join(ms, 'src/notationscene/widgets/editpitch.ui'), 'utf8'),
};
const stringsTranslations = Object.fromEntries(Object.keys(stringsSources).map((name) => [name, contextTranslations(name)]));
const stringsText = (context, en) => {
  const source = stringsSources[context];
  if (!source.includes(`>${en}<`) && !source.includes(`"${en}"`)) throw new Error(`no "${en}" in the ${context} source`);
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, stringsTranslations[context][l].get(en) ?? en])) };
};
const ALWAYS_OPEN_TIP =
  '<b>Always open</b><br>On tablature staves, fret positions other than ‘0’ cannot be entered on strings marked ‘always open’. Useful for instruments with strings that are not on the fretboard, such as the theorbo.';
const stringsDialog = {
  title: stringsText('EditStringDataBase', 'String data'),
  tuning: stringsText('EditStringDataBase', 'Default strings tuning:'),
  newString: stringsText('EditStringDataBase', 'New string…'),
  editString: stringsText('EditStringDataBase', 'Edit string…'),
  deleteString: stringsText('EditStringDataBase', 'Delete string'),
  frets: stringsText('EditStringDataBase', 'Number of frets:'),
  alwaysOpen: stringsText('notation/editstringdata', 'Always open'),
  pitch: stringsText('notation/editstringdata', 'Pitch'),
  alwaysOpenTip: stringsText('notation/editstringdata', ALWAYS_OPEN_TIP),
  noteTitle: stringsText('EditPitchBase', 'Note selection'),
  selectNote: stringsText('EditPitchBase', 'Select note:'),
  octaves: [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1].map((n) => stringsText('EditPitchBase', `Octave ${n}`)),
};
const stringsDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L9r11: the texts of Edit strings (EditStringData, src/notationscene/widgets/editstringdata.ui and .cpp) and of its
// note selection (EditPitch, editpitch.ui), in every language of the app (MuseScore's own translation; a text it has not
// translated is in English, as in the app). \`octaves\`: the note selection's rows, "Octave 9" to "Octave -1".
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const STRINGS_DIALOG: Record<'title' | 'tuning' | 'newString' | 'editString' | 'deleteString' | 'frets' | 'alwaysOpen' | 'pitch' | 'alwaysOpenTip' | 'noteTitle' | 'selectNote', InLanguages> & { octaves: InLanguages[] } = ${JSON.stringify(stringsDialog)};
`;

// Item L10h: the texts of the Properties panel (src/inspector, the Inspector), in every language, each checked in the QML
// and C++ files of the Inspector that the panel has; some differ by their comment ("Auto" of a direction), so they are
// read with it, as Qt does.
const outProperties = 'leve/src/propertiesData.ts';
const inspectorDir = join(ms, 'src/inspector/qml/MuseScore/Inspector');
const inspectorSource = readdirSync(inspectorDir, { recursive: true })
  .filter((file) => /\.(qml|cpp)$/.test(file))
  .map((file) => readFileSync(join(inspectorDir, file), 'utf8'))
  .join('\n')
  .replace(/\s+/g, ' ');
const inspectorTranslations = Object.fromEntries(
  Object.entries(tupletCodes).map(([l, code]) => {
    const file = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
    const found = new Map();
    for (const context of file.matchAll(/<context>\s*<name>inspector<\/name>([\s\S]*?)<\/context>/g)) {
      for (const msg of context[1].matchAll(/<message>([\s\S]*?)<\/message>/g)) {
        const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
        const comment = msg[1].match(/<comment>([\s\S]*?)<\/comment>/);
        const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
        if (source && tr && !/unfinished|obsolete|vanished/.test(tr[1]) && tr[2]?.trim()) found.set(`${entity(source[1])}\u0000${comment ? entity(comment[1]) : ''}`, entity(tr[2]));
      }
    }
    return [l, found];
  }),
);
const inspectorText = (en, comment = '') => {
  const quoted = comment ? `qtrc("inspector", "${en}", "${comment}")` : `qtrc("inspector", "${en}")`;
  if (!inspectorSource.includes(quoted) && !inspectorSource.includes(quoted.replace('qtrc', 'qsTrc'))) throw new Error(`no ${quoted} in the Inspector`);
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, inspectorTranslations[l].get(`${en}\u0000${comment}`) ?? en])) };
};
// NoteheadSettingsModel::possibleHeadSystemTypes, in NoteHeadScheme's order from HEAD_AUTO (-1)
const headSchemes = ['Auto', 'Normal', 'Pitch names', 'Pitch names, no accidentals', 'German pitch names', 'German pitch names, no accidentals',
  'Solfège movable do', 'Solfège fixed do', '4-shape (Walker)', '7-shape (Aikin)', '7-shape (Funk)', '7-shape (Walker)'];
// NoteheadGroupsModel: the groups before HEAD_DO_WALKER, in NoteHeadGroup's order, named by TConv::translatedUserName
const headGroupNames = readFileSync(join(ms, 'src/engraving/types/types.h'), 'utf8')
  .match(/enum class NoteHeadGroup[^{]*\{([\s\S]*?)HEAD_DO_WALKER/)[1]
  .match(/HEAD_\w+/g);
const typesConv = readFileSync(join(ms, 'src/engraving/types/typesconv.cpp'), 'utf8');
const headGroupContexts = {};
const headGroups = headGroupNames.map((name) => {
  const item = typesConv.match(new RegExp(`\\{ NoteHeadGroup::${name},\\s*"[^"]+",\\s*muse::TranslatableString\\("([^"]+)",\\s*"([^"]+)"\\) \\}`));
  if (!item) throw new Error(`no name of ${name} in typesconv.cpp`);
  const [, context, en] = item;
  const names = (headGroupContexts[context] ??= contextTranslations(context));
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, names[l].get(en) ?? en])) };
});
const propertiesTexts = {
  ...Object.fromEntries(
    Object.entries({
      // Item L10j: InspectorPropertyView's reset button and style menu
      reset: 'Reset', saveAsDefault: 'Save as default style for this score', isDefault: 'This is set as the default style for this score',
      menuFor: 'Menu for “%1”', resetNamed: 'Reset “%1” to default value',
      general: 'General', visible: 'Visible', cueSize: 'Cue size', autoPlace: 'Auto-place', play: 'Play', appearance: 'Appearance',
      leadingSpace: 'Leading space', measureWidth: 'Measure width', minimumDistance: 'Minimum distance', offset: 'Offset',
      horizontal: 'Horizontal', vertical: 'Vertical', snapToGrid: 'Snap to grid', configureGrid: 'Configure grid', arrange: 'Arrange',
      forwards: 'Forwards', toFront: 'To front', backwards: 'Backwards', toBack: 'To back', color: 'Color', note: 'Note', rest: 'Rest',
      head: 'Head', stem: 'Stem', beam: 'Beam', headParentheses: 'Notehead parentheses', headNormal: 'Normal notehead',
      headWithParentheses: 'Notehead with parentheses', headGroup: 'Notehead type', hideHead: 'Hide notehead', smallHead: 'Small notehead',
      dotPosition: 'Duration dot position', showMore: 'Show more', headScheme: 'Notehead scheme', headDuration: 'Override visual duration',
      auto: 'Auto', quarter: 'Quarter', half: 'Half', whole: 'Whole', brevis: 'Brevis', noteDirection: 'Note direction',
      headOffset: 'Notehead offset', combineVoice: 'Combine with voices that share the same stem direction', on: 'On', off: 'Off',
      stemless: 'Stemless', stemSlash: 'Show stem slash', stemDirection: 'Stem direction', flagStyle: 'Flag style', thickness: 'Thickness',
      length: 'Length', stemOffset: 'Stem offset', flagOffset: 'Flag offset', beamType: 'Beam type', beamNone: 'No beam',
      beamBegin: 'Break beam left', beamInner8: 'Break inner beams (8th)', beamInner16: 'Break inner beams (16th)', beamJoin: 'Join beams',
      beamDirection: 'Beam direction', crossStaff: 'Move cross-staff beam', forceHorizontal: 'Force horizontal',
      alignRests: 'Align with other rests in the same voice',
      // Item L10h2: the other signs
      accidental: 'Accidental', articulation: 'Articulation', clef: 'Clef', keySig: 'Key signature', timeSig: 'Time signature',
      barline: 'Barline', tremolo: 'Tremolos', tuplet: 'Tuplet', vframe: 'Vertical frame', hframe: 'Horizontal frame', tframe: 'Text frame',
      fframe: 'Fretboard diagram legend', fermata: 'Fermata', bracket: 'Bracket', spacer: 'Spacer', sectionBreak: 'Section break',
      mmrest: 'Multimeasure rest', measureRepeat: 'Measure repeat', jump: 'Jump', marker: 'Marker', playCountText: 'Play count text',
      bracketType: 'Bracket type', smallAccidental: 'Small accidental', horizontalOrder: 'Horizontal order', placement: 'Placement',
      position: 'Position', above: 'Above', below: 'Below', courtesyClef: 'Show courtesy clef', clefPosition: 'Position relative to barline',
      before: 'Before', after: 'After', courtesyKey: 'Show courtesy key signature', mode: 'Mode', scale: 'Scale',
      courtesyTime: 'Show courtesy time signature', type: 'Type', repeatStyle: 'Repeat style', playCount: 'Play count', custom: 'Custom',
      hide: 'Hide', spanNext: 'Span to next staff', spanFrom: 'Span from', spanTo: 'Span to', staffDefault: 'Set as staff default',
      spanPresets: 'Span presets', default: 'Default', tick1: 'Tick 1', tick2: 'Tick 2', short1: 'Short 1', short2: 'Short 2',
      tremoloStyle: 'Style (between notes)', traditional: 'Traditional', traditionalAlternative: 'Traditional alternative',
      direction: 'Direction', numberType: 'Number type', lineThickness: 'Line thickness', featheredBeams: 'Feathered beams',
      featheringLeft: 'Feathering left', featheringRight: 'Feathering right', beamHeight: 'Beam height', lock: 'Lock',
      scaleWithStaff: 'Scale with staff size', height: 'Height', width: 'Width', gapToStaff: 'Gap to staff/frames',
      clearance: 'Clearance for notation', leftPadding: 'Left padding', rightPadding: 'Right padding', topPadding: 'Top padding',
      bottomPadding: 'Bottom padding', leftGap: 'Left gap', rightGap: 'Right gap',
      systemHeader: 'Display brackets, clefs and key signatures in the next measure', textScale: 'Text scale', diagramScale: 'Diagram scale',
      columnGap: 'Column gap', rowGap: 'Row gap', chordsPerRow: 'Chords per row', alignment: 'Alignment', alignLeft: 'Align left',
      alignCenter: 'Align center', alignRight: 'Align right', column: 'Column', span: 'Span',
      severalBrackets: 'You have multiple brackets selected. Select a single bracket to edit its settings.',
      sectionPause: 'Pause before new section starts', sectionLongNames: 'Start new section with long instrument names',
      sectionNumbers: 'Reset measure numbers for new section', sectionIndent: 'Indent first system of new section',
      sectionCourtesy: 'Hide courtesy clefs and signatures', showNumber: 'Show number', numberOffset: 'Number offset',
      numberPosition: 'Number position', jumpTo: 'Jump to', playUntil: 'Play until', continueAt: 'Continue at', playRepeats: 'Play repeats',
      markerType: 'Marker type:', label: 'Label', alignSymbol: 'Align symbol with barline',
      // Item L10h3: the lines and the texts
      glissando: 'Glissando', vibrato: 'Vibrato', vibratoWide: 'Vibrato wide', vibratoSawtooth: 'Vibrato sawtooth',
      vibratoSawtoothWide: 'Vibrato sawtooth wide', slur: 'Slur', tie: 'Tie', laissezVibrer: 'Laissez vibrer', partialTie: 'Tie (partial)',
      hopo: 'Hammer-on/pull-off', pedal: 'Pedal', ottava: 'Ottava', ottava8va: '8va alta', ottava8vb: '8va bassa',
      ottava15ma: '15ma alta', ottava15mb: '15ma bassa', ottava22ma: '22ma alta', ottava22mb: '22ma bassa', volta: 'Volta',
      hairpin: 'Hairpin', crescendo: 'Crescendo', diminuendo: 'Diminuendo', textLine: 'Text line', noteLine: 'Note-anchored line',
      tempoChange: 'Tempo change', lyricsLine: 'Lyrics line', partialLyrics: 'Partial lyrics line', lyrics: 'Lyrics',
      chordBracket: 'Chord bracket', tempo: 'Tempo', aTempo: 'A tempo', tempoPrimo: 'Tempo primo', text: 'Text', style: 'Style',
      showLine: 'Show line', allowDiagonal: 'Allow diagonal', lineStart: 'Line start', lineEnd: 'Line end',
      startHookHeight: 'Start hook height', endHookHeight: 'End hook height', startArrowHeight: 'Start arrow height',
      startArrowWidth: 'Start arrow width', endArrowHeight: 'End arrow height', endArrowWidth: 'End arrow width', lineType: 'Line type',
      lineStyle: 'Line style', dash: 'Dash', gap: 'Gap', beginText: 'Beginning text', continueText: 'Text when continuing to a new system',
      endText: 'End text', textGap: 'Gap between text and line', numbersOnly: 'Show numbers only', repeatList: 'Repeat list',
      asteriskLine: 'Make line to asterisk visible', nienteCircle: 'Niente circle', newSystemHeight: 'Height (new system)',
      voiceAssignment: 'Voice assignment', allInstrument: 'All voices on instrument', allStaff: 'All voices on this staff only',
      voice1: 'Voice 1', voice2: 'Voice 2', voice3: 'Voice 3', voice4: 'Voice 4', centerStaves: 'Center between staves',
      snapPrevious: 'Snap to previous', snapNext: 'Snap to next', adjacentDynamics: 'Alignment with adjacent dynamics',
      adjacentTempo: 'Alignment with adjacent tempo text', avoidBarlines: 'Avoid barlines', noteheadAlignment: 'Alignment with notehead',
      centerOnNotehead: 'Center on notehead', textCentering: 'Use text centering', snapDynamics: 'Align with preceding dynamic',
      verse: 'Set to verse', frame: 'Frame', border: 'Border', fillColor: 'Fill color', padding: 'Padding', cornerRadius: 'Corner radius',
      tiePlacement: 'Tie placement', lvPlacement: 'Laissez vibrer placement', inside: 'Inside', outside: 'Outside',
      minimumLength: 'Minimum length', showText: 'Show text', straight: 'Straight', wavy: 'Wavy', leftSide: 'Left', rightSide: 'Right',
      hooks: 'Hooks', hookLength: 'Hook length', both: 'Both', followTempo: 'Follow written tempo', overrideTempo: 'Override written tempo',
      specificTempo: 'Set specific tempo', bpm: 'BPM', font: 'Font', size: 'Size', bold: 'Bold', italic: 'Italic', underline: 'Underline',
      strike: 'Strikethrough', justify: 'Justify', alignTop: 'Align top', alignMiddle: 'Align middle', alignBottom: 'Align bottom',
      alignBaseline: 'Align baseline', specialCharacters: 'Insert special characters', subscript: 'Subscript', superscript: 'Superscript',
      symbolSize: 'Symbol size', lineSpacing: 'Line spacing', textStyle: 'Text style', leftFrame: 'Left-align text box within frame',
      centerFrame: 'Horizontally center text box within frame', rightFrame: 'Right-align text box within frame',
      leftNote: 'Left-align text box to note/rest', centerNote: 'Horizontally center text box to note/rest',
      rightNote: 'Right-align text box to note/rest', leftBarline: 'Left-align text box to barline',
      centerBarline: 'Horizontally center text box to barline', rightBarline: 'Right-align text box to barline',
    }).map(([key, en]) => [key, inspectorText(en)]),
  ),
  // Item L10h4: Playback, Measures, Empty staves visibility, the parts and the sections without a selection
  ...Object.fromEntries(
    Object.entries({
      playback: 'Playback', notes: 'Notes', velocity: 'Velocity', tuning: 'Tuning (cents)', arpeggio: 'Arpeggio', spreadDelay: 'Spread delay',
      fermatas: 'Fermatas', timeStretch: 'Time stretch', breaths: 'Breaths & pauses', pauseTime: 'Pause time', chromatic: 'Chromatic',
      whiteKeys: 'White keys', blackKeys: 'Black keys', diatonic: 'Diatonic', portamento: 'Portamento', defaultDiatonic: 'Default (Diatonic)',
      amount: 'Amount', easing: 'Easing method', measures: 'Measures', insertMeasures: 'Insert measures',
      deleteMeasures: 'Delete selected measures', moveToSystem: 'Move to system', previous: 'Previous', next: 'Next',
      movePrevious: 'Move measure(s) to previous system', moveNext: 'Move measure(s) to next system', lockSystem: 'Lock selected system',
      lockSystems: 'Lock selected systems', unlockSystem: 'Unlock selected system', unlockSystems: 'Unlock selected systems',
      lockHelp: 'Keep measures on the selected system(s) together and prevent them from reflowing to the next system',
      makeSystem: 'Create system from selection', makeSystemHelp: 'Create a system containing only the selected measure(s)',
      emptyStaves: 'Empty staves visibility', hideEmptyStaves: 'Hide empty staves', showEmptyStaves: 'Show empty staves',
      resetDefault: 'Reset to default', partsSync: 'Score and part synchronization', syncScore: 'Synchronize with main score',
      styleAppearance: 'Style/appearance', excludeParts: 'Exclude from parts', excludeScore: 'Exclude from score', show: 'Show',
      invisible: 'Invisible elements', formatting: 'Formatting', frames: 'Frames', pageMargins: 'Page margins', soundFlags: 'Sound flags',
      scoreAppearance: 'Score appearance', autoHideStaves: 'Automatically hide all empty staves',
      hideOptions: 'Show options for hiding empty staves', firstSystem: 'Don’t hide empty staves in first system',
      singleBrackets: 'Show brackets when spanning a single staff',
      // Item L10h5: the staff type changes, and the buttons of the properties dialogs
      staffTypeChange: 'Staff type changes', lineCount: 'Number of lines', lineDistance: 'Line distance', stepOffset: 'Step offset',
      invisibleLines: 'Invisible staff lines', staffLineColor: 'Staff line color', showBarlines: 'Show barlines',
      showLedgerLines: 'Show ledger lines', genClefs: 'Generate clefs', genTimeSigs: 'Generate time signatures',
      genKeySigs: 'Generate key signatures', instrumentNames: 'Instrument names', staffPartProperties: 'Staff/Part properties',
      staffTextProperties: 'Staff text properties', timeSigProperties: 'Time signature properties', pageSettings: 'Page settings', styleSettings: 'Style settings',
    }).map(([key, en]) => [key, inspectorText(en)]),
  ),
  // Item L10h6: the ornaments, the ambituses, the images, the symbols, the bends, the tremolo bars, and a frame's chords
  ...Object.fromEntries(
    Object.entries({
      ornament: 'Ornament', interval: 'Interval', intervalAbove: 'Interval above', intervalBelow: 'Interval below', autoDiatonic: 'Auto (diatonic)',
      minorSecond: 'Minor second', majorSecond: 'Major second', augmentedSecond: 'Augmented second', augmented: 'Augmented', perfect: 'Perfect',
      diminished: 'Diminished', unison: 'Unison', second: 'Second', third: 'Third', fourth: 'Fourth', fifth: 'Fifth', sixth: 'Sixth',
      seventh: 'Seventh', octave: 'Octave', accidentalVisibility: 'Accidental visibility', anyAlteration: 'Show any alteration',
      alwaysAccidental: 'Always display an accidental', cueNote: 'Cue note visibility', ambitus: 'Ambitus', topNote: 'Top note',
      bottomNote: 'Bottom note', matchStaff: 'Update to match the notes on the staff', image: 'Image', imageHeight: 'Image height',
      imageWidth: 'Image width', scaleToFrame: 'Scale to frame size', staffUnits: 'Use staff space units', symbol: 'Symbol',
      rotation: 'Rotation', bend: 'Bend/dive', holdLine: 'Hold line', tremoloLine: 'Tremolo line', none: 'None', normal: 'Normal', wide: 'Wide',
      tabLayout: 'Tablature staff layout', onStaff: 'On staff', aboveStaff: 'Above staff', customizeBend: 'Customize bend',
      customizeDive: 'Customize dive', startPoint: 'Start point', midpoint: 'Midpoint', endPoint: 'End point', pointAt: 'Time: %2, value: %3',
      tremoloBar: 'Tremolo bar', tremoloBarType: 'Tremolo bar type', dip: 'Dip', dive: 'Dive', releaseUp: 'Release (Up)',
      invertedDip: 'Inverted dip', return: 'Return', releaseDown: 'Release (Down)', clickPoints: 'Click to add or remove points',
      severalTremoloBars: 'You have multiple tremolo bars selected. Select a single one to edit its settings.', chords: 'Chords',
      moveUp: 'Move up', moveDown: 'Move down', resetChords: 'Reset chord list',
      noChords: 'Add chord symbols to your score and they’ll automatically appear in the legend.',
      // Item L10f: the chord symbols
      chordSymbol: 'Chord symbol', interpretation: 'Interpretation', literal: 'Literal', jazz: 'Jazz', voicing: 'Voicing', rootOnly: 'Root only',
      closeVoicing: 'Close', dropTwo: 'Drop two', sixNote: 'Six note', fourNote: 'Four note', threeNote: 'Three note',
      chordDuration: 'Duration', untilChord: 'Until the next chord symbol', untilMeasure: 'Until the end of the measure',
      untilAttached: 'Until the end of the attached duration', excludeAlign: 'Exclude from vertical alignment',
      noStack: 'Do not stack modifiers', bassScale: 'Bass note scale', addDiagram: 'Add fretboard diagram',
      // Item L10f2: the fretboard diagrams
      fretDiagram: 'Fretboard diagram', settings: 'Settings', barre: 'Barré', multipleDots: 'Multiple dots', fretMark: 'Marker type',
      cross: 'Cross', square: 'Square', triangle: 'Triangle', fretStrings: 'Strings', visibleFrets: 'Visible frets', fretNumber: 'Fret number',
      showNut: 'Show nut', orientation: 'Orientation', showFingerings: 'Show fingerings', fingerFor: 'Finger for string %1',
      severalDiagrams: 'You have multiple fretboard diagrams selected. Select a single diagram to edit its settings.',
    }).map(([key, en]) => [key, inspectorText(en)]),
  ),
  clear: inLanguages('global', 'Clear'),
  // (item L10f2: 4.7.6's Portuguese and Spanish of "General" end in a colon, the section's and the diagram's tab)
  general: Object.fromEntries(Object.entries(inspectorText('General')).map(([code, text]) => [code, text.replace(/:$/, '')])),
  // (4.7.6's Portuguese of "Lock selected systems" says the opposite, "Desbloquear"; its singular is right)
  lockSystems: { ...inspectorText('Lock selected systems'), pt: 'Bloquear sistemas selecionados' },
  ...Object.fromEntries(
    Object.entries({ afterSelection: 'After selection', beforeSelection: 'Before selection', startOfScore: 'At start of score', endOfScore: 'At end of score' }).map(([key, en]) => {
      if (!inspectorSource.includes(`qsTrc("notation", "${en}")`)) throw new Error(`no "${en}" in the Inspector`);
      return [key, inLanguages('notation', en)];
    }),
  ),
  ...Object.fromEntries(
    [['easeNormal', 'Normal'], ['easeIn', 'Ease in'], ['easeOut', 'Ease out']].map(([key, en]) => [key, inspectorText(en, 'gradual tempo change method')]),
  ),
  ...Object.fromEntries(
    [['dotAuto', 'Auto', 'augmentation dot position'], ['dotDown', 'Down', 'augmentation dot position'], ['dotUp', 'Up', 'augmentation dot position'],
      ['directionAuto', 'Auto', 'direction'], ['down', 'Down', 'direction'], ['up', 'Up', 'direction'], ['left', 'Left', 'direction'],
      ['right', 'Right', 'direction'], ['flagTraditional', 'Traditional', 'Note flags'], ['flagStraight', 'Straight', 'Note flags'],
      // (item L10h2)
      ['bracketNone', 'None', 'bracket type'], ['bracketParentheses', 'Parentheses', 'bracket type'], ['bracketSquare', 'Brackets', 'bracket type'],
      ['number', 'Number', 'tuplet number type'], ['ratio', 'Ratio', 'tuplet number type'], ['numberNone', 'None', 'tuplet number type'],
      ['tupletAuto', 'Auto', 'tuplet bracket type'], ['tupletBracket', 'Bracket', 'tuplet bracket type'], ['tupletNone', 'None', 'tuplet bracket type'],
      ['featheringNone', 'None', 'beam feathering type'], ['decelerate', 'Decelerate', 'beam feathering type'], ['accelerate', 'Accelerate', 'beam feathering type'],
      // (item L10h3)
      ['hookNormal', 'Normal', 'hook type'], ['hook90', 'Hooked 90°', 'hook type'], ['hook45', 'Hooked 45°', 'hook type'],
      ['hook90T', 'Hooked 90° T-style', 'hook type'], ['lineArrow', 'Line arrow', 'hook type'], ['filledArrow', 'Filled arrow', 'hook type'],
      ['asterisk', 'Asterisk', 'hook type'], ['voltaNormal', 'Normal', 'volta hook type'], ['volta90', 'Hooked 90°', 'volta hook type'],
      ['lineNormal', 'Normal', 'line type'], ['lineDashed', 'Dashed', 'line type'], ['lineDotted', 'Dotted', 'line type'],
      ['slurNormal', 'Normal', 'slur style'], ['slurWideDashed', 'Wide dashed', 'slur style'], ['slurDashed', 'Dashed', 'slur style'],
      ['slurDotted', 'Dotted', 'slur style'], ['frameNone', 'None', 'text frame type'], ['frameRectangle', 'Rectangle', 'text frame type'],
      ['frameCircle', 'Circle', 'text frame type'],
      // (item L10h6)
      ['major', 'Major', 'interval quality'], ['minor', 'Minor', 'interval quality']]
      .map(([key, en, comment]) => [key, inspectorText(en, comment)]),
  ),
  // (item L10h5)
  measureProperties: inLanguages('MeasurePropertiesBase', 'Measure properties'),
  sp: inLanguages('global', 'sp'),
  mm: inLanguages('global', 'mm'),
  seconds: inLanguages('global', 's'),
  lines: inLanguages('global', 'li'),
  // (item L10h3: these two are in the Inspector under a context of their own, "inspector " with a space)
  ...Object.fromEntries([['dynamics', 'Dynamics'], ['expression', 'Expression']].map(([key, en]) => {
    const quoted = `qtrc("inspector ", "${en}")`;
    if (!inspectorSource.includes(quoted)) throw new Error(`no ${quoted} in the Inspector`);
    const names = contextTranslations('inspector ');
    return [key, { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, names[l].get(en) ?? inspectorTranslations[l].get(`${en}\u0000`) ?? en])) }];
  })),
};
// Item L10h6: the notes of an ambitus (AmbitusSettings.qml's tpcListModel), by their tonal pitch class
const tpcNames = contextTranslations('global');
const tpcs = [...'CDEFGAB'].flatMap((step) =>
  ['♭♭', '♭', '', '♯', '♯♯'].map((sign, at) => {
    const en = `${step}${sign}`;
    if (!inspectorSource.includes(`qsTrc("global", "${en}")`)) throw new Error(`no "${en}" in the Inspector`);
    // (Tpc: in fifths, F♭♭ -1 and C 14)
    return [14 + ('FCGDAEB'.indexOf(step) - 1) + (at - 2) * 7, { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, tpcNames[l].get(en) ?? en])) }];
  }),
);
// Item L10h2: the key signatures' modes (KeySignatureSettings.qml, KeyMode from -1, unknown), the barlines' types
// (BarlineSettings.qml: BarLineType and its name) and the markers' (MarkerType, named by TConv::translatedUserName)
const keyModes = ['Unknown', 'None', 'Major', 'Minor', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Ionian', 'Locrian'];
const barlineTypes = [[0x1, 'Single barline'], [0x2, 'Double barline'], [0x10, 'Dashed barline'], [0x20, 'Final barline'], [0x80, 'Dotted barline'],
  [0x100, 'Reverse final barline'], [0x200, 'Heavy barline'], [0x400, 'Heavy double barline'], [0x4, 'Left (start) repeat barline'],
  [0x8, 'Right (end) repeat barline'], [0x40, 'Right and left (end/start) repeat barline']];
const markerTypes = [...readFileSync(join(ms, 'src/engraving/types/types.h'), 'utf8').match(/enum class MarkerType[^{]*\{([\s\S]*?)\}/)[1].matchAll(/^\s*([A-Z_]+)/gm)].map(([, name]) => {
  const item = typesConv.match(new RegExp(`\\{ MarkerType::${name},\\s*"[^"]+",\\s*muse::TranslatableString\\("([^"]+)",\\s*"([^"]+)"\\) \\}`));
  if (!item) throw new Error(`no name of the marker ${name} in typesconv.cpp`);
  const [, context, en] = item;
  const names = (headGroupContexts[context] ??= contextTranslations(context));
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, names[l].get(en) ?? en])) };
});
// Item L10h3: the text styles (TextStyleType after DEFAULT, named by TConv::userName)
const textStyles = [...readFileSync(join(ms, 'src/engraving/types/types.h'), 'utf8').match(/enum class TextStyleType[^{]*\{([\s\S]*?)TEXT_TYPES/)[1].matchAll(/^\s*([A-Z][A-Z_0-9]+)/gm)]
  .map(([, name]) => name)
  .filter((name) => name !== 'DEFAULT')
  .map((name) => {
    const item = typesConv.match(new RegExp(`\\{ TextStyleType::${name},\\s*"[^"]+",\\s*muse::TranslatableString\\("([^"]+)",\\s*"([^"]+)"\\) \\}`));
    if (!item) throw new Error(`no name of the text style ${name} in typesconv.cpp`);
    const [, context, en] = item;
    const names = (headGroupContexts[context] ??= contextTranslations(context));
    return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, names[l].get(en) ?? en])) };
  });
// Item L10h4: the names of the properties the panel changes (propertyUserName: "Edit %1"'s), in the engine's source of it
const propertySource = readFileSync(join(ms, 'src/engraving/dom/property.cpp'), 'utf8');
const propertyTranslations = contextTranslations('engraving/propertyName');
const propertyNames = {};
for (const pid of new Set([...readFileSync('tools/leve/engine/leveinspector.cpp', 'utf8').matchAll(/Pid::(\w+)/g)].map(([, name]) => name))) {
  const en = propertySource.match(new RegExp(`\\{ Pid::${pid},[^\\n]*"engraving/propertyName", "([^"]+)"`))?.[1];
  if (!en) continue;
  const names = Object.keys(tupletCodes).map((l) => [l, propertyTranslations[l].get(en) ?? en]);
  if (names.some(([, name]) => name !== en)) propertyNames[en] = { en, ...Object.fromEntries(names) };
}
const propertiesDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10h: the texts of the Properties panel (the Inspector, src/inspector), in every language of the app (MuseScore's
// own translation; a text it has not translated is in English, as in the app). HEAD_SCHEMES: NoteheadSettingsModel's, by
// NoteHeadScheme from -1 (auto); HEAD_GROUPS: NoteheadGroupsModel's, by NoteHeadGroup. Item L10h2: KEY_MODES, by KeyMode from -1
// (unknown); BARLINE_TYPES, each BarLineType and its name; MARKER_TYPES, by MarkerType. Item
// L10h3: TEXT_STYLES, by TextStyleType from 1 (the last twelve, the user's).
export type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const PROPERTIES: Record<${Object.keys(propertiesTexts).map((key) => `'${key}'`).join(' | ')}, InLanguages> = ${JSON.stringify(propertiesTexts)};

export const HEAD_SCHEMES: InLanguages[] = ${JSON.stringify(headSchemes.map((en) => inspectorText(en, 'notehead scheme')))};

export const HEAD_GROUPS: InLanguages[] = ${JSON.stringify(headGroups)};

export const KEY_MODES: InLanguages[] = ${JSON.stringify(keyModes.map((en) => inspectorText(en, 'key signature mode')))};

export const BARLINE_TYPES: [number, InLanguages][] = ${JSON.stringify(barlineTypes.map(([type, en]) => [type, inspectorText(en)]))};

export const MARKER_TYPES: InLanguages[] = ${JSON.stringify(markerTypes)};

export const TEXT_STYLES: InLanguages[] = ${JSON.stringify(textStyles)};

/** Item L10h6: the notes, each with its tonal pitch class (Tpc). */
export const TPCS: [number, InLanguages][] = ${JSON.stringify(tpcs)};

/** Item L10h4: the properties' names in the undo's ("Edit %1"), by the English one. */
export const PROPERTY_NAMES: Record<string, InLanguages> = ${JSON.stringify(propertyNames)};
`;

// Item L10h5: the texts of the properties dialogs (EditStaff, EditStaffType, MeasurePropertiesDialog,
// StaffTextPropertiesDialog and TimeSignaturePropertiesDialog), in every language, each checked in the file that has it.
// The texts that differ by their comment ("None") are read with it, as Qt does.
const outDialogs = 'leve/src/propertyDialogsData.ts';
const outStaffSamples = 'leve/src/staffSamples.ts';
const widgets = join(ms, 'src/notationscene/widgets');
const styleQml = join(ms, 'src/notationscene/qml/MuseScore/NotationScene/styledialog');
const dialogSources = Object.fromEntries(
  Object.entries({
    EditStaffBase: [widgets, 'editstaff.ui'],
    EditStaffType: [widgets, 'editstafftype.ui'],
    MeasurePropertiesBase: [widgets, 'measureproperties.ui'],
    'notation/measureproperties': [widgets, 'measureproperties.cpp'],
    StaffTextPropertiesDialog: [widgets, 'stafftextpropertiesdialog.ui'],
    'notation/stafftextproperties': [widgets, 'stafftextpropertiesdialog.cpp'],
    TimeSigProperties: [ms, 'src/palette/widgets/timesignaturepropertiesdialog.ui'],
    // Item L10f: Realize chord symbols
    RealizeHarmonyDialogBase: [widgets, 'realizeharmonydialog.ui'],
    VoicingSelect: [widgets, 'voicing_select.ui'],
    // Item L10i5: Select > More…
    SelectDialog: [widgets, 'selectdialog.ui'],
    SelectNoteDialog: [widgets, 'selectnotedialog.ui'],
    // Item L10k: Page settings and Measures per system
    PageSettingsBase: [widgets, 'pagesettings.ui'],
    BreaksDialog: [widgets, 'breaksdialog.ui'],
    // Item L10l: Tools > Transpose
    TransposeDialogBase: [widgets, 'transposedialog.ui'],
    'notation/add-remove-system-breaks': [widgets, 'breaksdialog.cpp'],
    engraving: [ms, 'src/engraving/dom/stafftype.cpp'],
    'engraving/staffgroup': [ms, 'src/engraving/types/typesconv.cpp'],
    'engraving/sym': [ms, 'src/engraving/types/symnames.cpp'],
    // Item L10j: the Style dialog
    EditStyleBase: [widgets, 'editstyle.ui'],
    'notation/editstyle': [widgets, 'editstyle.cpp'],
    notation: [widgets, 'editstyle.cpp'],
    'notation/editstyle/barlines': [widgets, 'editstyle.cpp'],
    'notation/editstyle/tupletCentering': [widgets, 'editstyle.cpp'],
    // Item L10j2: its pages in QML
    'notation/editstyle/voltas': [styleQml, 'VoltasPage.qml'],
    'notation/editstyle/timesignatures': [styleQml, 'ClefKeyTimeSigPage.qml'],
    'notation/editstyle/accidentals': [styleQml, 'AccidentalsPage.qml'],
    'notation/editstyle/slursandties': [styleQml, 'SlursSection.qml'],
    'notation/editstyle/bends': [styleQml, 'BendsPage.qml'],
    'notation/editstyle/hammeronpulloff': [styleQml, 'HammerOnPullOffTappingPage.qml'],
    'notation/editstyle/repeatplaycount': [styleQml, 'RepeatPage.qml'],
    'notation/editstyle/chordsymbols': [styleQml, 'ChordSymbolsPage.qml'],
    inspector: [styleQml, 'TiesSection.qml'],
    global: [styleQml, 'SlursSection.qml'],
  }).map(([context, [dir, file]]) => [context, entity(readFileSync(join(dir, file), 'utf8'))]),
);
const dialogTranslations = Object.fromEntries(Object.keys(dialogSources).map((context) => [context, new Map()]));
for (const [l, code] of Object.entries(tupletCodes)) {
  const file = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
  for (const context of file.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
    const found = dialogTranslations[entity(context[1])];
    if (!found) continue;
    for (const msg of context[2].matchAll(/<message>([\s\S]*?)<\/message>/g)) {
      const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
      const comment = msg[1].match(/<comment>([\s\S]*?)<\/comment>/);
      const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
      if (source && tr && !/unfinished|obsolete|vanished/.test(tr[1]) && tr[2]?.trim()) found.set(`${l}\u0000${entity(source[1])}\u0000${comment ? entity(comment[1]) : ''}`, entity(tr[2]));
    }
  }
}
const dialogText = (context, en, comment = '') => {
  const source = dialogSources[context];
  if (!source.includes(`>${en}<`) && !source.includes(`"${en}"`)) throw new Error(`no "${en}" in the ${context} source`);
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, dialogTranslations[context].get(`${l}\u0000${en}\u0000${comment}`) ?? en])) };
};
const dialogTexts = (context, texts) => Object.fromEntries(Object.entries(texts).map(([key, en]) => [key, dialogText(context, en)]));
// Item L10k: a unit's suffix in Page settings (PageSettings::updateValues: muse::qtrc("global", …), with its comment)
const pageSettingsSource = readFileSync(join(widgets, 'pagesettings.cpp'), 'utf8');
const unitText = (en, comment = '') => {
  if (!pageSettingsSource.includes(`muse::qtrc("global", "${en}"${comment ? `, /*disambiguation*/ "${comment}")` : ')'}`)) throw new Error(`no "${en}" unit in pagesettings.cpp`);
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, dialogTranslations.global.get(`${l}\u0000${en}\u0000${comment}`) ?? en])) };
};
const propertyDialogs = {
  ...dialogTexts('EditStaffBase', {
    staffTitle: 'Staff/Part properties', staffGroup: 'Staff properties', lines: 'Lines:', lineDistance: 'Line distance:',
    extraDistance: 'Extra distance above staff:', scale: 'Scale:', lineColor: 'Staff line color:', showClef: 'Show clef',
    showTime: 'Show time signature', showBarlines: 'Show barlines', hideBarline: 'Hide system barline', invisible: 'Invisible staff lines',
    mergeRests: 'Merge matching rests:', auto: 'Auto', on: 'On', off: 'Off', styleGroup: 'Style group:',
    advanced: 'Advanced style properties…', noReflect: 'Don’t reflect transposition in linked tablature staves', partGroup: 'Part properties',
    instrument: 'Instrument:', replaceInstrument: 'Replace instrument…', longName: 'Long instrument name:',
    shortName: 'Short instrument name:', pitchRange: 'Usable pitch range:', amateur: 'Amateur:', professional: 'Professional:',
    edit: 'Edit', transposition: 'Transposition:', transpositionTip: 'Interval from written to sounding pitch', octaves: 'Octave(s) +',
    octave: 'Octave', interval: 'Interval', up: 'Up', down: 'Down', preferSharpFlat: 'Prefer sharps or flats for transposed key signatures:',
    sharpFlatNone: 'None', sharps: 'Sharps', flats: 'Flats', stringCount: 'Number of strings:', editStrings: 'Edit string data…',
    previousStaff: 'Apply and go to previous staff', nextStaff: 'Apply and go to next staff',
  }),
  ...dialogTexts('EditStaffType', {
    typeTitle: 'Edit staff type', showKey: 'Show key signature', ledgerLines: 'Show ledger lines', stemless: 'Stemless',
    headScheme: 'Notehead scheme:', preview: 'Preview', upsideDown: 'Upside down', fretMarks: 'Fret marks', noteValues: 'Note values',
    textStyle: 'Text style', fontPreset: 'Tab font preset', editTextStyle: 'Edit text style', font: 'Font:', size: 'Size:',
    verticalOffset: 'Vertical offset:', marksDrawn: 'Marks are drawn:', onLines: 'On lines', aboveLines: 'Above lines',
    linesAre: 'Lines are:', continuous: 'Continuous', broken: 'Broken', marksAre: 'Marks are:', numbers: 'Numbers', letters: 'Letters',
    fingering: 'Show fingering in tablature', shownAs: 'Shown as:', noteSymbols: 'Note symbols', stemsBeams: 'Stems and beams',
    repeat: 'Repeat:', never: 'Never', newSystem: 'At new system', newMeasure: 'At new meas.', always: 'Always', stemStyle: 'Stem style:',
    besideStaff: 'Beside staff', throughStaff: 'Through staff', stemPosition: 'Stem position:', above: 'Above', below: 'Below',
    halfNotes: 'Half notes:', shortStem: 'As short stem', slashedStem: 'As slashed stem', showRests: 'Show rests', template: 'Template:',
    resetTemplate: '< Reset to template',
  }),
  // (the dialogs' Apply is QDialogButtonBox's; the app's word for it is the desktop's own button)
  apply: inLanguages('global', 'Apply'),
  valuesNone: dialogText('EditStaffType', 'None', 'neither note symbols nor stems and beams'),
  minimNone: dialogText('EditStaffType', 'None', 'neither short nor slashed stem'),
  ...dialogTexts('MeasurePropertiesBase', {
    staves: 'Staves', staff: 'Staff', visible: 'Visible', measureStemless: 'Stemless', duration: 'Measure duration', nominal: 'Nominal:',
    actual: 'Actual:', other: 'Other', irregular: 'Exclude from measure count', breakMmr: 'Break multimeasure rest', playCount: 'Play count:',
    stretch: 'Layout stretch:', numberOffset: 'Add to measure number:', numberMode: 'Measure number mode:', numberAuto: 'Auto',
    numberShow: 'Always show', numberHide: 'Always hide', previousMeasure: 'Apply and go to previous measure',
    nextMeasure: 'Apply and go to next measure', measureTitle: 'Measure properties',
  }),
  measureOf: dialogText('notation/measureproperties', 'Properties for measure %1'),
  ...dialogTexts('notation/stafftextproperties', { systemTextTitle: 'System text properties', staffTextTitle: 'Staff text properties' }),
  ...dialogTexts('StaffTextPropertiesDialog', {
    swingSettings: 'Swing settings', swing: 'Swing:', swingOff: 'Off', eighth: 'Eighth', sixteenth: 'Sixteenth', swingRatio: 'Swing ratio:',
  }),
  ...dialogTexts('TimeSigProperties', {
    timeTitle: 'Time Signature Properties', timeOther: 'Other:', timeText: 'Text:',
    appearance: 'Appearance (visual only; will not affect actual measure duration)',
  }),
  // Item L10f: Realize chord symbols (the table's heads are not translated there: the app's own words)
  ...dialogTexts('RealizeHarmonyDialogBase', {
    realizeTitle: 'Realize chord symbols', toBeRealized: 'Chord symbols to be realized:', override: 'Override with custom options',
  }),
  realizeMore: inLanguages('global', 'Show more…'),
  realizeLess: inLanguages('global', 'Show less…'),
  ...dialogTexts('VoicingSelect', {
    interpretation: 'Interpretation:', jazz: 'Jazz', literal: 'Literal', voicing: 'Voicing:', voicingAuto: 'Auto', rootOnly: 'Root only',
    closeVoicing: 'Close', dropTwo: 'Drop two', sixNote: 'Six note', fourNote: 'Four note', threeNote: 'Three note',
    chordDuration: 'Duration:', untilChord: 'Until next chord symbol', untilMeasure: 'Until measure end', restDuration: 'Chord/rest duration',
  }),
  realizeName: { en: 'Name', pt: 'Nome', es: 'Nombre', fr: 'Nom', de: 'Name', ja: '名前', zh: '名称' },
  realizeIntervals: { en: 'Intervals', pt: 'Intervalos', es: 'Intervalos', fr: 'Intervalles', de: 'Intervalle', ja: '音程', zh: '音程' },
  realizeNotes: { en: 'Notes', pt: 'Notas', es: 'Notas', fr: 'Notes', de: 'Noten', ja: '音符', zh: '音符' },
  // Item L10k: Page settings (pagesettings.ui; the units' suffixes are PageSettings::updateValues', in "global")
  ...dialogTexts('PageSettingsBase', {
    pageTitle: 'Page settings', pageReset: 'Reset all page settings to default', pageParts: 'Apply to all parts', pageSize: 'Page size',
    portrait: 'Portrait', landscape: 'Landscape', twoSided: 'Two sided', pageWidth: 'Width:', pageHeight: 'Height:', scaling: 'Scaling',
    staffSpace: 'Staff space (sp):', staffSpaceTip: 'Distance between two lines on a standard 5-line staff', unit: 'Unit',
    inch: 'Inch (in)', millimeter: 'Millimeter (mm)', oddMargins: 'Odd page margins', evenMargins: 'Even page margins', marginLeft: 'Left',
    marginRight: 'Right', marginTop: 'Top', marginBottom: 'Bottom', firstPage: 'First page number:',
  }),
  pageMm: unitText('mm'),
  pageIn: unitText('in', 'abbreviation of inch'),
  // Item L10k: Measures per system (breaksdialog.ui, and the line of its first choice, BreaksDialog's constructor)
  ...dialogTexts('BreaksDialog', {
    breaksTitle: 'Measures per system', breaksInterval: 'Lock layout with X measures per system', breaksCount: 'Number of measures',
    breaksLock: 'Add system locks to each system', breaksRemove: 'Remove current system locks',
  }),
  breaksLine: dialogText('notation/add-remove-system-breaks', 'Lock layout with %1 measure(s) per system'),
  // Item L10l: Tools > Transpose (transposedialog.ui)
  ...dialogTexts('TransposeDialogBase', {
    trTitle: 'Transpose', trChromatic: 'Transpose chromatically', trToKey: 'To Key', trToKeyTip: 'Transpose to key (specified at concert pitch)',
    trClosest: 'Closest', trUp: 'Up', trDown: 'Down', trByInterval: 'By interval', trByIntervalTip: 'Transpose by interval',
    trIntervalType: 'Interval type', trKeys: 'Transpose key signatures', trDiatonic: 'Transpose diatonically', trDegreeType: 'Degree type',
    trKeepDegree: 'Keep degree alterations', trOptions: 'Options', trChordNames: 'Transpose chord symbols and fretboard diagrams',
    trAccidentals: 'Accidentals:', trSingle: 'Single ♯ and ♭ only', trDouble: 'Use double ♯ and ♭',
  }),
};
const intervals = [...dialogSources.EditStaffBase.matchAll(/<string>(\d+ - [^<]+)<\/string>/g)].map(([, en]) => dialogText('EditStaffBase', en));
if (intervals.length !== 26) throw new Error(`${intervals.length} intervals in editstaff.ui`);
const staffPresets = [...dialogSources.engraving.matchAll(/StaffType\(StaffGroup::\w+,\s*u"[^"]+",\s*muse::mtrc\("engraving", "([^"]+)"\)/g)].map(([, en]) => dialogText('engraving', en));
// (SymNames' two lists, in the same order: the symbols' names and what they are called)
const symbolNames = [...dialogSources['engraving/sym'].match(/s_symNames \{ \{([\s\S]*?)^\} \};/m)[1].matchAll(/^ {4}"([^"]+)",?(?:\s*\/\/.*)?$/gm)].map(([, name]) => name);
const symbolTitles = [...dialogSources['engraving/sym'].matchAll(/^ {4}muse::TranslatableString(?:::untranslatable)?\((?:"engraving\/sym",\s*)?"((?:[^"\\]|\\.)*)"\)/gm)].map(([, name]) => name);
if (symbolNames.length !== symbolTitles.length) throw new Error(`${symbolNames.length} symbols, ${symbolTitles.length} titles: ${symbolNames.slice(-2)} ${symbolTitles.slice(-2)}`);
// Item L10l: Transpose's three lists (keyList, from C♭ major; intervalList, in Interval::allIntervals' order; degreeList),
// each read from its QComboBox in transposedialog.ui
const transposeList = (name, count) => {
  const ui = dialogSources.TransposeDialogBase;
  const from = ui.indexOf(`name="${name}"`);
  const items = [...ui.slice(from, ui.indexOf('</widget>', from)).matchAll(/<property name="text">\s*<string>([^<]+)<\/string>/g)].map(([, en]) => dialogText('TransposeDialogBase', en));
  if (from < 0 || items.length !== count) throw new Error(`${items.length} items in transposedialog.ui's ${name}`);
  return items;
};
const prolations = Array.from({ length: 11 }, (_, at) => dialogText('engraving/sym', symbolTitles[symbolNames.indexOf(`mensuralProlation${at + 1}`)]));
const dialogsDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10h5: the texts of the properties dialogs (propertyDialogs.ts), in every language of the app (the original's
// own translation; a text it has not translated is in English, as there). INTERVALS: Staff/Part properties' list;
// STAFF_PRESETS: StaffType::presets' names, and STAFF_GROUPS, by StaffGroup; PROLATIONS: the other time signatures'
// symbols, mensuralProlation1 to 11.
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const PROPERTY_DIALOGS: Record<${Object.keys(propertyDialogs).map((key) => `'${key}'`).join(' | ')}, InLanguages> = ${JSON.stringify(propertyDialogs)};

export const INTERVALS: InLanguages[] = ${JSON.stringify(intervals)};

export const STAFF_PRESETS: InLanguages[] = ${JSON.stringify(staffPresets)};

export const STAFF_GROUPS: InLanguages[] = ${JSON.stringify(['Standard', 'Percussion', 'Tablature'].map((en) => dialogText('engraving/staffgroup', en)))};

export const PROLATIONS: InLanguages[] = ${JSON.stringify(prolations)};

export const TRANSPOSE_KEYS: InLanguages[] = ${JSON.stringify(transposeList('keyList', 15))};

export const TRANSPOSE_INTERVALS: InLanguages[] = ${JSON.stringify(transposeList('intervalList', 26))};

export const TRANSPOSE_DEGREES: InLanguages[] = ${JSON.stringify(transposeList('degreeList', 6))};
`;
// Item L10j: the Style dialog: its pages (style-pages.mjs) and its own texts. In a page a title is its place in STYLE_TEXTS.
const outStyle = 'leve/src/styleData.ts';
const styleTexts = [];
const styleTextPlaces = new Map();
const styleText = (context, en, comment = '') => {
  // (a text of the app's own comes in every language)
  const tidy = (text) => text.replace(/\s+/g, ' ').replace(/&&/g, '&').trim();
  const inEach = typeof en === 'object' ? en : { en: tidy(en), ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, tidy((context && dialogTranslations[context].get(`${l}\u0000${en}\u0000${comment}`)) || en)])) };
  const key = JSON.stringify(inEach);
  if (!styleTextPlaces.has(key)) styleTextPlaces.set(key, styleTexts.push(inEach) - 1);
  return styleTextPlaces.get(key);
};
// Item L10j2: the text styles as a .mss file writes them, in their order (TEXT_STYLES), and the style of each one's place
const styleSource = readFileSync(join(ms, 'src/engraving/style/textstyle.cpp'), 'utf8');
const styleTextStyles = [];
const styleOffsets = {};
const styleSids = {};
const TEXT_STYLE_PROPERTIES = ['FontFace', 'FontSize', 'LineSpacing', 'SizeSpatiumDependent', 'FontStyle', 'Color', 'TextAlign', 'Offset', 'FrameType', 'FramePadding', 'FrameWidth', 'FrameRound', 'FrameBorderColor', 'FrameFillColor', 'MusicalSymbolsScale', 'MusicalSymbolsSize', 'Position'];
for (const [, name] of readFileSync(join(ms, 'src/engraving/types/types.h'), 'utf8').match(/enum class TextStyleType[^{]*\{([\s\S]*?)TEXT_TYPES/)[1].matchAll(/^\s*([A-Z][A-Z_0-9]+)/gm)) {
  if (name === 'DEFAULT') continue;
  const [, written] = typesConv.match(new RegExp(`\\{ TextStyleType::${name},\\s*"([^"]+)"`));
  const [, kept] = styleSource.match(new RegExp(`case TextStyleType::${name}: return &(\\w+);`));
  const [, offset] = styleSource.match(new RegExp(`const TextStyle ${kept} [\\s\\S]*?TextStylePropertyType::Offset,\\s*Sid::(\\w+)`));
  styleTextStyles.push([written, styleText(null, textStyles[styleTextStyles.length])]);
  styleOffsets[written] = offset;
  const [, table] = styleSource.match(new RegExp(`const TextStyle ${kept} \\{ \\{([\\s\\S]*?)\\} \\};`));
  const sids = new Map([...table.matchAll(/TextStylePropertyType::(\w+),\s*Sid::(\w+)/g)].map(([, type, sid]) => [type, sid]));
  // (some have no line spacing or no position: "-")
  if (sids.size < TEXT_STYLE_PROPERTIES.length - 1) throw new Error(`${sids.size} properties of ${name}`);
  styleSids[written] = TEXT_STYLE_PROPERTIES.map((type) => sids.get(type) ?? '-').join(' ');
}
// Item L10j3: the text styles that can be edited, in their order: [code, .mss value, title, the styles of its properties]
const stylePage = readFileSync(join(widgets, 'editstyle.cpp'), 'utf8');
const editedCodes = [...stylePage.match(/ALL_TEXT_STYLE_SUBPAGE_CODES \{([\s\S]*?)\};/)[1].matchAll(/"([^"]+)"/g)].map(([, code]) => code);
const editedStyles = styleTextStyles.filter(([written]) => written !== 'dynamics').map(([written, title], at) => [editedCodes[at], written, title, styleSids[written]]);
if (editedStyles.length !== editedCodes.length) throw new Error(`${editedStyles.length} text styles, ${editedCodes.length} codes`);
const { pages: stylePageList, left: styleLeft } = stylePages(readFileSync(join(widgets, 'editstyle.ui'), 'utf8'), readFileSync(join(widgets, 'editstyle.cpp'), 'utf8'), styleText, styleQml, styleTextStyles);
if (styleLeft.length) throw new Error(`not in the Style dialog's pages: ${styleLeft}`);
const styleOwn = (en, comment) => styleTexts[styleText('notation/editstyle', en, comment)];
const styleUi = (en) => styleTexts[styleText('EditStyleBase', en)];
// (the two that say the original's name are the app's own)
const styleDialogTexts = {
  resetNamed: inspectorText('Reset “%1” to default value'),
  title: styleUi('Style'), resetAll: styleUi('Reset all styles to default'), applyParts: styleOwn('Apply to all parts'),
  macros: styleOwn('Using variables in the header/footer'),
  macrosText: styleOwn('Type these special character combinations in the fields above to reference document data in the header/footer.'),
  tags: styleOwn('<b>Metadata tags and current values</b> (configured in <b>File > Project properties…</b>)'),
  tagsText: styleOwn('Type $:tag: into a field above, replacing the word ‘tag’ with one of the labels below. Its associated metadata will be shown on your score.'),
};
// (the desktop shows these three only as drawings)
Object.assign(styleDialogTexts, {
  width: { en: 'Width', pt: 'Largura', es: 'Ancho', fr: 'Largeur', de: 'Breite', ja: '幅', zh: '宽度' },
  height: { en: 'Height', pt: 'Altura', es: 'Altura', fr: 'Hauteur', de: 'Höhe', ja: '高さ', zh: '高度' },
  textStyle: inspectorText('Text style'), bold: inspectorText('Bold'), italic: inspectorText('Italic'), underline: inspectorText('Underline'), strike: inspectorText('Strikethrough'),
  alignLeft: inspectorText('Align left'), alignCenter: inspectorText('Align center'), alignRight: inspectorText('Align right'), justify: inspectorText('Justify'),
  alignTop: inspectorText('Align top'), alignMiddle: inspectorText('Align middle'), alignBottom: inspectorText('Align bottom'), alignBaseline: inspectorText('Align baseline'),
  placeLeft: inspectorText('Left-align text box to note/rest'), placeCenter: inspectorText('Horizontally center text box to note/rest'), placeRight: inspectorText('Right-align text box to note/rest'),
  millimetres: styleTexts[styleText('global', 'mm')], spaces: styleTexts[styleText('global', 'sp')], lines: styleTexts[styleText('EditStyleBase', 'li')],
  chordFile: { en: 'Chord symbols file', pt: 'Arquivo de cifras', es: 'Archivo de cifrado', fr: 'Fichier d’accords', de: 'Akkordsymbol-Datei', ja: 'コードネームのファイル', zh: '和弦记号文件' },
  chooseFile: { en: 'Choose file…', pt: 'Escolher arquivo…', es: 'Elegir archivo…', fr: 'Choisir un fichier…', de: 'Datei wählen …', ja: 'ファイルを選択…', zh: '选择文件…' },
  noFile: { en: 'No file chosen', pt: 'Nenhum arquivo escolhido', es: 'Ningún archivo elegido', fr: 'Aucun fichier choisi', de: 'Keine Datei gewählt', ja: 'ファイル未選択', zh: '未选择文件' },
  notChords: { en: 'This is not a chord symbols file.', pt: 'Este não é um arquivo de cifras.', es: 'Este no es un archivo de cifrado.', fr: 'Ce n’est pas un fichier d’accords.', de: 'Dies ist keine Akkordsymbol-Datei.', ja: 'これはコードネームのファイルではありません。', zh: '这不是和弦记号文件。' },
  lock: { en: 'Same width and height', pt: 'Largura e altura iguais', es: 'Ancho y altura iguales', fr: 'Largeur et hauteur égales', de: 'Breite und Höhe gleich', ja: '幅と高さを同じにする', zh: '宽度与高度相同' },
});
const styleMacros = [
  ['$p', 'Page number, except on first page'], ['$N', 'Page number, if there is more than one page'], ['$P', 'Page number, on all pages'],
  ['$n', 'Number of pages'], ['$f', 'File name'], ['$F', 'File path+name'], ['$i', 'Part name, except on first page'], ['$I', 'Part name, on all pages'],
  ['$d', 'Current date'], ['$D', 'Creation date'], ['$m', 'Last modification time'], ['$M', 'Last modification date'],
  ['$C', 'Copyright, on first page only'], ['$c', 'Copyright, on all pages'],
  ['$v', { en: 'Version of the program this score was last saved with', pt: 'Versão do programa em que esta partitura foi salva por último', es: 'Versión del programa con la que se guardó esta partitura por última vez', fr: 'Version du programme avec laquelle cette partition a été enregistrée en dernier', de: 'Version des Programms, mit der diese Partitur zuletzt gespeichert wurde', ja: 'この楽譜を最後に保存したプログラムのバージョン', zh: '上次保存此乐谱的程序版本' }],
  ['$r', { en: 'Revision of the program this score was last saved with', pt: 'Revisão do programa em que esta partitura foi salva por último', es: 'Revisión del programa con la que se guardó esta partitura por última vez', fr: 'Révision du programme avec laquelle cette partition a été enregistrée en dernier', de: 'Revision des Programms, mit der diese Partitur zuletzt gespeichert wurde', ja: 'この楽譜を最後に保存したプログラムのリビジョン', zh: '上次保存此乐谱的程序修订版' }],
  ['$$', 'The $ sign itself'],
].map(([macro, en]) => [macro, typeof en === 'string' ? styleOwn(en) : en]);
for (const [, text] of styleMacros) if (!text) throw new Error('a macro without its text');
const styleDataText = `// Written by tools/leve/menus.mjs and style-pages.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10j: the Style dialog's pages (see style-pages.mjs for the nodes) and texts, downloaded with the dialog.
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export interface StyleNumber { m: number; M: number; s: number; d: number; u: string | number; p?: 1; a?: number; r?: 1 | string[]; k?: 1 }
export interface StyleOpts { r?: 1 | string[]; i?: 1; m?: number; M?: number; s?: number }
type Choices = [string, number, 1?][];
export type StyleImage = string | [string[], StyleImage, StyleImage];
export type StyleNode =
  | ['g', number, StyleNode[], string?, string?, string?]
  | ['n' | 'y', string, number | '', StyleNumber]
  | ['c', string, number, StyleOpts]
  | ['s', string, number | '', Choices | 'fonts' | 'textFonts', StyleOpts]
  | ['r', string, number | '', Choices, StyleOpts]
  | ['o', string, number | '', StyleOpts]
  | ['t', number]
  | ['f', string, number | '', StyleOpts]
  | ['i', StyleImage]
  | ['b', number, string]
  | ['w', 'e' | 'v', string[], StyleNode[]]
  | ['x', 'scale', string, string, number]
  | ['x', 'place', string, number]
  | ['x', 'optimize', number]
  | ['x', 'headers', 'Header' | 'Footer', number[], number[]]
  | ['x', 'macros']
  | ['x', 'preview', number, string]
  | ['x', 'chords', string]
  | ['x', 'textStyles', Record<'font' | 'size' | 'lines' | 'follow' | 'tuplet' | 'scale' | 'symbolSize' | 'style' | 'align' | 'color' | 'offset' | 'frame' | 'border' | 'fill' | 'width' | 'padding' | 'round' | 'name' | 'symbols' | 'none' | 'rectangle' | 'circle', number>]
  | ['x', 'tablature', number, number, [number, string, string][]];

export const STYLE_DIALOG: Record<${Object.keys(styleDialogTexts).map((key) => `'${key}'`).join(' | ')}, InLanguages> = ${JSON.stringify(styleDialogTexts)};

export const STYLE_MACROS: [string, InLanguages][] = ${JSON.stringify(styleMacros)};

/** Item L10j2: the style of a text style's place (TextStylePropertyType::Offset), by the text style */
export const STYLE_OFFSETS: Record<string, string> = ${JSON.stringify(styleOffsets)};

/** Item L10j3: the text styles that can be edited: [code, the .mss file's name of it, title, the styles of its properties in TextStylePropertyType's order ("-": none)] */
export const STYLE_TEXT_STYLES: [string, string, number, string][] = ${JSON.stringify(editedStyles)};

export const STYLE_TEXTS: InLanguages[] = ${JSON.stringify(styleTexts)};

export const STYLE_PAGES: { code: string; title: number; nodes: StyleNode[] }[] = ${JSON.stringify(stylePageList)};
`;
const staffSamplesText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10h5: the sample scores of Edit staff type's preview (src/notationscene/widgets/resources), downloaded with it.
export const SAMPLES: Record<'std' | 'tab', string> = ${JSON.stringify(Object.fromEntries(['std', 'tab'].map((name) => [name, readFileSync(join(widgets, `resources/${name}_sample.mscx`), 'utf8').replace(/\r\n/g, '\n').replace(/>\n\s+</g, '><')])))};
`;

// Item L9r18: the texts of Customize kit (CustomizeKitDialog: customizekitdialog.ui and .cpp), with the notehead groups
// of its list (noteHeadNames, named by TConv::translatedUserName: typesconv.cpp), in every language, each checked in the
// file that has it.
const outKit = 'leve/src/kitData.ts';
const kitSources = {
  CustomizeKitDialog: readFileSync(join(ms, 'src/palette/widgets/customizekitdialog.ui'), 'utf8'),
  shortcuts: readFileSync(join(ms, 'src/palette/widgets/customizekitdialog.cpp'), 'utf8'),
  palette: readFileSync(join(ms, 'src/palette/widgets/customizekitdialog.cpp'), 'utf8'),
  // (the dialog's Apply is QDialogButtonBox's; the app's word for it is the desktop's own button, IInteractive's)
  global: readFileSync(join(ms, 'src/framework/global/internal/interactive.cpp'), 'utf8'),
  'engraving/noteheadgroup': readFileSync(join(ms, 'src/engraving/types/typesconv.cpp'), 'utf8'),
  engraving: readFileSync(join(ms, 'src/engraving/types/typesconv.cpp'), 'utf8'),
};
const kitTranslations = Object.fromEntries(Object.keys(kitSources).map((name) => [name, contextTranslations(name)]));
const kitText = (context, en) => {
  const source = kitSources[context];
  if (!source.includes(`>${en}<`) && !source.includes(`"${en}"`)) throw new Error(`no "${en}" in the ${context} source`);
  return { en, ...Object.fromEntries(Object.keys(tupletCodes).map((l) => [l, kitTranslations[context][l].get(en) ?? en])) };
};
const kitDialog = {
  title: kitText('CustomizeKitDialog', 'Customize kit'),
  number: kitText('CustomizeKitDialog', 'No.'),
  note: kitText('CustomizeKitDialog', 'Note'),
  shortcut: kitText('CustomizeKitDialog', 'Shortcut'),
  name: kitText('CustomizeKitDialog', 'Name'),
  nameLabel: kitText('CustomizeKitDialog', 'Name:'),
  namePlaceholder: kitText('CustomizeKitDialog', 'Enter a name to enable pitch editing'),
  noteheadGroup: kitText('CustomizeKitDialog', 'Notehead group:'),
  editNoteheads: kitText('CustomizeKitDialog', 'Edit noteheads'),
  defaultVoice: kitText('CustomizeKitDialog', 'Default voice:'),
  staffLine: kitText('CustomizeKitDialog', 'Staff line:'),
  shortcutLabel: kitText('CustomizeKitDialog', 'Shortcut:'),
  stemDirection: kitText('CustomizeKitDialog', 'Stem direction:'),
  auto: kitText('CustomizeKitDialog', 'Auto'),
  up: kitText('CustomizeKitDialog', 'Up'),
  down: kitText('CustomizeKitDialog', 'Down'),
  load: kitText('CustomizeKitDialog', 'Load…'),
  saveAs: kitText('CustomizeKitDialog', 'Save as…'),
  none: kitText('shortcuts', 'None'),
  apply: kitText('global', 'Apply'),
  // Item L9r21: Edit noteheads' four lists, and Load… and Save as… (the file's kind and the warning of load)
  quarter: kitText('CustomizeKitDialog', 'Quarter note'),
  half: kitText('CustomizeKitDialog', 'Half note'),
  whole: kitText('CustomizeKitDialog', 'Whole note'),
  doubleWhole: kitText('CustomizeKitDialog', 'Double whole note'),
  drumsetFile: kitText('palette', 'MuseScore drumset file'),
  tooOld: kitText('palette', 'Drumset file too old'),
  tooOldText: kitText('palette', 'MuseScore Studio may not be able to load this drumset file.'),
  ignore: kitText('global', 'Ignore'),
};
// noteHeadNames ("Sol" and "Alt. Brevis" left out, as the dialog does), each with its XML tag and its name
const KIT_HEADS = ['NORMAL', 'CROSS', 'PLUS', 'XCIRCLE', 'WITHX', 'TRIANGLE_UP', 'TRIANGLE_DOWN', 'SLASH', 'SLASHED1', 'SLASHED2', 'DIAMOND',
  'DIAMOND_OLD', 'CIRCLED', 'CIRCLED_LARGE', 'LARGE_ARROW', 'DO', 'RE', 'MI', 'FA', 'LA', 'TI', 'SWISS_RUDIMENTS_FLAM', 'SWISS_RUDIMENTS_DOUBLE', 'CUSTOM'];
const kitNames = kitSources.shortcuts.match(/NoteHeadGroup noteHeadNames\[\] = \{([\s\S]*?)\};/)?.[1].match(/HEAD_\w+/g) ?? [];
if (kitNames.join() !== KIT_HEADS.map((h) => `HEAD_${h}`).join()) throw new Error(`customizekitdialog.cpp's noteHeadNames are not ${KIT_HEADS.join()}`);
const kitHeads = KIT_HEADS.map((head) => {
  const item = kitSources.engraving.match(new RegExp(`\\{ NoteHeadGroup::HEAD_${head},\\s*"([^"]+)",\\s*muse::TranslatableString\\("([^"]+)",\\s*"([^"]+)"\\) \\}`));
  if (!item) throw new Error(`no HEAD_${head} in typesconv.cpp`);
  return { xml: item[1], ...kitText(item[2], item[3]) };
});
const kitDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L9r18: the texts of Customize kit (CustomizeKitDialog, src/palette/widgets/customizekitdialog.ui and .cpp) and its
// notehead groups (noteHeadNames: the XML tag and TConv::translatedUserName), in every language of the app (MuseScore's own
// translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const KIT_DIALOG: Record<${Object.keys(kitDialog).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(kitDialog)};

export const KIT_HEADS: (InLanguages & { xml: string })[] = ${JSON.stringify(kitHeads)};
`;

// Item L9r19: the texts of the "Edit grid" dialog (EditGridSizeDialog.qml: qsTrc("notation", ...) and the unit, qsTrc("global",
// "sp")), in every language, by their place in the dialog.
const outGrid = 'leve/src/gridData.ts';
const gridDialog = {
  title: inLanguages('notation', 'Edit grid'),
  horizontal: inLanguages('notation', 'Horizontal grid:'),
  vertical: inLanguages('notation', 'Vertical grid:'),
  sp: inLanguages('global', 'sp'),
};
const gridDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L9r19: the texts of the "Edit grid" dialog (EditGridSizeDialog.qml), in every language of the app (MuseScore's own
// translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const GRID_DIALOG: Record<'title' | 'horizontal' | 'vertical' | 'sp', InLanguages> = ${JSON.stringify(gridDialog)};
`;

// Item L10b: the texts of the dialog that asks how many measures to insert (SelectMeasuresCountDialog.qml) and of Add >
// Image's file dialog (NotationActionController::addImage: its title and filters), in every language, each checked in
// its file.
const outMeasures = 'leve/src/measuresData.ts';
const measuresSources = [
  'src/notationscene/qml/MuseScore/NotationScene/SelectMeasuresCountDialog.qml',
  'src/notationscene/internal/notationactioncontroller.cpp',
].map((file) => readFileSync(join(ms, file), 'utf8')).join('');
const measuresText = (ctx, en) => {
  if (!measuresSources.includes(`"${ctx}", "${en}"`)) throw new Error(`no "${en}" in SelectMeasuresCountDialog.qml or addImage`);
  return inLanguages(ctx, en);
};
const measuresDialog = {
  count: measuresText('notation', 'Number of measures to insert:'),
  insertImage: measuresText('notation', 'Insert Image'),
  allSupported: measuresText('notation', 'All Supported Files'),
  svg: measuresText('notation', 'Scalable Vector Graphics'),
  jpeg: measuresText('notation', 'JPEG'),
  png: measuresText('notation', 'PNG Bitmap Graphic'),
  bmp: measuresText('notation', 'Bitmap'),
  tiff: measuresText('notation', 'TIFF'),
};
const measuresDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10b: the texts of the dialog that asks how many measures to insert (SelectMeasuresCountDialog.qml) and of Add >
// Image's file dialog (NotationActionController::addImage), in every language of the app (MuseScore's own translation; a
// text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const MEASURES_TEXTS: Record<${Object.keys(measuresDialog).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(measuresDialog)};
`;

// Item L10i2: the texts of Find / Go to (SearchPopup.qml: qsTrc("notation", ...)), in every language, checked in its file.
const outFind = 'leve/src/findData.ts';
const findSource = readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/internal/SearchPopup.qml'), 'utf8');
const findText = (en) => {
  if (!findSource.includes(`qsTrc("notation", "${en}")`)) throw new Error(`no "${en}" in SearchPopup.qml`);
  return inLanguages('notation', en);
};
const findTexts = { title: findText('Find / Go to:'), close: findText('Close search') };
const findDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10i2: the texts of Find / Go to (SearchPopup.qml), in every language of the app (MuseScore's own translation; a
// text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const FIND_TEXTS: Record<'title' | 'close', InLanguages> = ${JSON.stringify(findTexts)};
`;

// Item L10i4: the texts of the Selection filter panel (SelectionFilterPanel.qml: qsTrc("notation", ...), and its models'
// titleForType: qtrc("notation", ...)), in every language, each checked in its file. The chords' rows from the top note
// to the bottom one, and the elements' from "All", in the models' order (the engine's leve_selection_filter).
const outSelectionFilter = 'leve/src/selectionFilterData.ts';
const filterDir = join(ms, 'src/notationscene/qml/MuseScore/NotationScene');
const filterPanelSource = readFileSync(join(filterDir, 'SelectionFilterPanel.qml'), 'utf8');
const filterModelSource = (name) => readFileSync(join(filterDir, `selectionfilter/${name}selectionfiltermodel.cpp`), 'utf8');
const filterPanelText = (en) => {
  if (!filterPanelSource.includes(`qsTrc("notation", "${en}")`)) throw new Error(`no "${en}" in SelectionFilterPanel.qml`);
  return inLanguages('notation', en);
};
const filterTypeTexts = (name) => {
  const source = filterModelSource(name);
  const titles = [...source.matchAll(/case \w+SelectionFilterTypes::(\w+):\s*return muse::qtrc\("notation", "([^"]+)"\)/g)];
  const order = [...source.slice(source.indexOf('::loadTypes')).matchAll(/m_types << (\w+)SelectionFilterTypes::ALL/g)].length > 0;
  return { titles: titles.map(([, type, en]) => [type, inLanguages('notation', en)]), withAll: order };
};
const chordFilter = filterTypeTexts('notesinchord');
const elementFilter = filterTypeTexts('elements');
if (!filterModelSource('voices').includes('muse::qtrc("notation", "Voice %1").arg(1)')) throw new Error('no "Voice %1" in voicesselectionfiltermodel.cpp');
const selectionFilterTexts = {
  voices: filterPanelText('Voices'),
  chords: filterPanelText('Chords'),
  elements: filterPanelText('Notation elements'),
  single: filterPanelText('Include single notes'),
  clear: filterPanelText('Clear all'),
  all: filterPanelText('Select all'),
  voice: inLanguages('notation', 'Voice %1'),
};
// (the chords' model has no "All" row: its titles after it, TOP_NOTE to BOTTOM_NOTE; the elements' with it, ALL first)
const chordRows = chordFilter.titles.filter(([type]) => type !== 'ALL').map(([, x]) => x);
const elementRows = elementFilter.titles.map(([, x]) => x);
if (chordRows.length !== 8 || elementRows.length !== 21 || !elementFilter.withAll || chordFilter.withAll) throw new Error('the selection filter models changed');
const selectionFilterDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10i4: the texts of the Selection filter panel (SelectionFilterPanel.qml and its models), in every language of the
// app (MuseScore's own translation; a text it has not translated is in English, as in the app). CHORD_ROWS: from the top
// note to the bottom one; ELEMENT_ROWS: "All" first, then each kind, in the order of the engine's leve_selection_filter.
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const FILTER_TEXTS: Record<${Object.keys(selectionFilterTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(selectionFilterTexts)};

export const CHORD_ROWS: InLanguages[] = ${JSON.stringify(chordRows)};

export const ELEMENT_ROWS: InLanguages[] = ${JSON.stringify(elementRows)};
`;

// Item L10s: the texts of the Workspaces dialogs (src/framework/workspace: WorkspacesDialog.qml, its top panel and view,
// NewWorkspaceDialog.qml and its model, the list model's questions, the status bar's "Workspace:" and the actions' titles)
// and of Playback setup (SoundProfilesDialog.qml), in every language, each checked in its file. "%1" of the description is
// the program's name, which the page fills in.
const outWorkspaces = 'leve/src/workspacesData.ts';
const workspaceDir = join(ms, 'src/framework/workspace');
const workspaceSources = [
  'qml/Muse/Workspace/WorkspacesDialog.qml', 'qml/Muse/Workspace/internal/WorkspacesTopPanel.qml',
  'qml/Muse/Workspace/internal/WorkspacesView.qml', 'qml/Muse/Workspace/NewWorkspaceDialog.qml',
  'qml/Muse/Workspace/newworkspacemodel.cpp', 'qml/Muse/Workspace/workspacelistmodel.cpp',
  'internal/workspaceuiactions.cpp',
].map((file) => readFileSync(join(workspaceDir, file), 'utf8')).join('') +
  readFileSync(join(ms, 'src/appshell/qml/MuseScore/AppShell/notationstatusbarmodel.cpp'), 'utf8') +
  readFileSync(join(ms, 'src/playback/qml/MuseScore/Playback/SoundProfilesDialog.qml'), 'utf8');
// (a text may follow its context on the next line)
const workspaceFlat = workspaceSources.replace(/",\s+"/g, '", "');
const workspaceText = (ctx, en) => {
  if (!workspaceFlat.includes(`"${ctx}", "${en}"`)) throw new Error(`no "${en}" in the workspace files`);
  return inLanguages(ctx, en);
};
const workspaceTexts = {
  title: workspaceText('workspace', 'Workspaces'),
  save: workspaceText('workspace', 'Save layout as new workspace'),
  remove: workspaceText('workspace', 'Remove'),
  lead: workspaceText('workspace', 'Workspaces allow you to choose different configurations of the %1 interface. You can also save your own unique configurations as new workspaces.'),
  name: workspaceText('workspace', 'Workspace name:'),
  exists: workspaceText('workspace', 'A workspace with the name “%1” already exists. Please choose a different name.'),
  invalid: workspaceText('workspace', '“%1” cannot be used as a workspace name. Please choose a different name.'),
  empty: workspaceText('workspace', 'Name cannot be empty'),
  taken: workspaceText('workspace', 'Name already exists'),
  reset: workspaceText('workspace', 'Reset'),
  resetting: workspaceText('workspace', 'Resetting workspaces'),
  resetQuestion: workspaceText('workspace', 'This action will reset your workspace to its factory default layout and cannot be undone. Do you want to continue?'),
  resetButton: workspaceText('workspace', 'Reset workspace'),
  status: workspaceText('workspace', 'Workspace:'),
  fresh: workspaceText('workspace', 'New'),
  select: workspaceText('global', 'Select'),
  create: workspaceText('global', 'Create'),
  edit: workspaceText('action', 'Edit workspaces…'),
  add: workspaceText('action', 'Create new workspace'),
};
const playbackSetupTexts = {
  title: workspaceText('playback', 'Playback setup'),
  profiles: workspaceText('playback', 'Profiles'),
  settings: workspaceText('playback', 'Settings'),
  active: workspaceText('playback', 'Active'),
  isDefault: workspaceText('playback', 'Set as default for new scores'),
  // (the profile that comes with the app: the sounds of its own sound font; its name is not a translated text)
  basic: { en: 'Basic', pt: 'Básico', es: 'Básico', fr: 'Basique', de: 'Basis', ja: 'ベーシック', zh: '基础' },
};
const workspacesDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10s: the texts of the Workspaces dialogs (src/framework/workspace) and of Playback setup (SoundProfilesDialog.qml), in
// every language of the app (MuseScore's own translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const WORKSPACE_TEXTS: Record<${Object.keys(workspaceTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(workspaceTexts)};

export const PLAYBACK_SETUP_TEXTS: Record<${Object.keys(playbackSetupTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(playbackSetupTexts)};
`;

// Item L10i5: the texts of Select > More…'s two dialogs (SelectDialog: selectdialog.ui; SelectNoteDialog:
// selectnotedialog.ui, and its "%1 note": qtrc("notation", ...) in selectnotedialog.cpp), in every language, each checked
// in its file.
const outSelectDialog = 'leve/src/selectDialogData.ts';
if (!readFileSync(join(widgets, 'selectnotedialog.cpp'), 'utf8').includes('muse::qtrc("notation", "%1 note")')) throw new Error('no "%1 note" in selectnotedialog.cpp');
const selectDialogTexts = {
  ...dialogTexts('SelectDialog', {
    title: 'Select', select: 'Select', elementType: 'Element type:', sameSubtype: 'Same subtype:', sameStaff: 'Same staff',
    sameVoice: 'Same voice', sameDuration: 'Same duration', sameSystem: 'Same system', sameBeat: 'Same beat',
    sameMeasure: 'Same measure', inSelection: 'In selection', action: 'Action', replace: 'Replace selection',
    add: 'Add to selection', subtract: 'Subtract from selection',
  }),
};
const selectNoteDialogTexts = {
  ...dialogTexts('SelectNoteDialog', {
    title: 'Select notes', select: 'Select', sameNotehead: 'Same notehead:', samePitch: 'Same pitch:', sameString: 'Same string:',
    sameType: 'Same type:', sameNoteType: 'Same note type:', sameDuration: 'Same duration:', sameName: 'Same note name:',
    sameStaff: 'Same staff', inSelection: 'In selection', sameVoice: 'Same voice', sameSystem: 'Same system',
    sameBeat: 'Same beat', sameMeasure: 'Same measure', action: 'Action', replace: 'Replace selection',
    add: 'Add to selection', subtract: 'Subtract from selection',
  }),
  noteOf: inLanguages('notation', '%1 note'),
};
const selectDialogDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10i5: the texts of Select > More…'s dialogs (SelectDialog and SelectNoteDialog, src/notationscene/widgets), in
// every language of the app (MuseScore's own translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const SELECT_DIALOG: Record<${Object.keys(selectDialogTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(selectDialogTexts)};

export const SELECT_NOTE_DIALOG: Record<${Object.keys(selectNoteDialogTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(selectNoteDialogTexts)};
`;

// Item L10i8: the texts of the element popups (HarpPedalPopup.qml, CapoPopup.qml and caposettingsmodel.cpp's
// placements: qsTrc and qtrc("notation", ...)) and the harp diagram's name (TConv's "engraving"), each checked in its file.
const outElementPopups = 'leve/src/elementPopupData.ts';
const popupDir = join(ms, 'src/notationscene/qml/MuseScore/NotationScene/elementpopups');
const popupSources = {
  harp: readFileSync(join(popupDir, 'HarpPedalPopup.qml'), 'utf8'),
  capo: readFileSync(join(popupDir, 'CapoPopup.qml'), 'utf8') + readFileSync(join(popupDir, 'caposettingsmodel.cpp'), 'utf8'),
  // Item L10i10
  tunings: readFileSync(join(popupDir, 'StringTuningsPopup.qml'), 'utf8') + readFileSync(join(popupDir, 'stringtuningssettingsmodel.cpp'), 'utf8'),
};
const popupTexts = (source, texts) =>
  Object.fromEntries(
    Object.entries(texts).map(([key, en]) => {
      if (!popupSources[source].includes(`("notation", "${en}")`)) throw new Error(`no "${en}" in the ${source} popup`);
      return [key, inLanguages('notation', en)];
    }),
  );
const elementName = (en) => {
  if (!typesConv.includes(`"${en}")`)) throw new Error(`no "${en}" in typesconv.cpp`);
  return inLanguages('engraving', en);
};
// Item L10i12: the sound flag popup's files, the partial tie popup's rows, and a text read with its disambiguation in
// every language (as Qt's tr: the translation of the message with that comment)
const soundFlagSources = ['SoundFlagPopup.qml', 'internal/SoundFlag/MuseSoundsParams.qml']
  .map((file) => readFileSync(join(ms, 'src/playback/qml/MuseScore/Playback', file), 'utf8'))
  .join('\n');
const tieJumpSource = readFileSync(join(ms, 'src/engraving/dom/tiejumppointlist.cpp'), 'utf8');
const contextsRead = new Map();
const withComment = (ctx, en, comment) => {
  const codes = { pt: 'pt_BR', ...LOCALES };
  const found = Object.fromEntries(Object.entries(codes).map(([l, code]) => {
    if (!contextsRead.has(`${code}\u0000${ctx}`)) {
      const file = readFileSync(join(ms, `share/locale/musescore_${code}.ts`), 'utf8');
      contextsRead.set(`${code}\u0000${ctx}`, [...file.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)].find((c) => entity(c[1]) === ctx)?.[2] ?? '');
    }
    const context = contextsRead.get(`${code}\u0000${ctx}`);
    for (const msg of context.matchAll(/<message>([\s\S]*?)<\/message>/g)) {
      const source = msg[1].match(/<source>([\s\S]*?)<\/source>/);
      const note = msg[1].match(/<comment>([\s\S]*?)<\/comment>/);
      const tr = msg[1].match(/<translation([^>]*?)(?:\/>|>([\s\S]*?)<\/translation>)/);
      if (source && entity(source[1]) === en && note && entity(note[1]) === comment) {
        return [l, tr && !/unfinished|obsolete|vanished/.test(tr[1]) && tr[2]?.trim() ? entity(tr[2]) : en];
      }
    }
    return [l, en];
  }));
  return { en, ...found };
};
const harpStrings = ['D', 'C', 'B', 'E', 'F', 'G', 'A'];
const harpPositions = ['flat', 'natural', 'sharp'];
const elementPopupTexts = {
  // (the text style's name: the element's own is a plural form)
  harpName: elementName('Harp pedal diagram'),
  ...popupTexts('harp', { pedalButtons: 'Pedal settings buttons', typeButtons: 'Diagram type buttons', diagram: 'Diagram', text: 'Text' }),
  ...popupTexts('capo', {
    capo: 'Capo', on: 'On', off: 'Off', openPosition: 'Notation/tab in open position', soundingPitches: 'Notation shows sounding pitches',
    noTransposition: 'No transposition', fret: 'Fret', applyTo: 'Apply to', stringOf: 'String %1',
    manualText: 'Manually specify instruction text', position: 'Position', capoPosition: 'Capo position', above: 'Above', below: 'Below',
  }),
  // Item L10i10: StringTuningsPopup.qml and StringTuningsSettingsModel (customPreset), and the eye's VisibilityBox.qml
  ...popupTexts('tunings', {
    tuningsSettings: 'String tunings settings', presets: 'Presets', numberOfStrings: 'Number of strings:', strings: 'Strings',
    valueOf: 'Value %1', custom: 'Custom',
  }),
  // Item L10i11: StaffVisibilityPopup.qml ("notation/staffvisibilitypopup"), and the tree's Expand and Collapse
  // (VisibilityControls.qml)
  ...Object.fromEntries(Object.entries({
    stavesPopup: 'Staff visibility popup', hideEmptyStaves: 'Hide empty staves', systemOf: 'System %1', resetAll: 'Reset all',
  }).map(([key, en]) => {
    if (!readFileSync(join(popupDir, 'StaffVisibilityPopup.qml'), 'utf8').includes(`qsTrc("${STAVES_POPUP}", "${en}")`)) throw new Error(`no "${en}" in StaffVisibilityPopup.qml`);
    return [key, inLanguages(STAVES_POPUP, en)];
  })),
  ...Object.fromEntries(['Expand', 'Collapse'].map((en) => {
    if (!readFileSync(join(ms, 'src/framework/uicomponents/qml/Muse/UiComponents/VisibilityControls.qml'), 'utf8').includes(`qsTrc("global", "${en}")`)) throw new Error(`no "${en}" in VisibilityControls.qml`);
    return [en.toLowerCase(), inLanguages('global', en)];
  })),
  ...Object.fromEntries(['Visible', 'Hidden'].map((en) => {
    if (!readFileSync(join(ms, 'src/framework/uicomponents/qml/Muse/UiComponents/VisibilityBox.qml'), 'utf8').includes(`qsTrc("ui", "${en}")`)) throw new Error(`no "${en}" in VisibilityBox.qml`);
    return [en.toLowerCase(), inLanguages('ui', en)];
  })),
  // Item L10i12: SoundFlagPopup.qml and MuseSoundsParams.qml ("playback"), and the partial tie popup's rows
  // (TieJumpPoint::menuTitle, "engraving"; each place's name with the disambiguation "partial tie menu", read with it)
  ...Object.fromEntries(Object.entries({
    soundSettings: 'Sound flag settings', soundMenu: 'Sound flag menu', soundNoOptions: 'Sound flag options are not available for this sound.',
  }).map(([key, en]) => {
    if (!soundFlagSources.includes(`qsTrc("playback", "${en}")`)) throw new Error(`no "${en}" in SoundFlagPopup.qml`);
    return [key, inLanguages('playback', en)];
  })),
  tieTo: (() => {
    if (!tieJumpSource.includes('TranslatableString("engraving", "Tie to %1 (m. %2)")')) throw new Error('no "Tie to %1 (m. %2)" in tiejumppointlist.cpp');
    return inLanguages('engraving', 'Tie to %1 (m. %2)');
  })(),
  ...Object.fromEntries(Object.entries({
    tieStart: 'start of score', tieCoda: 'coda', tieSegno: 'segno', tieVolta: '“%1” volta', tieRepeat: 'start repeat', tieNext: 'next note',
    tieInvalid: 'invalid',
  }).map(([key, en]) => {
    if (!tieJumpSource.includes(`muse::mtrc("engraving", "${en}", "partial tie menu")`)) throw new Error(`no "${en}" in tiejumppointlist.cpp`);
    return [key, withComment('engraving', en, 'partial tie menu')];
  })),
};
// Item L10i10: the number of strings' names (numbersOfStrings: "%n string(s)", each language's plural forms), and the
// presets of InstrumentsRepository::loadStringTuningsPresets (share/instruments/string_tunings_presets.json), by the
// instrument's id or family: for each number of strings, its presets [name, pitches from the lowest, useFlats]. Their
// names are not translated (no translation has the context "instruments/stringTunings").
if (!popupSources.tunings.includes('muse::qtrc("notation", "%n string(s)", nullptr, number)')) throw new Error('no "%n string(s)" in the model');
const stringsCount = numerus('notation', '%n string(s)');
const tuningPresets = Object.fromEntries(
  JSON.parse(readFileSync(join(ms, 'share/instruments/string_tunings_presets.json'), 'utf8')).map((info) => [
    info.familyId ?? info.instrumentId,
    info.strings.map(({ number, presets }) => [
      number,
      presets.filter((preset) => preset.value.length === number).map((preset) => [preset.name, preset.value, !!preset.useFlats]),
    ]),
  ]),
);
if (Object.keys(tuningPresets).length < 5) throw new Error('the string tunings presets were not found');
const harpLetters = harpStrings.map((letter) => popupTexts('harp', { letter }).letter);
const harpNotes = harpStrings.map((letter) => harpPositions.map((position) => popupTexts('harp', { note: `${letter} ${position}` }).note));
const elementPopupDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10i8: the texts of the element popups (elementPopup.ts: HarpPedalPopup.qml, CapoPopup.qml and, item L10i10,
// StringTuningsPopup.qml, item L10i11, StaffVisibilityPopup.qml, and item L10i12, SoundFlagPopup.qml and the partial
// tie popup's rows), in every
// language of the app (MuseScore's own translation; a text it has not translated is in English, as in the app).
// HARP_LETTERS: the strings' names, D C B E F G A; HARP_NOTES: each string's flat, natural and sharp.
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const POPUP_TEXTS: Record<${Object.keys(elementPopupTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(elementPopupTexts)};

export const HARP_LETTERS: InLanguages[] = ${JSON.stringify(harpLetters)};

export const HARP_NOTES: InLanguages[][] = ${JSON.stringify(harpNotes)};

// Item L10i10: "%n string(s)" in every language (Qt's plural forms, the first for one), and the string tunings' presets
// by instrument id or family: [number of strings, [name, pitches from the lowest, useFlats][]][]
export const STRINGS_COUNT: Record<keyof InLanguages, string[]> = ${JSON.stringify(stringsCount)};

export const TUNING_PRESETS: Record<string, [number, [string, number[], boolean][]][]> = ${JSON.stringify(tuningPresets)};
`;

// Item L9k: the texts of the piano keyboard (PianoKeyboardPanelContextMenuModel::makeViewMenu: TranslatableString(
// "notation", ...)) and its octave labels (PianoKeyboardView::paintWhiteKeys: qtrc("global/pitchName", "C4")), in every
// language, each checked in the file that has it.
const outPiano = 'leve/src/pianoData.ts';
const pianoMenuSource = readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/pianokeyboard/pianokeyboardpanelcontextmenumodel.cpp'), 'utf8');
const pianoViewSource = readFileSync(join(ms, 'src/notationscene/qml/MuseScore/NotationScene/pianokeyboard/pianokeyboardview.cpp'), 'utf8');
if (!pianoViewSource.includes('muse::qtrc("global/pitchName", octaveLabel.c_str())')) throw new Error('pianokeyboardview.cpp has not got its octave labels');
const pianoText = (en) => {
  if (!pianoMenuSource.includes(`TranslatableString("notation", "${en}")`)) throw new Error(`no "${en}" in pianokeyboardpanelcontextmenumodel.cpp`);
  return inLanguages('notation', en);
};
// (the octave labels are untranslated in some languages: the English, as qtrc gives it, without counting it missing)
const pitchName = (en) => ({ en, pt: pt.get(`global/pitchName\u0000${en}`) ?? en, ...xOf('global/pitchName', en) });
const pianoTexts = {
  view: pianoText('View'),
  large: pianoText('Large'),
  normal: pianoText('Normal'),
  small: pianoText('Small'),
  keys128: pianoText('128 keys (full)'),
  keys88: pianoText('88 keys (piano)'),
  keys61: pianoText('61 keys'),
  keys49: pianoText('49 keys'),
  keys25: pianoText('25 keys'),
};
const pianoOctaves = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => pitchName(`C${n}`));
const pianoDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L9k: the texts of the piano keyboard's menu (PianoKeyboardPanelContextMenuModel) and its octave labels, "C-1" to
// "C9" (PianoKeyboardView: qtrc("global/pitchName")), in every language of the app (MuseScore's own translation; a text
// it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const PIANO_TEXTS: Record<${Object.keys(pianoTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(pianoTexts)};

export const PIANO_OCTAVES: InLanguages[] = ${JSON.stringify(pianoOctaves)};
`;

// Item L5r3: Preferences > MIDI mappings (MidiDeviceMappingPage.qml, its panels, EditMidiMappingDialog.qml, the models
// and RemoteEvent::name), in every language, each text checked in the file that has it; the actions in
// allMidiActions's order (mididevicemappingmodel.cpp), titled as MidiDeviceMappingModel::midiMappingToObject titles them
// (the action's description, else its title) with their IconCode; and the pitch names of RemoteEvent::name
// (muse::pitchToString: the sharps, with the octave, qtrc("global/pitchName")), for 0 to 127, in English and in each
// language whose names differ.
// Item L10n2: the texts of View > Timeline (timeline.cpp: muse::qtrc("notation/timeline", ...)): its meta rows' names,
// in Timeline::_metas's order, the measures' tooltip's word and the custom key signature's tooltip, in every language,
// each checked in the file. Item L10n3: the tooltips of the rows' arrows and eyes (TRowLabels::mouseOver) and the
// context menu's items (Timeline::contextMenuEvent).
const outTimeline = 'leve/src/timelineData.ts';
const timelineSource = readFileSync(join(ms, 'src/notationscene/widgets/timeline.cpp'), 'utf8');
const timelineText = (en) => {
  if (!timelineSource.includes(`muse::qtrc("notation/timeline", "${en}")`)) throw new Error(`no "${en}" in timeline.cpp`);
  return inLanguages('notation/timeline', en);
};
const timelineTexts = {
  measure: 'Measure',
  customKey: 'Custom key signature',
  expand: 'Expand meta rows',
  collapse: 'Collapse meta rows',
  moveDown: 'Move meta row down one',
  moveUp: 'Move meta row up one',
  hideInstrument: 'Hide instrument in score',
  showInstrument: 'Show instrument in score',
  editInstruments: 'Edit instruments',
  hideAll: 'Hide all',
  showAll: 'Show all',
  contextMenu: 'Context menu',
};
const timelineRows = ['Tempo', 'Time signature', 'Rehearsal mark', 'Key signature', 'Barlines', 'Jumps and markers', 'Measures'].map(timelineText);
const timelineDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10n2: the texts of View > Timeline (timeline.cpp, muse::qtrc("notation/timeline")): the meta rows' names, in
// Timeline::_metas's order, the word of a measure's tooltip and the custom key signature's tooltip, in every language
// of the app (MuseScore's own translation; a text it has not translated is in English, as in the app). Item L10n3: the
// tooltips of the rows' arrows and eyes and the context menu's items.
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };
type TimelineText = ${Object.keys(timelineTexts).map((key) => `'${key}'`).join(' | ')};

export const TIMELINE_ROWS: InLanguages[] = ${JSON.stringify(timelineRows)};

export const TIMELINE_TEXTS: Record<TimelineText, InLanguages> = ${JSON.stringify(Object.fromEntries(Object.entries(timelineTexts).map(([key, en]) => [key, timelineText(en)])))};
`;
// Item L10q: the texts of Home > Plugins and of the plugins' panel (PluginsPage.qml, ExtensionsListPanel.qml,
// EnablePanel.qml and ExtensionsListModel), and the plugins' categories (ExtensionsProvider::knownCategories), in every
// language, each checked in the file that has it.
const outPlugins = 'leve/src/pluginsData.ts';
const pluginSources = {
  'src/appshell/qml/MuseScore/AppShell/HomePage/PluginsPage.qml': (ctx, en) => `qsTrc("${ctx}", "${en}")`,
  'src/framework/extensions/qml/Muse/Extensions/ExtensionsListPanel.qml': (ctx, en) => `qsTrc("${ctx}", "${en}")`,
  'src/framework/extensions/qml/Muse/Extensions/internal/EnablePanel.qml': (ctx, en) => `qsTrc("${ctx}", "${en}")`,
  'src/framework/extensions/qml/Muse/Extensions/extensionslistmodel.cpp': (ctx, en) => `muse::qtrc("${ctx}", "${en}")`,
  'src/framework/extensions/internal/extensionsprovider.cpp': (ctx, en) => `TranslatableString("${ctx}", "${en}")`,
  // Item L10q4: the question of a disabled plugin's shortcut, a plugin action's title in the shortcuts, the installer's
  // messages and the shortcut's dialog
  'src/framework/extensions/internal/extensionsactioncontroller.cpp': (ctx, en) => `trc("${ctx}", "${en}")`,
  'src/framework/extensions/internal/extensionsuiactions.cpp': (ctx, en) => `TranslatableString("${ctx}", "${en}")`,
  // (a text the source writes in two pieces, joined: "…(version %2). " "Do you want…")
  'src/framework/extensions/internal/extensioninstaller.cpp': (ctx, en) => [`trc("${ctx}", "${en}")`, `qtrc("${ctx}", "${en.replace('). ', '). "\n                                                "')}")`],
  'src/framework/shortcuts/qml/Muse/Shortcuts/StandardEditShortcutDialog.qml': (ctx, en) => `qsTrc("${ctx}", "${en}")`,
  'src/framework/shortcuts/qml/Muse/Shortcuts/editshortcutmodel.cpp': (ctx, en) => `trc("${ctx}", "${en}")`,
};
const pluginSourceTexts = Object.entries(pluginSources).map(([file, form]) => ({ text: readFileSync(join(ms, file), 'utf8'), form: (ctx, en) => [form(ctx, en)].flat() }));
const pluginText = (ctx, en) => {
  if (!pluginSourceTexts.some(({ text, form }) => form(ctx, en).some((f) => text.includes(f)))) throw new Error(`no "${en}" (${ctx}) in the plugins' files`);
  return inLanguages(ctx, en);
};
const pluginTexts = {
  plugins: ['appshell', 'Plugins'],
  search: ['appshell', 'Plugins search'],
  category: ['appshell', 'Category:'],
  all: ['appshell', 'All'],
  reload: ['extensions', 'Reload plugins'],
  enabled: ['extensions', 'Enabled'],
  disabled: ['extensions', 'Disabled'],
  version: ['extensions', 'Version:'],
  shortcut: ['extensions', 'Shortcut:'],
  notDefined: ['extensions', 'Not defined'],
  notSpecified: ['extensions', 'Not specified'],
  editShortcut: ['extensions', 'Edit shortcut'],
  enable: ['extensions', 'Enable'],
  disable: ['extensions', 'Disable'],
  remove: ['workspace', 'Remove'],
  askEnable: ['extensions', 'The plugin “%1” is currently disabled. Do you want to enable it now?'],
  askEnableAlt: ['extensions', 'Alternatively, you can enable it at any time from Home > Plugins.'],
  runPlugin: ['extensions', 'Run plugin %1'],
  runPluginAction: ['extensions', 'Run plugin %1: %2'],
  installFailed: ['extensions', 'Failed to install extension'],
  noManifest: ['extensions', 'The extension does not contain a valid manifest file.'],
  alreadyInstalled: ['extensions', 'The extension is already installed.'],
  cannotUpdate: ['extensions', 'This extension cannot be updated.'],
  cannotUninstall: ['extensions', 'The currently installed version cannot be uninstalled.'],
  updateExtension: ['extensions', 'Update extension'],
  anotherVersion: ['extensions', 'Another version of the extension “%1” is already installed (version %2). Do you want to replace it with version %3?'],
  enterSequence: ['shortcuts', 'Enter shortcut sequence'],
  defineShortcut: ['shortcuts', 'Define keyboard shortcut'],
  reassign: ['shortcuts', 'Reassign shortcut'],
};
const pluginCategories = {
  'composing-arranging-tools': 'Composing/arranging tools',
  'color-notes': 'Color notes',
  playback: 'Playback',
  lyrics: 'Lyrics',
};
const pluginsDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10q: the texts of Home > Plugins (PluginsPage.qml), of the plugins' lists and panel (ExtensionsListPanel.qml,
// EnablePanel.qml, ExtensionsListModel) and the plugins' categories (ExtensionsProvider::knownCategories, in its order),
// in every language of the app (MuseScore's own translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };
type PluginText = ${Object.keys(pluginTexts).map((key) => `'${key}'`).join(' | ')};

export const PLUGIN_TEXTS: Record<PluginText, InLanguages> = ${JSON.stringify(Object.fromEntries(Object.entries(pluginTexts).map(([key, [ctx, en]]) => [key, pluginText(ctx, en)])))};

export const PLUGIN_CATEGORIES: Record<string, InLanguages> = ${JSON.stringify(Object.fromEntries(Object.entries(pluginCategories).map(([code, en]) => [code, pluginText('extensions', en)])))};
`;
const outMidiMapping = 'leve/src/midiMappingData.ts';
const midiRemoteDir = join(ms, 'src/framework/midiremote');
const midiRemoteSources = ['qml/Muse/MidiRemote/MidiDeviceMappingPage.qml', 'qml/Muse/MidiRemote/EditMidiMappingDialog.qml',
  'qml/Muse/MidiRemote/internal/MidiMappingTopPanel.qml', 'qml/Muse/MidiRemote/internal/MidiMappingBottomPanel.qml',
  'qml/Muse/MidiRemote/mididevicemappingmodel.cpp', 'qml/Muse/MidiRemote/editmidimappingmodel.cpp', 'midiremotetypes.h']
  .map((file) => readFileSync(join(midiRemoteDir, file), 'utf8'))
  .join('\n');
const midiText = (ctx, en) => {
  if (!midiRemoteSources.includes(`"${ctx}", "${cQuote(en)}"`)) throw new Error(`"${en}" is not in the MIDI mappings' source`);
  return inLanguages(ctx, en);
};
const midiMappingTexts = {
  remoteControl: midiText('shortcuts', 'MIDI remote control'),
  action: midiText('shortcuts', 'action'),
  status: midiText('shortcuts', 'status'),
  assign: midiText('shortcuts', 'Assign MIDI mapping…'),
  clear: midiText('global', 'Clear'),
  clearAll: midiText('global', 'Clear all'),
  inactive: midiText('shortcuts', 'Inactive'),
  note: midiText('shortcuts', 'Note %1'),
  cc: midiText('shortcuts', 'CC %1'),
  pressKey: midiText('shortcuts', 'Press a key or adjust a control on your MIDI device to assign it to this action.'),
  mapping: midiText('shortcuts', 'MIDI mapping:'),
  waiting: midiText('shortcuts', 'Waiting…'),
  add: midiText('global', 'Add'),
};
const mappingModel = readFileSync(join(midiRemoteDir, 'qml/Muse/MidiRemote/mididevicemappingmodel.cpp'), 'utf8');
const midiActionCodes = [...(mappingModel.match(/ActionCodeList allMidiActions\(\)\s*\{\s*return\s*\{([\s\S]*?)\};/)?.[1] ?? '').matchAll(new RegExp(cString, 'g'))].map((m) => unescape(m[1]));
if (midiActionCodes.length !== 19) throw new Error(`mididevicemappingmodel.cpp: ${midiActionCodes.length} MIDI actions, not 19`);
const uiActionBodies = files.map((file) => readFileSync(file, 'utf8')).join('\n');
const midiMappingActions = midiActionCodes.map((code) => {
  const named = [...uiActionBodies.matchAll(new RegExp(String.raw`ActionCode\s+(\w+)\s*(?:\(|=)\s*"${code.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"`, 'g'))].map((m) => m[1]);
  const start = [`UiAction("${code}"`, ...named.map((name) => `UiAction(${name},`)].map((s) => uiActionBodies.indexOf(s)).find((i) => i >= 0);
  if (start === undefined) throw new Error(`no UiAction for ${code}`);
  const body = uiActionBodies.slice(start + 9, uiActionBodies.indexOf('UiAction(', start + 9));
  const [title, description] = [...body.matchAll(new RegExp(String.raw`TranslatableString\(\s*${cString}\s*,\s*${cString}\s*\)`, 'g'))].map((m) => [unescape(m[1]), unescape(m[2])]);
  const icon = body.match(/IconCode::Code::(\w+)/)?.[1];
  if (!title || !icon) throw new Error(`no title or icon for ${code}`);
  return { code, icon, title: inLanguages(...(description && description[1] ? description : title)) };
});
const SHARPS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
if (!readFileSync(join(ms, 'src/framework/global/utils.cpp'), 'utf8').includes('QT_TRANSLATE_NOOP("global/noteName", "A♯")')) throw new Error('utils.cpp has not got its sharps');
const pitchNamesAll = Array.from({ length: 128 }, (_, p) => pitchName(`${SHARPS[p % 12]}${Math.floor(p / 12) - 1}`));
const pitchNames = { en: pitchNamesAll.map((n) => n.en) };
for (const l of ['pt', ...Object.keys(LOCALES)]) if (pitchNamesAll.some((n) => n[l] !== n.en)) pitchNames[l] = pitchNamesAll.map((n) => n[l]);
const midiMappingDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L5r3: the texts of Preferences > MIDI mappings and its Assign dialog (MidiDeviceMappingPage.qml,
// EditMidiMappingDialog.qml, RemoteEvent::name), the actions it lists (allMidiActions, titled as the page titles them, with
// their IconCode), and the pitch names of "Note %1" (muse::pitchToString), in every language of the app (MuseScore's own
// translation; a text it has not translated is in English, as in the app; PITCH_NAMES has the languages whose names differ).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const MIDI_MAPPING_TEXTS: Record<${Object.keys(midiMappingTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(midiMappingTexts)};

export const MIDI_MAPPING_ACTIONS: { code: string; icon: string; title: InLanguages }[] = ${JSON.stringify(midiMappingActions)};

export const PITCH_NAMES: Partial<Record<keyof InLanguages, string[]>> & { en: string[] } = ${JSON.stringify(pitchNames)};
`;

// Item L10a: the texts of File > New (NewScoreDialog.qml, ChooseInstrumentsAndTemplatesPage.qml, ScoreInfoPage.qml and
// its views; AdditionalInfoModel's keys, time signatures and tempo notes), in every language, each checked in the file
// that has it; the keys in AdditionalInfoModel::keySignatureList's order (major and minor, the key's number).
const outNewScore = 'leve/src/newScoreData.ts';
const newScoreDir = join(ms, 'src/project/qml/MuseScore/Project');
const newScoreSources = ['NewScoreDialog.qml', ...readdirSync(join(newScoreDir, 'internal/NewScore')).map((f) => `internal/NewScore/${f}`)]
  .filter((file) => /\.(qml|cpp)$/.test(file))
  .map((file) => readFileSync(join(newScoreDir, file), 'utf8'))
  .join('\n');
const newScoreText = (ctx, en) => {
  if (!newScoreSources.includes(`"${ctx}", "${cQuote(en)}"`)) throw new Error(`"${en}" is not in the New score dialog's source`);
  return inLanguages(ctx, en);
};
const newScoreTexts = {
  title: newScoreText('project', 'New score'),
  choose: newScoreText('project/newscore', 'Choose instruments'),
  template: newScoreText('project/newscore', 'Create from template'),
  additional: newScoreText('project/newscore', 'Additional score information'),
  options: newScoreText('project/newscore', 'Score options'),
  general: newScoreText('project/newscore', 'General score info'),
  key: newScoreText('project/newscore', 'Key signature'),
  timesig: newScoreText('project/newscore', 'Time signature'),
  tempo: newScoreText('project/newscore', 'Tempo'),
  measures: newScoreText('project/newscore', 'Measures'),
  major: newScoreText('project/newscore', 'Major'),
  minor: newScoreText('project/newscore', 'Minor'),
  showTempo: newScoreText('project/newscore', 'Show tempo marking on my score'),
  pickup: newScoreText('project/newscore', 'Create pickup measure'),
  count: newScoreText('project/newscore', 'Initial number of measures'),
  hint: newScoreText('project/newscore', 'Hint: You can also add & delete measures after you have created your score'),
  scoreTitle: newScoreText('project', 'Title'),
  untitled: newScoreText('project', 'Untitled score'),
  composer: newScoreText('project', 'Composer'),
  composerDefault: newScoreText('project', 'Composer / arranger'),
  subtitle: newScoreText('project', 'Subtitle'),
  lyricist: newScoreText('project', 'Lyricist'),
  copyright: newScoreText('project', 'Copyright'),
  back: newScoreText('global', 'Back'),
  next: newScoreText('global', 'Next'),
  done: newScoreText('global', 'Done'),
  common: inLanguages('engraving/timesig', 'Common time'),
  cut: inLanguages('engraving/timesig', 'Cut time'),
  // Item L10a2: the tab "Create from template" (CreateFromTemplatePage, TitleListView, TemplatePreview)
  category: newScoreText('project/newscore', 'Category'),
  templateList: newScoreText('project/newscore', 'Template'),
  preview: newScoreText('project/newscore', 'Preview'),
  zoomIn: newScoreText('project/newscore', 'Zoom in'),
  zoomOut: newScoreText('project/newscore', 'Zoom out'),
  noResults: newScoreText('global', 'No results found'),
};
// Item L10a2: the templates' categories (share/templates/categories.json), as TemplatesRepository translates them
// (muse::qtrc("project", title)); the templates' own titles are not translated, as in the app
const templateCategories = JSON.parse(readFileSync(join(ms, 'share/templates/categories.json'), 'utf8')).map((c) => c.title);
if (!readFileSync(join(ms, 'src/project/internal/templatesrepository.cpp'), 'utf8').includes('muse::qtrc("project", map["title"]')) {
  throw new Error('templatesrepository.cpp no longer translates the categories in "project"');
}
const newScoreCategories = Object.fromEntries(templateCategories.map((en) => [en, inLanguages('project', en)]));
if (!newScoreSources.includes('muse::qtrc("engraving/timesig", "Common time")')) throw new Error('additionalinfomodel.cpp has not got its time signatures');
const keyListSource = newScoreSources.slice(newScoreSources.indexOf('QVariantList AdditionalInfoModel::keySignatureList()'));
const keyPairs = [...keyListSource.slice(0, keyListSource.indexOf('};')).matchAll(/KeySignature\(muse::qtrc\("project\/newscore", "([^"]+)"\), muse::qtrc\("project\/newscore", "([^"]+)"\),\s*IconCode::Code::\w+, Key::(\w+)\)/g)];
if (keyPairs.length !== 16) throw new Error(`additionalinfomodel.cpp: ${keyPairs.length} keys, not 16`);
const KEY_NUMBERS = { C_B: -7, G_B: -6, D_B: -5, A_B: -4, E_B: -3, B_B: -2, F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, F_S: 6, C_S: 7 };
const newScoreKeys = keyPairs.map(([, major, minor, key]) => ({
  key: KEY_NUMBERS[key] ?? 0,
  atonal: major === 'Open/Atonal',
  major: inLanguages('project/newscore', major),
  minor: inLanguages('project/newscore', minor),
}));
if (newScoreKeys.filter((k) => k.atonal).length !== 1) throw new Error('additionalinfomodel.cpp has not got its Open/Atonal key');
const tempoNames = ['16th note', 'Dotted 16th note', 'Eighth note', 'Dotted eighth note', 'Quarter note', 'Dotted quarter note', 'Half note', 'Dotted half note', 'Whole note', 'Dotted whole note'];
const newScoreTempo = Object.fromEntries(tempoNames.map((en) => [en, newScoreText('project/newscore', en)]));
const newScoreDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10a: the texts of File > New (NewScoreDialog.qml and its pages), its keys (AdditionalInfoModel::keySignatureList:
// the key's number, and its major and minor names) and its tempo notes' names, in every language of the app (MuseScore's
// own translation; a text it has not translated is in English, as in the app).
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const NEW_SCORE_TEXTS: Record<${Object.keys(newScoreTexts).map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(newScoreTexts)};

export const NEW_SCORE_KEYS: { key: number; atonal: boolean; major: InLanguages; minor: InLanguages }[] = ${JSON.stringify(newScoreKeys)};

export const NEW_SCORE_TEMPO: Record<${tempoNames.map((k) => `'${k}'`).join(' | ')}, InLanguages> = ${JSON.stringify(newScoreTempo)};

/** Item L10a2: the templates' categories, by their English title (share/templates/categories.json). */
export const NEW_SCORE_CATEGORIES: Record<string, InLanguages> = ${JSON.stringify(newScoreCategories)};
`;

// Item L10c4: Insert special characters (SpecialCharactersDialog, src/palette/widgets/specialcharactersdialog.ui and .cpp):
// its title and tabs, the characters of "Common symbols" (unicodeAccidentals, then the engine's commonScoreSymbols, then
// commonTextSymbols) and the Unicode blocks of "Unicode symbols" (unicodeRanges, with their names in every language), in
// the dialog's order. The page loads it when the dialog opens.
const outSpecial = 'leve/src/specialCharsData.ts';
const specialSource = readFileSync(join(ms, 'src/palette/widgets/specialcharactersdialog.cpp'), 'utf8');
const specialUi = readFileSync(join(ms, 'src/palette/widgets/specialcharactersdialog.ui'), 'utf8');
if (!specialUi.includes('<string>Special characters</string>')) throw new Error('specialcharactersdialog.ui has another title');
const specialCodes = (name) => {
  const body = specialSource.match(new RegExp(String.raw`static constexpr char32_t ${name}\[\] = \{([\s\S]*?)\};`))?.[1];
  if (!body) throw new Error(`no ${name} in specialcharactersdialog.cpp`);
  // (the commented-out codes left out)
  return [...body.replace(/\/\/[^\n]*/g, '').matchAll(/0x([0-9a-fA-F]+)/g)].map((m) => parseInt(m[1], 16));
};
const specialText = (en) => {
  if (!specialSource.includes(`muse::qtrc("palette", "${en}")`)) throw new Error(`no "${en}" in specialcharactersdialog.cpp`);
  return inLanguages('palette', en);
};
const specialTexts = {
  title: inLanguages('SpecialCharactersDialog', 'Special characters'),
  common: specialText('Common symbols'),
  musical: specialText('Musical symbols'),
  unicode: specialText('Unicode symbols'),
};
// (a block's name untranslated is in English, as qtrc gives it, without counting it missing)
const rangeName = (en) => ({ en, pt: pt.get(`palette/unicodeRanges\u0000${en}`) ?? en, ...xOf('palette/unicodeRanges', en) });
const unicodeRanges = [
  ...specialSource.matchAll(/\{\s*0x([0-9A-Fa-f]+),\s*0x([0-9A-Fa-f]+),\s*QT_TRANSLATE_NOOP\("palette\/unicodeRanges",\s*"([^"]+)"\)\s*,?\s*\}/g),
].map((m) => [parseInt(m[1], 16), parseInt(m[2], 16), rangeName(m[3])]);
if (unicodeRanges.length < 200 || unicodeRanges[0][2].en !== 'Basic Latin') throw new Error('specialcharactersdialog.cpp has not got its unicodeRanges');
const specialDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10c4: Insert special characters (SpecialCharactersDialog): its texts in every language of the app (MuseScore's own
// translation; a text it has not translated is in English, as in the app), the characters of "Common symbols" before and
// after the music font's symbols (unicodeAccidentals and commonTextSymbols) and the Unicode blocks of "Unicode symbols"
// (unicodeRanges: the first and the last code, and the name), in the dialog's order.
type InLanguages = { en: string; pt: string; es: string; fr: string; de: string; ja: string; zh: string };

export const SPECIAL_TEXTS: Record<'title' | 'common' | 'musical' | 'unicode', InLanguages> = ${JSON.stringify(specialTexts)};

export const UNICODE_ACCIDENTALS: number[] = ${JSON.stringify(specialCodes('unicodeAccidentals'))};

export const COMMON_TEXT_SYMBOLS: number[] = ${JSON.stringify(specialCodes('commonTextSymbols'))};

export const UNICODE_RANGES: [number, number, InLanguages][] = ${JSON.stringify(unicodeRanges)};
`;

// Item L10g: the palettes. The engine builds them as palettecreator.cpp does; what it cannot know without the app's
// UiActionsRegister is each ActionIcon's action (Palette::appendActionIcon): its IconCode (framework/ui/view/iconcodes.h)
// and its name (the description, else the title, raw), here for each action palettecreator.cpp names
// (leve/src/paletteData.ts, given to leve_action_palettes). And the texts the engine translates the palettes' and
// cells' names with that the status bar's file has not (PaletteCell::translationContext: "palette", and "action" for
// these actions), in each language but English (leve/src/locales/palette.<code>.data.ts, in the form of the status
// bar's), downloaded when the panel first opens.
const outPalette = 'leve/src/paletteData.ts';
const paletteSource = readFileSync(join(ms, 'src/palette/internal/palettecreator.cpp'), 'utf8');
const iconCodes = new Map(
  [...readFileSync(join(ms, 'src/framework/ui/view/iconcodes.h'), 'utf8').matchAll(/^\s*(\w+)\s*=\s*0x([0-9A-Fa-f]+)\s*,/gm)].map((m) => [m[1], m[2].toLowerCase()]),
);
const paletteActionCodes = [...new Set([...paletteSource.matchAll(/appendActionIcon\(ActionIconType::\w+,\s*"([^"]+)"/g)].map((m) => m[1]))];
if (paletteActionCodes.length < 30) throw new Error(`palettecreator.cpp: ${paletteActionCodes.length} action icons`);
const paletteActions = paletteActionCodes.map((code) => {
  const named = [...uiActionBodies.matchAll(new RegExp(String.raw`ActionCode\s+(\w+)\s*(?:\(|=)\s*"${code.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"`, 'g'))].map((m) => m[1]);
  const start = [`UiAction("${code}"`, ...named.map((name) => `UiAction(${name},`)].map((s) => uiActionBodies.indexOf(s)).find((i) => i >= 0);
  if (start === undefined) throw new Error(`no UiAction for ${code}`);
  const body = uiActionBodies.slice(start + 9, uiActionBodies.indexOf('UiAction(', start + 9));
  const [title, description] = [...body.matchAll(new RegExp(String.raw`TranslatableString\(\s*${cString}\s*,\s*${cString}\s*\)`, 'g'))].map((m) => [unescape(m[1]), unescape(m[2])]);
  const icon = body.match(/IconCode::Code::(\w+)/)?.[1];
  if (!title || !icon || !iconCodes.has(icon)) throw new Error(`no title or icon for ${code}`);
  if (title[0] !== 'action' || (description && description[0] !== 'action')) throw new Error(`${code}: not in the context "action"`);
  return [code, iconCodes.get(icon), description && description[1] ? description[1] : title[1]];
});
const paletteDataText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Item L10g: the actions the palettes' ActionIcons name (Palette::appendActionIcon), for the engine: a line "code\\ticon\\tname"
// each, with its IconCode in hexadecimal and its description, else its title (UiActionsRegister), in English.
export const PALETTE_ACTIONS = ${JSON.stringify(paletteActions.map((a) => a.join('\t')).join('\n'))};
`;
const paletteActionNames = paletteActions.map((a) => a[2]);
// Item L10g2: the panel's texts of the context "global" (PalettesPanel's search found nothing)
// (item L10g5: "sp", the unit of the palettes' and cells' properties)
const PALETTE_GLOBAL_TEXTS = ['No results found', 'sp'];
// Item L10g6: the Master palette's own texts (masterpalette.ui, keyedit.ui and timedialog.ui: their contexts)
const MASTER_PALETTE_TEXTS = {
  MasterPalette: ['Master palette'],
  KeyEdit: ['Create key signature', 'Clear', 'Add', 'Add time signature to master palette'],
  TimeDialogBase: ['Create time signature', 'Value:', 'Text:', 'Add', 'Add time signature to master palette'],
  // Item L10g9: the Symbols (symboldialog.ui)
  SymbolDialogBase: ['Search', 'Clear', 'System flag', 'Font:'],
  // Item L10g10: the beam groups of Create time signature (note_groups.ui)
  NoteGroups: ['Beam groups', 'Beam selector', 'Also change shorter notes', '1/8', '1/16', '1/32', 'Reset note grouping', 'Reset'],
};
const paletteTexts = Object.fromEntries(
  Object.entries({ pt: 'pt_BR', ...LOCALES }).map(([l, code]) => [
    `leve/src/locales/palette.${l}.data.ts`,
    `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The palettes' texts in ${l === 'pt' ? 'Brazilian Portuguese' : LANGUAGE_NAMES[l]} for the engine (item L10g): MuseScore's translation (share/locale/musescore_${code}.ts) of
// the context "palette", of the palettes' actions' names (context "action"), of the panel's texts of the context "global"
// and of the Master palette's own (contexts "MasterPalette", "KeyEdit", "TimeDialogBase", "SymbolDialogBase" and "NoteGroups"), in the form of the status bar's file.
export default ${JSON.stringify([...translationLines(`musescore_${code}.ts`, ['palette']), ...translationLines(`musescore_${code}.ts`, ['action'], paletteActionNames), ...translationLines(`musescore_${code}.ts`, ['global'], PALETTE_GLOBAL_TEXTS), ...Object.entries(MASTER_PALETTE_TEXTS).flatMap(([context, sources]) => translationLines(`musescore_${code}.ts`, [context], sources))].join('\n'))};
`,
  ]),
);

const outputs = {
  [outPalette]: paletteDataText,
  ...paletteTexts,
  [outSpecial]: specialDataText,
  [outNewScore]: newScoreDataText,
  [outTuplet]: tupletDataText,
  [outGrid]: gridDataText,
  [outMeasures]: measuresDataText,
  [outFind]: findDataText,
  [outSelectionFilter]: selectionFilterDataText,
  [outSelectDialog]: selectDialogDataText,
  [outWorkspaces]: workspacesDataText,
  [outElementPopups]: elementPopupDataText,
  [outPiano]: pianoDataText,
  [outTimeline]: timelineDataText,
  [outPlugins]: pluginsDataText,
  [outMidiMapping]: midiMappingDataText,
  [outStrings]: stringsDataText,
  [outKit]: kitDataText,
  [outProperties]: propertiesDataText,
  [outDialogs]: dialogsDataText,
  [outStyle]: styleDataText,
  [outStaffSamples]: staffSamplesText,
  [out]: text,
  [outActions]: actionsText,
  [outPrefs]: prefsText,
  [outLayout]: layoutDataText,
  [outErrors]: errorsText,
  ...localeTexts,
  ...instrumentTexts,
  ...statusTexts,
};
// L14: the app does not show the name MuseScore (tools/leve/unbrand.mjs).
for (const file of Object.keys(outputs)) outputs[file] = unbrand(file, outputs[file]);
// The files in Git may have Windows line ends.
const same = (file, content) => existsSync(file) && readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === content;
if (process.argv.includes('--check')) {
  const stale = Object.entries(outputs).filter(([file, content]) => !same(file, content)).map(([file]) => file);
  if (stale.length) throw new Error(`${stale.join(', ')} out of date: run node tools/leve/menus.mjs`);
  console.log(`${Object.keys(outputs).join(', ')} are up to date`);
} else {
  for (const [file, content] of Object.entries(outputs)) writeFileSync(file, content);
  const count = (list) => list.reduce((n, e) => n + (e && Array.isArray(e.sub) ? 1 + count(e.sub) : e ? 1 : 0), 0);
  console.log(`${out}: ${count(data)} items, ${text.length} bytes`);
}
if (missing.length) console.log(`no Portuguese for ${missing.length}, kept in English:\n  ${missing.join('\n  ')}`);
