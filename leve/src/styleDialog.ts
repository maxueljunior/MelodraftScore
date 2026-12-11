// Format > Style (item L10j): the original's EditStyle. Its pages come as data read from the original's dialog
// (styleData.ts, tools/leve/style-pages.mjs), and are drawn here; each control changes one style of the score, shown in the
// score at once ("style-preview", levestyle.cpp: a command left open in the engine). OK does all that was done in the dialog
// as one action ("edit-style"), and Cancel takes it back.
import './styleDialog.css';
import { button, makeDialog } from './dialog';
import { asked, bare, check, make, newId, number, select, type NumberField, type PropertyDialogsHost } from './dialogFields';
import { lang, t } from './i18n';
import { STYLE_DIALOG, STYLE_MACROS, STYLE_OFFSETS, STYLE_PAGES, STYLE_TEXTS, type StyleImage, type StyleNode, type StyleNumber } from './styleData';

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

/** The page shown last (EditStyle's styleDialogLastPageIndex) */
let lastPage = 'score';

const text = (at: number | string): string => (typeof at === 'number' ? STYLE_TEXTS[at][lang] : at);

/** The styles that are a pair, with the names of its two parts in a .mss file */
const pairs = new Map<string, [string, string]>();

/** The styles of a .mss file: a point is "x,y", a size "w,h", and the rest as the file writes it */
function stylesOf(xml: string): Values {
  const styles: Values = new Map();
  const root = new DOMParser().parseFromString(xml, 'application/xml').querySelector('Style');
  for (const el of root?.children ?? []) {
    const parts: [string, string] | null = el.hasAttribute('x') ? ['x', 'y'] : el.hasAttribute('w') ? ['w', 'h'] : null;
    if (parts) pairs.set(el.tagName, parts);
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
    const pair = pairs.get(sid);
    const [first, second] = value.split(',');
    this.values.set(sid, value);
    this.record(sid, pair ? `V<${sid} ${pair[0]}="${first}" ${pair[1]}="${second}"/>` : `V<${sid}>${escaped(value)}</${sid}>`);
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

  /** Whether the styles are so ("sid=value" or "sid!value", all of them) */
  private holds(cond: string[]): boolean {
    return cond.every((one) => {
      const [, sid, op, value] = one.match(/^(\w+)([=!])(.*)$/)!;
      return this.is(sid, value) === (op === '=');
    });
  }

  /** A control's line: the control with its name, and the reset button (`resets`: of the styles it puts back) */
  private row(sid: string, control: HTMLElement, name: string, resets: boolean | string[]): HTMLElement {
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
        const off = sids.every((one) => this.isDefault(one)) || (sid !== 'lyricsMaxDashCount' && this.off(sid));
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
    const el = make('div', 'st-field');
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
        // (the text styles' page is item L10j3's)
        const el = button(text(node[1]), 'btn st-edit-text');
        el.setAttribute('aria-disabled', 'true');
        el.title = t('notYet');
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
        return this.row(sid, this.labelled(label === '' ? '' : name, field.el), name, !!spec.r);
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
        return this.row(sid, el, bare(text(label)), !!opts.r);
      }
      case 's': {
        const [, sid, label, list, opts] = node;
        const name = bare(text(label));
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
        return this.row(sid, this.labelled(name, el), name, !!opts.r);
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
        return this.row(sid, el, name, Array.isArray(opts.r) ? opts.r : !!opts.r);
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
    const name = text(title);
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

export async function openStyleDialog(host: StyleHost, page = lastPage): Promise<void> {
  if (document.querySelector('#style-dlg')) return;
  const start = await asked<StyleStart>(host, 'edit-style');
  if (!start) return;
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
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
    STYLE_PAGES.map(({ code, title, nodes }) => [code, nodes ? text(title) : t('notYetOf', text(title))]),
    page,
    (code) => show(code),
  );
  short.classList.add('st-pages');
  short.setAttribute('aria-label', STYLE_DIALOG.title[lang]);
  for (const [at, { nodes }] of STYLE_PAGES.entries()) short.options[at].disabled = !nodes;
  const tabs = STYLE_PAGES.map(({ code, title, nodes }) => {
    const tab = button(text(title), 'prefs-tab');
    tab.id = newId();
    tab.dataset.page = code;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    if (!nodes) {
      tab.setAttribute('aria-disabled', 'true');
      tab.title = t('notYet');
    }
    tab.addEventListener('click', () => {
      if (nodes) show(code);
    });
    return tab;
  });
  const show = (code: string, focus = false): void => {
    const found = STYLE_PAGES.find((one) => one.code === code && one.nodes) ?? STYLE_PAGES[0];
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
  nav.addEventListener('keydown', (event) => {
    const open = STYLE_PAGES.filter(({ nodes }) => nodes).map(({ code }) => code);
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
