// The Properties panel (F8; MuseScore's Inspector, src/inspector), downloaded when it first opens (item L10h). What it
// shows of the selection is the engine's (leve_action_inspector: the Inspector's models read the properties of the
// elements selected), and each change is one action with its undo ("inspector-set", leveinspector.cpp). It has so far the
// General section with its Appearance (GeneralInspectorView.qml, AppearanceSettings.qml) and the Notation section of the
// notes (NoteSettings.qml: Head, Stem and Beam), of the rests (RestSettings.qml) and, item L10h2, of the other signs
// (accidentals, articulations, clefs, barlines, frames...: the desktop's notation/*). Where the desktop opens a popup
// (Appearance) or "Show more", here the part opens in place. The controls are made once and take their values at each
// refresh, so that a change does not take the focus, nor a click halfway, from the one in use.
import './properties.css';
import { lang, t } from './i18n';
import { BARLINE_TYPES, HEAD_GROUPS, HEAD_SCHEMES, KEY_MODES, MARKER_TYPES, PROPERTIES, type InLanguages } from './propertiesData';
import type { InspectorProperty, InspectorState } from './protocol';

export interface PropertiesHost {
  /** "inspector-set": a property's name and its value ("head/small", "1"). */
  set(key: string, value: string): void;
  /** "inspector-arrange": the stacking order's buttons. */
  arrange(direction: 'forwards' | 'backwards' | 'front' | 'back'): void;
  /** "Snap to grid" (NotationConfiguration::isSnappedToGrid). */
  snapped(): boolean;
  setSnapped(snapped: boolean): void;
  configureGrid(): void;
}

type Word = keyof typeof PROPERTIES;
type Test = (state: InspectorState) => boolean;
const inLang = (text: InLanguages): string => text[lang];
const word = (key: Word): string => inLang(PROPERTIES[key]);

const ABSENT: InspectorProperty = { value: null, enabled: false, modified: false, styled: false };
const TABS = ['head', 'stem', 'beam'] as const;
type Tab = (typeof TABS)[number];

let counter = 0;
const newId = (): string => `prop-${++counter}`;

/** A number as the desktop's fields show it: two decimals at most (IncrementalPropertyControl's decimals). */
const shown = (value: number, decimals: number): string => String(Number(value.toFixed(decimals)));

/** The barlines' repeat style (BarlineSettings.qml has only the two drawings: without the wings and with them). */
const WINGS: Record<'without' | 'with', InLanguages> = {
  without: { en: 'Without wings', pt: 'Sem asas', es: 'Sin alas', fr: 'Sans ailes', de: 'Ohne Flügel', ja: 'ウィングなし', zh: '无翼' },
  with: { en: 'With wings', pt: 'Com asas', es: 'Con alas', fr: 'Avec ailes', de: 'Mit Flügeln', ja: 'ウィングあり', zh: '有翼' },
};

/** The barlines with a repeat's dots, by BarLineType: left, right, and right and left. */
const REPEATS = [4, 8, 0x40];
const RIGHT_REPEATS = [8, 0x40];

interface NumberSpec {
  min?: number;
  /** (a function: what the selection allows) */
  max?: number | (() => number);
  step?: number;
  decimals?: number;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
}

export class Properties {
  readonly el = make('div', 'prop');
  private state: InspectorState | null = null;
  private readonly updates: ((state: InspectorState) => void)[] = [];
  private readonly empty = make('p', 'empty', t('propsEmpty'));
  private readonly sections = make('div', 'prop-secs');
  private tab: Tab = 'head';
  /** Another selection, in the refresh being done. */
  private fresh = false;
  /** "Lock" of the beams' heights (BeamSettingsModel::isBeamHeightLocked). */
  private locked = false;
  private readonly host: PropertiesHost;

  constructor(host: PropertiesHost) {
    this.host = host;
    this.sections.append(this.general(), this.note(), this.rest(), ...this.signs());
    this.el.append(this.empty, this.sections);
    this.show(null, false);
  }

  /** What the panel shows: the selection's properties (null with nothing selected). With `fresh`, another selection:
   *  the notes' tab is its own (NoteSettingsProxyModel::setDefaultSubModelType). */
  show(state: InspectorState | null, fresh: boolean): void {
    this.state = state;
    this.empty.hidden = !!state;
    this.sections.hidden = !state;
    if (!state) return;
    if (fresh && state.note?.tab) this.tab = state.note.tab;
    this.fresh = fresh;
    for (const update of this.updates) update(state);
  }

  private property(key: string): InspectorProperty {
    return this.state?.properties[key] ?? ABSENT;
  }

  // --- The sections

  private when<E extends HTMLElement>(el: E, visible: Test): E {
    this.updates.push((state) => (el.hidden = !visible(state)));
    return el;
  }

  private section(title: Word, visible: Test, ...content: HTMLElement[]): HTMLElement {
    const el = make('section', 'prop-sec');
    const heading = make('h3', '', word(title));
    heading.id = newId();
    el.setAttribute('aria-labelledby', heading.id);
    el.append(heading, ...content);
    return this.when(el, visible);
  }

  /** A part that opens in place: the desktop's popup (Appearance) or "Show more". */
  private more(title: Word, ...content: HTMLElement[]): HTMLDetailsElement {
    return this.folded(word(title), 'prop-more', 'prop-more-body', content);
  }

  private folded(title: string | HTMLElement, className: string, bodyClass: string, content: HTMLElement[]): HTMLDetailsElement {
    const el = make('details', className);
    const summary = make('summary', '');
    summary.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-chev" /></svg>';
    summary.append(title);
    const body = make('div', bodyClass);
    body.append(...content);
    el.append(summary, body);
    return el;
  }

  /** Another sign's Notation section (item L10h2), by its name in the state's "signs": open when it is the only
   *  notation section of the selection, folded among others (a measure's). */
  private sign(name: string, title: Word, ...content: HTMLElement[]): HTMLElement {
    const el = this.folded(make('h3', '', word(title)), 'prop-sec prop-sign', 'prop-body', content);
    el.dataset.sign = name;
    this.updates.push((state) => {
      const was = !el.hidden;
      el.hidden = !state.signs[name];
      if (el.hidden || (was && !this.fresh)) return;
      el.open = Object.keys(state.signs).length + Number(!!state.note) + Number(state.rest) === 1;
    });
    return el;
  }

  private flag(sign: string, name: string): boolean {
    return this.state?.signs[sign]?.[name] === true;
  }

  private row(...content: HTMLElement[]): HTMLElement {
    const el = make('div', 'prop-pair');
    el.append(...content);
    return el;
  }

  private general(): HTMLElement {
    const checks = make('div', 'prop-checks');
    checks.append(
      this.check('visible', 'visible'),
      this.check('small', 'cueSize'),
      this.check('autoplace', 'autoPlace'),
      // (GeneralSettingsModel: "Play" only in the main score)
      this.when(this.check('play', 'play'), (state) => state.master),
    );
    const snap = this.box(word('snapToGrid'));
    const grid = this.button(word('configureGrid'), () => this.host.configureGrid());
    const showSnap = (): void => {
      snap.input.checked = this.host.snapped();
      grid.hidden = !snap.input.checked;
    };
    snap.input.addEventListener('change', () => {
      this.host.setSnapped(snap.input.checked);
      showSnap();
    });
    this.updates.push(showSnap);
    const arrange = make('div', 'prop-grid');
    for (const [title, direction] of [
      ['forwards', 'forwards'],
      ['toFront', 'front'],
      ['backwards', 'backwards'],
      ['toBack', 'back'],
    ] as const) {
      const button = this.button(word(title), () => this.host.arrange(direction));
      this.updates.push(() => (button.disabled = !this.property('z').enabled));
      arrange.append(button);
    }
    const appearance = this.more(
      'appearance',
      this.row(
        this.number('leadingSpace', 'leadingSpace', word('sp')),
        this.number('stretch', 'measureWidth', '%', { min: 0, max: 1000, step: 5, decimals: 0 }),
      ),
      this.number('minDistance', 'minimumDistance', word('sp')),
      this.point('offset', 'offset', (state) => state.units, (state) => state.verticalOffset),
      snap.el,
      grid,
      this.group(word('arrange'), arrange),
      this.color(),
    );
    return this.section('general', (state) => state.general, checks, this.when(appearance, (state) => state.appearance));
  }

  /** NoteSettings.qml: three tabs; with trill cue notes only, the first (and of it the parentheses, the type and the size). */
  private note(): HTMLElement {
    const full: Test = (state) => !state.note?.trillCue;
    const cross: Test = (state) => !!state.note?.crossStaff;
    const bodies = { head: make('div', 'prop-body'), stem: make('div', 'prop-body'), beam: make('div', 'prop-body') };
    bodies.head.append(
      this.choice('head/parentheses', 'headParentheses', [[0, word('headNormal')], [3, word('headWithParentheses')]], true),
      this.select('head/head', 'headGroup', HEAD_GROUPS.map((name, at) => [at, inLang(name)])),
      this.when(this.check('head/visible', 'hideHead', true), full),
      this.check('head/small', 'smallHead'),
      this.when(this.choice('head/dotPosition', 'dotPosition', [[0, word('dotAuto')], [2, word('dotDown')], [1, word('dotUp')]]), full),
      this.when(
        this.more(
          'showMore',
          this.select('head/headScheme', 'headScheme', HEAD_SCHEMES.map((name, at) => [at - 1, inLang(name)])),
          this.select('head/headType', 'headDuration', [
            [-1, word('auto')],
            [2, word('quarter')],
            [1, word('half')],
            [0, word('whole')],
            [3, word('brevis')],
          ]),
          this.choice('head/mirror', 'noteDirection', [[0, word('directionAuto')], [1, word('left')], [2, word('right')]]),
          this.point('head/offset', 'headOffset', (state) => state.note?.headUnits ?? ''),
          this.choice('chord/combineVoice', 'combineVoice', [[0, word('auto')], [1, word('on')], [2, word('off')]]),
        ),
        full,
      ),
    );
    bodies.stem.append(
      this.check('chord/noStem', 'stemless'),
      this.when(
        this.check('chord/showStemSlash', 'stemSlash', false, (state) => !!state.note?.slashEnabled),
        (state) => !!state.note?.slash,
      ),
      this.direction('stem/StemDirection', 'stemDirection'),
      this.straightFlags(),
      this.more(
        'showMore',
        this.row(
          this.number('stem/lineWidth', 'thickness', word('sp'), { min: 0.01, max: 4, step: 0.01 }),
          this.number('stem/userLen', 'length', word('sp'), { min: -10, max: 10 }),
        ),
        this.point('stem/offset', 'stemOffset', (state) => state.note?.stemUnits ?? ''),
        this.point('hook/offset', 'flagOffset', (state) => state.note?.hookUnits ?? ''),
      ),
    );
    bodies.beam.append(
      this.beamType(),
      ...this.feathering(),
      this.when(this.direction('beam/StemDirection', 'beamDirection'), (state) => !cross(state)),
      this.when(this.crossStaff(), cross),
      this.check('beam/noSlope', 'forceHorizontal'),
      this.more('showMore', this.beamHeight()),
    );

    const list = make('div', 'prop-tabs');
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', word('note'));
    const buttons = { head: make('button', 'prop-tab'), stem: make('button', 'prop-tab'), beam: make('button', 'prop-tab') };
    const showTab = (): void => {
      for (const name of TABS) {
        const selected = name === this.tab;
        buttons[name].setAttribute('aria-selected', String(selected));
        buttons[name].tabIndex = selected ? 0 : -1;
        bodies[name].hidden = !selected;
      }
    };
    const choose = (name: Tab): void => {
      this.tab = name;
      showTab();
      buttons[name].focus();
    };
    for (const name of TABS) {
      const button = buttons[name];
      const body = bodies[name];
      button.type = 'button';
      button.id = newId();
      button.setAttribute('role', 'tab');
      button.textContent = word(name);
      button.dataset.tab = name;
      body.id = newId();
      body.setAttribute('role', 'tabpanel');
      body.setAttribute('aria-labelledby', button.id);
      button.setAttribute('aria-controls', body.id);
      button.addEventListener('click', () => choose(name));
      list.append(button);
    }
    list.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      const open = TABS.filter((name) => !buttons[name].hidden);
      const last = open.length - 1;
      const to = event.key === 'Home' ? 0 : event.key === 'End' ? last : step ? (open.indexOf(this.tab) + step + open.length) % open.length : -1;
      if (to < 0) return;
      event.preventDefault();
      event.stopPropagation();
      choose(open[to]);
    });
    this.updates.push((state) => {
      buttons.stem.hidden = buttons.beam.hidden = !full(state);
      if (!full(state)) this.tab = 'head';
      showTab();
    });
    return this.section('note', (state) => !!state.note, list, bodies.head, bodies.stem, bodies.beam);
  }

  private rest(): HTMLElement {
    const body = make('div', 'prop-body');
    body.append(this.beamType(), this.check('rest/alignWithOtherRests', 'alignRests'));
    return this.section('rest', (state) => state.rest, body);
  }

  /** The feathering (BeamSettings.qml): shown for beams of notes shorter than an eighth. */
  private feathering(): HTMLElement[] {
    const available: Test = (state) => !!state.note?.feathering.available;
    const choices: [number, string][] = [[0, word('featheringNone')], [1, word('decelerate')], [2, word('accelerate')]];
    const mode = (state: InspectorState): number | null => state.note?.feathering.mode ?? null;
    const spec: NumberSpec = { min: 0, max: 4, step: 0.1 };
    return [
      this.when(
        this.radios('beam/feathering', 'featheredBeams', choices, false, mode, () => this.property('beam/growLeft').enabled),
        available,
      ),
      this.when(
        this.row(
          this.number('beam/growLeft', 'featheringLeft', '', spec),
          this.number('beam/growRight', 'featheringRight', '', spec),
        ),
        (state) => available(state) && mode(state) !== 0,
      ),
    ];
  }

  /** "Beam height": its left and its right, which go together with the lock pressed. */
  private beamHeight(): HTMLElement {
    const fields = (['left', 'right'] as const).map((side) => {
      const key = side === 'left' ? 'beam/posLeft' : 'beam/posRight';
      const el = make('label', 'prop-axis');
      const input = this.numberField(key, { step: 0.25 }, (next) => this.host.set(key, this.locked ? `${next},1` : String(next)));
      el.append(make('span', '', word(side)), this.measured(input, () => ''));
      return el;
    });
    const lock = this.button(word('lock'), () => {
      this.locked = !this.locked;
      lock.setAttribute('aria-pressed', String(this.locked));
    });
    lock.classList.add('prop-toggle');
    lock.setAttribute('aria-pressed', 'false');
    this.updates.push(() => (lock.disabled = !this.property('beam/posLeft').enabled));
    const content = make('div', 'prop-trio');
    content.append(fields[0], lock, fields[1]);
    return this.group(word('beamHeight'), content);
  }

  /** Item L10h2: the other signs' sections. */
  private signs(): HTMLElement[] {
    const sp = word('sp');
    const courtesy = (sign: string, title: Word): HTMLElement =>
      this.check(`${sign}/showCourtesySig`, title, false, () => this.flag(sign, 'courtesy'));
    const small: NumberSpec = { min: 1, max: 100, step: 0.25 };
    const whole = (min: number, max: number): NumberSpec => ({ min, max, step: 1, decimals: 0 });
    const percent: NumberSpec = { min: 1, max: 300, step: 1, decimals: 0 };
    const scale = (key: string): HTMLElement => this.number(key, key === 'time/scaleX' ? 'horizontal' : 'vertical', 'x', small, () => this.flag('time', 'scale'));
    return [
      this.sign(
        'accidental',
        'accidental',
        this.choice('accidental/bracket', 'bracketType', [[0, word('bracketNone')], [1, word('bracketParentheses')], [2, word('bracketSquare')]], true),
        this.check('accidental/small', 'smallAccidental', false, () => this.flag('accidental', 'small')),
        this.when(this.stacking(), () => this.flag('accidental', 'stacking')),
      ),
      this.sign(
        'articulation',
        'articulation',
        this.choice(
          'articulation/anchor',
          'placement',
          [[2, word('directionAuto')], [0, word('above')], [1, word('below')]],
          false,
          () => this.flag('articulation', 'placement'),
        ),
      ),
      this.sign(
        'clef',
        'clef',
        courtesy('clef', 'courtesyClef'),
        this.choice('clef/clefToBarlinePos', 'clefPosition', [[0, word('auto')], [1, word('before')], [2, word('after')]], false, () => this.flag('clef', 'position')),
      ),
      this.sign(
        'key',
        'keySig',
        courtesy('key', 'courtesyKey'),
        this.select('key/keysig_mode', 'mode', KEY_MODES.map((name, at) => [at - 1, inLang(name)]), () => this.flag('key', 'mode')),
      ),
      this.sign(
        'time',
        'timeSig',
        this.group(word('scale'), this.row(scale('time/scaleX'), scale('time/scaleY'))),
        courtesy('time', 'courtesyTime'),
      ),
      this.barline(),
      this.sign(
        'tremolo',
        'tremolo',
        this.choice('tremolo/strokeStyle', 'tremoloStyle', [[0, word('default')], [1, word('traditional')], [2, word('traditionalAlternative')]], true),
        this.direction('tremolo/StemDirection', 'stemDirection'),
      ),
      this.sign(
        'tuplet',
        'tuplet',
        this.direction('tuplet/direction', 'direction'),
        this.choice('tuplet/numberType', 'numberType', [[0, word('number')], [1, word('ratio')], [2, word('numberNone')]]),
        this.choice('tuplet/bracketType', 'bracketType', [[0, word('tupletAuto')], [1, word('tupletBracket')], [2, word('tupletNone')]]),
        this.number('tuplet/lineWidth', 'lineThickness', sp, { min: 0.1, max: 1, step: 0.1 }),
      ),
      this.sign('vbox', 'vframe', this.check('vbox/sizeIsSpatiumDependent', 'scaleWithStaff'), this.number('vbox/height', 'height', sp), ...this.verticalFrame('vbox')),
      this.sign('tbox', 'tframe', this.check('tbox/sizeIsSpatiumDependent', 'scaleWithStaff'), ...this.verticalFrame('tbox')),
      this.sign(
        'hbox',
        'hframe',
        this.check('hbox/sizeIsSpatiumDependent', 'scaleWithStaff'),
        this.number('hbox/width', 'width', sp),
        this.row(this.number('hbox/topGap', 'leftGap', sp), this.number('hbox/bottomGap', 'rightGap', sp)),
        this.check('hbox/createSystemHeader', 'systemHeader'),
      ),
      this.sign(
        'fbox',
        'fframe',
        this.check('fbox/sizeIsSpatiumDependent', 'scaleWithStaff'),
        this.row(
          this.number('fbox/fretFrameTextScale', 'textScale', '%', percent),
          this.number('fbox/fretFrameDiagramScale', 'diagramScale', '%', percent),
        ),
        this.row(this.number('fbox/fretFrameColumnGap', 'columnGap', sp), this.number('fbox/fretFrameRowGap', 'rowGap', sp)),
        this.number('fbox/fretFrameChordsPerRow', 'chordsPerRow', '', whole(1, 100)),
        this.choice('fbox/fretFrameHorizontalAlign', 'alignment', [[0, word('alignLeft')], [2, word('alignCenter')], [1, word('alignRight')]]),
        ...this.verticalFrame('fbox'),
      ),
      this.sign('fermata', 'fermata', this.choice('fermata/placement', 'position', [[0, word('above')], [1, word('below')]])),
      this.sign(
        'bracket',
        'bracket',
        this.row(
          this.number('bracket/level', 'column', '', { ...whole(0, 0), max: () => Number(this.state?.signs.bracket?.maxColumn ?? 0) }, () => this.flag('bracket', 'single')),
          this.number('bracket/bracketSpan', 'span', '', { ...whole(1, 1), max: () => Number(this.state?.signs.bracket?.maxSpan ?? 1) }, () => this.flag('bracket', 'single')),
        ),
        this.when(make('p', 'prop-note', word('severalBrackets')), () => !this.flag('bracket', 'single')),
      ),
      this.sign('spacer', 'spacer', this.number('spacer/space', 'height', sp, { min: 0 })),
      this.sign(
        'break',
        'sectionBreak',
        this.number('break/pause', 'sectionPause', word('seconds'), { min: 0 }),
        this.check('break/startWithLongNames', 'sectionLongNames'),
        this.check('break/startWithMeasureOne', 'sectionNumbers'),
        this.check('break/firstSystemIndentation', 'sectionIndent'),
        this.check('break/showCourtesySig', 'sectionCourtesy', true),
      ),
      this.sign(
        'mmrest',
        'mmrest',
        this.check('mmrest/mmRestNumberVisible', 'showNumber', false, () => this.flag('mmrest', 'number')),
        this.number('mmrest/mmRestNumberOffset', 'numberOffset', sp, {}, () => this.flag('mmrest', 'number')),
      ),
      this.sign('repeat', 'measureRepeat', this.number('repeat/measureRepeatNumberPos', 'numberPosition', sp)),
      this.sign(
        'jump',
        'jump',
        this.text('jump/jumpTo', 'jumpTo'),
        this.text('jump/playUntil', 'playUntil'),
        this.text('jump/continueAt', 'continueAt'),
        this.check('jump/playRepeats', 'playRepeats'),
      ),
      this.sign(
        'marker',
        'marker',
        this.markerType(),
        this.text('marker/label', 'label'),
        this.check('marker/markerCenterOnSymbol', 'alignSymbol'),
      ),
      this.sign('playcount', 'playCountText', ...this.playCountText('playcount')),
    ];
  }

  /** What the vertical, the text and the fretboard diagrams' frames have alike (VerticalGapsSection and
   *  FramePaddingSection of the desktop's frames). */
  private verticalFrame(group: string): HTMLElement[] {
    const [sp, mm] = [word('sp'), word('mm')];
    const pair = (above: string, below: string): HTMLElement =>
      this.row(this.number(`${group}/${above}`, 'above', sp), this.number(`${group}/${below}`, 'below', sp));
    return [
      this.group(word('gapToStaff'), pair('topGap', 'bottomGap')),
      this.group(word('clearance'), pair('paddingToNotationAbove', 'paddingToNotationBelow')),
      this.row(this.number(`${group}/leftMargin`, 'leftPadding', mm), this.number(`${group}/rightMargin`, 'rightPadding', mm)),
      this.row(this.number(`${group}/topMargin`, 'topPadding', mm), this.number(`${group}/bottomMargin`, 'bottomPadding', mm)),
    ];
  }

  /** BarlineSettings.qml. */
  private barline(): HTMLElement {
    const type = (): number => Number(this.property('barline/type').value ?? 0);
    const counts: Test = () => RIGHT_REPEATS.includes(type());
    const style = this.choice('barline/showTips', 'repeatStyle', [[0, inLang(WINGS.without)], [1, inLang(WINGS.with)]]);
    const whole = (min: number, max: number): NumberSpec => ({ min, max, step: 1, decimals: 0 });
    const presets = make('div', 'prop-grid');
    for (const [at, name] of (['default', 'tick1', 'tick2', 'short1', 'short2'] as const).entries()) {
      presets.append(this.button(word(name), () => this.host.set('barline/spanPreset', String(at))));
    }
    const [setting, text] = this.playCountText('barline');
    const shown: Test = (state) => counts(state) && this.flag('barline', 'playCountText');
    return this.sign(
      'barline',
      'barline',
      this.select('barline/type', 'type', BARLINE_TYPES.map(([value, name]) => [value, inLang(name)])),
      this.when(style, () => REPEATS.includes(type())),
      this.when(this.number('barline/repeatCount', 'playCount', '', whole(2, 999)), counts),
      this.when(setting, shown),
      this.when(text, (state) => shown(state) && this.property('barline/playCountTextSetting').value === 1),
      this.more(
        'showMore',
        this.check('barline/span', 'spanNext'),
        this.row(
          this.number('barline/spanFromOffset', 'spanFrom', '', whole(-4, 99)),
          this.number('barline/spanToOffset', 'spanTo', '', whole(-99, 99)),
        ),
        this.button(word('staffDefault'), () => this.host.set('barline/staffDefault', '1')),
        this.group(word('spanPresets'), presets),
      ),
    );
  }

  /** PlayCountSettings.qml: which text, and the one of one's own. */
  private playCountText(group: string): HTMLElement[] {
    const setting = `${group}/playCountTextSetting`;
    return [
      this.choice(setting, 'playCountText', [[0, word('auto')], [1, word('custom')], [2, word('hide')]]),
      this.when(this.text(`${group}/playCountCustomText`, 'custom'), () => this.property(setting).value === 1),
    ];
  }

  /** "Horizontal order": one place to the left or to the right for each press. */
  private stacking(): HTMLElement {
    const key = 'accidental/stackingOrderOffset';
    const buttons = make('div', 'prop-grid');
    for (const [title, by] of [
      ['left', 1],
      ['right', -1],
    ] as const) {
      const button = this.button(word(title), () => this.host.set(key, String(Number(this.property(key).value ?? 0) + by)));
      this.updates.push(() => (button.disabled = !this.property(key).enabled || !this.flag('accidental', 'stackingEnabled')));
      buttons.append(button);
    }
    return this.group(word('horizontalOrder'), buttons);
  }

  /** MarkerSettings.qml's "Marker type: Segno" (nothing to change). */
  private markerType(): HTMLElement {
    const el = make('p', 'prop-note');
    this.updates.push(() => {
      const { value } = this.property('marker/markerType');
      const name = typeof value === 'number' ? MARKER_TYPES[value] : undefined;
      el.textContent = `${word('markerType')} ${name ? inLang(name) : '--'}`;
    });
    return el;
  }

  // --- The controls

  private button(title: string, run: () => void): HTMLButtonElement {
    const button = make('button', 'btn', title);
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
  }

  private box(title: string): { el: HTMLLabelElement; input: HTMLInputElement } {
    const el = make('label', 'prop-check');
    const input = document.createElement('input');
    input.type = 'checkbox';
    el.append(input, make('span', '', title));
    return { el, input };
  }

  /** PropertyCheckBox; `inverse` for "Hide notehead", the opposite of its property. */
  private check(key: string, title: Word, inverse = false, enabled: Test = () => true): HTMLElement {
    const { el, input } = this.box(word(title));
    input.dataset.prop = key;
    input.addEventListener('change', () => this.host.set(key, input.checked !== inverse ? '1' : '0'));
    this.updates.push((state) => {
      const { value, enabled: on } = this.property(key);
      input.disabled = !on || !enabled(state);
      input.indeterminate = on && value === null;
      input.checked = value !== null && !!value !== inverse;
    });
    return el;
  }

  private group(title: string, content: HTMLElement, role = 'group'): HTMLElement {
    const el = make('div', 'prop-field');
    el.setAttribute('role', role);
    const label = make('span', 'prop-label', title);
    label.id = newId();
    el.setAttribute('aria-labelledby', label.id);
    el.append(label, content);
    return el;
  }

  /** A control with its name above it. */
  private labelled(title: Word, content: HTMLElement): HTMLElement {
    const el = make('label', 'prop-field');
    el.append(make('span', 'prop-label', word(title)), content);
    return el;
  }

  /** Radio buttons side by side (FlatRadioButtonGroupPropertyView), one above the other with `column`. */
  private radios(
    key: string,
    title: Word,
    choices: [number, string][],
    column: boolean,
    value: (state: InspectorState) => number | null,
    enabled: Test,
  ): HTMLElement {
    const list = make('div', column ? 'prop-radios prop-column' : 'prop-radios');
    const name = newId();
    const inputs = choices.map(([choice, text]) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = String(choice);
      input.addEventListener('change', () => this.host.set(key, input.value));
      label.append(input, make('span', '', text));
      list.append(label);
      return input;
    });
    this.updates.push((state) => {
      const now = value(state);
      for (const input of inputs) {
        input.disabled = !enabled(state);
        input.checked = now === Number(input.value);
      }
    });
    const el = this.group(word(title), list, 'radiogroup');
    el.dataset.prop = key;
    return el;
  }

  private choice(key: string, title: Word, choices: [number, string][], column = false, enabled: Test = () => true): HTMLElement {
    const value = (): number | null => {
      const now = this.property(key).value;
      return now === null || typeof now === 'object' ? null : Number(now);
    };
    return this.radios(key, title, choices, column, value, (state) => this.property(key).enabled && enabled(state));
  }

  /** DirectionSection, the vertical one (DirectionV: up 1, down 2). */
  private direction(key: string, title: Word): HTMLElement {
    return this.choice(key, title, [[0, word('directionAuto')], [2, word('down')], [1, word('up')]]);
  }

  /** "Flag style": the score's style, as the desktop's (StemSettingsModel::setUseStraightNoteFlags). */
  private straightFlags(): HTMLElement {
    const choices: [number, string][] = [[0, word('flagTraditional')], [1, word('flagStraight')]];
    return this.radios('straight-flags', 'flagStyle', choices, false, (state) => (state.note?.straightFlags ? 1 : 0), () => true);
  }

  private select(key: string, title: Word, choices: [number, string][], allowed: Test = () => true): HTMLElement {
    const select = document.createElement('select');
    select.dataset.prop = key;
    for (const [value, text] of choices) select.add(new Option(text, String(value)));
    select.addEventListener('change', () => this.host.set(key, select.value));
    this.updates.push((state) => {
      const { value, enabled } = this.property(key);
      select.disabled = !enabled || !allowed(state);
      // (nothing chosen when the elements differ, as the desktop's list)
      select.value = value === null ? '' : String(value);
    });
    return this.labelled(title, select);
  }

  /** BeamTypeSelector (BeamMode). */
  private beamType(): HTMLElement {
    return this.select('beam/BeamMode', 'beamType', [
      [0, word('auto')],
      [1, word('beamNone')],
      [2, word('beamBegin')],
      [3, word('beamInner8')],
      [4, word('beamInner16')],
      [5, word('beamJoin')],
    ]);
  }

  /** "Move cross-staff beam": one staff up or down for each press. */
  private crossStaff(): HTMLElement {
    const key = 'beam/crossStaffMove';
    const buttons = make('div', 'prop-grid');
    for (const [title, by] of [
      ['up', -1],
      ['down', 1],
    ] as const) {
      buttons.append(this.button(word(title), () => this.host.set(key, String(Number(this.property(key).value ?? 0) + by))));
    }
    return this.group(word('crossStaff'), buttons);
  }

  /** A text (TextSection): changed as the field is left, as the desktop's. */
  private text(key: string, title: Word): HTMLElement {
    const input = make('input', 'prop-text');
    input.type = 'text';
    input.dataset.prop = key;
    input.autocomplete = 'off';
    const now = (): string => String(this.property(key).value ?? '');
    input.addEventListener('change', () => {
      if (input.value !== now()) this.host.set(key, input.value);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || input.value === now()) return;
      event.preventDefault();
      event.stopPropagation();
      input.value = now();
    });
    let was: string | null = null;
    this.updates.push(() => {
      const value = now();
      const { value: own, enabled } = this.property(key);
      input.disabled = !enabled;
      input.placeholder = enabled && own === null ? '--' : '';
      if (document.activeElement !== input || value !== was) input.value = value;
      was = value;
    });
    return this.labelled(title, input);
  }

  private field(key: string, spec: NumberSpec, value: () => number | null, set: (value: number) => void): HTMLInputElement {
    const { min = -999, step = 0.5, decimals = 2 } = spec;
    const most = spec.max ?? 999;
    const max = (): number => (typeof most === 'number' ? most : most());
    const input = document.createElement('input');
    input.type = 'number';
    input.dataset.prop = key;
    input.min = String(min);
    if (typeof most === 'number') input.max = String(most);
    // (any value typed; the arrows step by `step` below)
    input.step = 'any';
    const text = (): string => {
      const now = value();
      return now === null ? '' : shown(now, decimals);
    };
    const inRange = (number: number): string => shown(Math.min(max(), Math.max(min, number)), decimals);
    const apply = (): void => {
      if (input.value.trim() === '' || !Number.isFinite(Number(input.value))) {
        input.value = text();
        return;
      }
      input.value = inRange(Number(input.value));
      if (input.value !== text()) set(Number(input.value));
    };
    input.addEventListener('change', apply);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        input.value = inRange(Number(input.value) + (event.key === 'ArrowUp' ? step : -step));
        apply();
      } else if (event.key === 'Escape' && input.value !== text()) {
        event.preventDefault();
        event.stopPropagation();
        input.value = text();
      }
    });
    let was: string | null = null;
    this.updates.push(() => {
      const now = text();
      input.disabled = !this.property(key).enabled;
      input.placeholder = input.disabled || now !== '' ? '' : '--';
      // (a number being typed stays while the value is the same)
      if (document.activeElement !== input || now !== was) input.value = now;
      was = now;
    });
    return input;
  }

  private numberField(key: string, spec: NumberSpec, set: (value: number) => void): HTMLInputElement {
    const value = (): number | null => {
      const now = this.property(key).value;
      return typeof now === 'number' ? now : null;
    };
    return this.field(key, spec, value, set);
  }

  private number(key: string, title: Word, unit: string, spec: NumberSpec = {}, enabled: Test = () => true): HTMLElement {
    const input = this.numberField(key, spec, (next) => this.host.set(key, String(next)));
    this.updates.push((state) => (input.disabled ||= !enabled(state)));
    return this.labelled(title, this.measured(input, () => unit));
  }

  private measured(input: HTMLInputElement, unit: (state: InspectorState) => string): HTMLElement {
    const el = make('span', 'prop-num');
    const text = make('span', 'prop-unit');
    this.updates.push((state) => (text.textContent = unit(state)));
    el.append(input, text);
    return el;
  }

  /** OffsetSection: the two coordinates, in spaces or millimeters. */
  private point(key: string, title: Word, units: (state: InspectorState) => string, vertical: Test = () => true): HTMLElement {
    const now = (): [number, number] | null => {
      const { value } = this.property(key);
      return Array.isArray(value) ? value : null;
    };
    const unit = (state: InspectorState): string => {
      const name = units(state);
      return name === 'sp' ? word('sp') : name || '--';
    };
    const fields = (['horizontal', 'vertical'] as const).map((name, axis) => {
      const el = make('label', 'prop-axis');
      const input = this.field(
        key,
        {},
        () => now()?.[axis] ?? null,
        (next) => {
          const point = now() ?? [0, 0];
          this.host.set(key, axis === 0 ? `${next},${point[1]}` : `${point[0]},${next}`);
        },
      );
      input.dataset.axis = name;
      if (axis === 1) this.updates.push((state) => (input.disabled ||= !vertical(state)));
      el.append(make('span', '', word(name)), this.measured(input, unit));
      return el;
    });
    return this.group(word(title), this.row(...fields));
  }

  private color(): HTMLElement {
    const key = 'color';
    const input = document.createElement('input');
    input.type = 'color';
    input.dataset.prop = key;
    // (the browser's chooser has no transparency: the color keeps the one it had)
    input.addEventListener('change', () => {
      const { value } = this.property(key);
      this.host.set(key, input.value + (typeof value === 'string' ? value.slice(7) : ''));
    });
    const mixed = make('span', 'prop-unit', '--');
    const line = make('span', 'prop-color');
    line.append(input, mixed);
    this.updates.push(() => {
      const { value, enabled } = this.property(key);
      input.disabled = !enabled;
      input.value = typeof value === 'string' ? value.slice(0, 7) : '#000000';
      mixed.hidden = !enabled || value !== null;
    });
    return this.labelled('color', line);
  }
}
