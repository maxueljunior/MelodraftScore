// Customize kit (items L9r18 and L9r21): MuseScore's CustomizeKitDialog (customizekitdialog.ui and .cpp), which the
// action "customize-kit" opens (PaletteActionsController::openCustomizeKitDialog) from the Percussion panel's Customize
// kit. The list of the 128 MIDI pitches (No., Note, Shortcut, Name; sorted by the name, from Z, and by a column's
// header), and for the pitch selected its name, notehead group, the drum's own noteheads (Edit noteheads: the four
// lists of SMuFL noteheads with their icons), default voice, staff line, shortcut and stem direction, with the drum's
// picture (drumNote, drawn by the engine). As the desktop, each change of a field is applied to the score at once
// (valueChanged: NotationParts::replaceDrumset, "Edit drumset"), and so are OK and Apply; Cancel puts the drumset back
// as it was (cancel); Esc and the close cross close it as it is (reject). A name typed is kept when another pitch is
// selected or something else changes. Load… reads a drumset file (.drm) into the dialog, Save as… writes one.
import { setAccept } from './fileAccept';
import './customizeKit.css';
import { ask, button, makeDialog } from './dialog';
import { drawPage } from './draw';
import { lang, t } from './i18n';
import { shortcutDialog } from './percussion';
import { canPickFile, download, pickFile, writeOrDownload } from './saving';
import type { EngineClient } from './engineClient';
import type { KitData, KitDrum, KitExample, KitLoaded, KitNoteheads, PageFont } from './protocol';

export interface KitHost {
  engine: EngineClient;
  /** Waits until the engine has the score shown; false when there is none. */
  ready(): Promise<boolean>;
  /** Changes the drumset ("percussion-drumset" with `args`), and resolves once done. */
  change(args: string): Promise<void>;
  /** The fonts of a drawing made ready on the page. */
  fontsReady(fonts: PageFont[]): Promise<void>;
}

/** The noteheads of a drum, by NoteHeadType: whole, half, quarter, double whole (SMuFL names) */
type Heads = [string, string, string, string];

/** One drum of the dialog's drumset (m_editedDrumset): the fields it edits. `head` is the notehead group's XML tag ("" for
 *  none, "custom" for the drum's own noteheads, `heads`). */
interface Drum {
  name: string;
  head: string;
  line: number;
  voice: number;
  stem: number;
  shortcut: string;
  heads: Heads;
}

type Words = typeof import('./kitData').KIT_DIALOG;

/** pitch2string (engraving/dom/utils.cpp): the note in lower case with sharps, upper case below octave 0, and the octave */
const SHARPS = ['c', 'c♯', 'd', 'd♯', 'e', 'f', 'f♯', 'g', 'g♯', 'a', 'a♯', 'b'];
export const kitPitchName = (pitch: number): string => {
  const octave = Math.floor(pitch / 12) - 1;
  const name = SHARPS[pitch % 12];
  return (octave < 0 ? name.toUpperCase() : name) + octave;
};

/** The args of "percussion-drumset kit" (leveedit.cpp's leve::kitDrumset): the first line `base` ("kit", "kit loaded" or
 *  "kit origin"), then a line for each drum, "pitch\thead\tline\tvoice\tstem\tshortcut\tnoteheads\tname". */
export function kitArgs(drums: Map<number, Drum>, base = 'kit'): string {
  const lines = [...drums].sort(([a], [b]) => a - b).map(([pitch, d]) => [pitch, d.head, d.line, d.voice, d.stem, d.shortcut, d.heads.join(' '), d.name].join('\t'));
  return [base, ...lines].join('\n');
}

const drumOf = ([name, , head, line, voice, stem, shortcut, heads]: KitDrum): Drum => ({ name, head, line, voice, stem, shortcut, heads: [...heads] as Heads });

/** Columns of the list (CustomizeKitDialog's Column) */
const PITCH = 0;
const NOTE = 1;
const SHORTCUT = 2;
const NAME = 3;
const STAFF_LINE_MIN = -12;
const STAFF_LINE_MAX = 99;
/** The size of a notehead's icon (QComboBox's iconSize, 16 pixels) */
const ICON = 16;
/** drumNote's size: the PaletteWidget's cell (setGridSize(70, 80)) in its smallest width (120) */
const EXAMPLE_WIDTH = 120;
const EXAMPLE_HEIGHT = 80;
/** The NoteHeadType order of `heads`, and the lists of Edit noteheads in the dialog's order (quarter, half, whole,
 *  double whole) */
const WHOLE = 0;
const HALF = 1;
const QUARTER = 2;
const BREVIS = 3;

/** The theme's FONT_PRIMARY_COLOR: the page's ink, as #rrggbb */
function inkColor(): string {
  const probe = document.createElement('span');
  // (inside a place that shows notation, which has dark ink on its light ground even on a dark theme: appearance.css)
  probe.className = 'ink-island';
  probe.style.color = 'var(--ink)';
  document.body.append(probe);
  const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
  probe.remove();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Edit noteheads' notehead lists (leve_action_kit_noteheads), asked once for each language (the names are in it) */
let noteheadsAsked: Promise<{ data: KitNoteheads; sprite: string } | null> | null = null;
let noteheadsLang = '';
function noteheadLists(host: KitHost): Promise<{ data: KitNoteheads; sprite: string } | null> {
  if (noteheadsLang !== lang) noteheadsAsked = null;
  noteheadsLang = lang;
  noteheadsAsked ??= host.engine
    .request('kitNoteheads', { size: ICON, color: inkColor() })
    .then(async (data) => {
      if (!data) return null;
      await host.fontsReady(data.fonts);
      // The icons, one under the other, in one picture the lists show a piece of (at the screen's pixels)
      const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
      const [size, count] = data.icons;
      const canvas = document.createElement('canvas');
      canvas.width = size * ratio;
      canvas.height = size * count * ratio;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      drawPage(ctx, data.page, ratio, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
      return { data, sprite: blob ? URL.createObjectURL(blob) : '' };
    })
    .catch((error) => {
      console.error('customize kit noteheads:', error);
      noteheadsAsked = null;
      return null;
    });
  return noteheadsAsked;
}

/** A list of noteheads with their icons (Edit noteheads' QComboBox): a button showing the one chosen, and a list that
 *  opens under it. `value` is the index of the notehead chosen in `syms`, or -1 for none (an empty QComboBox). */
class NoteheadPicker {
  readonly el: HTMLButtonElement;
  private readonly list: HTMLDivElement;
  private readonly icon: HTMLSpanElement;
  private readonly text: HTMLSpanElement;
  private index = -1;
  private active = -1;
  private typed = '';
  private typedAt = 0;
  onChange: () => void = () => {};
  private readonly names: string[];
  private readonly syms: string[];
  private readonly sprite: string;

  constructor(id: string, names: string[], syms: string[], sprite: string) {
    this.names = names;
    this.syms = syms;
    this.sprite = sprite;
    this.el = button('', 'inp kit-pick');
    this.el.id = id;
    this.el.setAttribute('role', 'combobox');
    this.el.setAttribute('aria-haspopup', 'listbox');
    this.el.setAttribute('aria-expanded', 'false');
    this.icon = document.createElement('span');
    this.icon.className = 'kit-ico';
    this.icon.setAttribute('aria-hidden', 'true');
    this.text = document.createElement('span');
    this.text.className = 'kit-pick-text';
    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('class', 'i');
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML = '<use href="#i-chev"/>';
    this.el.append(this.icon, this.text, chevron);
    this.list = document.createElement('div');
    this.list.className = 'kit-pick-list';
    this.list.id = `${id}-list`;
    this.list.setAttribute('role', 'listbox');
    this.list.popover = 'manual';
    this.el.setAttribute('aria-controls', this.list.id);
    this.el.addEventListener('click', () => (this.isOpen() ? this.close() : this.open()));
    this.el.addEventListener('keydown', (event) => this.key(event));
    this.list.addEventListener('pointerdown', (event) => event.preventDefault());
    this.list.addEventListener('click', (event) => {
      const option = (event.target as HTMLElement).closest<HTMLElement>('[role="option"]');
      if (!option) return;
      this.choose(Number(option.dataset.index));
      this.close();
    });
    this.el.addEventListener('blur', () => this.close());
    this.show();
  }

  /** The list, put in the dialog (in the top layer, over it, when open) */
  get popup(): HTMLElement {
    return this.list;
  }

  /** The SMuFL name of the notehead chosen (currentData), "noSym" for none (the data 0) */
  get data(): string {
    return this.index >= 0 ? this.syms[this.index] : 'noSym';
  }

  /** setCurrentIndex(findData(sym)), without onChange: the index changed or not */
  set(sym: string): boolean {
    const index = this.syms.indexOf(sym);
    if (index === this.index) return false;
    this.index = index;
    this.show();
    return true;
  }

  set disabled(off: boolean) {
    this.el.disabled = off;
    if (off) this.close();
  }

  private iconStyle(el: HTMLElement, index: number): void {
    el.style.backgroundImage = this.sprite ? `url("${this.sprite}")` : '';
    el.style.backgroundSize = `${ICON}px ${ICON * this.syms.length}px`;
    el.style.backgroundPosition = `0 ${-ICON * index}px`;
  }

  private show(): void {
    this.text.textContent = this.index >= 0 ? this.names[this.index] : '';
    this.icon.hidden = this.index < 0;
    if (this.index >= 0) this.iconStyle(this.icon, this.index);
  }

  private choose(index: number): void {
    if (index === this.index || index < 0 || index >= this.syms.length) return;
    this.index = index;
    this.show();
    this.onChange();
  }

  private isOpen(): boolean {
    return this.el.getAttribute('aria-expanded') === 'true';
  }

  private open(): void {
    if (this.isOpen() || this.el.disabled) return;
    if (!this.list.childElementCount) {
      // (the options made once, when first opened)
      this.names.forEach((name, index) => {
        const option = document.createElement('div');
        option.className = 'kit-pick-option';
        option.id = `${this.list.id}-${index}`;
        option.dataset.index = String(index);
        option.setAttribute('role', 'option');
        const icon = document.createElement('span');
        icon.className = 'kit-ico';
        icon.setAttribute('aria-hidden', 'true');
        this.iconStyle(icon, index);
        option.append(icon, name);
        this.list.append(option);
      });
    }
    for (const option of this.list.children) option.setAttribute('aria-selected', String(Number((option as HTMLElement).dataset.index) === this.index));
    this.list.showPopover();
    this.place();
    this.el.setAttribute('aria-expanded', 'true');
    this.activate(Math.max(0, this.index), 'center');
  }

  /** Under the button (above it when there is no room under), as wide as it, at most to the window's edges */
  private place(): void {
    const box = this.el.getBoundingClientRect();
    const height = Math.min(320, this.list.scrollHeight + 2);
    const below = window.innerHeight - box.bottom - 8;
    const top = below >= Math.min(height, 200) || below >= box.top ? box.bottom + 2 : Math.max(8, box.top - 2 - Math.min(height, box.top - 10));
    const width = Math.max(box.width, 240);
    this.list.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - width - 8))}px`;
    this.list.style.top = `${top}px`;
    this.list.style.width = `${width}px`;
    this.list.style.maxHeight = `${Math.max(120, top > box.top ? window.innerHeight - top - 8 : box.top - 10 - 2)}px`;
  }

  close(): void {
    if (!this.isOpen()) return;
    this.list.hidePopover();
    this.el.setAttribute('aria-expanded', 'false');
    this.el.removeAttribute('aria-activedescendant');
  }

  private activate(index: number, block: ScrollLogicalPosition = 'nearest'): void {
    this.active = Math.min(this.syms.length - 1, Math.max(0, index));
    for (const option of this.list.querySelectorAll('.on')) option.classList.remove('on');
    const option = this.list.children[this.active] as HTMLElement | undefined;
    if (!option) return;
    option.classList.add('on');
    this.el.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block });
  }

  /** The keys of a QComboBox: ↑ ↓ Home End Page Up and Page Down choose (in the list open, move), Alt+↓, F4, Enter and
   *  Space open it, Enter and Space choose in it, Esc closes it, and letters go to the notehead whose name starts so. */
  private key(event: KeyboardEvent): void {
    const open = this.isOpen();
    const at = open ? this.active : this.index;
    const page = 10;
    const moves: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: this.syms.length - 1, PageDown: at + page, PageUp: at - page };
    if ((event.key === 'ArrowDown' && event.altKey) || event.key === 'F4') {
      event.preventDefault();
      if (open) this.close();
      else this.open();
      return;
    }
    if (event.key in moves) {
      event.preventDefault();
      if (open) this.activate(moves[event.key]);
      else this.choose(Math.min(this.syms.length - 1, Math.max(0, moves[event.key])));
      return;
    }
    if (event.key === 'Enter' || (event.key === ' ' && !this.typed)) {
      event.preventDefault();
      if (!open) {
        this.open();
        return;
      }
      this.choose(this.active);
      this.close();
      return;
    }
    if (event.key === 'Escape' && open) {
      // (the list closes, not the dialog)
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key === 'Tab') {
      if (open) this.close();
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = event.timeStamp;
      this.typed = now - this.typedAt > 800 ? event.key : this.typed + event.key;
      this.typedAt = now;
      const lower = this.typed.toLowerCase();
      const from = this.typed.length === 1 ? at + 1 : at;
      for (let step = 0; step < this.names.length; step += 1) {
        const index = (Math.max(0, from) + step) % this.names.length;
        if (this.names[index].toLowerCase().startsWith(lower)) {
          if (open) this.activate(index);
          else this.choose(index);
          break;
        }
      }
      window.setTimeout(() => {
        if (event.timeStamp === this.typedAt) this.typed = '';
      }, 800);
    }
  }
}

/** Opens Customize kit on the drumset of the instrument of the staff the last press hit, or else of the note input's
 *  (initDrumsetAndKey; nothing without one). */
export async function openCustomizeKit(host: KitHost, opener: HTMLElement | null): Promise<void> {
  if (!(await host.ready())) return;
  const [data, lists, kitData] = await Promise.all([
    host.engine.request('kit', {}).catch(() => null) as Promise<KitData | null>,
    noteheadLists(host),
    import('./kitData'),
  ]);
  if (!data) return;
  const { KIT_DIALOG, KIT_HEADS } = kitData;
  const word = (key: keyof Words): string => KIT_DIALOG[key][lang];
  document.getElementById('kit-dlg')?.remove();

  // m_originDrumset and m_editedDrumset (only what the dialog edits); `translated` the names as translatedName gives them
  const origin: Drum[] = data.drums.map(drumOf);
  let edited: Drum[] = origin.map((d) => ({ ...d, heads: [...d.heads] as Heads }));
  let translated = data.drums.map(([name, tname]) => [name, tname] as const);
  /** Drumset::translatedName: the drum's name in the app's language, for the names the drumset had (the engine's) */
  const translatedName = (pitch: number): string => {
    const [name, tname] = translated[pitch];
    return edited[pitch].name === name ? tname : edited[pitch].name;
  };
  const isValid = (pitch: number) => edited[pitch].name !== '';
  /** The drums the dialog changed (so far), which each replaceDrumset sends on `base`: the instrument's drumset, or the
   *  one Load… read */
  let touched = new Set<number>();
  let base = 'kit';

  const dialog = makeDialog('kit-dlg', word('title'));
  const layout = document.createElement('div');
  layout.className = 'kit-layout';

  // The list (pitchList): a row for each pitch, sorted by a column's header (sortingEnabled), at first by the name from Z
  const listWrap = document.createElement('div');
  listWrap.className = 'kit-list';
  const table = document.createElement('table');
  table.className = 'kit-table';
  table.setAttribute('role', 'grid');
  table.setAttribute('aria-label', word('title'));
  const headRow = table.createTHead().insertRow();
  const headers: HTMLButtonElement[] = [];
  const titles = [word('number'), word('note'), word('shortcut'), word('name')];
  titles.forEach((title, column) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.className = `kit-c${column}`;
    const b = button('', 'b kit-sort');
    b.append(title);
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('class', 'i');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = '<use href="#i-chev"/>';
    b.append(arrow);
    b.addEventListener('click', () => sortBy(column));
    th.append(b);
    headRow.append(th);
    headers.push(b);
  });
  const body = table.createTBody();
  listWrap.append(table);

  // The fields of the pitch selected
  const form = document.createElement('div');
  form.className = 'kit-form';
  const field = (id: string, label: string, control: HTMLElement): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'kit-field';
    const l = document.createElement('label');
    l.htmlFor = id;
    l.id = `${id}-label`;
    l.textContent = label;
    control.id = id;
    row.append(l, control);
    return row;
  };
  const nameInput = document.createElement('input');
  nameInput.className = 'inp';
  nameInput.placeholder = word('namePlaceholder');
  nameInput.autocomplete = 'off';
  const select = (options: [string, string][]): HTMLSelectElement => {
    const s = document.createElement('select');
    s.className = 'inp';
    for (const [value, text] of options) s.add(new Option(text, value));
    return s;
  };
  const headSelect = select(KIT_HEADS.map((h) => [h.xml, h[lang]]));

  // Edit noteheads (customGbox: a group box with its check box, and the four lists, quarterCmb, halfCmb, wholeCmb and
  // doubleWholeCmb), each list with the dialog's noteheads
  const customBox = document.createElement('fieldset');
  customBox.className = 'kit-custom';
  const legend = document.createElement('legend');
  const customLabel = document.createElement('label');
  const customCheck = document.createElement('input');
  customCheck.type = 'checkbox';
  customCheck.id = 'kit-custom';
  customLabel.htmlFor = customCheck.id;
  customLabel.append(customCheck, word('editNoteheads'));
  legend.append(customLabel);
  customBox.append(legend);
  const symNames = lists ? lists.data.syms.map(([, name]) => name) : [];
  const symIds = lists ? lists.data.syms.map(([sym]) => sym) : [];
  const pickers: NoteheadPicker[] = [];
  const pickerGrid = document.createElement('div');
  pickerGrid.className = 'kit-picks';
  for (const [type, key] of [
    [QUARTER, 'quarter'],
    [HALF, 'half'],
    [WHOLE, 'whole'],
    [BREVIS, 'doubleWhole'],
  ] as const) {
    const picker = new NoteheadPicker(`kit-nh${type}`, symNames, symIds, lists?.sprite ?? '');
    pickers[type] = picker;
    const row = field(picker.el.id, word(key), picker.el);
    picker.el.setAttribute('aria-labelledby', `${picker.el.id}-label ${picker.el.id}`);
    pickerGrid.append(row);
    dialog.el.append(picker.popup);
  }
  customBox.append(pickerGrid);
  // Initial values: whole, half, black and double whole noteheads
  pickers[WHOLE].set('noteheadWhole');
  pickers[HALF].set('noteheadHalf');
  pickers[QUARTER].set('noteheadBlack');
  pickers[BREVIS].set('noteheadDoubleWhole');

  // The drum's picture (drumNote) next to the voice, staff line, shortcut and stem direction
  const voiceSelect = select(['1', '2', '3', '4'].map((v, i) => [String(i), v]));
  const lineInput = document.createElement('input');
  lineInput.type = 'number';
  lineInput.className = 'inp';
  lineInput.min = String(STAFF_LINE_MIN);
  lineInput.max = String(STAFF_LINE_MAX);
  lineInput.step = '1';
  lineInput.inputMode = 'numeric';
  const shortcutButton = button('', 'btn kit-shortcut');
  const stemSelect = select([
    ['0', word('auto')],
    ['1', word('up')],
    ['2', word('down')],
  ]);
  const example = document.createElement('canvas');
  example.className = 'kit-example';
  example.style.width = `${EXAMPLE_WIDTH}px`;
  example.style.height = `${EXAMPLE_HEIGHT}px`;
  example.setAttribute('role', 'img');
  const lower = document.createElement('div');
  lower.className = 'kit-lower';
  const smallFields = document.createElement('div');
  smallFields.className = 'kit-small';
  smallFields.append(
    field('kit-voice', word('defaultVoice'), voiceSelect),
    field('kit-line', word('staffLine'), lineInput),
    field('kit-shortcut', word('shortcutLabel'), shortcutButton),
    field('kit-stem', word('stemDirection'), stemSelect),
  );
  lower.append(example, smallFields);
  form.append(field('kit-name', word('nameLabel'), nameInput), field('kit-head', word('noteheadGroup'), headSelect), customBox, lower);
  layout.append(listWrap, form);
  dialog.body.append(layout);

  // Load… and Save as… (a drumset file, .drm)
  const load = button(word('load'), 'btn dlg-left');
  const save = button(word('saveAs'), 'btn');
  const apply = button(word('apply'), 'btn');
  const ok = button(t('ok'), 'btn primary');
  const leftButtons = document.createElement('div');
  leftButtons.className = 'kit-left';
  leftButtons.append(load, save);
  dialog.foot.append(leftButtons, dialog.cancel, apply, ok);

  // The list's order (sortItems, stable as Qt's) and the row selected (currentItem)
  let order = Array.from({ length: 128 }, (_, i) => i);
  let sortColumn = NAME;
  let descending = true;
  let current = -1;
  const rows: HTMLTableRowElement[] = [];
  const cellText = (pitch: number, column: number): string =>
    column === PITCH ? String(pitch) : column === NOTE ? kitPitchName(pitch) : column === SHORTCUT ? edited[pitch].shortcut : rowName[pitch];
  /** The Name column's text of each row (the item's text: what nameChanged and itemChanged set) */
  let rowName = Array.from({ length: 128 }, (_, p) => translatedName(p));

  for (let pitch = 0; pitch < 128; pitch += 1) {
    const tr = document.createElement('tr');
    tr.dataset.pitch = String(pitch);
    tr.tabIndex = -1;
    for (let column = 0; column < 4; column += 1) {
      const td = document.createElement('td');
      td.className = `kit-c${column}`;
      tr.append(td);
    }
    tr.addEventListener('click', () => setCurrent(pitch, true));
    rows.push(tr);
  }
  const fillRow = (pitch: number) => {
    const cells = rows[pitch].cells;
    for (let column = 0; column < 4; column += 1) cells[column].textContent = cellText(pitch, column);
  };

  /** QTreeWidgetItem::operator< (the pitch's number for No., the text for the others, as QString compares it) */
  const sortList = () => {
    const key = (pitch: number) => (sortColumn === PITCH ? pitch : cellText(pitch, sortColumn));
    order = [...order].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      const less = ka < kb ? -1 : ka > kb ? 1 : 0;
      return descending ? -less : less;
    });
    body.replaceChildren(...order.map((p) => rows[p]));
    headers.forEach((b, column) => {
      const th = b.parentElement!;
      if (column === sortColumn) th.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else th.removeAttribute('aria-sort');
      b.classList.toggle('on', column === sortColumn);
      b.classList.toggle('desc', column === sortColumn && descending);
    });
  };
  /** A header clicked: its column, ascending; the same column again, the other way */
  const sortBy = (column: number) => {
    descending = column === sortColumn ? !descending : false;
    sortColumn = column;
    sortList();
    rows[current]?.scrollIntoView({ block: 'nearest' });
  };

  /** setEnabledPitchControls: Edit noteheads too (its lists only while it is checked, as a QGroupBox's) */
  let pitchControls = true;
  const setEnabledPitchControls = (enable: boolean) => {
    pitchControls = enable;
    for (const control of [voiceSelect, lineInput, shortcutButton, stemSelect, customCheck]) control.disabled = !enable;
    headSelect.disabled = !enable || customCheck.checked;
    customBox.disabled = !enable;
    for (const picker of pickers) picker.disabled = !enable || !customCheck.checked;
    form.classList.toggle('off', !enable);
    example.classList.toggle('off', !enable);
  };
  const headIndex = () => headSelect.selectedIndex;
  /** noteHead->setCurrentIndex(findData(xml)): -1 when not there; true when the index changed */
  const setHead = (xml: string): boolean => {
    const before = headIndex();
    headSelect.value = xml;
    if (xml === '' || headSelect.value !== xml) headSelect.selectedIndex = -1;
    return headIndex() !== before;
  };
  const showShortcut = (pitch: number) => {
    shortcutButton.textContent = edited[pitch].shortcut || word('none');
  };

  /** customGbox->setChecked: with toggled (customGboxToggled) when it changes; `signals` false while the notehead group's
   *  signals are blocked (itemChanged) */
  const setCustomChecked = (checked: boolean, signals: boolean) => {
    if (customCheck.checked === checked) return;
    customCheck.checked = checked;
    customGboxToggled(checked, signals);
  };
  /** customGboxToggled: the notehead group off while checked, at Custom (checked) or Normal (unchecked) */
  const customGboxToggled = (checked: boolean, signals: boolean) => {
    headSelect.disabled = !pitchControls || checked;
    for (const picker of pickers) picker.disabled = !pitchControls || !checked;
    const changed = setHead(checked ? 'custom' : 'normal');
    if (changed && signals) void valueChanged();
  };
  /** setCustomNoteheadsGUIEnabled */
  const setCustomNoteheadsGUIEnabled = (enabled: boolean, signals: boolean) => {
    setCustomChecked(enabled, signals);
    headSelect.disabled = !pitchControls || enabled;
    if (enabled) setHead('custom');
  };
  /** fillCustomNoteheadsDataFromComboboxes */
  const fillCustomNoteheadsData = (pitch: number) => {
    const drum = edited[pitch];
    drum.head = 'custom';
    drum.heads = [pickers[WHOLE].data, pickers[HALF].data, pickers[QUARTER].data, pickers[BREVIS].data];
  };
  /** fillNoteheadsComboboxes: the drum's own noteheads, or its group's (nothing for none); a change of the quarter list
   *  draws the picture again (customQuarterChanged) */
  const fillNoteheadsComboboxes = (customGroup: boolean, pitch: number) => {
    const drum = edited[pitch];
    let heads: string[];
    if (customGroup) {
      heads = drum.heads;
    } else {
      const group = lists?.data.groups[drum.head];
      if (!drum.head || !group) return;
      heads = group;
    }
    for (const type of [WHOLE, HALF, QUARTER, BREVIS]) {
      if (pickers[type].set(heads[type]) && type === QUARTER) updateExample();
    }
  };

  // updateExample: the drum's picture (drumNote), drawn by the engine; cleared for a pitch without a drum
  let exampleAsked = 0;
  const updateExample = () => {
    const asked = ++exampleAsked;
    const ctx = example.getContext('2d');
    const pitch = current;
    if (pitch < 0 || !isValid(pitch)) {
      const ratio = window.devicePixelRatio || 1;
      example.width = Math.round(EXAMPLE_WIDTH * ratio);
      example.height = Math.round(EXAMPLE_HEIGHT * ratio);
      ctx?.clearRect(0, 0, example.width, example.height);
      example.setAttribute('aria-label', '');
      return;
    }
    const drum = edited[pitch];
    const label = translatedName(pitch);
    void host.engine
      .request('kitExample', {
        pitch,
        line: drum.line,
        head: drum.head || 'normal',
        voice: drum.voice,
        stem: drum.stem,
        quarter: pickers[QUARTER].data === 'noSym' ? '' : pickers[QUARTER].data,
        width: EXAMPLE_WIDTH,
        height: EXAMPLE_HEIGHT,
        color: inkColor(),
      })
      .then(async (drawn: KitExample | null) => {
        if (drawn) await host.fontsReady(drawn.fonts);
        if (asked !== exampleAsked || !ctx) return;
        const ratio = window.devicePixelRatio || 1;
        example.width = Math.round(EXAMPLE_WIDTH * ratio);
        example.height = Math.round(EXAMPLE_HEIGHT * ratio);
        ctx.clearRect(0, 0, example.width, example.height);
        if (drawn) drawPage(ctx, drawn.page, ratio, 0, 0);
        example.setAttribute('aria-label', label);
        example.title = label;
      })
      .catch((error) => console.error('customize kit picture:', error));
  };
  pickers[QUARTER].onChange = () => updateExample();

  /** CustomizeKitDialog::itemChanged: the fields of the row left kept (not applied), those of the row selected shown */
  const setCurrent = (pitch: number, focus: boolean, previousRow = true) => {
    if (pitch === current) {
      if (focus) rows[pitch].focus();
      return;
    }
    const previous = previousRow ? current : -1;
    if (previous >= 0) {
      const drum = edited[previous];
      drum.name = nameInput.value;
      if (customCheck.checked) fillCustomNoteheadsData(previous);
      else if (headIndex() >= 0) drum.head = headSelect.value;
      drum.line = lineValue();
      drum.voice = Number(voiceSelect.value);
      drum.stem = Number(stemSelect.value);
      touched.add(previous);
      rowName[previous] = translatedName(previous);
      fillRow(previous);
    }
    if (current >= 0) {
      rows[current].setAttribute('aria-selected', 'false');
      rows[current].tabIndex = -1;
    }
    current = pitch;
    rows[pitch].setAttribute('aria-selected', 'true');
    rows[pitch].tabIndex = 0;
    const drum = edited[pitch];
    // (name->setText: nameChanged, with the other fields' signals blocked)
    if (nameInput.value !== translatedName(pitch)) {
      nameInput.value = translatedName(pitch);
      nameChanged(false);
    }
    lineInput.value = String(drum.line);
    voiceSelect.value = String(drum.voice);
    stemSelect.value = String(drum.stem);
    const isCustomGroup = drum.head === 'custom';
    if (isValid(pitch)) setCustomNoteheadsGUIEnabled(isCustomGroup, false);
    setHead(drum.head);
    fillNoteheadsComboboxes(isCustomGroup, pitch);
    showShortcut(pitch);
    updateExample();
    if (focus) rows[pitch].focus();
    rows[pitch].scrollIntoView({ block: 'nearest' });
  };

  /** CustomizeKitDialog::nameChanged: the row's name; a name given to a pitch with none gets the first notehead group,
   *  applied when it is a change of the combo box (and its signals are not blocked: `byUser`); an empty name clears the
   *  drum's (not applied) */
  const nameChanged = (byUser: boolean) => {
    const n = nameInput.value;
    rowName[current] = n;
    fillRow(current);
    if (sortColumn === NAME) sortList();
    if (n !== '') {
      if (!isValid(current) && headIndex() !== 0) {
        headSelect.selectedIndex = 0;
        if (byUser) void valueChanged();
      }
    } else {
      edited[current].name = '';
    }
    setEnabledPitchControls(n !== '');
  };
  nameInput.addEventListener('input', () => {
    // (a tab or a line end cannot be in a drum's name here: they part the action's fields)
    const clean = nameInput.value.replace(/[\t\r\n]/g, '');
    if (clean !== nameInput.value) nameInput.value = clean;
    nameChanged(true);
    rows[current]?.scrollIntoView({ block: 'nearest' });
  });

  const lineValue = (): number => {
    const value = Math.round(Number(lineInput.value));
    return lineInput.value.trim() === '' || Number.isNaN(value) ? edited[current].line : Math.min(STAFF_LINE_MAX, Math.max(STAFF_LINE_MIN, value));
  };

  /** The drums changed so far (and the one selected), as `drumset` has them, for replaceDrumset */
  const changes = (drumset: Drum[]): Map<number, Drum> => new Map([...touched, current].filter((p) => p >= 0).map((p) => [p, drumset[p]]));
  let applying: Promise<void> = Promise.resolve();
  const replaceDrumset = (args: string) => {
    applying = applying.then(() => host.change(args));
    return applying;
  };

  /** CustomizeKitDialog::valueChanged: the fields of the pitch selected into the drumset, applied to the score */
  const valueChanged = (): Promise<void> => {
    if (current < 0) return applying;
    const drum = edited[current];
    drum.name = nameInput.value;
    if (customCheck.checked || headSelect.value === 'custom') {
      fillCustomNoteheadsData(current);
      setCustomNoteheadsGUIEnabled(true, true);
    } else {
      // (NoteHeadGroup of no data, an empty combo box: 0, the normal one)
      drum.head = headIndex() >= 0 ? headSelect.value : 'normal';
      fillNoteheadsComboboxes(false, current);
      setCustomNoteheadsGUIEnabled(false, true);
    }
    drum.line = lineValue();
    drum.voice = Number(voiceSelect.value);
    drum.stem = Number(stemSelect.value);
    touched.add(current);
    updateExample();
    return replaceDrumset(kitArgs(changes(edited), base));
  };
  for (const control of [headSelect, voiceSelect, stemSelect]) control.addEventListener('change', () => void valueChanged());
  customCheck.addEventListener('change', () => customGboxToggled(customCheck.checked, true));
  // (the spin box's valueChanged: each value, typed or stepped, that is a number of its range and another than before)
  lineInput.addEventListener('input', () => {
    const value = Number(lineInput.value);
    if (lineInput.value.trim() === '' || !Number.isInteger(value) || value < STAFF_LINE_MIN || value > STAFF_LINE_MAX) return;
    if (value !== edited[current].line) void valueChanged();
  });
  lineInput.addEventListener('change', () => {
    lineInput.value = String(edited[current].line);
  });

  // defineShortcut: the shortcut's dialog on the dialog's drumset, then the drum's new shortcut (and the one that had it
  // without it), applied
  shortcutButton.addEventListener('click', async () => {
    if (current < 0 || !isValid(current)) return;
    const pitch = current;
    const drums = edited
      .map((d, p) => ({ pitch: p, name: d.name, shortcut: d.shortcut }))
      .filter((d) => d.pitch !== pitch && d.name !== '' && d.shortcut !== '');
    const chosen = await shortcutDialog({ pitch, name: edited[pitch].name, shortcut: edited[pitch].shortcut }, drums, shortcutButton);
    if (chosen === null) return;
    edited[pitch].shortcut = chosen;
    const conflict = chosen ? drums.find((d) => d.shortcut === chosen) : undefined;
    if (conflict) {
      edited[conflict.pitch].shortcut = '';
      touched.add(conflict.pitch);
      fillRow(conflict.pitch);
    }
    showShortcut(pitch);
    fillRow(pitch);
    if (sortColumn === SHORTCUT) sortList();
    await valueChanged();
  });

  // The list's keys: ↑ ↓, Home, End, Page Up and Page Down move the row selected
  body.addEventListener('keydown', (event) => {
    const at = order.indexOf(current);
    const page = Math.max(1, Math.floor(listWrap.clientHeight / (rows[current]?.offsetHeight || 32)) - 1);
    const to: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: 127, PageDown: at + page, PageUp: at - page };
    if (!(event.key in to)) return;
    event.preventDefault();
    setCurrent(order[Math.min(127, Math.max(0, to[event.key]))], true);
  });

  // load: a drumset file read into the dialog's drumset (cleared first), the list made again from it and its first row
  // selected; a file of another version asks first ("Drumset file too old": Cancel leaves the drumset cleared, as the
  // desktop's, with the list as it was). Nothing applied yet: the next change applies the drumset read.
  const DRUMSET_KIND = { description: word('drumsetFile'), mime: 'application/xml', suffix: 'drm' };
  const readDrumsetFile = async (): Promise<string | null> => {
    const picker = window as unknown as { showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]> };
    if (typeof picker.showOpenFilePicker === 'function') {
      try {
        const [handle] = await picker.showOpenFilePicker({
          id: 'notavia-drumset',
          excludeAcceptAllOption: true,
          types: [{ description: DRUMSET_KIND.description, accept: { [DRUMSET_KIND.mime]: ['.drm'] } }],
        });
        return await (await handle.getFile()).text();
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return null;
        console.warn('the open dialog was refused, using the file input:', error);
      }
    }
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      setAccept(input, ['drm']);
      input.hidden = true;
      dialog.el.append(input);
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        input.remove();
        resolve(file ? file.text() : null);
      });
      input.addEventListener('cancel', () => {
        input.remove();
        resolve(null);
      });
      input.click();
    });
  };
  const adopt = (drums: KitDrum[]) => {
    edited = drums.map(drumOf);
    translated = drums.map(([name, tname]) => [name, tname] as const);
    touched = new Set();
    base = 'kit loaded';
  };
  load.addEventListener('click', async () => {
    const xml = await readDrumsetFile();
    if (xml === null || !dialog.el.isConnected) return;
    const args = kitArgs(changes(edited), base);
    let loaded: KitLoaded | null = await host.engine.request('kitLoad', { args, xml, force: false }).catch(() => null);
    if (!loaded) return;
    if (loaded.old) {
      const answer = await ask(word('tooOld'), word('tooOldText'), [
        { label: t('cancel'), value: 'cancel', primary: true },
        { label: word('ignore'), value: 'ignore' },
      ]);
      if (answer !== 'ignore') {
        // (the drumset stays cleared, and the list as it was)
        adopt(loaded.drums);
        load.focus();
        return;
      }
      loaded = await host.engine.request('kitLoad', { args, xml, force: true }).catch(() => null);
      if (!loaded) return;
    }
    // loadPitchesList, then the first row (no row was selected: the fields of the one before are not kept)
    adopt(loaded.drums);
    rowName = Array.from({ length: 128 }, (_, p) => translatedName(p));
    for (let pitch = 0; pitch < 128; pitch += 1) fillRow(pitch);
    sortColumn = NAME;
    descending = true;
    order = Array.from({ length: 128 }, (_, i) => i);
    sortList();
    setCurrent(order[0], false, false);
    rows[current]?.focus();
  });

  // save: where to save, then the last changes applied (valueChanged) and the drumset written (as a download where the
  // browser cannot ask)
  save.addEventListener('click', async () => {
    const picked = await pickFile('drumset.drm', [DRUMSET_KIND], 'notavia-drumset');
    if (picked === 'cancel' || !dialog.el.isConnected) return;
    await valueChanged();
    const xml: string | null = await host.engine.request('kitSave', {}).catch(() => null);
    if (xml === null) return;
    const bytes = new TextEncoder().encode(xml);
    if (picked === 'download' || !canPickFile()) download('drumset.drm', bytes, DRUMSET_KIND.mime);
    else await writeOrDownload(picked.handle, bytes, DRUMSET_KIND.mime, true);
  });

  let closedBy: 'ok' | 'cancel' | null = null;
  // bboxClicked: Apply and OK apply (valueChanged: the last name typed too); Cancel puts the drumset back (cancel)
  apply.addEventListener('click', () => void valueChanged());
  ok.addEventListener('click', async () => {
    closedBy = 'ok';
    dialog.el.close();
  });
  dialog.cancel.addEventListener('click', () => (closedBy = 'cancel'), { capture: true });
  dialog.el.addEventListener('close', () => {
    for (const picker of pickers) picker.close();
    dialog.el.remove();
    if (closedBy === 'ok') void valueChanged();
    else if (closedBy === 'cancel' && current >= 0) void replaceDrumset('kit origin');
    if (opener?.isConnected) opener.focus();
  });

  for (let pitch = 0; pitch < 128; pitch += 1) fillRow(pitch);
  sortList();
  document.body.append(dialog.el);
  dialog.el.showModal();
  setEnabledPitchControls(true);
  setCurrent(data.pitch >= 0 && data.pitch < 128 ? data.pitch : order[0], true);
}
