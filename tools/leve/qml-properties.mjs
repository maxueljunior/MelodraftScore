// The properties that each control of a user's plugin's window has in QML (leve/src/qmlProperties.data.ts, item L10q20 of
// docs/LEVE.md): a script that sets one that does not exist gets QML's error, and so does one that sets a read-only one.
// From the sources of Qt 6.10.2 (the prototype's Qt: the Q_PROPERTYs of qtdeclarative's headers, and the properties that
// the Basic style's QML declares) and of MuseScore (its Muse.UiComponents' QML and C++, and the plugin API).
//   node tools/leve/qml-properties.mjs <qtdeclarative-6.10.2/src> <MuseScore> [--check]
// Writes, for each type, the type it has the properties of, then its own ones: "name", "name!" a read-only one, "name." a
// group of properties (font.bold).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [qt, muse, flag] = process.argv.slice(2);
if (!qt || !muse) {
  console.error('usage: node tools/leve/qml-properties.mjs <qtdeclarative src> <MuseScore> [--check]');
  process.exit(2);
}
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../leve/src/qmlProperties.data.ts');

// --- The classes of the headers: what each comes from, and its properties
const classes = new Map();
const headers = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? headers(join(dir, f.name)) : f.name.endsWith('.h') ? [join(dir, f.name)] : []));
const GROUPS = /^(QFont|QQuickAnchors|QQuickPen|QQuickIcon|QQuickLayoutAttached|QQuickViewSection|QQuickSpinButton|QSizeF?)$/;
const readHeader = (file) => {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const found = [...text.matchAll(/\bclass\s+(?:[A-Z_0-9]+\s+)?(\w+)(?:\s+final)?\s*:\s*public\s+([\w:]+)[^{;]*\{/g)];
  found.forEach((m, i) => {
    const body = text.slice(m.index, found[i + 1]?.index ?? text.length);
    const properties = [...body.matchAll(/Q_(?:PRIVATE_)?PROPERTY\(\s*(?:\w+::d_func\(\),\s*)?([\w:<>]+(?:\s*\*)?)\s*(\w+)\s+([^)]*(?:\([^)]*\)[^)]*)*)\)/g)].map(([, type, name, how]) => {
      const readOnly = !/\b(WRITE|MEMBER|BINDABLE)\b/.test(how) || (/\bMEMBER\b/.test(how) && /\bCONSTANT\b/.test(how));
      return name + (GROUPS.test(type.replace(/[\s*]/g, '')) ? '.' : readOnly ? '!' : '');
    });
    if (!classes.has(m[1]) || properties.length) classes.set(m[1], { base: m[2].replace(/^.*::/, ''), properties });
  });
};
for (const dir of ['quick/items', 'quick/util', 'quicktemplates', 'quicklayouts', 'qmlmodels', 'quickdialogs', 'labs/settings']) {
  let files = [];
  try {
    files = headers(join(qt, dir));
  } catch {
    // (not extracted: its types are told below when one is missing)
  }
  files.forEach(readHeader);
}
const museQml = join(muse, 'src/framework/uicomponents/qml/Muse/UiComponents');
headers(museQml).forEach(readHeader);
readHeader(join(muse, 'src/engraving/api/v1/qmlpluginapi.h'));
readHeader(join(muse, 'src/engraving/api/v1/util.h'));

// --- A QML file's root object: its type and the properties it declares
const qmlFile = (file) => {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const root = /^\s*([A-Z][\w.]*)\s*\{/m.exec(text);
  const properties = [];
  let depth = 0;
  for (const line of text.slice(root.index + root[0].length).split('\n')) {
    const m = depth === 0 && /^\s*(?:(?:default|required)\s+)*(readonly\s+)?(?:(?:default|required)\s+)*property\s+([\w.<>]+)\s+(\w+)/.exec(line);
    if (m) properties.push(m[3] + (m[1] ? '!' : ''));
    depth += (line.match(/[{([]/g)?.length ?? 0) - (line.match(/[})\]]/g)?.length ?? 0);
  }
  return { base: root[1].replace(/^.*\./, ''), properties };
};

// --- The types: QML's name, and its class or its QML file
const CPP = {
  Item: 'QQuickItem', Rectangle: 'QQuickRectangle', Text: 'QQuickText', TextInput: 'QQuickTextInput', TextEdit: 'QQuickTextEdit', Image: 'QQuickImage', AnimatedImage: 'QQuickAnimatedImage',
  MouseArea: 'QQuickMouseArea', Flickable: 'QQuickFlickable', ListView: 'QQuickListView', Repeater: 'QQuickRepeater', Canvas: 'QQuickCanvasItem', FocusScope: 'QQuickFocusScope',
  Column: 'QQuickColumn', Row: 'QQuickRow', Flow: 'QQuickFlow', Grid: 'QQuickGrid',
  ColumnLayout: 'QQuickColumnLayout', RowLayout: 'QQuickRowLayout', GridLayout: 'QQuickGridLayout',
  Button: 'QQuickButton', ToolButton: 'QQuickToolButton', RoundButton: 'QQuickRoundButton', DelayButton: 'QQuickDelayButton', CheckBox: 'QQuickCheckBox', Switch: 'QQuickSwitch',
  RadioButton: 'QQuickRadioButton', ComboBox: 'QQuickComboBox', SpinBox: 'QQuickSpinBox', TextField: 'QQuickTextField', TextArea: 'QQuickTextArea', Slider: 'QQuickSlider', Label: 'QQuickLabel',
  GroupBox: 'QQuickGroupBox', Frame: 'QQuickFrame', Pane: 'QQuickPane', ScrollView: 'QQuickScrollView', Page: 'QQuickPage', ToolSeparator: 'QQuickToolSeparator', MenuSeparator: 'QQuickMenuSeparator',
  Container: 'QQuickContainer', MessageDialog: 'QQuickMessageDialog', FileDialog: 'QQuickFileDialog', ListModel: 'QQmlListModel',
  MuseScore: 'PluginAPI', FileIO: 'FileIO',
};
const MUSE = ['FlatButton', 'ToggleButton', 'RoundedRadioButton', 'FlatRadioButton', 'StyledDropdown', 'IncrementalPropertyControl', 'TextInputField', 'SearchField', 'TextInputArea', 'StyledSlider',
  'StyledTextLabel', 'StyledGroupBox', 'StyledFlickable', 'ButtonBox', 'SeparatorLine', 'StyledListView', 'CheckBox', 'FocusableControl', 'FocusableItem'];
// (the roots of Muse's that a plugin's window does not draw, by one with the same properties)
const LIKE = { Control: 'Pane', RadioDelegate: 'RadioButton' };
const STOP = new Set(['QObject', 'QQmlParserStatus', 'QAbstractListModel', 'QAbstractItemModel']);
const out = {};
const named = new Map(Object.entries(CPP).map(([name, cls]) => [cls, name]));
const addClass = (name, cls) => {
  if (out[name]) return;
  const own = [];
  let at = cls;
  for (; at && !STOP.has(at); at = classes.get(at).base) {
    if (at !== cls && named.has(at)) break;
    if (!classes.has(at)) throw new Error(`no class ${at} (${name})`);
    own.push(...classes.get(at).properties);
  }
  const base = at && !STOP.has(at) ? named.get(at) : '';
  out[name] = [base, ...new Set(own)];
  if (base) addClass(base, at);
};
for (const [name, cls] of Object.entries(CPP)) addClass(name, cls);
// (MuseScore's CheckBox, as "muse:CheckBox"; a Muse component's root may be another one of them, or one of its C++)
for (const type of MUSE) {
  const add = (name) => {
    const key = CPP[name] && name !== type ? name : `muse:${name}`;
    if (out[key]) return key;
    const read = qmlFile(join(museQml, `${name}.qml`));
    out[key] = [];
    const base = LIKE[read.base] ?? read.base;
    out[key] = [base in CPP ? base : add(base), ...read.properties];
    return key;
  };
  add(type);
}
const text = `// Written by tools/leve/qml-properties.mjs: do not edit. Qt 6.10.2's and MuseScore's properties of the controls of a user's
// plugin's window: the type each comes from, then its own ("name!" read-only, "name." a group).
export const PROPERTIES: Record<string, string> = {
${Object.entries(out).map(([name, list]) => `  ${/^\w+$/.test(name) ? name : `'${name}'`}: '${list.join(' ')}',`).join('\n')}
};
`;
if (flag === '--check') {
  const same = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') === text;
  console.log(same ? `the same: ${Object.keys(out).length} types` : 'different: run it without --check');
  process.exit(same ? 0 : 1);
}
writeFileSync(OUT, text);
console.log(`${Object.keys(out).length} types, ${text.length} characters`);
