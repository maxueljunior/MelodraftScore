// The Properties panel (F8; MuseScore's Inspector, src/inspector), downloaded when it first opens (item L10h). What it
// shows of the selection is the engine's (leve_action_inspector: the Inspector's models read the properties of the
// elements selected), and each change is one action with its undo ("inspector-set", leveinspector.cpp). It has so far the
// General section with its Appearance (GeneralInspectorView.qml, AppearanceSettings.qml) and the Notation section of the
// notes (NoteSettings.qml: Head, Stem and Beam), of the rests (RestSettings.qml) and, item L10h2, of the other signs
// (accidentals, articulations, clefs, barlines, frames...: the desktop's notation/*); item L10h3: those of the lines,
// slurs, dynamics, tempos and lyrics, and the Text section (TextSettings.qml); item L10h4: the General section's Playback,
// a range's measures and empty staves, the parts' synchronization, and what shows with nothing selected; item L10h6: the
// ornaments, ambituses, images, symbols, bends and tremolo bars, and a fretboard diagrams' frame's chords. Where the desktop opens a popup
// (Appearance) or "Show more", here the part opens in place. The controls are made once and take their values at each
// refresh, so that a change does not take the focus, nor a click halfway, from the one in use.
import { ChordSoundPicker, type SoundHost } from './chordSound';
import './properties.css';
import { colorField } from './colorField';
import { BarCurve, BendCurve } from './curveEditors';
import { FRET_MARKS, FretCanvas, fretMark } from './fretCanvas';
import { lang, t } from './i18n';
import { menuButton, type MenuNode } from './menus';
import { BARLINE_TYPES, HEAD_GROUPS, HEAD_SCHEMES, KEY_MODES, MARKER_TYPES, PROPERTIES, TEXT_STYLES, TPCS, type InLanguages } from './propertiesData';
import type { InspectorProperty, InspectorScore, InspectorState } from './protocol';

export { PROPERTY_NAMES } from './propertiesData';

/** Item L10h4: a command of the app, as the buttons that open something use it. */
interface PanelCommand {
  run(): void;
  enabled?(): boolean;
  why?(): string;
  checked?(): boolean;
}

export interface PropertiesHost {
  /** "inspector-set": a property's name and its value ("head/small", "1"). */
  set(key: string, value: string): void;
  /** "inspector-arrange": the stacking order's buttons. */
  arrange(direction: 'forwards' | 'backwards' | 'front' | 'back'): void;
  /** "Snap to grid" (NotationConfiguration::isSnappedToGrid). */
  snapped(): boolean;
  setSnapped(snapped: boolean): void;
  configureGrid(): void;
  /** Item L10h3: "Insert special characters" (show-keys). */
  specialCharacters(): void;
  /** Item L10h4: an action of the score by its code, the app's command of a code (none: not available yet), the shortcut
   *  that shows for a code, and a message. */
  action(code: string, args?: string): void;
  /** Item L10j3: the Style dialog at a text style. */
  textStyle(code: string): void;
  command(code: string): PanelCommand | undefined;
  shortcut(code: string): string | undefined;
  tell(text: string): void;
  /** Item L55: for the sound of the chord symbols. */
  sounds: SoundHost;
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

/** Item L10f2: what a click on the fretboard diagram does, in each way of editing it. */
const FRET_HINTS: Record<'dots' | 'barre' | 'several', InLanguages> = {
  dots: {
    en: 'Click a string to add or remove a dot. Above the frets, mark it as open or not played.',
    pt: 'Clique numa corda para pôr ou tirar um ponto. Acima dos trastes, marque a corda solta ou não tocada.',
    es: 'Haz clic en una cuerda para poner o quitar un punto. Encima de los trastes, márcala al aire o sin tocar.',
    fr: 'Cliquez sur une corde pour ajouter ou retirer un point. Au-dessus des cases, marquez-la à vide ou non jouée.',
    de: 'Klicke auf eine Saite, um einen Punkt zu setzen oder zu entfernen. Über den Bünden: leer oder nicht gespielt.',
    ja: '弦をクリックすると点を追加または削除します。フレットの上では開放弦か弾かない弦かを示します。',
    zh: '点击琴弦可添加或移除圆点。在品格上方可标记空弦或不弹。',
  },
  barre: {
    en: 'Click the string where the barré starts, then the one where it ends. One more click removes it.',
    pt: 'Clique na corda onde a pestana começa e depois na corda onde ela termina. Mais um clique a remove.',
    es: 'Haz clic en la cuerda donde empieza la cejilla y luego en la que termina. Otro clic la quita.',
    fr: 'Cliquez sur la corde où commence le barré, puis sur celle où il finit. Un clic de plus le retire.',
    de: 'Klicke auf die Saite, an der das Barré beginnt, dann auf die letzte. Ein weiterer Klick entfernt es.',
    ja: 'セーハの始まる弦、次に終わる弦をクリックします。もう一度クリックすると削除されます。',
    zh: '先点击横按开始的琴弦，再点击结束的琴弦。再点一次即可移除。',
  },
  several: {
    en: 'Click to add dots to a string that already has one.',
    pt: 'Clique para pôr mais pontos numa corda que já tem um.',
    es: 'Haz clic para añadir puntos a una cuerda que ya tiene uno.',
    fr: 'Cliquez pour ajouter des points à une corde qui en a déjà un.',
    de: 'Klicke, um einer Saite weitere Punkte hinzuzufügen.',
    ja: 'クリックすると、同じ弦に点を追加できます。',
    zh: '点击可在同一琴弦上添加多个圆点。',
  },
};

/** The barlines with a repeat's dots, by BarLineType: left, right, and right and left. */
const REPEATS = [4, 8, 0x40];
const RIGHT_REPEATS = [8, 0x40];

/** Item L10h3: HookType's: what a line's end may have (TextLineSettingsModel's hook types). */
const HOOKS: [number, Word][] = [[0, 'hookNormal'], [1, 'hook90'], [2, 'hook45'], [3, 'hook90T'], [4, 'lineArrow'], [5, 'filledArrow']];
/** What a section of a line with text has: its tabs (LineSettings.qml: Position, Style and Text) and their content. */
interface LineSpec {
  /** The first tab, where there is one. */
  position?: HTMLElement[];
  /** Before the line's own in the Style tab, and after them. */
  before?: HTMLElement[];
  after?: HTMLElement[];
  showLine?: boolean;
  diagonal?: boolean;
  placement?: boolean;
  /** The ends' choices (null: none to choose). */
  start?: [number, Word][] | null;
  end?: [number, Word][] | null;
}

/** Item L10h4: a property of each kind of sign the Playback has. */
const PLAYED = ['head/velocity', 'arpeggio/timeStretch', 'fermata/timeStretch', 'breath/pause', 'glissando/glissandoStyle', 'tempochange/tempoChangeFactor'];

interface NumberSpec {
  min?: number;
  /** (a function: what the selection allows) */
  max?: number | (() => number);
  step?: number;
  decimals?: number;
  /** (the arrows go from the last to the first) */
  wrap?: boolean;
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
  /** Item L10h4: what shows with nothing selected. */
  private readonly score = make('div', 'prop-secs');
  private readonly scoreUpdates: ((values: Record<string, boolean>) => void)[] = [];
  private tab: Tab = 'head';
  /** Another selection, in the refresh being done. */
  private fresh = false;
  /** "Lock" of the beams' heights (BeamSettingsModel::isBeamHeightLocked). */
  private locked = false;
  private readonly host: PropertiesHost;

  constructor(host: PropertiesHost) {
    this.host = host;
    this.sections.append(
      this.general(),
      this.measures(),
      this.emptyStaves(),
      this.note(),
      this.rest(),
      ...this.signs(),
      ...this.lines(),
      this.textSection(),
      this.parts(),
    );
    this.score.append(this.scoreDisplay(), this.scoreAppearance());
    this.el.append(this.empty, this.sections, this.score);
    this.show(null, false);
  }

  /** What the panel shows: the selection's properties (the score's with nothing selected, null without a score). With `fresh`, another selection:
   *  the notes' tab is its own (NoteSettingsProxyModel::setDefaultSubModelType). */
  show(shown: InspectorState | InspectorScore | null, fresh: boolean): void {
    const score = shown && 'score' in shown ? shown.score : null;
    const state = shown && !('score' in shown) ? shown : null;
    this.state = state;
    this.empty.hidden = !!state;
    this.sections.hidden = !state;
    this.score.hidden = !score;
    if (score) for (const update of this.scoreUpdates) update(score);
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
    const playback = this.more('playback', ...this.playback());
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
    return this.section('general', (state) => state.general, checks, this.when(playback, (state) => PLAYED.some((key) => key in state.properties)), this.when(appearance, (state) => state.appearance));
  }

  /** Item L10h4: PlaybackSettings.qml: one part for each kind of sign selected that plays. */
  private playback(): HTMLElement[] {
    const part = (key: string, title: Word, ...content: HTMLElement[]): HTMLElement => {
      const el = make('div', 'prop-body prop-part');
      const heading = make('h4', '', word(title));
      heading.id = newId();
      el.setAttribute('role', 'group');
      el.setAttribute('aria-labelledby', heading.id);
      el.append(heading, ...content);
      return this.when(el, (state) => key in state.properties);
    };
    const gliss = this.select('glissando/glissandoStyle', 'style', []);
    const select = gliss.querySelector('select')!;
    let harp: boolean | null = null;
    // (a harp's glissando has two choices: rebuilt before the value, whose update comes first)
    this.updates.push((state) => {
      if (harp !== state.harpGliss) {
        harp = state.harpGliss;
        const choices: [number, Word][] = harp
          ? [[3, 'defaultDiatonic'], [0, 'chromatic']]
          : [[0, 'chromatic'], [1, 'whiteKeys'], [2, 'blackKeys'], [3, 'diatonic'], [4, 'portamento']];
        select.replaceChildren(...choices.map(([value, name]) => new Option(word(name), String(value))));
      }
      const value = this.value('glissando/glissandoStyle');
      select.value = value === null ? '' : String(value);
    });
    return [
      part(
        'head/velocity',
        'notes',
        this.row(
          this.number('head/velocity', 'velocity', '', { min: 0, max: 127, step: 1, decimals: 0 }),
          this.number('head/tuning', 'tuning', ''),
        ),
      ),
      part('arpeggio/timeStretch', 'arpeggio', this.number('arpeggio/timeStretch', 'spreadDelay', '', { min: 0, max: 2 })),
      part('fermata/timeStretch', 'fermatas', this.number('fermata/timeStretch', 'timeStretch', '%', { min: 100, max: 10000, step: 1, decimals: 0 })),
      part('breath/pause', 'breaths', this.number('breath/pause', 'pauseTime', word('seconds'), { min: 0, max: 60 })),
      part('glissando/glissandoStyle', 'glissando', gliss),
      part(
        'tempochange/tempoChangeFactor',
        'tempoChange',
        this.number('tempochange/tempoChangeFactor', 'amount', '%', { min: 1, max: 1000, step: 1, decimals: 0 }),
        this.select('tempochange/tempoEasingMethod', 'easing', [[0, word('easeNormal')], [2, word('easeIn')], [3, word('easeOut')]]),
      ),
    ];
  }

  // --- Item L10h4: the measures, the empty staves, the parts and the score

  /** A button of a panel's width, with its shortcut and what it does in its tooltip. */
  private wide(title: Word, run: () => void, code = '', help?: Word): HTMLButtonElement {
    const button = this.button(word(title), run);
    button.classList.add('prop-wide');
    button.title = [help ? word(help) : '', (code && this.host.shortcut(code)) || ''].filter(Boolean).join(' · ');
    if (code) button.dataset.do = code;
    return button;
  }

  /** MeasuresInspectorView.qml and InsertMeasuresPopup.qml (a popup there; here in place). */
  private measures(): HTMLElement {
    const body = make('div', 'prop-body');
    const count = document.createElement('input');
    count.type = 'number';
    count.min = '1';
    count.max = '999';
    count.value = '1';
    count.inputMode = 'numeric';
    count.dataset.prop = 'measures/count';
    count.setAttribute('aria-label', word('measures'));
    let last = 1;
    const settle = (): number => {
      const number = Math.round(Number(count.value));
      if (count.value.trim() !== '' && Number.isFinite(number)) last = Math.min(999, Math.max(1, number));
      count.value = String(last);
      return last;
    };
    count.addEventListener('change', settle);
    const box = make('span', 'prop-num');
    box.append(count);
    const target = document.createElement('select');
    target.dataset.prop = 'measures/target';
    target.setAttribute('aria-label', word('position'));
    for (const [code, name] of [
      ['insert-measures-after-selection', 'afterSelection'],
      ['insert-measures', 'beforeSelection'],
      ['insert-measures-at-start-of-score', 'startOfScore'],
      ['append-measures', 'endOfScore'],
    ] as const) target.add(new Option(word(name), code));
    const insert = this.wide('insertMeasures', () => this.host.action(target.value, String(settle())));
    insert.dataset.do = 'insert';
    const fields = make('div', 'prop-count');
    fields.append(box, target);
    const inserting = make('div', 'prop-field');
    inserting.append(fields, insert);

    const move = make('div', 'prop-grid');
    move.append(
      this.wide('previous', () => this.host.action('move-measure-to-prev-system'), 'move-measure-to-prev-system', 'movePrevious'),
      this.wide('next', () => this.host.action('move-measure-to-next-system'), 'move-measure-to-next-system', 'moveNext'),
    );
    const lock = this.wide('lockSystem', () => this.host.action('toggle-system-lock'), 'toggle-system-lock', 'lockHelp');
    const system = this.wide('makeSystem', () => this.host.action('make-into-system'), 'make-into-system', 'makeSystemHelp');
    const moving = this.group(word('moveToSystem'), move);
    this.updates.push(({ measures }) => {
      const several = (measures?.systems ?? 0) > 1;
      lock.textContent = word(measures?.locked ? (several ? 'unlockSystems' : 'unlockSystem') : several ? 'lockSystems' : 'lockSystem');
      system.disabled = !measures?.makeSystem;
      // Item L10m2: the system buttons only out of the horizontal continuous view (scoreIsInPageView)
      const pageView = measures?.pageView !== false;
      moving.hidden = lock.hidden = system.hidden = !pageView;
    });
    const remove = this.wide('deleteMeasures', () => this.host.action('inspector-measures', 'delete'));
    remove.dataset.do = 'delete';
    const actions = make('div', 'prop-field');
    actions.append(lock, system, remove);
    // (item L10h5: the desktop has these two in the score's context menus, item L10i)
    const dialogs = make('div', 'prop-field');
    dialogs.append(this.opens('measureProperties', 'measure-properties'), this.opens('staffPartProperties', 'staff-properties'));
    body.append(inserting, moving, actions, dialogs);
    return this.section('measures', (state) => !!state.measures, body);
  }

  /** EmptyStavesVisibilityInspectorView.qml. */
  private emptyStaves(): HTMLElement {
    const body = make('div', 'prop-field');
    for (const [title, what] of [
      ['hideEmptyStaves', 'hide'],
      ['showEmptyStaves', 'show'],
      ['resetDefault', 'reset'],
    ] as const) {
      const button = this.wide(title, () => this.host.action('inspector-empty-staves', what));
      button.dataset.do = `staves-${what}`;
      this.updates.push((state) => (button.disabled = !state.emptyStaves?.[what]));
      body.append(button);
    }
    return this.section('emptyStaves', (state) => !!state.emptyStaves, body);
  }

  /** PartsSettings.qml: the links to the main score of what is selected in a part, and what is left out of the others. */
  private parts(): HTMLElement {
    const linked: Test = () => this.value('parts/excludeFromParts') !== true;
    const links = this.group(
      word('syncScore'),
      this.checks(
        this.check('parts/positionLinkedToMaster', 'position', false, linked),
        this.check('parts/appearanceLinkedToMaster', 'styleAppearance', false, linked),
        this.when(this.check('parts/textLinkedToMaster', 'text', false, linked), (state) => !!state.parts?.text),
      ),
    );
    const exclude = this.check('parts/excludeFromParts', 'excludeParts');
    const name = exclude.querySelector('span')!;
    this.updates.push((state) => (name.textContent = word(state.master ? 'excludeParts' : 'excludeScore')));
    return this.section(
      'partsSync',
      (state) => !!state.parts,
      this.when(links, (state) => !!state.parts?.linking),
      this.when(exclude, (state) => !!state.parts?.exclude),
    );
  }

  /** A section of those with nothing selected. */
  private scoreSection(title: Word, ...content: HTMLElement[]): HTMLElement {
    const el = make('section', 'prop-sec');
    const heading = make('h3', '', word(title));
    heading.id = newId();
    el.setAttribute('aria-labelledby', heading.id);
    el.append(heading, ...content);
    return el;
  }

  /** ScoreDisplayInspectorView.qml: what View > Show has, by its commands (item L10m). */
  private scoreDisplay(): HTMLElement {
    const codes = [
      ['show-invisible', 'invisible'],
      ['show-unprintable', 'formatting'],
      ['show-frames', 'frames'],
      ['show-pageborders', 'pageMargins'],
      ['show-soundflags', 'soundFlags'],
    ] as const;
    const checks = make('div', '');
    const soon = make('p', 'prop-soon', t('notYet'));
    soon.id = newId();
    for (const [code, title] of codes) {
      const { el, input } = this.box(word(title));
      input.dataset.do = code;
      input.addEventListener('change', () => this.host.command(code)?.run());
      this.scoreUpdates.push(() => {
        const command = this.host.command(code);
        input.disabled = !command || command.enabled?.() === false;
        input.checked = command?.checked?.() ?? false;
        if (command) input.removeAttribute('aria-describedby');
        else input.setAttribute('aria-describedby', soon.id);
      });
      checks.append(el);
    }
    this.scoreUpdates.push(() => (soon.hidden = codes.some(([code]) => this.host.command(code))));
    return this.scoreSection('show', checks, soon);
  }

  /** ScoreAppearanceInspectorView.qml, with HideEmptyStavesSettings.qml (a popup there). */
  private scoreAppearance(): HTMLElement {
    const style = (key: string, title: Word): HTMLElement => {
      const { el, input } = this.box(word(title));
      input.dataset.prop = key;
      input.addEventListener('change', () => this.host.set(key, input.checked ? '1' : '0'));
      this.scoreUpdates.push((values) => (input.checked = values[key]));
      return el;
    };
    const options = this.more(
      'hideOptions',
      this.checks(
        style('score/dontHideStavesInFirstSystem', 'firstSystem'),
        style('score/alwaysShowBracketsWhenEmptyStavesAreHidden', 'singleBrackets'),
      ),
    );
    const dialogs = make('div', 'prop-field prop-dialogs');
    for (const [code, title] of [
      ['page-settings', 'pageSettings'],
      ['edit-style', 'styleSettings'],
    ] as const) {
      const button = this.wide(title, () => {
        const command = this.host.command(code);
        if (!command) this.host.tell(t('notYetOf', word(title)));
        else if (command.enabled?.() === false) this.host.tell(command.why?.() ?? t('notYet'));
        else command.run();
      });
      button.dataset.do = code;
      this.scoreUpdates.push(() => {
        const command = this.host.command(code);
        button.setAttribute('aria-disabled', String(!command || command.enabled?.() === false));
        button.title = command ? '' : t('notYet');
      });
      dialogs.append(button);
    }
    return this.scoreSection('scoreAppearance', style('score/hideEmptyStaves', 'autoHideStaves'), options, dialogs);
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

    const { list, buttons, show } = this.tabs(
      word('note'),
      TABS.map((name) => [name, bodies[name]]),
      () => this.tab,
      (name) => (this.tab = name as Tab),
    );
    this.updates.push((state) => {
      buttons.stem.hidden = buttons.beam.hidden = !full(state);
      if (!full(state)) this.tab = 'head';
      show();
    });
    return this.section('note', (state) => !!state.note, list, bodies.head, bodies.stem, bodies.beam);
  }

  /** Tabs, by the words that name them: their list, their buttons, and what shows the one that is open. */
  private tabs(
    label: string,
    bodies: [Word, HTMLElement][],
    now: () => Word,
    set: (name: Word) => void,
  ): { list: HTMLElement; buttons: Record<string, HTMLButtonElement>; show: () => void } {
    const list = make('div', 'prop-tabs');
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', label);
    const buttons: Record<string, HTMLButtonElement> = {};
    const show = (): void => {
      for (const [name, body] of bodies) {
        const selected = name === now();
        buttons[name].setAttribute('aria-selected', String(selected));
        buttons[name].tabIndex = selected ? 0 : -1;
        body.hidden = !selected;
      }
    };
    const choose = (name: Word): void => {
      set(name);
      show();
      buttons[name].focus();
    };
    for (const [name, body] of bodies) {
      const button = make('button', 'prop-tab', word(name));
      buttons[name] = button;
      button.type = 'button';
      button.id = newId();
      button.setAttribute('role', 'tab');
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
      const open = bodies.map(([name]) => name).filter((name) => !buttons[name].hidden);
      const last = open.length - 1;
      const to = event.key === 'Home' ? 0 : event.key === 'End' ? last : step ? (open.indexOf(now()) + step + open.length) % open.length : -1;
      if (to < 0) return;
      event.preventDefault();
      event.stopPropagation();
      choose(open[to]);
    });
    show();
    return { list, buttons, show };
  }

  private rest(): HTMLElement {
    const body = make('div', 'prop-body');
    body.append(this.beamType(), this.check('rest/alignWithOtherRests', 'alignRests'));
    return this.section('rest', (state) => state.rest, body);
  }

  /** Item L10h5: a button that opens a properties dialog. */
  private opens(title: Word, code: string, enabled: Test = () => true): HTMLElement {
    const button = this.wide(title, () => this.host.action(code));
    button.dataset.do = code;
    this.updates.push((state) => (button.disabled = !enabled(state)));
    return button;
  }

  /** Item L10h5: the staff type changes (StaffTypeSettings.qml) and the instruments' names (InstrumentNameSettings.qml). */
  private staffSigns(): HTMLElement[] {
    const key = (name: string): string => `stafftype/${name}`;
    const pair = (...names: [string, Word, string, NumberSpec][]): HTMLElement =>
      this.row(...names.map(([name, title, unit, spec]) => this.number(key(name), title, unit, spec)));
    const whole = (min: number, max: number): NumberSpec => ({ min, max, step: 1, decimals: 0 });
    // (InstrumentNameSettingsModel::openStyleSettings: the text style of the name's kind)
    const styles = this.wide('styleSettings', () => this.host.textStyle(this.flag('instrumentname', 'short') ? 'instrument-name-short' : 'instrument-name-long'));
    styles.dataset.do = 'text-style';
    return [
      this.sign(
        'stafftype',
        'staffTypeChange',
        this.check(key('small'), 'cueSize'),
        pair(['yoffset', 'offset', word('sp'), { min: -20, max: 20, step: 0.25 }], ['mag', 'scale', '%', { min: 20, max: 400, step: 20 }]),
        pair(['lines', 'lineCount', '', whole(1, 14)], ['lineDistance', 'lineDistance', '', { min: 0, max: 3, step: 0.25 }]),
        pair(['stepOffset', 'stepOffset', '', whole(-8, 8)]),
        this.check(key('invisible'), 'invisibleLines'),
        this.color(key('color'), 'staffLineColor'),
        this.select(key('headScheme'), 'headScheme', HEAD_SCHEMES.map((name, at) => [at - 1, inLang(name)])),
        this.check(key('stemless'), 'stemless'),
        this.check(key('barlines'), 'showBarlines'),
        this.check(key('ledgerLines'), 'showLedgerLines'),
        this.check(key('clefs'), 'genClefs'),
        this.check(key('timeSigs'), 'genTimeSigs'),
        this.check(key('keySigs'), 'genKeySigs'),
      ),
      this.sign('instrumentname', 'instrumentNames', styles, this.opens('staffPartProperties', 'staff-properties')),
    ];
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
        this.opens('timeSigProperties', 'time-signature-properties', () => this.flag('time', 'scale')),
      ),
      ...this.staffSigns(),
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
        ...this.fretFrame(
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
      ),
      ...this.moreSigns(),
      this.chordSymbol(),
      this.fretDiagram(),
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

  /** Item L10h6: the ornaments, the ambituses, the images, the symbols, the bends and the tremolo bars. */
  private moreSigns(): HTMLElement[] {
    const sp = word('sp');
    const seconds: [number, string][] = [[1, word('autoDiatonic')], [3, word('minorSecond')], [2, word('majorSecond')], [4, word('augmentedSecond')]];
    const steps = (['unison', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'octave'] as const).map((name, at): [number, string] => [at, word(name)]);
    const tpcs = TPCS.map(([tpc, name]): [number, string] => [tpc, inLang(name)]);
    const ambitusNote = (title: Word, side: 'top' | 'bottom'): HTMLElement => {
      const key = `ambitus/${side}Octave`;
      const octave = this.numberField(key, { min: -1, max: 8, step: 1, decimals: 0 }, (next) => this.host.set(key, String(next)));
      octave.setAttribute('aria-label', word('octave'));
      return this.group(word(title), this.row(this.bareSelect(`ambitus/${side}Tpc`, title, tpcs), this.measured(octave, () => '')));
    };
    const match = this.wide('matchStaff', () => this.host.set('ambitus/update', '1'));
    match.dataset.do = 'ambitus-update';
    const perfect: Test = () => this.flag('ornament', 'perfect');
    const types = (list: [number, Word][], visible: Test): HTMLElement =>
      this.when(this.bareSelect('ornament/intervalType', 'interval', list.map(([type, name]) => [type, word(name)])), visible);
    const interval = this.row(
      types([[0, 'autoDiatonic'], [1, 'augmented'], [3, 'perfect'], [5, 'diminished']], perfect),
      types([[0, 'autoDiatonic'], [1, 'augmented'], [2, 'major'], [4, 'minor'], [5, 'diminished']], (state) => !perfect(state)),
      this.bareSelect('ornament/intervalStep', 'interval', steps),
    );
    const onFull: Test = () => this.flag('ornament', 'full');
    const imageSize = (key: string, title: Word): HTMLElement => {
      const input = this.numberField(key, {}, (next) => this.host.set(key, String(next)));
      return this.labelled(title, this.measured(input, () => word(this.value('image/sizeIsSpatium') === false ? 'mm' : 'sp')));
    };
    const size = make('div', 'prop-trio');
    size.append(
      imageSize('image/imageHeight', 'imageHeight'),
      this.toggle('lock', 'image/lockAspectRatio', (value) => value === 1, (value) => 1 - value),
      imageSize('image/imageWidth', 'imageWidth'),
    );
    return [
      this.sign(
        'ornament',
        'ornament',
        this.when(this.select('ornament/intervalAbove', 'intervalAbove', seconds), () => this.flag('ornament', 'above')),
        this.when(this.select('ornament/intervalBelow', 'intervalBelow', seconds), () => this.flag('ornament', 'below')),
        this.when(this.group(word('interval'), interval), onFull),
        this.select('ornament/ornamentShowAccidental', 'accidentalVisibility', [[0, word('default')], [1, word('anyAlteration')], [2, word('alwaysAccidental')]]),
        this.when(this.choice('ornament/ornamentShowCueNote', 'cueNote', [[0, word('auto')], [1, word('on')], [2, word('off')]]), onFull),
        this.choice('ornament/anchor', 'placement', [[2, word('auto')], [0, word('above')], [1, word('below')]]),
      ),
      this.sign(
        'ambitus',
        'ambitus',
        ambitusNote('topNote', 'top'),
        ambitusNote('bottomNote', 'bottom'),
        match,
        this.more(
          'showMore',
          this.choice('ambitus/mirror', 'direction', [[0, word('auto')], [1, word('left')], [2, word('right')]]),
          this.select('ambitus/head', 'headGroup', HEAD_GROUPS.map((name, at) => [at, inLang(name)])),
          this.select('ambitus/headType', 'headDuration', [
            [-1, word('auto')],
            [2, word('quarter')],
            [1, word('half')],
            [0, word('whole')],
            [3, word('brevis')],
          ]),
          this.number('ambitus/lineWidth', 'lineThickness', sp, { min: 0.1, max: 10, step: 0.1 }),
        ),
      ),
      this.sign(
        'image',
        'image',
        size,
        this.check('image/autoScale', 'scaleToFrame', false, () => this.value('image/imageFramed') === true),
        this.check('image/sizeIsSpatium', 'staffUnits'),
      ),
      this.sign(
        'symbol',
        'symbol',
        this.row(
          this.number('symbol/symbolsSize', 'scale', '%', { min: 0, max: 1000, step: 1, decimals: 0 }),
          this.number('symbol/symbolAngle', 'rotation', '°', { min: 0, max: 360, step: 1, decimals: 0, wrap: true }),
        ),
        this.symbolFont(),
      ),
      this.bend(),
      this.tremoloBar(),
    ];
  }

  /** SymbolSettings.qml's font: the score's music fonts, which the engine gives. */
  private symbolFont(): HTMLElement {
    const key = 'symbol/scoreFont';
    const select = document.createElement('select');
    select.dataset.prop = key;
    select.addEventListener('change', () => this.host.set(key, select.value));
    let names = '';
    this.updates.push((state) => {
      const list = state.symbolFonts.join('\n');
      if (list && list !== names) {
        names = list;
        select.replaceChildren(...state.symbolFonts.map((name) => new Option(name, name)));
      }
      const { value, enabled } = this.property(key);
      select.disabled = !enabled;
      select.value = typeof value === 'string' ? value : '';
    });
    return this.labelled('font', select);
  }

  private curveTexts(): ConstructorParameters<typeof BendCurve>[0] {
    return { names: [word('startPoint'), word('midpoint'), word('endPoint')], at: word('pointAt') };
  }

  /** BendSettings.qml. */
  private bend(): HTMLElement {
    const on = (name: 'hold' | 'showHold' | 'tabPos' | 'dip'): Test => (state) => !!state.bend?.[name];
    const curve = new BendCurve(this.curveTexts(), (text) => this.host.set('bend/curve', text));
    const title = make('span', 'prop-label');
    const canvas = make('div', 'prop-field');
    canvas.dataset.prop = 'bend/curve';
    canvas.append(title, curve.el);
    this.updates.push(({ bend }) => {
      if (!bend || bend.hold) return;
      title.textContent = word(bend.dive ? 'customizeDive' : 'customizeBend');
      curve.show(title.textContent, bend.curve, bend.dive);
    });
    return this.sign(
      'bend',
      'bend',
      this.when(this.choice('bend/direction', 'position', [[0, word('auto')], [1, word('above')], [2, word('below')]]), (state) => !state.bend?.tab && !state.bend?.dip),
      this.when(this.choice('bend/bendShowHoldLine', 'holdLine', [[0, word('auto')], [1, word('show')], [2, word('hide')]]), on('showHold')),
      this.when(this.choice('bend/guitarDipTremoloLine', 'tremoloLine', [[-1, word('none')], [0, word('normal')], [1, word('wide')]]), on('dip')),
      this.when(this.choice('bend/guitarDiveTabPos', 'tabLayout', [[0, word('auto')], [2, word('onStaff')], [1, word('aboveStaff')]]), on('tabPos')),
      this.when(this.choice('bend/lineStyle', 'lineStyle', [[0, word('lineNormal')], [1, word('lineDashed')], [2, word('lineDotted')]]), on('hold')),
      this.when(canvas, (state) => !!state.bend && !state.bend.hold),
    );
  }

  /** TremoloBarSettings.qml: one at a time. */
  private tremoloBar(): HTMLElement {
    const single: Test = () => this.flag('tremolobar', 'single');
    const said = make('span', 'prop-said');
    said.setAttribute('aria-live', 'polite');
    const key = 'tremolobar/tremoloBarCurve';
    const curve = new BarCurve(word('clickPoints'), this.curveTexts(), said, (text) => this.host.set(key, text));
    const canvas = make('div', 'prop-field');
    canvas.dataset.prop = key;
    canvas.append(make('span', 'prop-label', word('clickPoints')), curve.el, said);
    this.updates.push(() => {
      const { value, enabled } = this.property(key);
      curve.show(typeof value === 'string' ? value : '', enabled);
    });
    return this.sign(
      'tremolobar',
      'tremoloBar',
      this.when(
        this.select('tremolobar/tremoloBarType', 'tremoloBarType', [
          [0, word('dip')],
          [1, word('dive')],
          [2, word('releaseUp')],
          [3, word('invertedDip')],
          [4, word('return')],
          [5, word('releaseDown')],
          [6, word('custom')],
        ]),
        single,
      ),
      this.when(canvas, single),
      this.when(
        this.row(
          this.number('tremolobar/lineWidth', 'lineThickness', word('sp'), { min: 0.1, max: 10, step: 0.1 }),
          this.number('tremolobar/mag', 'scale', '', { min: 0.1, max: 5, step: 0.1 }),
        ),
        single,
      ),
      this.when(make('p', 'prop-note', word('severalTremoloBars')), () => !this.flag('tremolobar', 'single')),
    );
  }

  /** FretFrameSettings.qml: the chords of the frame, and the frame's own. */
  private fretFrame(...own: HTMLElement[]): HTMLElement[] {
    let tab: Word = 'chords';
    const frame = make('div', 'prop-body');
    frame.append(...own);
    const chords = this.frameChords();
    const { list } = this.tabs(
      word('fframe'),
      [['chords', chords], ['frame', frame]],
      () => tab,
      (name) => (tab = name),
    );
    return [list, chords, frame];
  }

  /** FretFrameChordsTab.qml: the chords in their order, each shown or not; the ones chosen move up or down. */
  private frameChords(): HTMLElement {
    const body = make('div', 'prop-body');
    const none = make('p', 'prop-note', word('noChords'));
    const list = make('ul', 'prop-chords');
    list.setAttribute('aria-label', word('chords'));
    /** The first and the last ones chosen, and the one the Shift key starts from. */
    let chosen: [number, number] | null = null;
    let anchor = 0;
    const buttons = make('div', 'prop-chord-buttons');
    const move = (title: Word, by: -1 | 1): HTMLButtonElement => {
      const button = this.button(word(title), () => {
        const count = this.state?.chords?.length ?? 0;
        if (!chosen || (by < 0 ? chosen[0] === 0 : chosen[1] === count - 1)) return;
        this.host.set(by < 0 ? 'fbox/chordsUp' : 'fbox/chordsDown', `${chosen[0]},${chosen[1] - chosen[0] + 1}`);
        chosen = [chosen[0] + by, chosen[1] + by];
        anchor += by;
      });
      button.dataset.do = by < 0 ? 'chords-up' : 'chords-down';
      return button;
    };
    const up = move('moveUp', -1);
    const down = move('moveDown', 1);
    const reset = this.button(word('resetChords'), () => this.host.set('fbox/chordsReset', '1'));
    reset.dataset.do = 'chords-reset';
    buttons.append(up, down, reset);
    const rows: { el: HTMLElement; name: HTMLButtonElement; eye: HTMLInputElement }[] = [];
    const paint = (): void => {
      const last = (this.state?.chords?.length ?? 0) - 1;
      for (const [at, { name }] of rows.entries()) name.setAttribute('aria-pressed', String(!!chosen && at >= chosen[0] && at <= chosen[1]));
      // (off without being disabled: the focus stays on the one pressed)
      up.setAttribute('aria-disabled', String(!chosen || chosen[0] === 0));
      down.setAttribute('aria-disabled', String(!chosen || chosen[1] >= last));
    };
    const row = (at: number): (typeof rows)[number] => {
      const el = make('li', '');
      const { el: label, input: eye } = this.box('');
      label.title = word('visible');
      eye.addEventListener('change', () => this.host.set('fbox/chordVisible', `${at},${eye.checked ? 1 : 0}`));
      const name = make('button', 'prop-chord');
      name.type = 'button';
      name.addEventListener('click', (event) => {
        if (event.shiftKey && chosen) chosen = [Math.min(anchor, at), Math.max(anchor, at)];
        else {
          chosen = [at, at];
          anchor = at;
        }
        paint();
      });
      el.append(label, name);
      return { el, name, eye };
    };
    this.updates.push(({ chords }) => {
      if (!chords) return;
      if (this.fresh || (chosen && chosen[1] >= chords.length)) chosen = null;
      none.hidden = chords.length > 0;
      list.hidden = buttons.hidden = chords.length === 0;
      while (rows.length > chords.length) rows.pop()!.el.remove();
      while (rows.length < chords.length) {
        rows.push(row(rows.length));
        list.append(rows[rows.length - 1].el);
      }
      for (const [at, { title, visible }] of chords.entries()) {
        rows[at].name.textContent = title;
        rows[at].eye.checked = visible;
        rows[at].eye.setAttribute('aria-label', `${word('visible')}: ${title}`);
      }
      reset.disabled = !this.property('fbox/fretFrameDiagramsOrder').modified && chords.every(({ visible }) => visible);
      paint();
    });
    body.append(buttons, list, none);
    return body;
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

  /** Item L10f: ChordSymbolSettings.qml. */
  private chordSymbol(): HTMLElement {
    const inScore: Test = () => !this.flag('harmony', 'fretBox');
    const diagram = this.wide('addDiagram', () => this.host.action('add-fretboard-diagram'));
    diagram.dataset.do = 'add-fretboard-diagram';
    // Item L55: the sound of all the chord symbols of the instrument, as in its settings in the Layout panel
    const picker = new ChordSoundPicker(this.host.sounds);
    picker.title.className = 'prop-label';
    const sound = make('div', 'prop-field');
    sound.append(picker.title, picker.button);
    this.updates.push(({ signs }) => {
      const parts = signs.harmony?.parts;
      sound.hidden = !Array.isArray(parts) || !parts.length;
      if (!sound.hidden) void picker.show(parts as string[]);
    });
    return this.sign(
      'harmony',
      'chordSymbol',
      this.when(this.choice('harmony/harmonyVoiceLiteral', 'interpretation', [[1, word('literal')], [0, word('jazz')]]), inScore),
      this.select('harmony/harmonyVoicing', 'voicing', [
        [0, word('auto')],
        [1, word('rootOnly')],
        [2, word('closeVoicing')],
        [3, word('dropTwo')],
        [4, word('sixNote')],
        [5, word('fourNote')],
        [6, word('threeNote')],
      ]),
      this.when(
        this.select('harmony/harmonyDuration', 'chordDuration', [[0, word('untilChord')], [1, word('untilMeasure')], [2, word('untilAttached')]]),
        inScore,
      ),
      sound,
      this.when(this.check('harmony/excludeVerticalAlign', 'excludeAlign'), inScore),
      this.when(this.check('harmony/harmonyDoNotStackModifiers', 'noStack'), () => this.flag('harmony', 'stack')),
      this.number('harmony/harmonyBassScale', 'bassScale', '%', { min: 0, max: 300, step: 1, decimals: 0 }),
      this.when(diagram, () => !this.flag('harmony', 'diagram')),
    );
  }

  /** Item L10f2: FretDiagramSettings.qml: the tabs General and Settings, and below them the diagram, its fingers and Clear. */
  private fretDiagram(): HTMLElement {
    const single: Test = (state) => !!state.fret;
    let tab: Word = 'general';
    /** How the diagram is edited: a barre, several dots on a string, and the kind of mark. */
    let mode: 'barre' | 'several' | null = null;
    let type = 0;

    const hint = make('p', 'prop-note');
    const said = make('span', 'prop-said');
    said.setAttribute('aria-live', 'polite');
    const canvas = new FretCanvas(word('fretDiagram'), said, (string, fret, shift, ctrl) => {
      const args = [string, fret, shift || mode === 'barre', ctrl || mode === 'several', type];
      this.host.set('fret/click', args.map(Number).join());
    });
    this.updates.push(({ fret }) => canvas.show(fret));

    const barre = this.box(word('barre'));
    const several = this.box(word('multipleDots'));
    const refresh = (): void => {
      barre.input.disabled = mode === 'several';
      several.input.disabled = mode === 'barre';
      hint.textContent = inLang(FRET_HINTS[mode ?? 'dots']);
      for (const input of marks.querySelectorAll('input')) input.disabled = mode === 'barre';
    };
    const switches = (box: ReturnType<Properties['box']>, name: 'barre' | 'several'): void => {
      box.input.dataset.fret = name;
      box.input.addEventListener('change', () => {
        mode = box.input.checked ? name : null;
        refresh();
      });
    };
    switches(barre, 'barre');
    switches(several, 'several');

    const list = make('div', 'prop-radios');
    const name = newId();
    for (const mark of FRET_MARKS) {
      const title = word((['normal', 'cross', 'square', 'triangle'] as const)[mark]);
      const label = document.createElement('label');
      label.title = title;
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = String(mark);
      input.checked = mark === type;
      input.setAttribute('aria-label', title);
      input.addEventListener('change', () => (type = mark));
      const drawing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      drawing.setAttribute('viewBox', '0 0 20 20');
      drawing.setAttribute('class', 'fret-icon');
      drawing.setAttribute('aria-hidden', 'true');
      drawing.append(fretMark(10, 10, mark, 14));
      label.append(input, drawing);
      list.append(label);
    }
    const marks = this.group(word('fretMark'), list, 'radiogroup');
    marks.dataset.fret = 'type';
    refresh();

    const modes = make('div', 'prop-checks');
    modes.append(barre.el, several.el);
    const general = make('div', 'prop-body');
    general.append(
      this.when(modes, single),
      this.when(marks, single),
      this.when(make('p', 'prop-note', word('severalDiagrams')), (state) => !state.fret),
    );
    const settings = make('div', 'prop-body');
    const whole = (min: number, max: number): NumberSpec => ({ min, max, step: 1, decimals: 0 });
    settings.append(
      this.row(
        this.number('fret/mag', 'scale', '%', whole(1, 300), () => !this.flag('fret', 'fretBox')),
        this.number('fret/strings', 'fretStrings', '', whole(1, 12)),
      ),
      this.row(this.number('fret/frets', 'visibleFrets', '', whole(1, 24)), this.number('fret/fretOffset', 'fretNumber', '', whole(1, 24))),
      this.check('fret/showNut', 'showNut'),
      this.choice('fret/orientation', 'orientation', [[0, word('vertical')], [1, word('horizontal')]]),
      this.choice('fret/placement', 'position', [[0, word('above')], [1, word('below')]]),
      this.check('fret/excludeVerticalAlign', 'excludeAlign'),
    );
    const tabs = this.tabs(
      word('fretDiagram'),
      [['general', general], ['settings', settings]],
      () => tab,
      (next) => (tab = next),
    );

    const clear = this.wide('clear', () => this.host.set('fret/clear', '1'));
    clear.dataset.do = 'fret-clear';
    const editor = make('div', 'prop-body prop-fret-editor');
    editor.append(hint, canvas.el, said, this.check('fret/fretShowFingering', 'showFingerings'), this.fretFingers(), clear);
    return this.sign('fret', 'fretDiagram', tabs.list, general, settings, this.when(editor, single));
  }

  /** Item L10f2: the fingers of a fretboard diagram, from the lowest string to the highest. */
  private fretFingers(): HTMLElement {
    const el = make('div', 'prop-fingers');
    let inputs: HTMLInputElement[] = [];
    const fingers = (): number[] => this.state?.fret?.fingers ?? [];
    const text = (at: number): string => {
      const finger = fingers()[at] ?? 0;
      return finger >= 1 && finger <= 5 ? String(finger) : '';
    };
    const field = (at: number): HTMLElement => {
      const label = make('label', 'prop-finger');
      const input = make('input', 'prop-text');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.autocomplete = 'off';
      input.placeholder = '–';
      input.setAttribute('aria-label', word('fingerFor').replace('%1', String(at + 1)));
      input.addEventListener('focus', () => input.select());
      input.addEventListener('change', () => {
        const typed = Math.trunc(Number(input.value));
        const finger = Number.isFinite(typed) ? Math.min(5, Math.max(0, typed)) : 0;
        const next = [...fingers()];
        if (finger === next[at]) input.value = text(at);
        else {
          next[at] = finger;
          this.host.set('fret/fretFingering', next.join());
        }
      });
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || input.value === text(at)) return;
        event.preventDefault();
        event.stopPropagation();
        input.value = text(at);
      });
      inputs[at] = input;
      label.append(make('span', '', String(at + 1)), input);
      return label;
    };
    let was: string[] = [];
    this.updates.push(({ fret }) => {
      el.hidden = !fret?.showFingers;
      if (!fret) return;
      if (inputs.length !== fret.fingers.length) {
        inputs = [];
        was = [];
        el.replaceChildren(...fret.fingers.map((_, at) => field(fret.fingers.length - 1 - at)));
      }
      for (const [at, input] of inputs.entries()) {
        const now = text(at);
        // (a finger being typed stays while the diagram's is the same)
        if (document.activeElement !== input || now !== was[at]) input.value = now;
        was[at] = now;
      }
    });
    return el;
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

  // --- Item L10h3: the lines, the slurs, the dynamics, the tempos and the lyrics

  private value(key: string): InspectorProperty['value'] {
    return this.property(key).value;
  }

  private lines(): HTMLElement[] {
    const sp = word('sp');
    const above: [number, string][] = [[0, word('above')], [1, word('below')]];
    const placement = (group: string): HTMLElement =>
      this.choice(`${group}/placement`, 'position', above, false, () => !this.flag(group, 'fixed'));
    const verse = (key: string): HTMLElement => this.number(key, 'verse', '', { min: 1, step: 1, decimals: 0 });
    const thickness = (group: string): HTMLElement => this.number(`${group}/lineWidth`, 'thickness', sp, { min: 0.01, max: 10, step: 0.01 });
    const tall: NumberSpec = { min: 0.1, max: 10, step: 0.1 };
    const snaps = (group: string): HTMLElement =>
      this.group(word('adjacentDynamics'), this.checks(this.check(`${group}/snapBefore`, 'snapPrevious'), this.check(`${group}/snapAfter`, 'snapNext')));
    // (LineStyleSection)
    const wavy = (): boolean => this.value('glissando/subtype') === 1;
    const tempo: NumberSpec = { min: 1, max: 999, step: 1 };
    return [
      this.slur('slur', 'slur'),
      this.slur('tie', 'tie'),
      this.slur('lv', 'laissezVibrer'),
      this.slur('partialtie', 'partialTie'),
      this.slur('hopo', 'hopo'),
      this.line('ottava', 'ottava', {
        before: [
          this.select('ottava/subtype', 'type', (['ottava8va', 'ottava8vb', 'ottava15ma', 'ottava15mb', 'ottava22ma', 'ottava22mb'] as const).map((name, at) => [at, word(name)])),
          this.check('ottava/numbersOnly', 'numbersOnly'),
        ],
        showLine: true,
        diagonal: true,
        start: null,
        end: HOOKS.filter(([type]) => type !== 3),
      }),
      this.line('hairpin', 'hairpin', {
        position: [...this.voices('hairpin'), snaps('hairpin')],
        before: [this.check('hairpin/hairpinCircledTip', 'nienteCircle')],
        after: [this.row(this.number('hairpin/hairpinHeight', 'height', sp, tall), this.number('hairpin/hairpinContHeight', 'newSystemHeight', sp, tall))],
        diagonal: true,
        start: null,
        end: null,
      }),
      this.line('cresc', 'crescendo', { position: [...this.voices('cresc'), snaps('cresc')], showLine: true }),
      this.line('dim', 'diminuendo', { position: [...this.voices('dim'), snaps('dim')], showLine: true }),
      this.line('pedal', 'pedal', {}),
      this.line('volta', 'volta', {
        before: [this.text('volta/endings', 'repeatList')],
        showLine: true,
        diagonal: true,
        start: null,
        end: [[0, 'voltaNormal'], [1, 'volta90']],
      }),
      this.line('tempochange', 'tempoChange', {
        position: [
          placement('tempochange'),
          this.group(word('adjacentTempo'), this.checks(this.check('tempochange/snapAfter', 'snapNext'))),
        ],
        showLine: true,
        diagonal: true,
      }),
      this.line('textline', 'textLine', { placement: true }),
      this.line('noteline', 'noteLine', { showLine: true }),
      this.sign(
        'glissando',
        'glissando',
        this.choice('glissando/subtype', 'lineType', [[0, word('straight')], [1, word('wavy')]]),
        thickness('glissando'),
        ...this.lineStyle('glissando', () => !wavy()),
        this.check('glissando/glissandoShowText', 'showText'),
        this.text('glissando/text', 'text'),
      ),
      this.sign(
        'vibrato',
        'vibrato',
        this.select('vibrato/subtype', 'type', (['vibrato', 'vibratoWide', 'vibratoSawtooth', 'vibratoSawtoothWide'] as const).map((name, at) => [at, word(name)])),
        placement('vibrato'),
      ),
      this.sign(
        'dynamic',
        'dynamics',
        this.number('dynamic/musicalSymbolsScale', 'scale', '%', { min: 0, max: 1000, step: 1, decimals: 0 }),
        this.check('dynamic/avoidBarLines', 'avoidBarlines'),
        ...this.voices('dynamic'),
        this.more(
          'showMore',
          this.choice('dynamic/centerOnNotehead', 'noteheadAlignment', [[1, word('centerOnNotehead')], [0, word('textCentering')]], true),
          ...this.frame('dynamic'),
        ),
      ),
      this.sign('expression', 'expression', this.check('expression/snapToDynamics', 'snapDynamics'), ...this.voices('expression')),
      this.sign(
        'tempo',
        'tempo',
        this.check('tempo/followText', 'followTempo'),
        this.number('tempo/tempo', 'overrideTempo', word('bpm'), tempo, () => this.value('tempo/followText') === false),
      ),
      ...(['atempo', 'tempoprimo'] as const).map((name) =>
        this.sign(
          name,
          name === 'atempo' ? 'aTempo' : 'tempoPrimo',
          this.check('tempo/followText', 'specificTempo', true),
          this.number('tempo/tempo', 'tempo', word('bpm'), tempo, () => this.value('tempo/followText') === false),
        ),
      ),
      this.sign('lyrics', 'lyrics', verse('lyrics/no'), this.check('lyrics/avoidBarLines', 'avoidBarlines')),
      this.sign('lyricsline', 'lyricsLine', thickness('lyricsline')),
      this.sign('partiallyrics', 'partialLyrics', thickness('partiallyrics'), verse('partiallyrics/no')),
      this.sign(
        'chordbracket',
        'chordBracket',
        this.choice('chordbracket/bracketRightSide', 'placement', [[0, word('leftSide')], [1, word('rightSide')]]),
        this.choice('chordbracket/bracketHookPos', 'hooks', [[0, word('both')], [1, word('above')], [2, word('below')]]),
        this.number('chordbracket/bracketHookLen', 'hookLength', sp, { min: 0.01, max: 10, step: 0.1 }),
      ),
    ];
  }

  private checks(...boxes: HTMLElement[]): HTMLElement {
    const el = make('div', '');
    el.append(...boxes);
    return el;
  }

  /** SlurAndTieSettings.qml. */
  private slur(group: string, title: Word): HTMLElement {
    const auto: [number, string] = [0, word('directionAuto')];
    return this.sign(
      group,
      title,
      this.when(
        this.select(`${group}/lineType`, 'style', [[0, word('slurNormal')], [3, word('slurWideDashed')], [2, word('slurDashed')], [1, word('slurDotted')]]),
        () => this.flag(group, 'style'),
      ),
      this.choice(`${group}/up`, 'position', [auto, [1, word('above')], [2, word('below')]]),
      this.when(
        this.choice(`${group}/tiePlacement`, group === 'lv' ? 'lvPlacement' : 'tiePlacement', [auto, [1, word('inside')], [2, word('outside')]]),
        () => this.flag(group, 'tie'),
      ),
      this.when(this.number(`${group}/minLength`, 'minimumLength', word('sp'), { min: 1, max: 10, step: 0.1 }), () => this.flag(group, 'length')),
    );
  }

  /** VoicesAndPositionSection.qml: whose the sign is (a voice: changeVoice), where, and whether between the staves. */
  private voices(group: string): HTMLElement[] {
    const key = `${group}/voiceAssignment`;
    const select = document.createElement('select');
    select.dataset.prop = key;
    const choices: Word[] = ['allInstrument', 'allStaff', 'voice1', 'voice2', 'voice3', 'voice4'];
    for (const [at, name] of choices.entries()) select.add(new Option(word(name), String(at)));
    select.addEventListener('change', () => {
      const chosen = Number(select.value);
      this.host.set(chosen < 2 ? key : `${group}/voice`, String(chosen < 2 ? chosen : chosen - 2));
    });
    this.updates.push(() => {
      const { value, enabled } = this.property(key);
      const voice = this.value(`${group}/voice`);
      select.disabled = !enabled;
      select.options[1].hidden = select.options[1].disabled = !this.flag(group, 'staves');
      select.value = value === 2 ? (typeof voice === 'number' ? String(voice + 2) : '') : value === null ? '' : String(value);
    });
    const between = this.choice(
      `${group}/centerBetweenStaves`,
      'centerStaves',
      [[0, word('auto')], [1, word('on')], [2, word('off')]],
      false,
      () => this.flag(group, 'centering'),
    );
    return [
      this.resettable(key, 'voiceAssignment', this.labelled('voiceAssignment', select)),
      this.choice(`${group}/direction`, 'position', [[0, word('directionAuto')], [1, word('above')], [2, word('below')]]),
      this.when(between, () => this.flag(group, 'staves')),
    ];
  }

  /** LineStyleSection: the line's style, and the dashes' length and gap when it has them. */
  private lineStyle(group: string, enabled: Test): HTMLElement[] {
    const key = `${group}/lineStyle`;
    const dash: NumberSpec = { min: 0.1, max: 100, step: 0.1 };
    return [
      this.when(this.choice(key, 'lineStyle', [[0, word('lineNormal')], [1, word('lineDashed')], [2, word('lineDotted')]], false, enabled), (state) => group !== 'glissando' || enabled(state)),
      this.when(
        this.row(this.number(`${group}/dashLineLength`, 'dash', '', dash, enabled), this.number(`${group}/dashGapLength`, 'gap', '', dash, enabled)),
        (state) => this.value(key) === 1 && (group !== 'glissando' || enabled(state)),
      ),
    ];
  }

  /** A line with text (LineSettings.qml, LineWithHooksCommonStyleSettings.qml and LineTextSettingsTab.qml). */
  private line(group: string, title: Word, spec: LineSpec): HTMLElement {
    const sp = word('sp');
    const visible: Test = () => this.value(`${group}/lineVisible`) === true;
    const style = make('div', 'prop-body');
    style.append(...(spec.before ?? []));
    const boxes: HTMLElement[] = [];
    if (spec.showLine) boxes.push(this.check(`${group}/lineVisible`, 'showLine'));
    if (spec.diagonal) boxes.push(this.check(`${group}/diagonal`, 'allowDiagonal'));
    if (boxes.length) style.append(this.checks(...boxes));
    style.append(...this.ends(group, spec, visible));
    style.append(
      ...this.lineStyle(group, visible),
      this.number(`${group}/lineWidth`, 'thickness', sp, { min: 0.01, max: 10, step: 0.01 }, visible),
      ...(spec.after ?? []),
    );
    if (spec.placement) {
      style.append(this.choice(`${group}/placement`, 'position', [[0, word('above')], [1, word('below')]], false, () => !this.flag(group, 'fixed')));
    }

    const texts = make('div', 'prop-body');
    const names = [['beginText', 'beginText'], ['continueText', 'continueText'], ['endText', 'endText']] as const;
    const written = (key: string): boolean => !!this.value(`${group}/${key}`);
    for (const [key, name] of names) {
      texts.append(
        this.text(`${group}/${key}`, name),
        this.point(`${group}/${key}Offset`, 'offset', () => (this.flag(group, 'mm') ? 'mm' : 'sp'), () => true, () => written(key)),
      );
    }
    texts.append(
      this.number(`${group}/gapBetweenTextAndLine`, 'textGap', sp, { min: 0, max: 100, step: 0.1 }, (state) => visible(state) && names.some(([key]) => written(key))),
    );

    const bodies: [Word, HTMLElement][] = [['style', style], ['text', texts]];
    if (spec.position) {
      const position = make('div', 'prop-body');
      position.append(...spec.position);
      bodies.unshift(['position', position]);
    }
    let tab = bodies[0][0];
    const { list } = this.tabs(word(title), bodies, () => tab, (name) => (tab = name));
    return this.sign(group, title, list, ...bodies.map(([, body]) => body));
  }

  /** The ends of a line: their hooks or arrows (HooksAndArrowsSection.qml), and the sizes of those it has. */
  private ends(group: string, spec: LineSpec, visible: Test): HTMLElement[] {
    const sp = word('sp');
    const named = (types: [number, Word][]): [number, string][] => types.map(([type, name]) => [type, word(name)]);
    const start = spec.start === undefined ? HOOKS : spec.start;
    const end = spec.end === undefined ? HOOKS : spec.end;
    const els: HTMLElement[] = [];
    if (start) els.push(this.select(`${group}/beginHookType`, 'lineStart', named(start), visible));
    if (end) {
      els.push(group === 'pedal' ? this.pedalEnd(named([end[0], [6, 'asterisk'], ...end.slice(1)])) : this.select(`${group}/endHookType`, 'lineEnd', named(end), visible));
    }
    const hook: NumberSpec = { min: -1000, max: 1000, step: 0.5 };
    const arrow: NumberSpec = { min: 0, max: 20, step: 0.1 };
    for (const [types, side, height, wide, hookHeight] of [
      [start, 'begin', 'startArrowHeight', 'startArrowWidth', 'startHookHeight'],
      [end, 'end', 'endArrowHeight', 'endArrowWidth', 'endHookHeight'],
    ] as const) {
      if (!types) continue;
      const type = (): number => Number(this.value(`${group}/${side}HookType`) ?? 0);
      els.push(
        this.when(this.number(`${group}/${side}HookHeight`, hookHeight, sp, hook, visible), () => type() >= 1 && type() <= 3),
        ...(['Line', 'Filled'] as const).map((kind, at) =>
          this.when(
            this.row(
              this.number(`${group}/${side}${kind}ArrowHeight`, height, sp, arrow, visible),
              this.number(`${group}/${side}${kind}ArrowWidth`, wide, sp, arrow, visible),
            ),
            () => type() === 4 + at,
          ),
        ),
      );
    }
    return els;
  }

  /** PedalSettingsModel's line type: the end's hook, or the asterisk (which hides the line, unless it is shown again). */
  private pedalEnd(choices: [number, string][]): HTMLElement {
    const type = (): number => Number(this.state?.signs.pedal?.lineType ?? -1);
    const select = document.createElement('select');
    select.dataset.prop = 'pedal/lineType';
    for (const [value, text] of choices) select.add(new Option(text, String(value)));
    select.addEventListener('change', () => this.host.set('pedal/lineType', select.value));
    this.updates.push(() => {
      select.disabled = !this.property('pedal/endHookType').enabled || (type() !== 6 && this.value('pedal/lineVisible') !== true);
      select.value = type() < 0 ? '' : String(type());
    });
    const el = make('div', 'prop-field');
    el.append(this.labelled('lineEnd', select), this.when(this.check('pedal/lineVisible', 'asteriskLine'), () => type() === 6));
    return el;
  }

  /** FrameSettings.qml: a text's frame. */
  private frame(group: string): HTMLElement[] {
    const sp = word('sp');
    const type = (): number => Number(this.value(`${group}/frameType`) ?? 0);
    const framed: Test = () => type() !== 0;
    return [
      this.choice(`${group}/frameType`, 'frame', [[0, word('frameNone')], [1, word('frameRectangle')], [2, word('frameCircle')]]),
      this.when(this.row(this.color(`${group}/frameFgColor`, 'border'), this.color(`${group}/frameBgColor`, 'fillColor')), framed),
      this.when(
        this.row(
          this.number(`${group}/frameWidth`, 'thickness', sp, { min: 0, max: 5, step: 0.1 }),
          this.number(`${group}/framePadding`, 'padding', sp, { min: 0, max: 5, step: 0.1 }),
        ),
        framed,
      ),
      this.when(this.number(`${group}/frameRound`, 'cornerRadius', '', { min: 0, max: 100, step: 1 }), () => type() === 1),
    ];
  }

  /** Item L10h3: the Text section (TextInspectorView.qml and, under "Show more", TextSettings.qml). */
  private textSection(): HTMLElement {
    const on = (name: keyof NonNullable<InspectorState['text']>): Test => (state) => !!state.text?.[name];
    const not = (name: keyof NonNullable<InspectorState['text']>): Test => (state) => !state.text?.[name];
    const styles = make('div', 'prop-grid');
    for (const [name, bit] of [['bold', 1], ['italic', 2], ['underline', 4], ['strike', 8]] as const) {
      styles.append(this.toggle(name, 'text/fontStyle', (value) => (value & bit) !== 0, (value) => value ^ bit));
    }
    const scripts = make('div', 'prop-grid');
    for (const [name, script] of [['subscript', 2], ['superscript', 1]] as const) {
      scripts.append(this.toggle(name, 'text/script', (value) => value === script, (value) => (value === script ? 0 : script)));
    }
    const sideways = this.radios(
      'text/position',
      'position',
      [[0, ''], [2, ''], [1, '']],
      true,
      () => {
        const value = this.value('text/position');
        return typeof value === 'number' ? value : null;
      },
      () => this.property('text/position').enabled,
    );
    const names = sideways.querySelectorAll('.prop-radios span');
    this.updates.push((state) => {
      const relative = state.text?.relative ?? 'note';
      const ways = { frame: ['leftFrame', 'centerFrame', 'rightFrame'], note: ['leftNote', 'centerNote', 'rightNote'], barline: ['leftBarline', 'centerBarline', 'rightBarline'] } as const;
      for (const [at, name] of ways[relative].entries()) names[at].textContent = word(name);
    });
    const special = this.button(word('specialCharacters'), () => this.host.specialCharacters());
    special.addEventListener('mousedown', (event) => event.preventDefault());
    this.updates.push((state) => (special.disabled = !state.text?.editing));
    const style = this.select('text/style', 'textStyle', TEXT_STYLES.map((name, at) => [at + 1, inLang(name)]));
    const options = [...style.querySelectorAll('option')];
    this.updates.push((state) => {
      // (the twelve of the user's, the last, by the names the score gives them)
      for (const [at, name] of (state.text?.userStyles ?? []).entries()) {
        const option = options[options.length - 12 + at];
        option.textContent = name || inLang(TEXT_STYLES[options.length - 12 + at]);
      }
    });
    const font = this.text('text/family', 'font');
    font.querySelector('input')!.setAttribute('list', 'text-fonts');
    const body = make('fieldset', 'prop-body prop-text-sec');
    body.setAttribute('aria-label', word('text'));
    body.append(
      this.row(font, this.number('text/size', 'size', 'pt', { min: 1, max: 99, step: 1, decimals: 1 })),
      this.group(word('style'), styles),
      this.choice('text/alignH', 'alignment', [[0, word('alignLeft')], [2, word('alignCenter')], [1, word('alignRight')], [3, word('justify')]], true, on('align')),
      this.choice('text/alignV', 'vertical', [[0, word('alignTop')], [1, word('alignMiddle')], [2, word('alignBottom')], [3, word('alignBaseline')]], true),
      sideways,
      special,
      // (the original's, for the staff texts; here for the system texts too, whose dialog is the same)
      this.when(this.opens('staffTextProperties', 'staff-text-properties'), on('properties')),
      this.more(
        'showMore',
        this.when(this.number('text/musicSymbolSize', 'symbolSize', 'pt', { min: 0, max: 1000, step: 1, decimals: 0 }), on('symbolSize')),
        this.when(this.number('text/musicalSymbolsScale', 'scale', '%', { min: 0, max: 1000, step: 1, decimals: 0 }), not('symbolSize')),
        this.check('text/sizeIsSpatiumDependent', 'scaleWithStaff'),
        this.when(scripts, not('harmony')),
        this.when(this.checked(this.frame('text')), not('dynamics')),
        this.when(this.number('text/textLineSpacing', 'lineSpacing', word('lines'), { min: 0, max: 10, step: 0.1 }), not('harmony')),
        this.when(style, not('dynamics')),
        this.when(
          this.choice('text/placement', 'position', [[0, word('above')], [1, word('below')]], false, not('fixed')),
          on('placement'),
        ),
      ),
    );
    this.updates.push((state) => (body.disabled = !state.text?.on));
    return this.section('text', (state) => !!state.text, body);
  }

  private checked(content: HTMLElement[]): HTMLElement {
    const el = make('div', 'prop-more-body prop-flat');
    el.append(...content);
    return el;
  }

  /** A button that stays pressed while the property's number says so. */
  private toggle(title: Word, key: string, pressed: (value: number) => boolean, next: (value: number) => number): HTMLElement {
    const now = (): number => Number(this.value(key) ?? 0);
    const button = this.button(word(title), () => this.host.set(key, String(next(now()))));
    button.classList.add('prop-toggle');
    button.dataset.toggle = title;
    // (the text being edited keeps the typing)
    button.addEventListener('mousedown', (event) => event.preventDefault());
    this.updates.push(() => {
      button.disabled = !this.property(key).enabled;
      button.setAttribute('aria-pressed', String(pressed(now())));
    });
    return button;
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

  /** Item L10j: a property's button beside its name (InspectorPropertyView): the reset's, or, of a property that a style
   *  of the score has, its menu's: "Reset" and "Save as default style for this score". */
  private resettable(key: string, title: Word, el: HTMLElement): HTMLElement {
    // (the ones of the desktop without it: showButton false)
    if (/^bracket\/|playCountCustomText$/.test(key)) return el;
    const wrap = make('div', 'prop-with');
    const reset = (): void => this.host.action('inspector-reset', key);
    const button = (icon: string, name: Word, popup: boolean): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'b ic prop-reset';
      b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${icon}" /></svg>`;
      b.title = word(name).replace('%1', word(title));
      b.setAttribute('aria-label', b.title);
      if (popup) b.setAttribute('aria-haspopup', 'menu');
      wrap.append(b);
      return b;
    };
    wrap.append(el);
    const undo = button('undo', 'resetNamed', false);
    undo.addEventListener('click', () => {
      reset();
      wrap.querySelector<HTMLElement>('input, select')?.focus();
    });
    const menu = button('more', 'menuFor', true);
    menuButton(menu, () => menu.title, (): MenuNode[] => {
      const { modified, value } = this.property(key);
      return [
        { label: word('reset'), disabled: !modified, run: reset },
        modified
          ? { label: word('saveAsDefault'), disabled: value === null, run: () => this.host.action('inspector-style', key) }
          : { label: word('isDefault'), disabled: true },
      ];
    });
    this.updates.push(() => {
      const { modified, styled, enabled } = this.property(key);
      undo.hidden = styled || !(key in this.state!.properties);
      undo.disabled = !enabled || !modified;
      menu.hidden = !styled;
      menu.disabled = !enabled;
    });
    return wrap;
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
    return this.resettable(key, title, this.radios(key, title, choices, column, value, (state) => this.property(key).enabled && enabled(state)));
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
    const select = this.bareSelect(key, title, choices, allowed);
    select.removeAttribute('aria-label');
    return this.resettable(key, title, this.labelled(title, select));
  }

  /** A list with its name for who does not see it. */
  private bareSelect(key: string, title: Word, choices: [number, string][], allowed: Test = () => true): HTMLSelectElement {
    const select = document.createElement('select');
    select.dataset.prop = key;
    select.setAttribute('aria-label', word(title));
    for (const [value, text] of choices) select.add(new Option(text, String(value)));
    select.addEventListener('change', () => this.host.set(key, select.value));
    this.updates.push((state) => {
      const { value, enabled } = this.property(key);
      select.disabled = !enabled || !allowed(state);
      // (nothing chosen when the elements differ, as the desktop's list)
      select.value = value === null ? '' : String(value);
    });
    return select;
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
    return this.resettable(key, title, this.labelled(title, input));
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
        const next = Number(input.value) + (event.key === 'ArrowUp' ? step : -step);
        input.value = inRange(spec.wrap && next > max() ? min : spec.wrap && next < min ? max() : next);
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
    return this.resettable(key, title, this.labelled(title, this.measured(input, () => unit)));
  }

  private measured(input: HTMLInputElement, unit: (state: InspectorState) => string): HTMLElement {
    const el = make('span', 'prop-num');
    const text = make('span', 'prop-unit');
    this.updates.push((state) => (text.textContent = unit(state)));
    el.append(input, text);
    return el;
  }

  /** OffsetSection: the two coordinates, in spaces or millimeters. */
  private point(key: string, title: Word, units: (state: InspectorState) => string, vertical: Test = () => true, enabled: Test = () => true): HTMLElement {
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
      this.updates.push((state) => (input.disabled ||= !enabled(state) || (axis === 1 && !vertical(state))));
      el.append(make('span', '', word(name)), this.measured(input, unit));
      return el;
    });
    return this.resettable(key, title, this.group(word(title), this.row(...fields)));
  }

  private color(key = 'color', title: Word = 'color'): HTMLElement {
    const field = colorField(word(title), false, (color) => this.host.set(key, color));
    field.input.dataset.prop = key;
    const mixed = make('span', 'prop-unit', '--');
    const line = make('span', 'prop-color');
    line.append(field.el, mixed);
    this.updates.push(() => {
      const { value, enabled } = this.property(key);
      field.show(typeof value === 'string' ? value : '#000000', enabled);
      mixed.hidden = !enabled || value !== null;
    });
    return this.resettable(key, title, this.labelled(title, line));
  }
}
