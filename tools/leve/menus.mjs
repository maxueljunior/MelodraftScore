// Writes leve/src/menuData.ts, leve/src/actionData.ts and leve/src/preferencesData.ts (Edit > Preferences, near the
// end): the app's eight menus (File to Help) as MuseScore Studio 4.7.6 builds them in
// src/appshell/qml/MuseScore/AppShell/appmenumodel.cpp, with each item's title from the *uiactions.cpp files
// (or the title appmenumodel.cpp gives it), its Brazilian Portuguese title from share/locale/musescore_pt_BR.ts,
// and its shortcut from src/app/configs/data/shortcuts.xml; and the same for the buttons of the toolbars, the
// panels and the status bar (actionData.ts, which the page needs at once, while the menus come when first opened),
// and the playback toolbar's settings menu. Needs the MuseScore source that tools/leve/setup.sh
// puts in .cache/leve/ms/.  Usage: node tools/leve/menus.mjs [--check]
//   --check: only compare with the file written before, and fail if it differs.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ms = '.cache/leve/ms';
const out = 'leve/src/menuData.ts';
const outActions = 'leve/src/actionData.ts';
const appMenu = readFileSync(join(ms, 'src/appshell/qml/MuseScore/AppShell/appmenumodel.cpp'), 'utf8');

// The structure, in the order of appmenumodel.cpp. A string is an action; '-' a separator;
// [code, ctx, title] an action with the title the menu gives it; { id, t: [ctx, title], items } a submenu.
// Left out, as in the desktop app without developer mode: the Diagnostics menu's developer submenus, and
// the MuseSampler items (MuseSampler does not exist in a browser, docs/LEVE.md and PRODUCT.md).
const sub = (id, ctx, title, items) => ({ id, t: [ctx, title], items });
const MENUS = [
  sub('menu-file', 'appshell/menu/file', '&File', [
    'file-new', 'file-open',
    sub('menu-file-open', 'appshell/menu/file', 'Open &recent', 'recent'),
    'file-close', '-',
    'file-save', 'file-save-as', 'file-save-to-cloud',
    sub('menu-save-other', 'appshell/menu/file', 'Save o&ther', ['file-save-a-copy', 'file-save-selection']),
    sub('menu-publish-online', 'appshell/menu/file', 'Pu&blish online', ['file-publish', 'file-share-audio']),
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
    '-', 'about-musescore', 'about-qt', 'about-musicxml', 'accessibility-statement', '-', 'revert-factory',
  ]),
];

// --- Brazilian Portuguese, from MuseScore's own translation.
const ptText = readFileSync(join(ms, 'share/locale/musescore_pt_BR.ts'), 'utf8');
const entity = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const pt = new Map();
for (const ctx of ptText.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
  for (const msg of ctx[2].matchAll(/<message>[\s\S]*?<source>([\s\S]*?)<\/source>[\s\S]*?<translation([^>]*)>([\s\S]*?)<\/translation>/g)) {
    if (/unfinished|obsolete|vanished/.test(msg[2]) || !msg[3].trim()) continue;
    pt.set(`${entity(ctx[1])}\u0000${entity(msg[1])}`, entity(msg[3]));
  }
}

// --- Titles of the actions, from every *uiactions.cpp, in English and Portuguese. A title is a
// TranslatableString("ctx", "text"), or a named one (noteC), or a named one with an argument (Add_X_to_chord.arg(noteC)).
const cString = String.raw`"((?:[^"\\]|\\.)*)"`;
const unescape = (s) => s.replace(/\\(.)/g, '$1');
const missing = [];
const ptOf = (ctx, en) => pt.get(`${ctx}\u0000${en}`) ?? (missing.push(`${ctx}: ${en}`), en);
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
      { en: unescape(m[3]), pt: ptOf(unescape(m[2]), unescape(m[3])) },
    ]),
  );
  const starts = [...text.matchAll(new RegExp(String.raw`UiAction\(\s*(?:${cString}|(\w+)\s*,)`, 'g'))];
  starts.forEach((m, i) => {
    const code = m[1] !== undefined ? unescape(m[1]) : named.get(m[2]);
    if (!code) return;
    const body = text.slice(m.index + m[0].length, starts[i + 1]?.index ?? text.length);
    const found = [];
    const t = body.match(new RegExp(String.raw`TranslatableString\(\s*${cString}\s*,\s*${cString}`));
    if (t) found.push([t.index, () => ({ en: unescape(t[2]), pt: ptOf(unescape(t[1]), unescape(t[2])) })]);
    for (const w of body.matchAll(/\b(\w+)(?:\.arg\((\w+)\))?/g)) {
      const base = strings.get(w[1]);
      if (!base) continue;
      const arg = w[2] && strings.get(w[2]);
      found.push([w.index, () => (arg ? { en: base.en.replace('%1', arg.en), pt: base.pt.replace('%1', arg.pt) } : base)]);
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
const scText = readFileSync(join(ms, 'src/app/configs/data/shortcuts.xml'), 'utf8');
for (const sc of scText.matchAll(/<SC>([\s\S]*?)<\/SC>/g)) {
  const key = sc[1].match(/<key>([^<]*)<\/key>/)?.[1];
  const seq = sc[1].match(/<seq>([^<]*)<\/seq>/)?.[1] ?? STD[sc[1].match(/<std>(\d+)<\/std>/)?.[1]];
  if (key && seq && !shortcuts.has(key)) shortcuts.set(entity(key), entity(seq));
}
// The menu's undo and redo are the notation's; their shortcuts are set on the app-wide actions they stand for.
const SHORTCUT_OF = { 'action://notation/undo': 'action://undo', 'action://notation/redo': 'action://redo' };

function build(node, inAppMenu = true) {
  if (node === '-') return 0;
  if (typeof node === 'string' || Array.isArray(node)) {
    const code = typeof node === 'string' ? node : node[0];
    const title = typeof node === 'string' ? titles.get(code) : { en: node[2], pt: ptOf(node[1], node[2]) };
    if (!title) throw new Error(`no title for ${code}`);
    if (inAppMenu && !appMenu.includes(`"${code}"`) && code !== 'toggle-undo-history-panel') throw new Error(`${code} is not in appmenumodel.cpp`);
    const item = { c: code, en: title.en, pt: title.pt };
    if (checkable.has(code)) item.check = 1;
    const k = shortcuts.get(SHORTCUT_OF[code] ?? code);
    if (k) item.k = k;
    return item;
  }
  const [ctx, en] = node.t;
  if (inAppMenu && !appMenu.includes(`"${en}"`)) throw new Error(`menu "${en}" is not in appmenumodel.cpp`);
  const item = { c: node.id, en, pt: ptOf(ctx, en) };
  item.sub = node.items === 'recent' ? 'recent' : node.items.map((child) => build(child, inAppMenu));
  return item;
}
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

// The actions the toolbars, the panels' rail and the status bar show, and the commands the page runs by their
// shortcut (File > Save, Save as, Save a copy), by the code MuseScore gives them.
const TOOLBAR = [
  'play', 'rewind', 'loop', 'metronome', 'action://notation/undo', 'action://notation/redo', 'print', 'file-export', 'file-new',
  'file-open', 'file-close', 'note-input', 'pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1', 'pad-dot',
  'pad-rest', 'sharp', 'flat', 'nat', 'tie', 'add-slur', 'add-sforzato', 'add-tenuto', 'add-marcato', 'triplet',
  'voice-1', 'voice-2', 'voice-3', 'voice-4', 'zoomin', 'zoomout', 'toggle-palettes', 'toggle-instruments', 'inspector',
  'toggle-selection-filter', 'toggle-mixer', 'toggle-piano-keyboard', 'toggle-timeline', 'clear-recent', 'zoom100', 'fullscreen',
  'file-save', 'file-save-as', 'file-save-a-copy',
];
const actions = Object.fromEntries(
  TOOLBAR.map((code) => {
    const title = titles.get(code);
    if (!title) throw new Error(`no title for ${code}`);
    const item = { en: title.en, pt: title.pt };
    const k = shortcuts.get(SHORTCUT_OF[code] ?? code);
    if (k) item.k = k;
    return [code, item];
  }),
);
actions['customize-toolbar'] = { en: 'Customize toolbar', pt: ptOf('notation', 'Customize toolbar') };
actions['playback-settings'] = { en: 'Playback settings', pt: ptOf('action', 'Playback settings') };

// Edit > Undo and Redo with the name of the change, as AppMenuModel::updateUndoRedoItems titles them, and the names of
// the changes the engine makes (the actionName of each undoable change, TranslatableString("undoableAction", …)).
const UNDOABLE = ['Add/remove parts', 'Rename part', 'Reset part'];
const notationSrc = readFileSync(join(ms, 'src/notation/internal/masternotation.cpp'), 'utf8') + readFileSync(join(ms, 'src/notation/internal/excerptnotation.cpp'), 'utf8');
for (const name of UNDOABLE) {
  if (!notationSrc.includes(`TranslatableString("undoableAction", "${name}")`)) throw new Error(`"${name}" is not an undoable action of the notation`);
}
for (const text of ['"Undo ‘%1’"', '"Redo ‘%1’"']) {
  if (!appMenu.includes(text)) throw new Error(`${text} is not in appmenumodel.cpp`);
}
const undoTitles = {
  undo: { en: 'Undo ‘%1’', pt: ptOf('action', 'Undo ‘%1’') },
  redo: { en: 'Redo ‘%1’', pt: ptOf('action', 'Redo ‘%1’') },
  names: Object.fromEntries(UNDOABLE.map((name) => [name, { en: name, pt: ptOf('undoableAction', name) }])),
};
const actionsText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// The titles (en, pt, with & before the letter that opens it from the keyboard) and shortcuts (k) of the actions
// on the toolbars, the panels' rail and the status bar, and of the commands run by their shortcut.
export const ACTIONS: Record<string, { en: string; pt: string; k?: string }> = ${JSON.stringify(actions)};

/** Undo and Redo with the name of the change (%1), and the names of the changes the engine undoes (by their English
 *  name, as the engine gives them). */
export const UNDO_TITLES: {
  undo: { en: string; pt: string };
  redo: { en: string; pt: string };
  names: Record<string, { en: string; pt: string }>;
} = ${JSON.stringify(undoTitles)};
`;

// Edit > Preferences (item L4e): the dialog's pages as PreferencesModel::load lists them, and the texts of the Import
// page (ImportPreferencesPage.qml and its sections, ImportPreferencesModel), each checked against the source.
const prefsDir = join(ms, 'src/preferences/qml/MuseScore/Preferences');
const prefsModel = readFileSync(join(prefsDir, 'preferencesmodel.cpp'), 'utf8');
const pages = [...prefsModel.matchAll(new RegExp(String.raw`makeItem\(${cString},\s*QT_TRANSLATE_NOOP\(${cString},\s*${cString}\)`, 'g'))].map((m) => ({
  id: unescape(m[1]),
  en: unescape(m[3]),
  pt: ptOf(unescape(m[2]), unescape(m[3])),
}));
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
  'internal/PlaybackQualitySection.qml', 'internal/MixerSection.qml']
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
  bufferSize: ['preferences', 'Buffer size'],
  midiInput: ['preferences', 'MIDI input'],
  midiOutput: ['preferences', 'MIDI output'],
  noDevice: ['midi', 'No device'],
  playbackQuality: ['preferences', 'Playback quality'],
  warmerSound: ['preferences', 'Use warmer instrument sound (MS Basic/SoundFont only)'],
  mixer: ['preferences', 'Mixer'],
  muteHidden: ['preferences', 'Toggle track mute by showing/hiding instruments in the Layout panel'],
};
/** The app in English (US) shows MuseScore's en_US translation, which renames a few of the source's texts (the
 *  Audio & MIDI page's "Playback quality" is "Sound equalizer" there; the other pages' texts are the same in both).
 *  The Portuguese, without a translation, falls back to the source's text, as Qt does. */
const enUsText = readFileSync(join(ms, 'share/locale/musescore_en_US.ts'), 'utf8');
const enUs = new Map();
for (const ctx of enUsText.matchAll(/<context>\s*<name>([^<]*)<\/name>([\s\S]*?)<\/context>/g)) {
  for (const msg of ctx[2].matchAll(/<message>[\s\S]*?<source>([\s\S]*?)<\/source>[\s\S]*?<translation([^>]*)>([\s\S]*?)<\/translation>/g)) {
    if (/unfinished|obsolete|vanished/.test(msg[2]) || !msg[3].trim()) continue;
    enUs.set(`${entity(ctx[1])}\u0000${entity(msg[1])}`, entity(msg[3]));
  }
}
const cQuote = (s) => JSON.stringify(s).slice(1, -1);
const prefsTexts = Object.fromEntries(
  Object.entries(PREFS_TEXTS).map(([key, [ctx, en]]) => {
    if (!prefsSources.includes(`"${ctx}", "${cQuote(en)}"`) && !prefsSources.includes(`"${cQuote(en)}"`)) throw new Error(`"${en}" is not in the preferences' source`);
    return [key, { en: enUs.get(`${ctx}\u0000${en}`) ?? en, pt: ptOf(ctx, en) }];
  }),
);
const importModel = readFileSync(join(prefsDir, 'importpreferencesmodel.cpp'), 'utf8');
const shortestNotes = [...importModel.matchAll(new RegExp(String.raw`qtrc\(${cString},\s*${cString}\)\s*\}\s*,\s*\{\s*"value",\s*division(?:\s*/\s*(\d+))?\s*\}`, 'g'))].map((m) => ({
  value: 480 / Number(m[3] ?? 1),
  en: unescape(m[2]),
  pt: ptOf(unescape(m[1]), unescape(m[2])),
}));
if (shortestNotes.length !== 9) throw new Error(`importpreferencesmodel.cpp: ${shortestNotes.length} shortest notes, not 9`);
// General > Language (item L3g): the languages the app has, by MuseScore's code, named as share/locale/languages.json
// names them (GeneralPreferencesModel::languages sorts them by code).
const languageNames = JSON.parse(readFileSync(join(ms, 'share/locale/languages.json'), 'utf8'));
const languages = ['en_US', 'pt_BR'].map((code) => {
  if (!languageNames[code]) throw new Error(`no ${code} in languages.json`);
  return { code, name: languageNames[code] };
});
const prefsText = `// Written by tools/leve/menus.mjs from the MuseScore Studio 4.7.6 source; do not edit by hand.
// Edit > Preferences (items L4e, L3g and L3h): the pages in PreferencesModel's order (id, en, pt), the texts of the dialog
// and of its pages, the import page's "Shortest note" choices (value in ticks, a quarter is 480), and the languages
// the app has (their names as languages.json gives them, each in its own language).
export const PREFERENCE_PAGES: { id: string; en: string; pt: string }[] = ${JSON.stringify(pages)};

export const PREFERENCE_TEXTS: Record<${Object.keys(PREFS_TEXTS).map((key) => `'${key}'`).join(' | ')}, { en: string; pt: string }> = ${JSON.stringify(prefsTexts)};

export const SHORTEST_NOTES: { value: number; en: string; pt: string }[] = ${JSON.stringify(shortestNotes)};

export const LANGUAGES: { code: string; name: string }[] = ${JSON.stringify(languages)};
`;
const outPrefs = 'leve/src/preferencesData.ts';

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
`;

if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== text || readFileSync(outActions, 'utf8') !== actionsText || readFileSync(outPrefs, 'utf8') !== prefsText) {
    throw new Error(`${out}, ${outActions} or ${outPrefs} is out of date: run node tools/leve/menus.mjs`);
  }
  console.log(`${out}, ${outActions} and ${outPrefs} are up to date`);
} else {
  writeFileSync(out, text);
  writeFileSync(outActions, actionsText);
  writeFileSync(outPrefs, prefsText);
  const count = (list) => list.reduce((n, e) => n + (e && Array.isArray(e.sub) ? 1 + count(e.sub) : e ? 1 : 0), 0);
  console.log(`${out}: ${count(data)} items, ${text.length} bytes`);
}
if (missing.length) console.log(`no Portuguese for ${missing.length}, kept in English:\n  ${missing.join('\n  ')}`);
