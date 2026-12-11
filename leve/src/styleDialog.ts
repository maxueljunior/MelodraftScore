// Format > Style (item L10j): the original's EditStyle. Its pages come as data read from the original's dialog
// (styleData.ts, tools/leve/style-pages.mjs), and are drawn here; each control changes one style of the score, shown in the
// score at once ("style-preview", levestyle.cpp: a command left open in the engine). OK does all that was done in the dialog
// as one action ("edit-style"), and Cancel takes it back.
import './styleDialog.css';
import { button, makeDialog } from './dialog';
import { asked, bare, check, make, newId, number, select, type NumberField, type PropertyDialogsHost } from './dialogFields';
import { lang, t } from './i18n';
import { STYLE_DIALOG, STYLE_MACROS, STYLE_OFFSETS, STYLE_PAGES, STYLE_TEXTS, STYLE_TEXT_STYLES, type StyleImage, type StyleNode, type StyleNumber } from './styleData';

export type StyleHost = Pick<PropertyDialogsHost, 'engine' | 'apply'>;

/** What the dialog starts from (leve::styleJson) */
interface StyleStart {
  style: string;
  defaults: string;
  part: boolean;
  fonts: [string, string][];
  tags: [string, string][];
}
type Values = Map<string, string>;

/** The page and the text style shown last (EditStyle's styleDialogLastPageIndex and styleDialogLastSubPageIndex) */
let lastPage = 'score';
let lastTextStyle = 'title';

const text = (at: number | string): string => (typeof at === 'number' ? STYLE_TEXTS[at][lang] : at);

/** The styles of more than one number (a point, a size, a color), with the names of their parts in a .mss file */
const PARTS = [['x', 'y'], ['w', 'h'], ['r', 'g', 'b', 'a']];
const parted = new Map<string, string[]>();

/** The styles of a .mss file: a point is "x,y", a size "w,h", a color "r,g,b,a", and the rest as the file writes it */
function stylesOf(xml: string): Values {
  const styles: Values = new Map();
  const root = new DOMParser().parseFromString(xml, 'application/xml').querySelector('Style');
  for (const el of root?.children ?? []) {
    const parts = PARTS.find(([first]) => el.hasAttribute(first));
    if (parts) parted.set(el.tagName, parts);
    styles.set(el.tagName, parts ? parts.map((part) => el.getAttribute(part)).join(',') : (el.textContent ?? ''));
  }
  return styles;
}

const escaped = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Whether two values are the same: numbers as numbers */
const same = (a: string, b: string): boolean => {
  if (a === b) return true;
  const [left, right] = [a.split(','), b.split(',')];
  return left.length === right.length && left.every((part, at) => part.trim() !== '' && right[at].trim() !== '' && Number(part) === Number(right[at]));
};

/** The reset buttons that put more than one style back (EditStyle's resetStyleValue and resetLyricsMaxDashCount) */
const RESET_WITH: Record<string, string[]> = {
  dynamicsHairpinVoiceBasedPlacement: ['dynamicsHairpinsAutoCenterOnGrandStaff', 'dynamicsHairpinsAboveForVocalStaves'],
  lyricsMaxDashCount: ['lyricsLimitDashCount'],
};

class StyleEditor {
  private values: Values;
  private readonly defaults: Values;
  private readonly updates: (() => void)[] = [];
  /** What was done in the dialog, in order (levestyle.h): of a style, only its last value */
  private done: { sid: string; what: string }[] = [];
  /** What is not in the preview yet */
  private waiting: string[] = [];
  private previewing: Promise<void> | null = null;
  /** "Automatically load style settings based on font": on as the dialog opens */
  private optimize = true;
  private readonly host: StyleHost;
  private readonly start: StyleStart;

  constructor(host: StyleHost, start: StyleStart) {
    this.host = host;
    this.start = start;
    this.values = stylesOf(start.style);
    this.defaults = stylesOf(start.defaults);
  }

  // --- The styles

  private value(sid: string): string {
    return this.values.get(sid) ?? '';
  }

  private is(sid: string, value: string): boolean {
    return this.value(sid) === value;
  }

  private isDefault(sid: string): boolean {
    return [sid, ...(RESET_WITH[sid] ?? [])].every((one) => same(this.value(one), this.defaults.get(one) ?? ''));
  }

  private record(sid: string, what: string): void {
    // (what is done to the whole style, with no `sid`, stays between what came before it and after)
    const barrier = this.done.map((one) => one.sid).lastIndexOf('');
    const before = sid ? this.done.findIndex((one, at) => at > barrier && one.sid === sid) : -1;
    if (before >= 0) this.done.splice(before, 1);
    this.done.push({ sid, what });
    this.waiting.push(what);
  }

  /** A style's value, without its consequences */
  private put(sid: string, value: string): void {
    if (same(this.value(sid), value)) return;
    const numbers = value.split(',');
    this.values.set(sid, value);
    this.record(sid, parted.has(sid) ? `V<${sid} ${parted.get(sid)!.map((part, at) => `${part}="${numbers[at]}"`).join(' ')}/>` : `V<${sid}>${escaped(value)}</${sid}>`);
  }

  /** A control's change (EditStyle::valueChanged) */
  private set(sid: string, value: string): void {
    // (lyricsDashMinLength <= lyricsDashMaxLength, and the systems' distances)
    const least = ({ lyricsDashMinLength: 'lyricsDashMaxLength', minSystemDistance: 'maxSystemDistance' } as Record<string, string>)[sid];
    const most = ({ lyricsDashMaxLength: 'lyricsDashMinLength', maxSystemDistance: 'minSystemDistance' } as Record<string, string>)[sid];
    let kept = value;
    if (least) kept = String(Math.min(Number(value), Number(this.value(least))));
    if (most) kept = String(Math.max(Number(value), Number(this.value(most))));
    const load = sid === 'musicalSymbolFont' && this.optimize;
    if (sid === 'musicalSymbolFont' && !this.is('dynamicsOverrideFont', '1')) this.put('dynamicsFont', kept);
    if (load) this.record('', `F ${kept}`);
    this.put(sid, kept);
    // (ChordSymbolsPageModel::setChordStyle)
    if (sid === 'chordStyle' && kept !== 'custom') {
      if (kept === 'legacy') this.put('chordBassNoteStagger', '0');
      this.put('chordDescriptionFile', `chords_${kept}.xml`);
    }
    if (sid === 'oldStyleMultiMeasureRests' && kept === '1') this.put('singleMeasureMMRestUseNormalRest', '1');
    this.changed();
    if (load) void this.reload();
  }

  private reset(sids: string[]): void {
    for (const one of sids.flatMap((sid) => [sid, ...(RESET_WITH[sid] ?? [])])) {
      this.values.set(one, this.defaults.get(one) ?? '');
      this.record(one, `D ${one}`);
    }
    this.changed();
  }

  resetAll(): void {
    this.record('', 'R');
    void this.reload();
  }

  applyToParts(): void {
    this.record('', 'P');
    void this.preview();
  }

  /** The controls as the styles are, and the score */
  private changed(): void {
    for (const update of this.updates) update();
    void this.preview();
  }

  /** The score with what was done, one request at a time */
  private async preview(): Promise<void> {
    while (this.previewing) await this.previewing;
    if (!this.waiting.length) return;
    const now = this.waiting.splice(0).join('\x1e');
    this.previewing = this.host.apply('style-preview', now).then(
      () => undefined,
      () => undefined,
    );
    await this.previewing;
    this.previewing = null;
  }

  /** The styles the engine changed itself */
  private async reload(): Promise<void> {
    await this.preview();
    const now = await asked<StyleStart>(this.host, 'edit-style');
    if (!now || this.waiting.length) return;
    this.values = stylesOf(now.style);
    for (const update of this.updates) update();
  }

  /** The dialog closed: with `ok`, all done as one action */
  async close(ok: boolean): Promise<void> {
    if (!this.done.length) return;
    this.waiting = [];
    while (this.previewing) await this.previewing;
    if (ok) await this.host.apply('edit-style', this.done.map(({ what }) => what).join('\x1e'));
    else await this.host.apply('style-preview', '');
  }

  // --- The pages

  /** Whether a control is off (EditStyle's enabled states) */
  private off(sid: string, value?: string): boolean {
    const line = sid.match(/^(ottava|pedal|textLine|systemTextLine)Dash/);
    if (line) return !this.is(`${line[1]}LineStyle`, 'dashed');
    switch (sid) {
      case 'swingRatio':
        return this.is('swingUnit', '');
      case 'singleMeasureMMRestUseNormalRest':
        return !this.is('minEmptyMeasures', '1') || (value === '0' && this.is('oldStyleMultiMeasureRests', '1'));
      case 'singleMeasureMMRestShowNumber':
        return !this.is('minEmptyMeasures', '1') || !this.is('singleMeasureMMRestUseNormalRest', '1');
      case 'mmRestReferenceWidth':
        return !this.is('mmRestConstantWidth', '1');
      case 'lyricsMaxDashCount':
        return !this.is('lyricsLimitDashCount', '1');
      case 'lyricsDashMaxDistance':
        return this.is('lyricsLimitDashCount', '1') && Number(this.value('lyricsMaxDashCount')) <= 1;
      case 'dynamicsHairpinsAboveForVocalStaves':
        return this.is('dynamicsHairpinVoiceBasedPlacement', '1');
      case 'chordBassNoteStagger':
        return this.is('chordStyle', 'legacy');
      case 'doubleBarlineBeforeKeySig':
      case 'doubleBarlineBeforeTimeSig':
        return !this.is('barlineBeforeSigChange', '1');
      default:
        return false;
    }
  }

  private bind(update: () => void): void {
    this.updates.push(update);
    update();
  }

  /** Whether the styles are so ("sid=value", "sid=value|value" or "sid!value", all of them) */
  private holds(cond: string[]): boolean {
    return cond.every((one) => {
      const [, sid, op, value] = one.match(/^(\w+)([=!])(.*)$/)!;
      return value.split('|').includes(this.value(sid)) === (op === '=');
    });
  }

  /** A control's line: the control with its name, and the reset button (`resets`: of the styles it puts back) */
  private row(sid: string, control: HTMLElement, label: string, resets: boolean | 1 | string[]): HTMLElement {
    // (one button for more than one style is the group's)
    const name = Array.isArray(resets) && this.code !== 'text-styles' ? this.title : label;
    const el = make('div', 'st-row');
    el.dataset.style = sid;
    const sids = Array.isArray(resets) ? resets : [sid];
    el.append(control);
    if (resets) {
      const back = button('', 'b ic st-reset');
      back.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-undo"/></svg>';
      back.title = STYLE_DIALOG.resetNamed[lang].replace('%1', name);
      back.setAttribute('aria-label', back.title);
      back.addEventListener('click', () => this.reset(sids));
      this.bind(() => {
        // (the one of the number of dashes is on with its number off)
        const off = sids.every((one) => this.isDefault(one)) || (sid !== 'lyricsMaxDashCount' && !Array.isArray(resets) && this.off(sid));
        // (the keys stay in the dialog)
        if (off && document.activeElement === back) el.querySelector<HTMLElement>('input:not(:disabled), select')?.focus();
        back.disabled = off;
      });
      el.append(back);
    }
    if (/^(ottava|pedal|textLine|systemTextLine)Dash/.test(sid)) this.bind(() => (el.hidden = this.off(sid)));
    return el;
  }

  private numberField(sid: string, name: string, spec: StyleNumber, now: () => number, put: (value: number) => void): NumberField {
    const field = number(now(), { min: spec.m, max: spec.M, step: spec.s, decimals: spec.d, unit: text(spec.u) }, put);
    field.input.setAttribute('aria-label', name);
    this.bind(() => {
      field.input.disabled = this.off(sid);
      const value = Number(now().toFixed(spec.d));
      const typed = field.input.value.trim();
      if (typed === '' || Number(typed) !== value) field.show(value);
    });
    return field;
  }

  private labelled(name: string, control: HTMLElement): HTMLElement {
    const el = make('div', `st-field${name ? '' : ' st-bare'}`);
    el.append(make('span', 'pd-label', name), control);
    return el;
  }

  /** The two numbers of a pair's style ("x,y"), each after its name */
  private pair(sid: string, name: string, parts: string[], spec: StyleNumber, put: (value: number, axis: number) => void): HTMLElement {
    const both = make('div', 'st-point');
    for (const [axis, part] of parts.entries()) {
      const field = this.numberField(
        sid,
        `${name}: ${part}`,
        spec,
        () => Number(this.value(sid).split(',')[axis] ?? 0),
        (value) => put(value, axis),
      );
      field.el.prepend(make('span', 'dlg-unit', part));
      both.append(field.el);
    }
    return both;
  }

  /** The place of something, by its style */
  private place(sid: string, name: string, spec: Partial<StyleNumber>, resets: boolean): HTMLElement {
    const both = this.pair(sid, name, ['X', 'Y'], { m: -999, M: 999.99, s: 0.5, d: 2, u: 'sp', ...spec }, (value, axis) => {
      const point = this.value(sid).split(',');
      point[axis] = String(value);
      this.set(sid, point.join(','));
    });
    return this.row(sid, this.labelled(name, both), name, resets);
  }

  private node(node: StyleNode, depth: number): HTMLElement {
    switch (node[0]) {
      case 'g':
        return this.group(node, depth);
      case 'w': {
        const [, kind, cond, nodes] = node;
        const el = make('fieldset', 'st-in');
        el.setAttribute('role', 'none');
        el.append(...nodes.map((one) => this.node(one, depth)));
        this.bind(() => (kind === 'v' ? (el.hidden = !this.holds(cond)) : (el.disabled = !this.holds(cond))));
        return el;
      }
      case 'i': {
        const el = make('img', 'st-image');
        el.alt = '';
        const shown = (image: StyleImage): string => (typeof image === 'string' ? image : shown(image[this.holds(image[0]) ? 1 : 2]));
        this.bind(() => {
          const src = `./style/${shown(node[1])}`;
          if (el.getAttribute('src') !== src) el.src = src;
        });
        return el;
      }
      case 'b': {
        const el = button(text(node[1]), 'btn st-edit-text');
        el.addEventListener('click', () => {
          const [, , to] = node;
          lastTextStyle = to.startsWith('@') ? (STYLE_TEXT_STYLES.find(([, written]) => this.is(to.slice(1), written))?.[0] ?? lastTextStyle) : to;
          this.showPage('text-styles');
        });
        return el;
      }
      case 'f': {
        const [, sid, label, opts] = node;
        const name = bare(text(label === '' ? this.before : label));
        const input = make('input', 'pd-text');
        input.type = 'text';
        input.setAttribute('aria-label', name);
        input.addEventListener('input', () => this.set(sid, input.value));
        this.bind(() => {
          if (input.value !== this.value(sid)) input.value = this.value(sid);
        });
        return this.row(sid, this.labelled(label === '' ? '' : name, input), name, !!opts.r);
      }
      case 't': {
        const el = make('p', 'dlg-text', text(node[1]));
        // (what "Based on voice" means: the only text that comes and goes)
        if (this.code === 'dynamics-hairpins') this.bind(() => (el.hidden = !this.is('dynamicsHairpinVoiceBasedPlacement', '0')));
        return el;
      }
      case 'n':
      case 'y': {
        const [kind, sid, label, spec] = node;
        // (the number beside a check box or a radio button is called as it)
        const name = bare(text(label === '' ? this.before : label));
        const scale = spec.p ? 100 : 1;
        const field = this.numberField(
          sid,
          name,
          spec,
          () => (kind === 'y' ? Number(this.value(sid).split(',')[1] ?? 0) : Number(this.value(sid)) * scale),
          (value) => this.set(sid, kind === 'y' ? `${spec.k ? this.value(sid).split(',')[0] : 0},${value}` : String(value / scale)),
        );
        if (spec.a !== undefined) field.el.append(make('span', 'dlg-unit', text(spec.a)));
        return this.row(sid, this.labelled(label === '' ? '' : name, field.el), name, spec.r ?? false);
      }
      case 'o': {
        const [, sid, label, opts] = node;
        const { m = -999, M = 999.99, s = 0.5 } = opts;
        return this.place(sid, bare(text(label)), { m, M, s }, !!opts.r);
      }
      case 'c': {
        const [, sid, label, opts] = node;
        this.before = label;
        const { el, input } = check(text(label), false, (on) => this.set(sid, on !== !!opts.i ? '1' : '0'));
        this.bind(() => {
          input.checked = this.is(sid, '1') !== !!opts.i;
          input.disabled = this.off(sid);
        });
        return this.row(sid, el, bare(text(label)), opts.r ?? false);
      }
      case 's': {
        const [, sid, label, list, opts] = node;
        const name = label === '' ? this.title : bare(text(label));
        const choices: [string, string][] =
          list === 'fonts'
            ? this.start.fonts.map(([font]) => [font, font])
            : list === 'textFonts'
              ? this.start.fonts.map(([font, family]) => [`${family} Text`, `${font} Text`])
              : list.map(([value, title]) => [value, text(title)]);
        const el = select(choices, this.value(sid), (value) => this.set(sid, value));
        el.setAttribute('aria-label', name);
        this.bind(() => {
          const now = this.value(sid).toLowerCase();
          el.value = choices.find(([value]) => value.toLowerCase() === now)?.[0] ?? '';
          el.disabled = this.off(sid);
        });
        return this.row(sid, this.labelled(label === '' ? '' : name, el), name, opts.r ?? false);
      }
      case 'r': {
        const [, sid, label, choices, opts] = node;
        const el = make('fieldset', 'st-radios');
        const name = label === '' ? this.title : bare(text(label));
        if (label === '') el.setAttribute('aria-label', name);
        else el.append(make('legend', 'pd-label', name));
        const group = newId();
        this.before = choices[choices.length - 1][1];
        for (const [value, title, off] of choices) {
          const one = make('label', 'dlg-check');
          const input = document.createElement('input');
          input.type = 'radio';
          input.name = group;
          input.value = value;
          input.addEventListener('change', () => this.set(sid, value));
          this.bind(() => {
            input.checked = this.is(sid, value);
            input.disabled = !!off || this.off(sid, value);
          });
          one.append(input, make('span', '', text(title)));
          el.append(one);
        }
        return this.row(sid, el, name, opts.r ?? false);
      }
      case 'x':
        return this.own(node);
    }
  }

  /** The page being drawn */
  private code = '';
  /** The group being drawn: what radio buttons with no name are called */
  private title = '';
  /** The check box or the radio button drawn last */
  private before: number | string = '';

  private group([, title, nodes, sid, on, kind]: Extract<StyleNode, ['g', ...unknown[]]>, depth: number): HTMLElement {
    const name = bare(text(title));
    const wrap = make(depth ? 'div' : 'section', depth ? 'st-group' : 'dlg-sec');
    const inside = make('fieldset', 'st-in');
    this.title = name;
    inside.append(...nodes.map((node) => this.node(node, depth + 1)));
    inside.setAttribute('aria-label', name);
    if (!sid || !on) {
      wrap.append(make(depth ? 'h4' : 'h3', '', name), inside);
      // (the ties' parentheses: off with ties and fret marks)
      if (sid === 'tieParen') this.bind(() => (inside.disabled = this.is('tabShowTiedFret', '0')));
      return wrap;
    }
    wrap.dataset.style = sid;
    const label = make('label', 'dlg-check st-switch');
    const input = document.createElement('input');
    input.type = kind === 'r' ? 'radio' : 'checkbox';
    if (kind === 'r') input.name = `st-${sid}`;
    input.addEventListener('change', () => this.set(sid, input.checked ? on : on === '1' ? '0' : '1'));
    label.append(input, make('span', '', name));
    this.bind(() => {
      input.checked = this.is(sid, on);
      inside.disabled = !input.checked;
    });
    wrap.append(label, inside);
    return wrap;
  }

  /** What has a drawing of its own */
  private own(node: Extract<StyleNode, ['x', ...unknown[]]>): HTMLElement {
    if (node[1] === 'optimize') return check(text(node[2]), this.optimize, (on) => (this.optimize = on)).el;
    if (node[1] === 'place') {
      // (the measure numbers', of the text style they have)
      const [, , which, label] = node;
      const below = which.endsWith('Below');
      const styles = Object.entries(STYLE_OFFSETS).map(([style, sid]): [string, string] => [style, below ? (style === 'measure_number_alternate' ? 'measureNumberAlternatePosBelow' : 'measureNumberPosBelow') : sid]);
      const el = make('div', '');
      const name = bare(text(label));
      const of = new Map<string, HTMLElement>();
      this.bind(() => {
        const sid = styles.find(([style]) => this.is('measureNumberTextStyle', style))?.[1] ?? which;
        let place = of.get(sid);
        if (!place) of.set(sid, (place = this.place(sid, name, { m: -100, M: 100, s: 0.1 }, true)));
        if (el.firstChild !== place) el.replaceChildren(place);
      });
      return el;
    }
    if (node[1] === 'preview') {
      // (how a fret number looks with its suffix)
      const [, , label, sid] = node;
      const el = make('p', 'dlg-text');
      this.bind(() => (el.textContent = `${text(label)} 3${this.value(sid)}`));
      return el;
    }
    if (node[1] === 'chords') return this.chordFile(node[2]);
    if (node[1] === 'textStyles') return this.textStyles(node[2]);
    if (node[1] === 'scale') {
      const [, , sid, lock, label] = node;
      const name = bare(text(label));
      const locked = (): boolean => this.is(lock, '1');
      const signs = [STYLE_DIALOG.width[lang], STYLE_DIALOG.height[lang]];
      const both = this.pair(sid, name, signs, { m: 1, M: 999, s: 0.25, d: 2, u: 'x' }, (value, axis) => {
        const size = this.value(sid).split(',').map((was, at) => (locked() || at === axis ? String(value) : was));
        this.set(sid, size.join(','));
      });
      const keep = check(STYLE_DIALOG.lock[lang], false, (on) => {
        if (on) this.put(sid, Array(2).fill(this.value(sid).split(',')[0]).join(','));
        this.set(lock, on ? '1' : '0');
      });
      this.bind(() => (keep.input.checked = locked()));
      both.classList.add('st-size');
      both.append(keep.el);
      return this.row(sid, this.labelled(name, both), name, false);
    }
    if (node[1] === 'headers') {
      const [, , which, pages, places] = node;
      const el = make('div', 'st-headers');
      const different = (): boolean => this.is(`${which.toLowerCase()}OddEven`, '1');
      for (const [row, page] of pages.entries()) {
        const line = make('div', 'st-header');
        const title = make('span', 'pd-label');
        line.append(title);
        for (const [column, place] of places.entries()) {
          const sid = `${row ? 'even' : 'odd'}${which}${'LCR'[column]}`;
          const field = make('label', 'st-place');
          const area = make('textarea', 'pd-text');
          area.rows = 3;
          area.dataset.style = sid;
          area.addEventListener('input', () => this.set(sid, area.value));
          field.append(make('span', 'dlg-unit', text(place)), area);
          line.append(field);
          this.bind(() => {
            if (area.value !== this.value(sid)) area.value = this.value(sid);
          });
        }
        // (with no different pages, the odd ones' are of both)
        this.bind(() => {
          title.textContent = row || different() ? text(page) : pages.map(text).join(' / ');
          line.hidden = !!row && !different();
        });
        el.append(line);
      }
      return el;
    }
    if (node[1] === 'tablature') {
      const [, , common, simple, rows] = node;
      const table = make('table', 'st-table');
      const head = table.createTHead().insertRow();
      for (const title of ['', text(common), text(simple)]) {
        const cell = make(title ? 'th' : 'td', '', title);
        if (title) cell.setAttribute('scope', 'col');
        head.append(cell);
      }
      const body = table.createTBody();
      for (const [title, ...sids] of rows) {
        const row = body.insertRow();
        const name = make('th', '', text(title));
        name.scope = 'row';
        row.append(name);
        for (const [at, sid] of sids.entries()) {
          const hit = make('label', 'pd-hit');
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.dataset.style = sid;
          input.setAttribute('aria-label', `${text(title)}: ${text(at ? simple : common)}`);
          input.addEventListener('change', () => this.set(sid, input.checked ? '1' : '0'));
          this.bind(() => (input.checked = this.is(sid, '1')));
          hit.append(input);
          row.insertCell().append(hit);
        }
      }
      return table;
    }
    const el = make('details', 'prefs-expand st-macros');
    el.append(
      make('summary', '', STYLE_DIALOG.macros[lang]),
      make('p', 'dlg-text', STYLE_DIALOG.macrosText[lang]),
      listOf(STYLE_MACROS.map(([name, what]) => [name, what[lang]])),
      // (the desktop writes some of its words in bold)
      make('p', 'dlg-text', STYLE_DIALOG.tags[lang].replace(/<\/?b>/g, '')),
      make('p', 'dlg-text', STYLE_DIALOG.tagsText[lang]),
      listOf(this.start.tags.map(([name, value]) => [name, value || '-'])),
    );
    return el;
  }

  /** ChordSymbolsPage.qml: the chord symbols' own file */
  private chordFile(sid: string): HTMLElement {
    const el = make('div', 'st-file');
    const name = make('output', 'st-file-name');
    const choose = button(STYLE_DIALOG.chooseFile[lang], 'btn');
    const error = make('p', 'st-error');
    error.setAttribute('role', 'alert');
    choose.addEventListener('click', async () => {
      const { pickChords } = await import('./styleFiles');
      const file = await pickChords();
      if (!file || !el.isConnected) return;
      const xml = new DOMParser().parseFromString(file.text, 'application/xml');
      const good = xml.querySelector('museScore > :is(font, token, chord, renderRoot)') && !xml.querySelector('parsererror');
      error.textContent = good ? '' : STYLE_DIALOG.notChords[lang];
      if (!good) return;
      const kept = file.name.replace(/[/\\]/g, '_');
      this.values.set(sid, `/chord-files/${kept}`);
      this.record(sid, `C ${kept}\n${file.text}`);
      this.changed();
    });
    this.bind(() => {
      const now = this.value(sid);
      name.textContent = /^chords_(std|jazz|legacy)\.xml$/.test(now) ? STYLE_DIALOG.noFile[lang] : (now.split(/[/\\]/).pop() ?? '');
    });
    el.append(this.labelled(STYLE_DIALOG.chordFile[lang], name), choose, error);
    return el;
  }

  /** A style's color, with its reset button */
  private color(sid: string, name: string): HTMLElement {
    const input = make('input', 'pd-color');
    input.type = 'color';
    input.setAttribute('aria-label', name);
    const none = make('span', 'dlg-unit', STYLE_DIALOG.transparent[lang]);
    const line = make('span', 'st-color');
    line.append(input, none);
    // (the browser's chooser has no transparency: the color keeps the one it had, unless that hides it)
    input.addEventListener('input', () => {
      const alpha = this.value(sid).split(',')[3] ?? '255';
      const numbers = [1, 3, 5].map((at) => Number.parseInt(input.value.slice(at, at + 2), 16));
      this.set(sid, [...numbers, alpha === '0' ? '255' : alpha].join(','));
    });
    this.bind(() => {
      const [r, g, b, a] = this.value(sid).split(',').map(Number);
      input.value = `#${[r, g, b].map((one) => (one || 0).toString(16).padStart(2, '0')).join('')}`;
      none.hidden = a !== 0;
    });
    return this.row(sid, this.labelled(name, line), name, true);
  }

  /** The text styles' page: the one chosen in a list, and its properties (EditStyle::textStyleChanged) */
  private textStyles(titles: Extract<StyleNode, ['x', 'textStyles', unknown]>[2]): HTMLElement {
    const el = make('div', 'st-text');
    const named = (key: keyof typeof titles): string => bare(text(titles[key]));
    // (the user's twelve by the names the score gives them)
    const userName = (code: string): string => (code.startsWith('user') ? `${code}Name` : '');
    const title = ([code, , at]: (typeof STYLE_TEXT_STYLES)[number]): string => this.value(userName(code)) || text(at);
    const chooser = select(
      STYLE_TEXT_STYLES.map((style) => [style[0], title(style)]),
      lastTextStyle,
      (code) => {
        lastTextStyle = code;
        this.showPage('text-styles');
        document.querySelector<HTMLElement>('#style-dlg .st-text > .pd-row select')?.focus();
      },
    );
    this.bind(() => STYLE_TEXT_STYLES.forEach((style, at) => (chooser.options[at].text = title(style))));
    const chosen = make('label', 'pd-row');
    chosen.append(make('span', 'pd-label', STYLE_DIALOG.textStyle[lang]), chooser);
    el.append(chosen);

    const style = STYLE_TEXT_STYLES.find(([code]) => code === lastTextStyle) ?? STYLE_TEXT_STYLES[0];
    const [font, size, lines, follow, bits, color, align, offset, frame, padding, width, round, border, fill, scale, symbolSize, position] = style[3].split(' ');
    const numeric = (sid: string, key: keyof typeof titles, spec: Partial<StyleNumber>): HTMLElement =>
      this.node(['n', sid, titles[key], { m: 0, M: 99.99, s: 1, d: 2, u: '', r: 1, ...spec }], 1);
    const li = STYLE_DIALOG.lines[lang];

    const user = userName(style[0]);
    if (user) {
      const row = this.node(['f', user, titles.name, { r: 1 }], 1);
      row.querySelector('input')!.placeholder = text(style[2]);
      el.append(row);
    }
    const family = make('input', 'pd-text');
    family.type = 'text';
    family.setAttribute('list', 'text-fonts');
    family.setAttribute('aria-label', named('font'));
    family.addEventListener('change', () => {
      if (family.value.trim()) this.set(font, family.value.trim());
      else family.value = this.value(font);
    });
    this.bind(() => (family.value = this.value(font)));
    el.append(
      this.row(font, this.labelled(named('font'), family), named('font'), true),
      numeric(size, 'size', { m: 1, u: 'pt' }),
      // (the desktop leaves there what the style before had, and does nothing with it)
      ...(lines === '-' ? [] : [numeric(lines, 'lines', { s: 0.1, u: li })]),
      this.node(['c', follow, titles.follow, { r: 1 }], 1),
    );
    if (style[0] === 'tuplet') el.append(this.node(['c', 'tupletUseSymbols', titles.tuplet, { r: 1 }], 1));
    const symbols = make('section', 'dlg-sec');
    symbols.append(make('h3', '', named('symbols')), numeric(scale, 'scale', { M: 1000, d: 0, u: '%', p: 1 }), numeric(symbolSize, 'symbolSize', { m: 1, u: 'pt' }));

    const toggles = make('div', 'st-toggles');
    for (const [bit, icon, name] of [[1, 'bold', 'bold'], [2, 'italic', 'italic'], [4, 'under', 'underline'], [8, 'strike', 'strike']] as const) {
      const toggle = button('', 'b ic');
      toggle.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${icon}"/></svg>`;
      toggle.title = STYLE_DIALOG[name][lang];
      toggle.setAttribute('aria-label', toggle.title);
      toggle.addEventListener('click', () => this.set(bits, String(Number(this.value(bits)) ^ bit)));
      this.bind(() => toggle.setAttribute('aria-pressed', String((Number(this.value(bits)) & bit) !== 0)));
      toggles.append(toggle);
    }
    toggles.setAttribute('role', 'group');
    toggles.setAttribute('aria-label', named('style'));

    // (the text's place in its own box, and the box's beside the note: AlignSelect)
    const aligns = make('div', 'st-aligns');
    const alignment = (axis: number, choices: [string, keyof typeof STYLE_DIALOG][]): void => {
      const list = select(choices.map(([value, name]) => [value, STYLE_DIALOG[name][lang]]), '', (value) => {
        if (axis > 1) this.set(position, value);
        else this.set(align, this.value(align).split(',').map((was, at) => (at === axis ? value : was)).join(','));
      });
      list.setAttribute('aria-label', `${named('align')} ${axis + 1}`);
      this.bind(() => (list.value = axis > 1 ? this.value(position) : this.value(align).split(',')[axis]));
      aligns.append(list);
    };
    alignment(0, [['left', 'alignLeft'], ['center', 'alignCenter'], ['right', 'alignRight'], ['justify', 'justify']]);
    alignment(1, [['top', 'alignTop'], ['center', 'alignMiddle'], ['bottom', 'alignBottom'], ['baseline', 'alignBaseline']]);
    if (position !== '-') alignment(2, [['left', 'placeLeft'], ['center', 'placeCenter'], ['right', 'placeRight']]);

    const alignRow = this.labelled(named('align'), aligns);
    alignRow.classList.add('st-tall');
    const place = this.place(offset, named('offset'), {}, true);
    this.bind(() => {
      const unit = STYLE_DIALOG[this.is(follow, '1') ? 'spaces' : 'millimetres'][lang];
      for (const one of place.querySelectorAll('.dlg-unit:last-child')) one.textContent = unit;
    });

    const frames = select([['0', named('none')], ['1', named('rectangle')], ['2', named('circle')]], this.value(frame), (value) => this.set(frame, value));
    frames.setAttribute('aria-label', named('frame'));
    this.bind(() => (frames.value = this.value(frame)));
    const framed = make('fieldset', 'st-in');
    framed.setAttribute('role', 'none');
    framed.append(
      this.color(border, named('border')),
      this.color(fill, named('fill')),
      numeric(width, 'width', { s: 0.1, u: 'sp' }),
      numeric(padding, 'padding', { s: 0.1, u: 'sp' }),
      numeric(round, 'round', { s: 0.1, u: 'sp' }),
    );
    this.bind(() => (framed.disabled = this.is(frame, '0')));
    const look = make('section', 'dlg-sec');
    look.append(
      this.row(bits, this.labelled(named('style'), toggles), named('style'), true),
      this.row(align, alignRow, named('align'), position === '-' ? true : [align, position]),
      this.color(color, named('color')),
      place,
      this.row(frame, this.labelled(named('frame'), frames), named('frame'), true),
      framed,
    );
    el.append(symbols, look);
    return el;
  }

  /** Another page, from a button of this one (the dialog's) */
  showPage: (code: string) => void = () => {};

  page(code: string): HTMLElement {
    // (the controls of the page before are gone)
    this.updates.length = 0;
    const el = make('div', 'st-page');
    const page = STYLE_PAGES.find((one) => one.code === code);
    this.code = code;
    this.title = page ? text(page.title) : '';
    for (const node of page?.nodes ?? []) el.append(this.node(node, 0));
    return el;
  }
}

function listOf(entries: [string, string][]): HTMLElement {
  const list = make('dl', 'st-list');
  for (const [name, value] of entries) list.append(make('dt', '', name), make('dd', '', value));
  return list;
}

export async function openStyleDialog(host: StyleHost, page = lastPage, textStyle = lastTextStyle): Promise<void> {
  if (document.querySelector('#style-dlg')) return;
  const start = await asked<StyleStart>(host, 'edit-style');
  if (!start) return;
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  lastTextStyle = textStyle;
  const editor = new StyleEditor(host, start);
  const dialog = makeDialog('style-dlg', STYLE_DIALOG.title[lang]);
  dialog.el.classList.add('pd');
  dialog.body.classList.add('prefs-body');

  const nav = make('div', 'prefs-nav');
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-orientation', 'vertical');
  nav.setAttribute('aria-label', STYLE_DIALOG.title[lang]);
  const panel = make('div', 'prefs-main');
  panel.id = newId();
  panel.setAttribute('role', 'tabpanel');
  panel.tabIndex = -1;
  // (a phone has the pages in a list)
  const short = select(
    STYLE_PAGES.map(({ code, title }) => [code, text(title)]),
    page,
    (code) => show(code),
  );
  short.classList.add('st-pages');
  short.setAttribute('aria-label', STYLE_DIALOG.title[lang]);
  const tabs = STYLE_PAGES.map(({ code, title }) => {
    const tab = button(text(title), 'prefs-tab');
    tab.id = newId();
    tab.dataset.page = code;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    tab.addEventListener('click', () => show(code));
    return tab;
  });
  const show = (code: string, focus = false): void => {
    const found = STYLE_PAGES.find((one) => one.code === code) ?? STYLE_PAGES[0];
    lastPage = found.code;
    for (const tab of tabs) {
      const chosen = tab.dataset.page === found.code;
      tab.setAttribute('aria-selected', String(chosen));
      tab.tabIndex = chosen ? 0 : -1;
      if (!chosen) continue;
      panel.setAttribute('aria-labelledby', tab.id);
      if (focus) tab.focus();
      tab.scrollIntoView({ block: 'nearest' });
    }
    short.value = found.code;
    panel.replaceChildren(editor.page(found.code));
    panel.scrollTop = 0;
  };
  editor.showPage = (code) => show(code, true);
  nav.addEventListener('keydown', (event) => {
    const open = STYLE_PAGES.map(({ code }) => code);
    const at = open.indexOf(lastPage);
    const to: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: open.length - 1 };
    if (!(event.key in to)) return;
    event.preventDefault();
    show(open[Math.min(open.length - 1, Math.max(0, to[event.key]))], true);
  });
  nav.append(...tabs);
  const layout = make('div', 'prefs');
  layout.append(nav, short, panel);
  dialog.body.append(layout);

  const resetAll = button(STYLE_DIALOG.resetAll[lang], 'btn dlg-left');
  resetAll.addEventListener('click', () => editor.resetAll());
  dialog.foot.append(resetAll);
  if (start.part) {
    const parts = button(STYLE_DIALOG.applyParts[lang], 'btn');
    parts.addEventListener('click', () => editor.applyToParts());
    dialog.foot.append(parts);
  }
  const ok = button(t('ok'), 'btn primary');
  let kept = false;
  ok.addEventListener('click', () => {
    kept = true;
    dialog.el.close();
  });
  dialog.foot.append(dialog.cancel, ok);
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    void editor.close(kept);
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  show(page, true);
}
