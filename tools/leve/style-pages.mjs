// Item L10j: the pages of the Style dialog (Format > Style), read from the original's dialog (editstyle.ui, and the table of
// its controls in editstyle.cpp; the pages in QML, style-qml.mjs) for leve/src/styleData.ts. Used by menus.mjs.
//
// A page is a list of nodes, in the order of the dialog:
//   ['g', title, nodes, sid, value]  a group; with `sid`, a style turns it on (`value`: the one that does, '1')
//   ['n', sid, label, opts]          a number: opts {m, M, s, d, u, p}: least, most, step, decimals, unit and whether in percent
//   ['c', sid, label, opts]          a check box: opts {i}: the opposite of the style
//   ['s', sid, label, choices]       a list: choices [value, title]
//   ['r', sid, label, choices]       radio buttons
//   ['o', sid, label]                an offset (x and y); ['y', ...]: its y alone
//   ['t', text]                      a text alone
//   ['f', sid, label]                a text to type
//   ['i', image]                     a picture (leve/public/style): its name, or [cond, image, image]
//   ['b', label, code]               "Edit text style", of the text style `code` (@sid: the one chosen there)
//   ['w', 'e' | 'v', cond, nodes]    nodes that are on (e) or there (v) only when the styles are so ("sid=value", "sid!value",
//                                    "sid=value|value")
//   ['x', name, ...]                 what the dialog makes itself (styleDialog.ts)
// A field's opts (the last one) has `r: 1` when it has a reset button (or the styles it puts back). A radio button's choice
// with a third item is off. `value` is how a .mss file writes it. A title is what
// `text(context, english, comment)` gives.

import { qmlPages } from './style-qml.mjs';

/** The .ui file's elements, as {tag, a, k, t} */
function parse(xml) {
  const unescaped = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const root = { tag: 'root', a: {}, k: [], t: '' };
  const open = [root];
  for (const m of xml.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const top = open.at(-1);
    if (m[5] !== undefined) top.t += unescaped(m[5]);
    else if (m[1]) open.pop();
    else {
      const node = { tag: m[2], a: Object.fromEntries([...m[3].matchAll(/([\w:]+)="([^"]*)"/g)].map(([, k, v]) => [k, unescaped(v)])), k: [], t: '' };
      top.k.push(node);
      if (!m[4]) open.push(node);
    }
  }
  return root;
}

/** The pages in QML: their files, and their models'; a page of the .ui's own groups has its parts in them */
const QML = {
  'measure-number': [['MeasureNumbersPage'], ['measurenumberspage']],
  'clefs-key-and-time-signatures': [['ClefKeyTimeSigPage'], ['clefkeytimesigpage']],
  accidentals: [['AccidentalsPage'], ['accidentalspage']],
  repeats: [['RepeatPage'], ['measurerepeat', 'repeatplaycounttext']],
  beams: [['BeamsPage'], ['beamspage']],
  'slurs-and-ties': [['SlursAndTiesPage'], ['slursandtiespage']],
  volta: [['VoltasPage'], ['voltaspage']],
  'glissando-note-line': [['GlissandoSection', 'NoteLineSection'], ['glissandosection', 'notelinesection']],
  bend: [['BendsPage'], ['bendspage']],
  'chord-symbols': [['ChordSymbolsPage'], ['chordsymbolspage']],
  'fretboard-diagrams': [['FretboardsPage'], ['fretboardspage']],
  'hammer-ons-pull-offs-and-tapping': [['HammerOnPullOffTappingPage'], ['hammeronpullofftappingpage']],
};
const PERCENT = /([\w]+)\s*,\s*(true|false)\s*,\s*([\w]+)\s*,\s*(\w+)\s*\}/g;
const LINE_STYLES = [['solid', 'Continuous'], ['dashed', 'Dashed'], ['dotted', 'Dotted']];

export function stylePages(uiText, cppText, text, qmlDir, textStyles) {
  const ui = parse(uiText);
  const E = 'EditStyleBase';
  const N = 'notation/editstyle';
  const prop = (node, name) => node.k.find((c) => c.tag === 'property' && c.a.name === name)?.k[0];
  const words = (node, name) => {
    const value = prop(node, name);
    if (!value?.t.trim()) return null;
    return text(value.a.notr === 'true' ? null : E, value.t, value.a.comment ?? '');
  };
  const numeric = (node, name, otherwise) => {
    const value = prop(node, name);
    return value ? Number(value.t) : otherwise;
  };

  // The controls: {sid, percent, reset} by the control's (or the button group's) name
  const controls = new Map();
  const table = cppText.match(/styleWidgets = \{([\s\S]*?)\n {4}\};/)[1].replace(/\/\/.*/g, '');
  for (const [, sid, percent, control, reset] of table.matchAll(new RegExp(`StyleId::${PERCENT.source}`, 'g'))) controls.set(control, { sid, percent: percent === 'true', reset: reset !== '0' });
  if (controls.size < 230) throw new Error(`${controls.size} controls in editstyle.cpp`);
  const enums = { CourtesyBarlineMode: ['ALWAYS_SINGLE', 'ALWAYS_DOUBLE', 'DOUBLE_BEFORE_COURTESY'], ArticulationStemSideAlign: ['STEM', 'NOTEHEAD', 'AVERAGE'],
    ShowTiedFret: ['TIE_AND_FRET', 'TIE', 'NONE'], ParenthesizeTiedFret: ['START_OF_SYSTEM', 'START_OF_MEASURE', 'NEVER'], InstrumentLabelVisibility: ['LONG', 'SHORT', 'HIDE'] };
  // A radio button's group and its value
  const inGroup = new Map();
  for (const [, group, button, value] of cppText.matchAll(/(\w+)->addButton\((\w+),\s*(\d+|int\(\w+::\w+\))\)/g)) {
    const named = value.match(/int\((\w+)::(\w+)\)/);
    const number = named ? (enums[named[1]]?.indexOf(named[2]) ?? -1) : Number(value);
    if (number < 0) throw new Error(`no value for ${value}`);
    inGroup.set(button, { group, value: String(number) });
  }
  const places = [['0', text(N, 'Above')], ['1', text(N, 'Below')]];
  const directions = [['0', text(E, 'Auto')], ['1', text(E, 'Up')], ['2', text(E, 'Down')]];
  const choicesOf = (name) => {
    if (/^(lyrics|textLine|systemTextLine|pedalLine|trillLine|vibratoLine|tempoText|staffText|rehearsalMark)Placement$/.test(name)) return places;
    if (/LineStyle$/.test(name)) return LINE_STYLES.map(([value, en]) => [value, text(N, en)]);
    switch (name) {
      case 'tupletDirection': return directions;
      case 'dynamicsAndHairpinPos': return [['0', text(N, 'Based on voice')], ...[['1', text(N, 'Above')], ['2', text(N, 'Below')]]];
      case 'tupletNumberType': return [['0', text(N, 'Number')], ['1', text(N, 'Ratio')], ['2', text(N, 'None', 'no tuplet number type')]];
      case 'tupletBracketType': return [['0', text(N, 'Automatic')], ['1', text(N, 'Bracket')], ['2', text(N, 'None', 'no tuplet bracket type')]];
      case 'lyricsDashStartSystemPlacement': return [['0', text(N, 'Standard')], ['1', text(N, 'Inside the header')], ['2', text(N, 'Under the first note')]];
      case 'dividerLeftSym': case 'dividerRightSym':
        return [['systemDivider', text('engraving', 'Normal')], ['systemDividerLong', text('engraving', 'Long')], ['systemDividerExtraLong', text('engraving', 'Extra long')]];
      case 'musicalSymbolFont': case 'dynamicsFont': return 'fonts';
      case 'musicalTextFont': return 'textFonts';
    }
    throw new Error(`no choices for ${name}`);
  };

  // The widgets of an element, in the order they are seen: a grid's by their row and column
  const widgetsOf = (node) => {
    const items = node.k.filter((c) => c.tag === 'item');
    if (items.length && items[0].a.row !== undefined) items.sort((a, b) => a.a.row - b.a.row || a.a.column - b.a.column);
    const out = [];
    for (const child of node.tag === 'layout' ? items.flatMap((item) => item.k) : node.k) {
      if (child.tag === 'widget') out.push(child);
      else if (child.tag === 'layout') out.push(...widgetsOf(child));
    }
    return out;
  };
  const seen = new Set();

  function nodesOf(element) {
    const out = [];
    let label = null; // the last QLabel, not yet a field's
    const groups = new Map();
    const take = () => {
      const was = label;
      label = null;
      return was ?? '';
    };
    const leave = () => {
      if (label) out.push(['t', label]);
      label = null;
    };
    for (const widget of widgetsOf(element)) {
      const name = widget.a.name ?? '';
      const kind = widget.a.class;
      const control = controls.get(name);
      const field = (letter, title, ...rest) => {
        seen.add(name);
        out.push([letter, control.sid, title, ...rest]);
        const opts = control.reset ? { r: 1 } : {};
        if (typeof out.at(-1).at(-1) === 'object' && !Array.isArray(out.at(-1).at(-1)) && letter !== 'r' && rest.length) Object.assign(rest.at(-1), opts);
        else out.at(-1).push(opts);
      };
      if (special[name]) {
        const made = special[name](widget, take, out, nodesOf);
        if (made) out.push(...made);
        continue;
      }
      switch (kind) {
        case 'QLabel':
          leave();
          label = words(widget, 'text');
          break;
        case 'QGroupBox':
        case 'muse::uicomponents::RadioButtonGroupBox': {
          leave();
          const title = words(widget, 'title');
          const children = nodesOf(widget);
          if (control) seen.add(name);
          if (title) out.push(control ? ['g', title, children, control.sid, '1'] : ['g', title, children]);
          else out.push(...children);
          break;
        }
        case 'QCheckBox': {
          if (!control) throw new Error(`${name}: no style`);
          leave();
          field('c', words(widget, 'text') ?? '', /^lyrics(Dash|Melisma)Force$/.test(control.sid) ? { i: 1 } : {});
          break;
        }
        case 'QRadioButton': {
          const { group, value } = inGroup.get(name) ?? {};
          if (!group) throw new Error(`${name}: no group`);
          seen.add(group);
          if (!groups.has(group)) {
            const { sid, reset } = controls.get(group);
            const node = ['r', sid, take(), [], reset ? { r: 1 } : {}];
            groups.set(group, node);
            out.push(node);
          }
          groups.get(group)[3].push([value, words(widget, 'text')]);
          break;
        }
        case 'QSpinBox':
        case 'QDoubleSpinBox': {
          if (!control) throw new Error(`${name}: no style`);
          const opts = {
            m: numeric(widget, 'minimum', 0), M: numeric(widget, 'maximum', kind === 'QSpinBox' ? 99 : 99.99), s: numeric(widget, 'singleStep', 1),
            d: kind === 'QSpinBox' ? 0 : numeric(widget, 'decimals', 2), u: (prop(widget, 'suffix')?.t ?? '').trim(), ...(control.percent ? { p: 1 } : {}),
          };
          // (the radio button beside it is its name)
          const beside = out.at(-1);
          field(/^yLyricsPos/.test(name) ? 'y' : 'n', take() || (beside?.[0] === 'r' ? beside[3].at(-1)[1] : ''), opts);
          break;
        }
        case 'QComboBox':
          if (!control) throw new Error(`${name}: no style`);
          field('s', take(), choicesOf(name));
          break;
        case 'mu::notation::OffsetSelect':
          field('o', take());
          break;
        case 'QScrollArea': case 'QWidget': case 'QSplitter': case 'QFrame':
          leave();
          out.push(...nodesOf(widget));
          break;
        case 'QPushButton':
          // (the lyrics': EditStyle's editLyricsTextStyleButton)
          if (name === 'editLyricsTextStyleButton') {
            leave();
            out.push(['b', words(widget, 'text'), 'lyrics-odd-lines']);
          }
          break;
        case 'QToolButton': case 'Line': case 'QDialogButtonBox':
          break;
        default:
          throw new Error(`${name}: a ${kind}`);
      }
    }
    leave();
    return out;
  }

  const child = (widget, name) => {
    let found = null;
    const look = (node) => {
      for (const k of node.k) {
        if (k.tag === 'widget' && k.a.name === name) found = k;
        look(k);
      }
    };
    look(widget);
    if (!found) throw new Error(`no ${name}`);
    return found;
  };
  const use = (...names) => names.forEach((name) => seen.add(name));
  const t = (widget, name) => words(child(widget, name), 'text');
  const headers = (which) => (widget) => {
    const Which = which === 'header' ? 'Header' : 'Footer';
    use(`show${Which}`, `show${Which}FirstPage`, `${which}OddEven`);
    for (const page of ['odd', 'even']) for (const side of 'LCR') use(`${page}${Which}${side}`);
    const c = (name) => ['c', controls.get(name).sid, t(widget, name), {}];
    return [['g', words(widget, 'title'), [c(`show${Which}FirstPage`), c(`${which}OddEven`),
      ['x', 'headers', Which, ['Odd', 'Even'].map((x) => t(widget, `label${x}${Which}`)), ['Left', 'Middle', 'Right'].map((x) => t(widget, `label${x}${Which}`))]], `show${Which}`, '1']];
  };
  // What the dialog does its own way
  const special = {
    optimizeStyleCheckbox: (widget) => [['x', 'optimize', words(widget, 'text')]],
    swingSettings: (widget) => {
      use('swingBox');
      return [['g', words(widget, 'title'), [
        ['r', 'swingUnit', t(widget, 'SwingLabel'), [['', t(widget, 'swingOff')], ['eighth', t(widget, 'swingEighth')], ['16th', t(widget, 'swingSixteenth')]], {}],
        ['n', 'swingRatio', t(widget, 'label_3'), { m: 25, M: 99, s: 1, d: 0, u: '%' }],
      ]]];
    },
    enableVerticalSpread: (widget, take, out, nodes) => {
      use('enableVerticalSpread');
      return [['g', words(widget, 'title'), nodes(widget), 'enableVerticalSpread', '1', 'r']];
    },
    disableVerticalSpread: (widget, take, out, nodes) => [['g', words(widget, 'title'), nodes(widget), 'enableVerticalSpread', '0', 'r']],
    showHeader: headers('header'),
    showFooter: headers('footer'),
    headerFooterMacroInfo: () => [['x', 'macros']],
    groupBox_noteFlags: (widget) => [['g', words(widget, 'title'), [['r', 'useStraightNoteFlags', '', [['0', text('notation', 'Traditional')], ['1', text('notation', 'Straight')]], {}]]]],
    groupBox_rests: (widget) => [['g', words(widget, 'title'), [
      ['r', 'multiVoiceRestTwoSpaceOffset', t(widget, 'label_46'), [['0', text('notation', '1 space')], ['1', text('notation', '2 spaces')]], {}],
      ['c', 'mergeMatchingRests', text('notation', 'Merge matching rests'), {}],
    ]]],
    repeatBarlinesGroupBox: (widget) => {
      const B = 'notation/editstyle/barlines';
      return [['g', words(widget, 'title'), [
        ['c', 'barlineBeforeSigChange', text(B, 'Show barline before key and time signature changes'), {}],
        ['c', 'doubleBarlineBeforeKeySig', text(B, 'Use double barline before key signatures'), {}],
        ['c', 'doubleBarlineBeforeTimeSig', text(B, 'Use double barline before time signatures'), {}],
      ]]];
    },
    groupBox_tuplets_properties: (widget, take, out, nodes) => {
      const T = 'notation/editstyle/tupletCentering';
      return [['g', words(widget, 'title'), [...nodes(widget),
        ['r', 'tupletNumberRythmicCenter', text(T, 'Number alignment'), [['0', text(T, 'Graphical center')], ['1', text(T, 'Rhythmic center')]], {}]]]];
    },
    // (its text is in editstyle.cpp, so that its quotes are right)
    singleMMRestShowNumber: () => {
      use('singleMMRestShowNumber');
      return [['c', 'singleMeasureMMRestShowNumber', text(E, 'Show number ‘1’'), {}]];
    },
    // ("Cap width after: [8] measure(s)")
    mmRestMaxMeasures: (widget, take) => {
      use('mmRestMaxMeasures');
      return [['n', 'mmRestMaxWidthIncrease', take(), { m: 0, M: 99, s: 1, d: 0, u: text(E, 'measure(s)'), r: 1 }]];
    },
    label_2: () => null,
    groupBox_tablature: (widget, take, out, nodes) => {
      const inside = child(widget, 'scrollAreaWidgetContents_3');
      const grid = new Map();
      const look = (node) => {
        for (const k of node.k) {
          if (k.tag === 'item' && k.a.column === '4') grid.set(k.a.row, { label: words(k.k[0], 'text') });
          look(k);
        }
      };
      look(inside);
      const rows = [];
      for (const [row, cell] of [...grid].sort((a, b) => a[0] - b[0])) {
        const sids = [];
        const at = (node) => {
          for (const k of node.k) {
            if (k.tag === 'item' && k.a.row === row && (k.a.column === '0' || k.a.column === '2') && controls.has(k.k[0]?.a.name)) {
              use(k.k[0].a.name);
              sids[k.a.column / 2] = controls.get(k.k[0].a.name).sid;
            }
            at(k);
          }
        };
        at(inside);
        if (sids.length === 2) rows.push([cell.label, ...sids]);
      }
      if (rows.length !== 14) throw new Error(`${rows.length} rows in the tablature's table`);
      const below = nodesOf({ tag: 'root', k: [child(inside, 'groupBox_tied_fret_marks'), child(inside, 'tieParen')] });
      return [['g', words(widget, 'title'), [['t', t(inside, 'label')], ['x', 'tablature', t(inside, 'label_4'), t(inside, 'label_57'), rows]]], ...below];
    },
    // (item L10j3: the text styles' page, whose controls are those of the style chosen)
    textStyles: () => null,
    groupBox_editTextStyle: (widget) => {
      use('tupletUseSymbols');
      const names = {
        font: 'label_208', size: 'label_207', lines: 'label_14711', follow: 'textStyleSpatiumDependent', tuplet: 'tupletUseSymbols', scale: 'label_14712', symbolSize: 'label_14713',
        style: 'label_209', align: 'label_210', color: 'textStyleColorLabel', offset: 'label_186', frame: 'label_202', border: 'label_203', fill: 'label_204', width: 'label_205',
        padding: 'label_206', round: 'label_212', name: 'labelStyleName',
      };
      return [['x', 'textStyles', {
        ...Object.fromEntries(Object.entries(names).map(([key, name]) => [key, t(widget, name)])), symbols: words(child(widget, 'groupBox_musicalSymbols'), 'title'),
        none: text(N, 'None', 'no frame for text'), rectangle: text(N, 'Rectangle'), circle: text(N, 'Circle'),
      }]];
    },
    tieParen: (widget, take, out, nodes) => [['g', words(widget, 'title'), nodes(widget), 'tieParen']],
  };
  // (its grid has texts after its fields: "from top of staff"; its list of fonts has only one, so there is nothing to choose)
  special.groupBox_figuredBass = (widget) => {
    use('doubleSpinFBSize', 'doubleSpinFBVertPos', 'spinFBLineHeight', 'fbAlign', 'fbStyle');
    const radios = (box, sid, names) => ['g', words(child(widget, box), 'title'), [['r', sid, '', names.map((name) => [inGroup.get(name).value, t(widget, name)]), {}]]];
    return [['g', words(widget, 'title'), [
      ['n', 'figuredBassFontSize', t(widget, 'labelFBSize'), { m: 5, M: 99.99, s: 1, d: 1, u: 'pt' }],
      ['n', 'figuredBassYOffset', t(widget, 'labelFBVertPos'), { m: -25, M: 25, s: 0.5, d: 2, u: 'sp', a: t(widget, 'label_98') }],
      ['n', 'figuredBassLineHeight', t(widget, 'labelFBLineHeight'), { m: 1, M: 500, s: 10, d: 0, u: '%', p: 1, a: t(widget, 'label_99') }],
      radios('groupFBAlign', 'figuredBassAlignment', ['radioFBTop', 'radioFBBottom']),
      radios('groupFBStyle', 'figuredBassStyle', ['radioFBModern', 'radioFBHistoric']),
    ]]];
  };

  const list = child(ui, 'pageList');
  const titles = list.k.filter((c) => c.tag === 'item').map((item) => words(item, 'text'));
  const codes = [...cppText.match(/ALL_PAGE_CODES \{([\s\S]*?)\};/)[1].matchAll(/"([^"]+)"/g)].map(([, code]) => code);
  const pages = child(ui, 'pageStack').k.filter((c) => c.tag === 'widget');
  if (titles.length !== codes.length || pages.length !== codes.length) throw new Error(`${titles.length} titles, ${codes.length} codes and ${pages.length} pages of the Style dialog`);
  const pageNodes = qmlPages(qmlDir, text, textStyles);
  const qmlNodes = (code, page) => {
    const parts = pageNodes(...QML[code]);
    const boxes = widgetsOf(page).filter((widget) => widget.a.class === 'QGroupBox');
    if (boxes.length && boxes.length !== parts.length) throw new Error(`${boxes.length} groups in ${code}`);
    return parts.flatMap((nodes, at) => (boxes.length ? [['g', words(boxes[at], 'title'), nodes]] : nodes));
  };
  const done = codes.map((code, at) => ({ code, title: titles[at], nodes: QML[code] ? qmlNodes(code, pages[at]) : nodesOf(pages[at]) }));
  const left = [...controls.keys()].filter((name) => !seen.has(name));
  return { pages: done, left };
}
