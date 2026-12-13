// Item L10k: Format > Page settings and Format > Measures per system, downloaded when first used.
// - Page settings (the desktop's PageSettings, musescore://notation/pagesettings): each field changes the score's page
//   styles at once, shown in the score ("page-preview", levestyle.cpp: a command left open in the engine, "Edit page
//   settings"); OK keeps all that was done as one action ("page-settings") and Cancel takes it back. What each field does
//   is PageSettings' own, handler by handler, in inches inside and in the unit chosen on screen; as there, Enter in a
//   field only sets it.
// - Measures per system (BreaksDialog, musescore://notation/breaks): the engine selected the whole score as it opened,
//   without a range ("measures-per-system" with no args); OK is "interval <n>", "lock" or "remove".
import './propertyDialogs.css';
import './layoutDialogs.css';
import { button, makeDialog } from './dialog';
import { asked, check, group, make, newId, open, type PropertyDialogsHost } from './dialogFields';
import { lang, t } from './i18n';
import { CUSTOM, PAGE_SIZES } from './pageSizeData';
import { PROPERTY_DIALOGS } from './propertyDialogsData';

export type LayoutHost = Pick<PropertyDialogsHost, 'engine' | 'apply'>;

/** What Page settings starts from (leve::pageSettingsJson) */
interface PageStart {
  values: Record<PageStyle, number | boolean>;
  offset: number;
  dpi: number;
  inch: number;
}
type PageStyle =
  | 'pageWidth'
  | 'pageHeight'
  | 'pagePrintableWidth'
  | 'pageEvenTopMargin'
  | 'pageEvenBottomMargin'
  | 'pageEvenLeftMargin'
  | 'pageOddTopMargin'
  | 'pageOddBottomMargin'
  | 'pageOddLeftMargin'
  | 'pageTwosided'
  | 'spatium';

/** The unit chosen (NotationConfiguration::metricUnit): kept on this device; by default the system's, as QLocale's
 *  measurementSystem (the United States, Liberia and Myanmar measure in inches) */
const UNIT_KEY = 'leve.metricUnit';
function metricUnit(): boolean {
  const kept = localStorage.getItem(UNIT_KEY);
  if (kept !== null) return kept === '1';
  const region = (navigator.languages?.[0] ?? navigator.language ?? '').split('-')[1]?.toUpperCase();
  return !['US', 'LR', 'MM'].includes(region ?? '');
}

/** A spin box as the desktop's QDoubleSpinBox with keyboardTracking off: a value typed is set when the field is left or
 *  with Enter, the arrows step it, it is kept in its range and rounded to its decimals; `changed` hears only a new value,
 *  and not one set by the dialog itself */
interface Spin {
  el: HTMLElement;
  input: HTMLInputElement;
  value: number;
  max: number;
  /** Sets the value, rounded and in range, without `changed` (QSignalBlocker) */
  put(value: number): void;
  /** Sets it as the user would: `changed` hears it when it is new */
  set(value: number): void;
  unit(text: string, step: number): void;
}
function spin({ min, max, decimals, step = 1 }: { min: number; max: number; decimals: number; step?: number }, changed: (value: number) => void): Spin {
  const el = make('span', 'dlg-num');
  const input = document.createElement('input');
  input.type = 'number';
  input.step = 'any';
  input.id = newId();
  // (the unit after the field is said with it)
  const suffix = make('span', 'dlg-unit');
  suffix.id = newId();
  input.setAttribute('aria-describedby', suffix.id);
  el.append(input, suffix);
  let stepBy = step;
  const field: Spin = {
    el,
    input,
    value: 0,
    max,
    put(next) {
      field.value = Math.min(field.max, Math.max(min, Number(next.toFixed(decimals))));
      input.value = String(field.value);
    },
    set(next) {
      const before = field.value;
      field.put(next);
      if (field.value !== before) changed(field.value);
    },
    unit(text, by) {
      suffix.textContent = text;
      stepBy = by;
    },
  };
  const commit = (): void => {
    const typed = Number(input.value);
    if (input.value.trim() === '' || !Number.isFinite(typed)) field.put(field.value);
    else field.set(typed);
  };
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      // (PageSettings::keyPressEvent: Enter does not close the dialog; the field takes what was typed)
      event.preventDefault();
      commit();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      field.set(field.value + (event.key === 'ArrowUp' ? stepBy : -stepBy));
    }
  });
  return field;
}

const text = (key: keyof typeof PROPERTY_DIALOGS): string => PROPERTY_DIALOGS[key][lang].trim();

/** QPageSize::id(size, Inch, FuzzyOrientationMatch): the standard size the page is, or Custom */
function pageSizeOf(width: number, height: number): number {
  const exact = PAGE_SIZES.findIndex(([, w, h]) => w === width && h === height);
  if (exact >= 0) return exact;
  const [w, h] = [Math.round(width * 72), Math.round(height * 72)];
  const near = (a: number, b: number): boolean => a >= b - 3 && a <= b + 3;
  const found = [
    PAGE_SIZES.findIndex(([, , , pw, ph]) => pw === w && ph === h),
    PAGE_SIZES.findIndex(([, , , pw, ph]) => near(pw, w) && near(ph, h)),
    PAGE_SIZES.findIndex(([, , , pw, ph]) => ph === w && pw === h),
    PAGE_SIZES.findIndex(([, , , pw, ph]) => near(ph, w) && near(pw, h)),
  ].find((at) => at >= 0);
  return found ?? CUSTOM;
}

class PageSettingsEditor {
  private style: PageStart['values'];
  private offset: number;
  private readonly dpi: number;
  private readonly inch: number;
  private mm = metricUnit();
  /** PageSettings' _changeFlag: Apply to all parts does nothing until a field is set again */
  private changeFlag = false;
  /** The Two sided box as shown (PageSettings reads the box, not the style, in some handlers) */
  private twosidedShown = false;
  private landscapeShown = false;
  /** What was done in the dialog, in order, and what is not in the preview yet */
  private readonly done: string[] = [];
  private waiting: string[] = [];
  private previewing: Promise<void> | null = null;
  private readonly host: LayoutHost;

  readonly sizes: HTMLSelectElement;
  readonly width: Spin;
  readonly height: Spin;
  readonly portrait: HTMLInputElement;
  readonly landscape: HTMLInputElement;
  readonly twosided: HTMLInputElement;
  readonly spatium: Spin;
  readonly inchButton: HTMLInputElement;
  readonly mmButton: HTMLInputElement;
  readonly odd: Record<'top' | 'bottom' | 'left' | 'right', Spin>;
  readonly even: Record<'top' | 'bottom' | 'left' | 'right', Spin>;
  readonly first: Spin;
  readonly twosidedRow: HTMLElement;

  constructor(host: LayoutHost, start: PageStart) {
    this.host = host;
    this.style = { ...start.values };
    this.offset = start.offset;
    this.dpi = start.dpi;
    this.inch = start.inch;
    const margin = (changed: (value: number) => void): Spin => spin({ min: 0, max: 2000, decimals: 2 }, changed);
    this.sizes = document.createElement('select');
    this.sizes.id = newId();
    for (const [at, [name]] of PAGE_SIZES.entries()) this.sizes.add(new Option(name, String(at)));
    this.sizes.addEventListener('change', () => this.pageFormatSelected(Number(this.sizes.value)));
    this.width = spin({ min: 0, max: 2000, decimals: 2 }, (value) => this.pageWidthChanged(value));
    this.height = spin({ min: 0, max: 2000, decimals: 2 }, (value) => this.pageHeightChanged(value));
    const radio = (name: string, label: string): { el: HTMLElement; input: HTMLInputElement } => {
      const el = make('label', 'dlg-check');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      el.append(input, make('span', '', label));
      return { el, input };
    };
    const orientation = newId();
    const portrait = radio(orientation, text('portrait'));
    const landscape = radio(orientation, text('landscape'));
    this.portrait = portrait.input;
    this.landscape = landscape.input;
    // (the desktop's clicked() also swaps the sides when the orientation shown is clicked again: here only a change does)
    for (const input of [this.portrait, this.landscape]) input.addEventListener('change', () => this.orientationClicked());
    const twosided = check(text('twoSided'), false, (on) => this.twosidedToggled(on));
    this.twosided = twosided.input;
    this.twosidedRow = twosided.el;
    this.spatium = spin({ min: 0.001, max: 999.99, decimals: 3, step: 0.2 }, (value) => this.spatiumChanged(value));
    const units = newId();
    const inchButton = radio(units, text('inch'));
    const mmButton = radio(units, text('millimeter'));
    this.inchButton = inchButton.input;
    this.mmButton = mmButton.input;
    this.inchButton.addEventListener('change', () => this.unitClicked(false));
    this.mmButton.addEventListener('change', () => this.unitClicked(true));
    this.odd = {
      top: margin((value) => this.otmChanged(value)),
      bottom: margin((value) => this.obmChanged(value)),
      left: margin((value) => this.olmChanged(value)),
      right: margin((value) => this.ormChanged(value)),
    };
    this.even = {
      top: margin((value) => this.etmChanged(value)),
      bottom: margin((value) => this.ebmChanged(value)),
      left: margin((value) => this.elmChanged(value)),
      right: margin((value) => this.ermChanged(value)),
    };
    this.first = spin({ min: -999999, max: 999999, decimals: 0 }, (value) => this.pageOffsetChanged(value));
    this.unitRadios = [inchButton.el, mmButton.el];
    this.orientationRadios = [portrait.el, landscape.el];
  }
  readonly unitRadios: HTMLElement[];
  readonly orientationRadios: HTMLElement[];

  // --- The score

  private n(sid: PageStyle): number {
    return Number(this.style[sid]);
  }

  /** PageSettings::setStyleValue: shown in the score at once */
  private setStyle(sid: PageStyle, value: number | boolean): void {
    this.style[sid] = value;
    this.record(`S ${sid} ${typeof value === 'boolean' ? (value ? '1' : '0') : value}`);
  }

  private record(what: string): void {
    this.done.push(what);
    this.waiting.push(what);
    void this.preview();
  }

  private async preview(): Promise<void> {
    while (this.previewing) await this.previewing;
    if (!this.waiting.length) return;
    const now = this.waiting.splice(0).join('\x1e');
    this.previewing = this.host.apply('page-preview', now).then(
      () => undefined,
      () => undefined,
    );
    await this.previewing;
    this.previewing = null;
  }

  /** The dialog closed: with `ok`, all done as one action (commitChanges), else taken back (rollbackChanges) */
  async close(ok: boolean): Promise<void> {
    if (!this.done.length) return;
    this.waiting = [];
    while (this.previewing) await this.previewing;
    if (ok) await this.host.apply('page-settings', this.done.join('\x1e'));
    else await this.host.apply('page-preview', '');
  }

  // --- PageSettings' handlers

  /** In inches, of a value shown (f in PageSettings) */
  private get toInch(): number {
    return this.mm ? 1 / this.inch : 1;
  }

  private setMarginsMax(max: number, blocked: boolean): void {
    for (const field of [this.odd.left, this.odd.right, this.even.left, this.even.right]) {
      field.max = max;
      if (field.value > max) {
        if (blocked) field.put(max);
        else field.set(max);
      }
    }
  }

  /** PageSettings::updateValues: the fields as the styles are */
  updateValues(): void {
    const f = this.mm ? this.inch : 1;
    const [unit, step, stepScale] = this.mm ? [text('pageMm'), 1, 0.05] : [text('pageIn'), 0.05, 0.002];
    for (const field of [...Object.values(this.odd), ...Object.values(this.even), this.spatium, this.width, this.height]) field.unit(unit, step);
    this.spatium.unit(unit, stepScale);
    const w = this.n('pageWidth');
    const h = this.n('pageHeight');
    this.setMarginsMax(w * f, true);
    const pw = this.n('pagePrintableWidth');
    this.sizes.value = String(pageSizeOf(w, h));
    this.odd.top.put(this.n('pageOddTopMargin') * f);
    this.odd.bottom.put(this.n('pageOddBottomMargin') * f);
    this.odd.left.put(this.n('pageOddLeftMargin') * f);
    this.odd.right.put((w - pw - this.n('pageOddLeftMargin')) * f);
    this.even.top.put(this.n('pageEvenTopMargin') * f);
    this.even.bottom.put(this.n('pageEvenBottomMargin') * f);
    this.even.left.put(this.n('pageEvenLeftMargin') * f);
    this.even.right.put((w - pw - this.n('pageEvenLeftMargin')) * f);
    this.height.put(h * f);
    this.width.put(w * f);
    this.spatium.put(this.n('spatium') / (this.mm ? this.dpi / this.inch : this.dpi));
    const twosided = this.style.pageTwosided === true;
    for (const field of Object.values(this.even)) field.input.disabled = !twosided;
    if (this.twosidedShown) {
      this.even.right.put(this.odd.left.value);
      this.even.left.put(this.odd.right.value);
    } else {
      this.even.right.put(this.odd.right.value);
      this.even.left.put(this.odd.left.value);
    }
    this.landscapeShown = w > h;
    this.landscape.checked = this.landscapeShown;
    this.portrait.checked = !this.landscapeShown;
    this.twosidedShown = twosided;
    this.twosided.checked = twosided;
    this.first.put(this.offset + 1);
    this.mmButton.checked = this.mm;
    this.inchButton.checked = !this.mm;
    this.changeFlag = true;
  }

  private unitClicked(mm: boolean): void {
    this.mm = mm;
    localStorage.setItem(UNIT_KEY, mm ? '1' : '0');
    this.updateValues();
  }

  private orientationClicked(): void {
    const w = this.n('pageWidth');
    const h = this.n('pageHeight');
    this.setStyle('pageWidth', h);
    this.setStyle('pageHeight', w);
    this.setStyle('pagePrintableWidth', h - (this.odd.left.value + this.odd.right.value) * this.toInch);
    this.updateValues();
  }

  /** Reset all page settings to default: the engine's defaults, read again */
  async reset(): Promise<void> {
    this.offset = 0;
    this.record('R');
    await this.preview();
    const now = await asked<PageStart>(this.host, 'page-settings');
    if (now) this.style = { ...now.values };
    this.updateValues();
  }

  private twosidedToggled(on: boolean): void {
    this.twosidedShown = on;
    this.setStyle('pageTwosided', on);
    this.updateValues();
  }

  /** PageSettings::applyToAllParts (applyToScore with the fields as they are) */
  applyToAllParts(): void {
    if (!this.changeFlag) return;
    const f = this.toInch;
    const f1 = this.mm ? this.dpi / this.inch : this.dpi;
    const fields: [PageStyle, number | boolean][] = [
      ['pageWidth', this.width.value * f],
      ['pageHeight', this.height.value * f],
      ['pagePrintableWidth', (this.width.value - this.odd.left.value - this.odd.right.value) * f],
      ['pageEvenTopMargin', this.even.top.value * f],
      ['pageEvenBottomMargin', this.even.bottom.value * f],
      ['pageEvenLeftMargin', this.even.left.value * f],
      ['pageOddTopMargin', this.odd.top.value * f],
      ['pageOddBottomMargin', this.odd.bottom.value * f],
      ['pageOddLeftMargin', this.odd.left.value * f],
      ['pageTwosided', this.twosided.checked],
      ['spatium', this.spatium.value * f1],
    ];
    const values = fields.map(([sid, value]) => `${sid}=${typeof value === 'boolean' ? (value ? '1' : '0') : value}`);
    this.record(`P ${values.join(' ')} offset=${this.first.value - 1}`);
    this.changeFlag = false;
  }

  /** The list's size; Custom (QPageSize::size gives no size for it) leaves the page as it is */
  private pageFormatSelected(at: number): void {
    if (at === CUSTOM) return;
    const [, w, h] = PAGE_SIZES[at];
    const landscape = this.landscapeShown;
    this.setStyle('pageWidth', landscape ? h : w);
    this.setStyle('pageHeight', landscape ? w : h);
    this.setStyle('pagePrintableWidth', (landscape ? h : w) - (this.odd.left.value + this.odd.right.value) * this.toInch);
    this.updateValues();
  }

  private otmChanged(value: number): void {
    this.setStyle('pageOddTopMargin', value * this.toInch);
  }

  private olmChanged(value: number): void {
    const val = value * this.toInch;
    if (this.twosidedShown) this.even.right.put(val / this.toInch);
    else this.even.left.put(val / this.toInch);
    this.setStyle('pageOddLeftMargin', val);
    this.setStyle('pagePrintableWidth', this.n('pageWidth') - this.n('pageEvenLeftMargin') - val);
  }

  private ormChanged(value: number): void {
    const val = value * this.toInch;
    if (this.twosidedShown) {
      this.even.left.put(val / this.toInch);
      this.setStyle('pageEvenLeftMargin', val);
    } else {
      this.even.right.put(val / this.toInch);
    }
    this.setStyle('pagePrintableWidth', this.n('pageWidth') - this.n('pageOddLeftMargin') - val);
  }

  private obmChanged(value: number): void {
    this.setStyle('pageOddBottomMargin', value * this.toInch);
  }

  private etmChanged(value: number): void {
    this.setStyle('pageEvenTopMargin', value * this.toInch);
  }

  private elmChanged(value: number): void {
    const f = this.toInch;
    const val = value * f;
    if (this.twosidedShown) this.odd.right.put(val / f);
    this.setStyle('pageEvenLeftMargin', val);
    this.setStyle('pagePrintableWidth', this.n('pageWidth') - this.even.right.value * f - val);
  }

  private ermChanged(value: number): void {
    const val = value * this.toInch;
    if (this.twosidedShown) this.odd.left.put(val / this.toInch);
    this.setStyle('pagePrintableWidth', this.n('pageWidth') - this.n('pageEvenLeftMargin') - val);
    this.setStyle('pageOddLeftMargin', val);
  }

  private ebmChanged(value: number): void {
    this.setStyle('pageEvenBottomMargin', value * this.toInch);
  }

  private spatiumChanged(value: number): void {
    // (this will also call Score::spatiumChanged)
    this.setStyle('spatium', value * (this.mm ? this.dpi / this.inch : this.dpi));
  }

  private pageOffsetChanged(value: number): void {
    this.offset = value - 1;
    this.record(`O ${value - 1}`);
  }

  private pageHeightChanged(value: number): void {
    const f = this.toInch;
    this.sizes.value = String(CUSTOM);
    this.setStyle('pageHeight', value * f);
    this.setStyle('pageWidth', this.width.value * f);
  }

  private pageWidthChanged(value: number): void {
    this.setMarginsMax(value, false);
    const f = this.toInch;
    this.sizes.value = String(CUSTOM);
    this.setStyle('pageWidth', value * f);
    this.setStyle('pageHeight', this.height.value * f);
    this.setStyle('pagePrintableWidth', value * f - (this.odd.left.value + this.even.left.value) * f);
  }
}

/** A spin box with its name before it */
function labelled(title: string, field: Spin): HTMLElement {
  const el = make('label', 'pd-row');
  el.htmlFor = field.input.id;
  el.append(make('span', 'pd-label', title), field.el);
  return el;
}

/** A page's four margins, laid out as on the page: the top, the left and the right, the bottom */
function margins(title: string, sides: PageSettingsEditor['odd']): HTMLElement {
  const box = make('div', 'ps-margins');
  for (const side of ['top', 'left', 'right', 'bottom'] as const) {
    const key = ({ top: 'marginTop', bottom: 'marginBottom', left: 'marginLeft', right: 'marginRight' } as const)[side];
    const cell = make('label', `ps-margin ps-${side}`);
    cell.htmlFor = sides[side].input.id;
    cell.append(make('span', 'pd-label', text(key)), sides[side].el);
    box.append(cell);
  }
  return group(title, box);
}

/** Format > Page settings */
export async function openPageSettings(host: LayoutHost): Promise<void> {
  if (document.querySelector('#page-dlg')) return;
  const start = await asked<PageStart>(host, 'page-settings');
  if (!start) return;
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const editor = new PageSettingsEditor(host, start);
  const dialog = makeDialog('page-dlg', text('pageTitle'));
  dialog.el.classList.add('pd');

  // (the list is the group's first line, named by it, as in the desktop's group box)
  editor.sizes.setAttribute('aria-label', text('pageSize'));
  const sizeRow = make('div', 'ps-size');
  sizeRow.append(editor.sizes);
  const orientation = make('div', 'pd-inline');
  orientation.append(...editor.orientationRadios);
  const units = make('fieldset', 'pd-radios pd-inline');
  units.setAttribute('aria-label', text('unit'));
  units.append(...editor.unitRadios);
  const staffSpace = labelled(text('staffSpace'), editor.spatium);
  const tip = make('small', 'pd-tip', text('staffSpaceTip'));
  tip.id = newId();
  editor.spatium.input.setAttribute('aria-describedby', `${editor.spatium.input.getAttribute('aria-describedby')} ${tip.id}`);

  const left = make('div', '');
  left.append(
    group(text('pageSize'), sizeRow, labelled(text('pageWidth'), editor.width), labelled(text('pageHeight'), editor.height), orientation, editor.twosidedRow),
    group(text('scaling'), staffSpace, tip),
    group(text('unit'), units),
  );
  const right = make('div', '');
  const first = labelled(text('firstPage'), editor.first);
  first.classList.add('ps-first');
  right.append(margins(text('oddMargins'), editor.odd), margins(text('evenMargins'), editor.even), first);
  const cols = make('div', 'dlg-cols pd-cols ps-cols');
  cols.append(left, right);
  dialog.body.append(cols);

  const reset = button(text('pageReset'), 'btn dlg-left');
  reset.addEventListener('click', () => void editor.reset());
  const parts = button(text('pageParts'), 'btn ps-parts');
  parts.addEventListener('click', () => editor.applyToAllParts());
  const ok = button(t('ok'), 'btn primary');
  let kept = false;
  ok.addEventListener('click', () => {
    // (a value typed and not left yet is the field's, as Qt's spin box takes it before the button)
    if (document.activeElement instanceof HTMLInputElement && dialog.el.contains(document.activeElement)) document.activeElement.dispatchEvent(new Event('change'));
    kept = true;
    dialog.el.close();
  });
  dialog.foot.append(reset, parts, dialog.cancel, ok);
  editor.updateValues();
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    void editor.close(kept);
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  editor.sizes.focus();
}

/** Format > Measures per system: `apply` does its OK */
export async function openMeasuresPerSystem(apply: (args: string) => void): Promise<void> {
  if (document.querySelector('#breaks-dlg')) return;
  const dialog = makeDialog('breaks-dlg', text('breaksTitle'));
  const name = newId();
  const choice = (value: string, label: HTMLElement | string, checked = false): { el: HTMLElement; input: HTMLInputElement } => {
    const el = make('label', 'dlg-check');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = value;
    input.checked = checked;
    const span = make('span', '');
    span.append(label);
    el.append(input, span);
    return { el, input };
  };
  // "Lock layout with %1 measure(s) per system": the number field between its two pieces (BreaksDialog's constructor)
  const [before, after = ''] = text('breaksLine').split('%1');
  const count = document.createElement('input');
  count.type = 'number';
  count.min = '1';
  count.max = '99';
  count.step = '1';
  count.inputMode = 'numeric';
  count.value = '4';
  count.setAttribute('aria-label', text('breaksCount'));
  const countBox = make('span', 'dlg-num');
  countBox.append(count);
  const interval = choice('interval', before.trim(), true);
  interval.input.setAttribute('aria-label', text('breaksInterval'));
  const line = make('div', 'ps-interval');
  line.append(interval.el, countBox, make('span', '', after.trim()));
  const lock = choice('lock', text('breaksLock'));
  const remove = choice('remove', text('breaksRemove'));
  const choices = make('fieldset', 'pd-radios ps-breaks');
  choices.setAttribute('aria-label', text('breaksTitle'));
  choices.append(line, lock.el, remove.el);
  dialog.body.append(choices);
  // (typing a number is choosing it)
  count.addEventListener('focus', () => (interval.input.checked = true));
  let last = 4;
  count.addEventListener('change', () => {
    const value = Math.round(Number(count.value));
    last = count.value.trim() === '' || !Number.isFinite(value) ? last : Math.min(99, Math.max(1, value));
    count.value = String(last);
  });
  const ok = button(t('ok'), 'btn primary');
  ok.addEventListener('click', () => {
    count.dispatchEvent(new Event('change'));
    const chosen = interval.input.checked ? `interval ${last}` : lock.input.checked ? 'lock' : 'remove';
    dialog.el.close();
    apply(chosen);
  });
  dialog.foot.append(dialog.cancel, ok);
  open(dialog, ok, interval.input);
}

