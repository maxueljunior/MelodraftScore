// Item L10j2: the Style dialog's pages that the original makes in QML (src/notationscene/qml/.../styledialog), as the nodes
// of style-pages.mjs, for which it is called. The pages' trees are read as they are written; the styles behind their
// properties come from the pages' models (*model.cpp), and a style's value is how a .mss file writes it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAIRS = { '{': '}', '(': ')', '[': ']' };
/** Where the bracket or the quote at `at` ends (the place after it) */
function closeOf(text, at) {
  if (text[at] === '"' || text[at] === "'") {
    let end = at + 1;
    while (text[end] !== text[at]) end += text[end] === '\\' ? 2 : 1;
    return end + 1;
  }
  const close = PAIRS[text[at]];
  for (let i = at + 1; i < text.length; ) {
    if (text[i] === close) return i + 1;
    i = /["'{([]/.test(text[i]) ? closeOf(text, i) : i + 1;
  }
  throw new Error(`no end of ${text.slice(at, at + 60)}`);
}

/** A QML object: {type, props, kids}; a property's value is its text, or an object */
function parseQml(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*/g, '$1');
  let at = 0;
  const skip = () => {
    while (/[\s;,]/.test(text[at] ?? '')) at += 1;
  };
  const match = (regexp) => {
    const sticky = new RegExp(regexp.source, 'y');
    sticky.lastIndex = at;
    const found = sticky.exec(text);
    if (found) at = sticky.lastIndex;
    return found;
  };
  const expression = () => {
    const from = at;
    while (at < text.length) {
      const c = text[at];
      if (c === '}' || c === ';') break;
      if (c === '\n' && !/^\s*(\?|:|&&|\|\|)/.test(text.slice(at)) && !/(&&|\|\|)\s*$/.test(text.slice(from, at))) break;
      at = /["'{([]/.test(c) ? closeOf(text, at) : at + 1;
    }
    return text.slice(from, at).trim();
  };
  const value = () => {
    match(/\s*/);
    const type = match(/([A-Z]\w*)\s*\{/);
    return type ? object(type[1]) : expression();
  };
  const object = (type) => {
    const made = { type, props: {}, kids: [] };
    for (skip(); at < text.length && text[at] !== '}'; skip()) {
      let found;
      if ((found = match(/component\s+(\w+)\s*:\s*(\w+)\s*\{/))) object(found[2]);
      else if ((found = match(/([A-Z]\w*)\s*\{/))) made.kids.push(object(found[1]));
      else if ((found = match(/signal\s+[^\n]*/)) || (found = match(/required\s+\w+\s*(?=\n)/))) continue;
      else if ((found = match(/function\s+\w+\([^)]*\)\s*(?::\s*\w+\s*)?/))) at = closeOf(text, at);
      else if ((found = match(/(?:(?:required|readonly|default)\s+)*property\s+\S+\s+(\w+)[^\S\n]*(:?)/))) {
        if (found[2]) made.props[found[1]] = value();
      } else if ((found = match(/([\w.]+)\s*:/))) made.props[found[1]] = value();
      else throw new Error(`QML: ${text.slice(at, at + 80)}`);
    }
    at += 1;
    return made;
  };
  const start = text.search(/^[A-Z]\w*\s*\{/m);
  at = text.indexOf('{', start) + 1;
  return object(text.slice(start, at - 1).trim());
}

const strip = (expr) => {
  let out = expr.trim();
  while (out[0] === '(' && closeOf(out, 0) === out.length) out = out.slice(1, -1).trim();
  return out;
};
/** The places of `what` in an expression, outside its brackets and quotes */
function outside(expr, what) {
  const places = [];
  for (let i = 0; i < expr.length; ) {
    if (expr.startsWith(what, i)) places.push(i);
    i = /["'{([]/.test(expr[i]) ? closeOf(expr, i) : i + 1;
  }
  return places;
}

const H_PLACES = ['left', 'right', 'center'];
/** The values of the models' lists (chordsymbolspagemodel.cpp), as a .mss file writes them */
const VALUES = {
  'ChordStylePreset::STANDARD': 'std', 'ChordStylePreset::JAZZ': 'jazz', 'ChordStylePreset::LEGACY': 'legacy', 'ChordStylePreset::CUSTOM': 'custom',
  'NoteSpellingType::STANDARD': 'standard', 'NoteSpellingType::GERMAN': 'german', 'NoteSpellingType::GERMAN_PURE': 'germanPure', 'NoteSpellingType::SOLFEGGIO': 'solfeggio', 'NoteSpellingType::FRENCH': 'french',
  false: '0', true: '1',
  'Voicing::AUTO': '0', 'Voicing::ROOT_ONLY': '1', 'Voicing::CLOSE': '2', 'Voicing::DROP_2': '3', 'Voicing::SIX_NOTE': '4', 'Voicing::FOUR_NOTE': '5', 'Voicing::THREE_NOTE': '6',
  'HDuration::UNTIL_NEXT_CHORD_SYMBOL': '0', 'HDuration::STOP_AT_MEASURE_END': '1', 'HDuration::SEGMENT_DURATION': '2',
  'DisplayCapoChordType::CONCERT': '0', 'DisplayCapoChordType::BOTH': '1', 'DisplayCapoChordType::TRANSPOSED': '2',
};
/** A list's title with the original's name, which the app does not show */
const OWN_TITLES = { 'Legacy MuseScore': { en: 'Legacy', pt: 'Antigo', es: 'Antiguo', fr: 'Ancien', de: 'Früher', ja: '旧形式', zh: '旧版' } };
const TAPPED_LEFT = ['dot', 'circledT'];
const TAPPED_RIGHT = ['T', 'plus'];
const TIES = ['auto', 'inside', 'outside'];
const DIGITS = ['normal', 'narrow', 'large'];
const MARGINS = ['hangIntoMargin', 'rightAlignToBarline', 'createSpace'];
/** How a .mss file writes the styles that are not numbers there (typesconv.cpp) */
const WRITTEN = {
  timeSigPlacement: ['normal', 'aboveStaves', 'acrossStaves'], timeSigNormalStyle: DIGITS, timeSigAboveStyle: DIGITS, timeSigAcrossStyle: DIGITS,
  timeSigVSMarginCentered: MARGINS, timeSigVSMarginNonCentered: MARGINS, tiePlacementSingleNote: TIES, tiePlacementChord: TIES,
  tieDotsPlacement: ['auto', 'before', 'after'], measureNumberPlacementMode: ['above-system', 'below-system', 'on-so-staves', 'on-all-staves'],
  measureNumberHPlacement: H_PLACES, mmRestRangeHPlacement: H_PLACES, lhTappingSymbolNormalStave: TAPPED_LEFT, lhTappingSymbolTab: TAPPED_LEFT,
  rhTappingSymbolNormalStave: TAPPED_RIGHT, rhTappingSymbolTab: TAPPED_RIGHT,
  chordSymPosition: H_PLACES, chordAlignmentToFretboard: H_PLACES,
  chordSymbolSpelling: ['standard', 'german', 'germanPure', 'solfeggio', 'french'],
};
const PRESETS = { X_N: 'xn', N_X: 'nx', PLAY_N_TIMES: 'playntimes', N_REPEATS: 'nrepeats' };
/** What the buttons with only a drawing are called */
const same = (en) => ({ en, pt: en, es: en, fr: en, de: en, ja: en, zh: en });
const ICONS = {
  ALIGN_LEFT: { en: 'Left', pt: 'À esquerda', es: 'A la izquierda', fr: 'À gauche', de: 'Links', ja: '左', zh: '左' },
  ALIGN_HORIZONTAL_CENTER: { en: 'Center', pt: 'No centro', es: 'En el centro', fr: 'Au centre', de: 'Mitte', ja: '中央', zh: '居中' },
  ALIGN_RIGHT: { en: 'Right', pt: 'À direita', es: 'A la derecha', fr: 'À droite', de: 'Rechts', ja: '右', zh: '右' },
  ALIGN_TOP: { en: 'Top', pt: 'No alto', es: 'Arriba', fr: 'En haut', de: 'Oben', ja: '上', zh: '顶部' },
  ALIGN_VERTICAL_CENTER: { en: 'Center', pt: 'No centro', es: 'En el centro', fr: 'Au centre', de: 'Mitte', ja: '中央', zh: '居中' },
  CHORD_BASS_ALIGN: { en: 'Aligned', pt: 'Alinhada', es: 'Alineada', fr: 'Alignée', de: 'Ausgerichtet', ja: '揃える', zh: '对齐' },
  CHORD_BASS_OFFSET: { en: 'Staggered', pt: 'Deslocada', es: 'Escalonada', fr: 'Décalée', de: 'Versetzt', ja: 'ずらす', zh: '错开' },
  TIMESIG_STANDARD: { en: 'Standard', pt: 'Padrão', es: 'Estándar', fr: 'Standard', de: 'Standard', ja: '標準', zh: '标准' },
  TIMESIG_NARROW: { en: 'Narrow', pt: 'Estreito', es: 'Estrecho', fr: 'Étroit', de: 'Schmal', ja: '幅狭', zh: '窄' },
  TIMESIG_SANSSERIF: { en: 'Sans serif', pt: 'Sem serifa', es: 'Sin serifa', fr: 'Sans empattement', de: 'Serifenlos', ja: 'サンセリフ', zh: '无衬线' },
  GUITAR_BEND_STYLE_1: same('1'),
  GUITAR_BEND_STYLE_FULL: same('full'),
  TAPPING_ENCIRCLED_T: { en: 'T in a circle', pt: 'T em um círculo', es: 'T en un círculo', fr: 'T encerclé', de: 'T im Kreis', ja: '丸囲みのT', zh: '带圈的 T' },
  TAPPING_DOT: { en: 'Dot', pt: 'Ponto', es: 'Punto', fr: 'Point', de: 'Punkt', ja: '点', zh: '点' },
  TAPPING_PLUS: same('+'),
  TAPPING_T: same('T'),
};
for (const way of ['LEFT', 'CENTER', 'RIGHT']) ICONS[`NOTE_ALIGN_${way}`] = ICONS[way === 'CENTER' ? 'ALIGN_HORIZONTAL_CENTER' : `ALIGN_${way}`];
const LAYOUTS = new Set(['StyledFlickable', 'StyleDialogPage', 'Rectangle', 'ColumnLayout', 'RowLayout', 'GridLayout', 'Row', 'Column', 'Item', 'ItemWithTitle']);
const NOT_SEEN = new Set(['ButtonGroup', 'SeparatorLine', 'StyledIconLabel']);

/**
 * The QML pages' reader. `dir`: the styledialog folder; `text`: style-pages.mjs's; `textStyles`: [the .mss value, title]
 * of each text style. It gives pageNodes(files, models): the nodes of the files' pages, whose styles are all the models'.
 */
export function qmlPages(dir, text, textStyles) {
  // (the models' questions about the chord symbols' preset, as the style they ask)
  const read = (file) =>
    readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n')
      .replace(/!chordSymbolsModel\.isLegacyXml/g, 'chordSymbolsModel.chordStylePreset.value !== legacy')
      .replace(/chordSymbolsModel\.isCustomXml/g, 'chordSymbolsModel.chordStylePreset.value === custom');
  const modelText = (name) => read(`${name}model.cpp`);

  return function pageNodes(files, models) {
    const sids = new Map();
    const wanted = new Set();
    for (const name of models) {
      const cpp = modelText(name);
      for (const [, prop, sid] of cpp.matchAll(/::(\w+)\(\)\s*const\s*\{\s*return styleItem\(StyleId::(\w+)\);/g)) sids.set(prop, sid);
      for (const [, sid] of cpp.match(/AbstractStyleDialogModel\(parent, \{([\s\S]*?)\}\)/)[1].matchAll(/StyleId::(\w+)/g)) wanted.add(sid);
    }
    // (these two are of the text style chosen: 'x', 'place')
    for (const prop of ['measureNumberPosAbove', 'measureNumberPosBelow']) if (models.includes('measurenumberspage')) sids.set(prop, prop);
    // (and these are the chord symbols' that their page does not show)
    const seen = new Set(['measureNumberAlternatePosBelow', 'chordsXmlFile']);
    const written = (sid, literal) =>
      literal === 'true' ? '1' : literal === 'false' ? '0' : /LineStyle$|^noteLineStyle$/.test(sid) ? ['solid', 'dashed', 'dotted'][literal] : (WRITTEN[sid]?.[literal] ?? literal);

    function fileNodes(file, defs) {
      const ids = new Map();
      const tree = parseQml(read(file));
      const note = (object) => {
        if (object.props.id) ids.set(object.props.id, object);
        object.kids.forEach(note);
      };
      note(tree);
      const own = { ...Object.fromEntries(Object.entries(tree.props).filter(([, value]) => typeof value === 'string' && /\?/.test(value))), ...defs };

      /** An expression with what `env` (the styles' values) and the root's properties say of it */
      const known = (expr, env) =>
        expr.replace(/\broot\.(\w+)/g, (all, name) => (name in own ? pick(own[name], env).expr ?? all : all));
      /** Whether it holds: true, false, or the styles it needs, "style=value" or "style!value" */
      function when(source, env) {
        const expr = strip(known(source, env));
        const both = outside(expr, '&&');
        if (both.length) {
          const left = when(expr.slice(0, both[0]), env);
          const right = when(expr.slice(both[0] + 2), env);
          return left === false || right === false ? false : left === true ? right : right === true ? left : [...left, ...right];
        }
        // (one of two values of a style: "style=a|b")
        const [either] = outside(expr, '||');
        if (either !== undefined) {
          const [[left], [right]] = [when(expr.slice(0, either), env), when(expr.slice(either + 2), env)];
          const [sid, value] = right.split('=');
          if (!value || left.split('=')[0] !== sid) throw new Error(`${file}: either ${source}`);
          return [`${left}|${value}`];
        }
        if (expr === 'true' || expr === 'false') return expr === 'true';
        if (/^!\s*\(/.test(expr)) return not(when(expr.slice(1), env));
        const checked = expr.match(/^(\w+)\.checked$/);
        if (checked) return when(ids.get(checked[1]).props.checked, env);
        const [, left, op, right] = expr.match(/^([\w.]+?)(?:\s*([!=]==)\s*(\w+))?$/) ?? [];
        const sid = left && sidOf(left);
        if (!sid) throw new Error(`${file}: whether ${source}`);
        const value = written(sid, right ?? 'true');
        const is = op !== '!==';
        return sid in env ? (env[sid] === value) === is : [`${sid}${is ? '=' : '!'}${value}`];
      }
      const not = (cond) => {
        if (typeof cond === 'boolean') return !cond;
        if (cond.length !== 1) throw new Error(`${file}: not ${cond}`);
        return [cond[0].replace(/[=!]/, (op) => (op === '=' ? '!' : '='))];
      };
      /** "a ? b : c": what it is, {expr}, or {cond, yes, no} */
      function pick(source, env) {
        const expr = strip(known(source, env));
        const [question] = outside(expr, '?');
        if (question === undefined) return { expr };
        const rest = expr.slice(question + 1);
        const [colon] = outside(rest, ':');
        const cond = when(expr.slice(0, question), env);
        const [yes, no] = [rest.slice(0, colon), rest.slice(colon + 1)];
        return cond === true ? pick(yes, env) : cond === false ? pick(no, env) : { cond, yes: pick(yes, env), no: pick(no, env) };
      }
      const sidOf = (expr) => sids.get(expr.replace(/\.value\b.*/, '').split('.').at(-1));
      const theSid = (source, env) => {
        const expr = known(String(source), env);
        for (const [, prop] of expr.matchAll(/\.(\w+)/g)) {
          const sid = sids.get(prop);
          if (!sid) continue;
          seen.add(sid);
          return sid;
        }
        throw new Error(`${file}: the style of ${source}`);
      };
      const words = (source, env = {}) => {
        if (source === undefined) return null;
        const { expr } = pick(source, env);
        const found = expr.match(/^qsTrc\("([^"]+)",\s*"((?:[^"\\]|\\.)*)"\)/);
        if (found) return text(found[1], found[2]);
        if (/^["']{2}$/.test(expr)) return null;
        throw new Error(`${file}: the text ${source}`);
      };
      const unit = (source) => (source === undefined ? '' : source.startsWith('qsTrc') ? words(source) : source.slice(1, -1));
      const numberOf = (source, otherwise) => (source === undefined ? otherwise : Number(source));
      /** A model's list: its function's, in C++ */
      const listOf = (name) => {
        const body = modelText(models.at(-1)).match(new RegExp(`::${name}\\(\\) const\\s*\\{([\\s\\S]*?)\\n\\}`))[1];
        return [...body.matchAll(/"text", muse::qtrc\("([^"]+)", "([^"]+)"\) \},\s*\{ "value", (?:static_cast<int>\()?([\w:]+)/g)].map(([, context, en, value]) => {
          const kept = VALUES[value.split('::').slice(-2).join('::')];
          if (kept === undefined) throw new Error(`${file}: the value ${value}`);
          return [kept, OWN_TITLES[en] ? text(null, OWN_TITLES[en]) : text(context, en)];
        });
      };
      const listName = (source) => source.match(/\.(possible\w+)\(\)$/)?.[1];
      const choicesOf = (sid, source, env) =>
        listName(source) ? listOf(listName(source)) : [...pick(source, env).expr.matchAll(/\{([^{}]*)\}/g)].map(([, item]) => {
          const value = written(sid, item.match(/\bvalue:\s*(\w+)/)[1]);
          const icon = item.match(/IconCode\.(\w+)/)?.[1];
          for (const name of ['text', 'title', 'toolTipTitle']) {
            const title = item.match(new RegExp(`\\b${name}:\\s*(qsTrc\\("[^"]+",\\s*"[^"]*"\\))`));
            if (title) return [value, words(title[1])];
          }
          if (!ICONS[icon]) throw new Error(`${file}: no name for ${icon}`);
          return [value, text(null, ICONS[icon])];
        });
      const imageOf = (source, env) => {
        const named = (one) => (one.cond ? [one.cond, named(one.yes), named(one.no)] : one.expr.match(/([\w-]+)(\.\w+)?"$/)[1] + (one.expr.match(/\.svg"$/) ? '.svg' : '.png'));
        return ['i', named(pick(source, env))];
      };

      function nodesOf(objects, env, parent = '', label = null) {
        const out = [];
        const groups = new Map();
        let before = '';
        const take = () => {
          const was = label;
          label = null;
          return was ?? '';
        };
        const leave = () => {
          if (label !== null && label !== '') out.push(['t', label]);
          label = null;
        };
        const radio = (sid, name) => {
          if (!groups.has(sid)) {
            const node = ['r', sid, name, [], {}];
            groups.set(sid, node);
            out.push(node);
          }
          return groups.get(sid);
        };
        // (what the last field kept: its options)
        const lastOpts = () => out.at(-1).at(-1);
        const numeric = (props, others = {}) => ['n', theSid(props.currentValue, env), take(), {
          m: numberOf(props.minValue, -999), M: numberOf(props.maxValue, 999), s: numberOf(props.step, 0.5), d: numberOf(props.decimals, 2), u: unit(props.measureUnitsSymbol), ...(/\* 100\)$/.test(props.currentValue) ? { p: 1 } : {}), ...others,
        }];
        const one = (object, parent) => {
          const { type, props, kids } = object;
          switch (type) {
            case 'StyledGroupBox': {
              leave();
              // (the two ends of a staff, and the three places of the time signatures, have styles of their own)
              const parted = props.label === 'null' ? ['timeSigCenterOnBarline', ['1', '0']] : props.id === 'styleGroupBox' ? ['timeSigPlacement', WRITTEN.timeSigPlacement] : null;
              const inside = parted
                ? parted[1].map((value) => ['w', 'v', [`${parted[0]}=${value}`], nodesOf(kids, { ...env, [parted[0]]: value })])
                : nodesOf(kids, env);
              if (props.title) out.push(['g', words(props.title), inside]);
              else out.push(...inside);
              break;
            }
            case 'StyledTextLabel':
              // (what the suffix of a fret number looks like)
              if (/Preview:/.test(props.text)) {
                leave();
                out.push(['x', 'preview', words(props.text), theSid(props.text, env)]);
                break;
              }
              // ("every [3] measures")
              if (parent === 'RowLayout' && before === 'IncrementalPropertyControl') out.at(-1)[3].a = words(props.text, env);
              else {
                leave();
                label = words(props.text, env);
              }
              break;
            case 'CheckBox': case 'ToggleButton': case 'StyleToggle': case 'StyleToggleWithImage':
              leave();
              out.push(['c', theSid(props.styleItem ?? props.checked, env), words(props.text), {}]);
              if (props.imageON) out.push(['i', [[`${out.at(-1)[1]}=1`], imageOf(props.imageON, env)[1], imageOf(props.imageOFF, env)[1]]]);
              break;
            case 'CourtesyShowAndParenToggle': {
              leave();
              const [show, parens] = [theSid(props.showStyleItem, env), theSid(props.parensStyleItem, env)];
              const image = (source) => imageOf(source, env)[1];
              out.push(['c', show, words(props.text), {}], ['w', 'e', [`${show}=1`], [['c', parens, text('notation/editstyle/timesignatures', 'Use parentheses'), {}]]],
                ['i', [[`${show}=1`], [[`${parens}=1`], image(props.imageParens), image(props.imageON)], image(props.imageOFF)]]);
              break;
            }
            case 'RoundedRadioButton': {
              const sid = theSid(props.checked, env);
              const value = written(sid, known(props.checked, env).match(/=== (\w+)/)[1]);
              const off = props.enabled !== undefined && when(props.enabled, env) === false;
              radio(sid, groups.has(sid) ? '' : take())[3].push([value, words(props.text, env), ...(off ? [1] : [])]);
              break;
            }
            case 'RadioButtonGroup': case 'Repeater': {
              const sid = theSid((props.delegate ?? kids[0]).props.checked, env);
              radio(sid, take())[3].push(...choicesOf(sid, props.model, env));
              break;
            }
            case 'IconAndTextButtonSelector': case 'RadioButtonSelectorWithReset': {
              leave();
              const sid = theSid(props.styleItem, env);
              out.push(['r', sid, words(props.label), choicesOf(sid, props.model, env), props.hasReset === 'false' ? {} : { r: 1 }]);
              break;
            }
            case 'StyleSpinboxWithReset':
              leave();
              out.push(['n', theSid(props.styleItem, env), words(props.label), props.inPercentage ? { m: 0, M: 999, s: 1, d: 0, u: '%', p: 1, r: 1 } : {
                m: numberOf(props.min, 0), M: numberOf(props.max, 99), s: numberOf(props.step, 0.01), d: numberOf(props.decimals, 2), u: unit(props.suffix), r: 1,
              }]);
              break;
            case 'StyleControlRowWithReset':
              leave();
              label = words(props.label);
              kids.forEach((kid) => one(kid, type));
              if (props.hasReset !== 'false') Object.assign(out.at(-1).at(-1), { r: 1 });
              break;
            case 'TextInputField':
              // (the chord symbols' own file)
              if (props.readOnly) {
                out.push(['x', 'chords', theSid(props.currentText, env)]);
                break;
              }
              out.push(['f', theSid(props.currentText, env), take(), {}]);
              break;
            case 'TextFieldWithReset':
              leave();
              one(props.labelComponent, type);
              out.push(['f', theSid(props.styleItem, env), '', { r: 1 }]);
              break;
            case 'IncrementalPropertyControl': {
              const now = known(props.currentValue, env);
              if (/\.height$/.test(now)) break;
              if (/\.width$/.test(now)) out.push(['x', 'scale', theSid(now, env), theSid('root.scaleLock', env), take()]);
              else if (/\.y$/.test(now)) out.push(['y', ...numeric(props, { k: 1 }).slice(1)]);
              else out.push(numeric(props));
              break;
            }
            case 'StyledXYControllerWithReset': {
              const name = take();
              const field = (source) => {
                const sid = theSid(source, env);
                return /^measureNumberPos/.test(sid) ? ['x', 'place', sid, name] : ['o', sid, name, { r: 1, m: -100, M: 100, s: 0.1 }];
              };
              const styles = pick(props.styleItem, env);
              if (styles.cond) out.push(['w', 'v', styles.cond, [field(styles.yes.expr)]], ['w', 'v', not(styles.cond), [field(styles.no.expr)]]);
              else out.push(field(styles.expr));
              break;
            }
            case 'ComboBoxDropdown': {
              const choices = /\.textStyles$/.test(props.model)
                ? textStyles
                : listName(props.model)
                ? listOf(listName(props.model))
                : [...modelText(models.at(-1)).matchAll(/"text", muse::qtrc\("([^"]+)", "([^"]+)"\) \},\s*\{ "value", mu::engraving::RepeatPlayCountPreset::(\w+)/g)].map(([, context, en, value]) => [PRESETS[value], text(context, en)]);
              if (!choices.length) throw new Error(`${file}: no choices of ${props.model}`);
              out.push(['s', theSid(props.styleItem, env), take(), choices, {}]);
              break;
            }
            case 'StyleResetButton':
              Object.assign(out.at(-1).at(-1), { r: 1 });
              break;
            case 'FlatButton': {
              const to = props.onClicked.match(/goToTextStylePage\((?:"([^"]+)"|\w+\.currentIndex)\)/);
              if (to) {
                leave();
                out.push(['b', words(props.text), to[1] ?? `@${out.findLast((node) => node[0] === 's')[1]}`]);
              }
              else if (/resetStyles\(root/.test(props.onClicked)) {
                // (the styles of one of the page's lists)
                const list = tree.props[props.onClicked.match(/resetStyles\(root\.(\w+)\)/)[1]];
                lastOpts().r = [...list.matchAll(/\.(\w+)/g)].map(([, name]) => sids.get(name));
              } else if (/resetStyleAndSize/.test(props.onClicked)) {
                const which = { normal: 'NORMAL', aboveStaves: 'ABOVE', acrossStaves: 'ACROSS' }[env.timeSigPlacement];
                out.at(-1).at(-1).r = [...modelText('clefkeytimesigpage').match(new RegExp(`${which}_IDS = \\{([\\s\\S]*?)\\}`))[1].matchAll(/StyleId::(\w+)/g)].map(([, sid]) => sid);
              } else if (/UNDO/.test(props.icon)) Object.assign(out.at(-1).at(-1), { r: 1 });
              else if (!/LOCK|OPEN_FILE/.test(props.icon)) throw new Error(`${file}: a button, ${props.onClicked}`);
              break;
            }
            case 'StyledImage':
              leave();
              out.push(imageOf(props.source, env));
              break;
            case 'SlursSection': case 'TiesSection': case 'LaissezVibrSection': case 'LineStyleSection':
              leave();
              out.push(...fileNodes(`${type}.qml`, props));
              break;
            default:
              if (NOT_SEEN.has(type) || /Model$/.test(type)) break;
              if (!LAYOUTS.has(type)) throw new Error(`${file}: a ${type}`);
              // (the fret number's side, called by the diagram's way)
              const [, asked] = kids.find((kid) => kid.type === 'RoundedRadioButton' && /\?/.test(kid.props.text))?.props.text.match(/^([\w.]+) === 0 \?/) ?? [];
              if (asked && !(theSid(asked, env) in env)) {
                const sid = theSid(asked, env);
                leave();
                for (const value of ['0', '1']) out.push(['w', 'v', [`${sid}=${value}`], nodesOf(kids, { ...env, [sid]: value }, type)]);
                break;
              }
              if (props.title) {
                leave();
                label = words(props.title);
              }
              // (a picture comes after what it shows)
              for (const kid of kids[0]?.type === 'StyledImage' ? [...kids.slice(1), kids[0]] : kids) {
                put(kid, type);
                before = kid.type;
              }
          }
        };
        // What is off, or not there, when a style says so
        const put = (object, parent) => {
          const { props, type } = object;
          const cond = { v: props.visible && when(props.visible, env), // (a radio button group that is off in the dialog itself, styleDialog.ts's off, so that its reset button is not)
            e: props.enabled && !/legacy/.test(props.enabled) && !/Label|RoundedRadioButton|FlatButton/.test(type) && when(props.enabled, env) };
          if (cond.v === false) return;
          const kind = Array.isArray(cond.v) ? 'v' : Array.isArray(cond.e) ? 'e' : '';
          if (!kind) return one(object, parent);
          const inside = nodesOf([{ ...object, props: { ...props, visible: undefined, enabled: kind === 'v' ? props.enabled : undefined } }], env, parent, take() || null);
          out.push(['w', kind, cond[kind], inside]);
        };
        for (const object of objects) put(object, parent);
        leave();
        return out;
      }
      return nodesOf([tree], {});
    }

    const nodes = files.map((file) => fileNodes(`${file}.qml`, {}));
    const left = [...wanted].filter((sid) => !seen.has(sid));
    if (left.length) throw new Error(`not in ${files}: ${left}`);
    return nodes;
  };
}
