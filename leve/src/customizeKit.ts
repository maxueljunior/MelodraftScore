// Customize kit (item L9r18): MuseScore's CustomizeKitDialog (customizekitdialog.ui and .cpp), which the action
// "customize-kit" opens (PaletteActionsController::openCustomizeKitDialog) from the Percussion panel's Customize kit.
// The list of the 128 MIDI pitches (No., Note, Shortcut, Name; sorted by the name, from Z, and by a column's header),
// and for the pitch selected its name, notehead group, default voice, staff line, shortcut and stem direction. As the
// desktop, each change of a field is applied to the score at once (valueChanged: NotationParts::replaceDrumset, "Edit
// drumset"), and so are OK and Apply; Cancel puts the drumset back as it was (cancel); Esc and the close cross close
// it as it is (reject). A name typed is kept when another pitch is selected or something else changes. Edit noteheads
// (the custom noteheads), the drum's picture and Load… and Save as… are not here yet.
import './customizeKit.css';
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import { shortcutDialog } from './percussion';
import type { EngineClient } from './engineClient';
import type { KitData } from './protocol';

export interface KitHost {
  engine: EngineClient;
  /** Waits until the engine has the score shown; false when there is none. */
  ready(): Promise<boolean>;
  /** Changes the drumset ("percussion-drumset" with `args`), and resolves once done. */
  change(args: string): Promise<void>;
}

/** One drum of the dialog's drumset (m_editedDrumset): the fields it edits. `head` is the notehead group's XML tag ("" for
 *  none, "custom" for the drum's own noteheads). */
interface Drum {
  name: string;
  head: string;
  line: number;
  voice: number;
  stem: number;
  shortcut: string;
}

type Words = typeof import('./kitData').KIT_DIALOG;

/** pitch2string (engraving/dom/utils.cpp): the note in lower case with sharps, upper case below octave 0, and the octave */
const SHARPS = ['c', 'c♯', 'd', 'd♯', 'e', 'f', 'f♯', 'g', 'g♯', 'a', 'a♯', 'b'];
export const kitPitchName = (pitch: number): string => {
  const octave = Math.floor(pitch / 12) - 1;
  const name = SHARPS[pitch % 12];
  return (octave < 0 ? name.toUpperCase() : name) + octave;
};

/** The args of "percussion-drumset kit" (leveedit.cpp): a line for each drum, "pitch\thead\tline\tvoice\tstem\tshortcut\tname". */
export function kitArgs(drums: Map<number, Drum>): string {
  const lines = [...drums].sort(([a], [b]) => a - b).map(([pitch, d]) => [pitch, d.head, d.line, d.voice, d.stem, d.shortcut, d.name].join('\t'));
  return ['kit', ...lines].join('\n');
}

/** Columns of the list (CustomizeKitDialog's Column) */
const PITCH = 0;
const NOTE = 1;
const SHORTCUT = 2;
const NAME = 3;
const STAFF_LINE_MIN = -12;
const STAFF_LINE_MAX = 99;

/** Opens Customize kit on the drumset of the note input's instrument (nothing without one). */
export async function openCustomizeKit(host: KitHost, opener: HTMLElement | null): Promise<void> {
  if (!(await host.ready())) return;
  const data: KitData | null = await host.engine.request('kit', {}).catch(() => null);
  if (!data) return;
  const { KIT_DIALOG, KIT_HEADS } = await import('./kitData');
  const word = (key: keyof Words): string => KIT_DIALOG[key][lang];
  document.getElementById('kit-dlg')?.remove();

  // m_originDrumset and m_editedDrumset (only what the dialog edits); `shown` the names as translatedName gives them
  const origin: Drum[] = data.drums.map(([name, , head, line, voice, stem, shortcut]) => ({ name, head, line, voice, stem, shortcut }));
  const edited: Drum[] = origin.map((d) => ({ ...d }));
  const translated = data.drums.map(([name, tname]) => [name, tname] as const);
  /** Drumset::translatedName: the drum's name in the app's language, for the names the drumset had (the engine's) */
  const translatedName = (pitch: number): string => {
    const [name, tname] = translated[pitch];
    return edited[pitch].name === name ? tname : edited[pitch].name;
  };
  const isValid = (pitch: number) => edited[pitch].name !== '';
  /** The drums the dialog changed (so far), which each replaceDrumset sends */
  const touched = new Set<number>();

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
  // (the custom noteheads, Edit noteheads, are not here yet: Custom is only shown for a drum that has them)
  const customOption = headSelect.options[headSelect.options.length - 1];
  customOption.disabled = true;
  customOption.title = t('notYet');
  const customBox = document.createElement('label');
  customBox.className = 'kit-custom';
  const customCheck = document.createElement('input');
  customCheck.type = 'checkbox';
  customCheck.disabled = true;
  customBox.title = t('notYet');
  customBox.append(customCheck, word('editNoteheads'));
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
  form.append(
    field('kit-name', word('nameLabel'), nameInput),
    field('kit-head', word('noteheadGroup'), headSelect),
    customBox,
    field('kit-voice', word('defaultVoice'), voiceSelect),
    field('kit-line', word('staffLine'), lineInput),
    field('kit-shortcut', word('shortcutLabel'), shortcutButton),
    field('kit-stem', word('stemDirection'), stemSelect),
  );
  layout.append(listWrap, form);
  dialog.body.append(layout);

  // Load… and Save as… (a drumset file, .drm) are not here yet
  const load = button(word('load'), 'btn dlg-left');
  const save = button(word('saveAs'), 'btn');
  for (const b of [load, save]) {
    b.setAttribute('aria-disabled', 'true');
    b.title = t('notYet');
    b.addEventListener('click', () => {});
  }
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
  /** Edit noteheads checked (customGbox): set by the drum selected when it is valid, as setCustomNoteheadsGUIEnabled */
  let customOn = false;
  const rows: HTMLTableRowElement[] = [];
  const cellText = (pitch: number, column: number): string =>
    column === PITCH ? String(pitch) : column === NOTE ? kitPitchName(pitch) : column === SHORTCUT ? edited[pitch].shortcut : rowName[pitch];
  /** The Name column's text of each row (the item's text: what nameChanged and itemChanged set) */
  const rowName = Array.from({ length: 128 }, (_, p) => translatedName(p));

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

  const setEnabledPitchControls = (enable: boolean) => {
    for (const control of [headSelect, voiceSelect, lineInput, shortcutButton, stemSelect]) control.disabled = !enable;
    form.classList.toggle('off', !enable);
  };
  const setCustomNoteheadsGUIEnabled = (enabled: boolean) => {
    customOn = enabled;
    customCheck.checked = enabled;
    headSelect.disabled = enabled;
    if (enabled) headSelect.value = 'custom';
  };
  const headIndex = () => headSelect.selectedIndex;
  const showShortcut = (pitch: number) => {
    shortcutButton.textContent = edited[pitch].shortcut || word('none');
  };

  /** CustomizeKitDialog::itemChanged: the fields of the row left kept (not applied), those of the row selected shown */
  const setCurrent = (pitch: number, focus: boolean) => {
    if (pitch === current) {
      if (focus) rows[pitch].focus();
      return;
    }
    const previous = current;
    if (previous >= 0) {
      const drum = edited[previous];
      drum.name = nameInput.value;
      if (customOn) drum.head = 'custom';
      else if (headIndex() >= 0) drum.head = headSelect.value;
      drum.line = lineValue();
      drum.voice = Number(voiceSelect.value);
      drum.stem = Number(stemSelect.value);
      touched.add(previous);
      rowName[previous] = translatedName(previous);
      fillRow(previous);
      rows[previous].setAttribute('aria-selected', 'false');
      rows[previous].tabIndex = -1;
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
    if (isValid(pitch)) setCustomNoteheadsGUIEnabled(drum.head === 'custom');
    headSelect.value = drum.head;
    if (drum.head === '') headSelect.selectedIndex = -1;
    customOption.disabled = drum.head !== 'custom';
    showShortcut(pitch);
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
  const changes = (drumset: Drum[]): Map<number, Drum> => new Map([...touched, current].map((p) => [p, drumset[p]]));
  let applying: Promise<void> = Promise.resolve();
  const replaceDrumset = (drumset: Drum[]) => {
    const args = kitArgs(changes(drumset));
    applying = applying.then(() => host.change(args));
    return applying;
  };

  /** CustomizeKitDialog::valueChanged: the fields of the pitch selected into the drumset, applied to the score */
  const valueChanged = (): Promise<void> => {
    if (current < 0) return applying;
    const drum = edited[current];
    drum.name = nameInput.value;
    if (customOn || headSelect.value === 'custom') {
      drum.head = 'custom';
      setCustomNoteheadsGUIEnabled(true);
    } else {
      // (NoteHeadGroup of no data, an empty combo box: 0, the normal one)
      drum.head = headIndex() >= 0 ? headSelect.value : 'normal';
      setCustomNoteheadsGUIEnabled(false);
    }
    drum.line = lineValue();
    drum.voice = Number(voiceSelect.value);
    drum.stem = Number(stemSelect.value);
    touched.add(current);
    return replaceDrumset(edited);
  };
  for (const control of [headSelect, voiceSelect, stemSelect]) control.addEventListener('change', () => void valueChanged());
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

  let closedBy: 'ok' | 'cancel' | null = null;
  // bboxClicked: Apply and OK apply (valueChanged: the last name typed too); Cancel puts the drumset back (cancel)
  apply.addEventListener('click', () => void valueChanged());
  ok.addEventListener('click', async () => {
    closedBy = 'ok';
    dialog.el.close();
  });
  dialog.cancel.addEventListener('click', () => (closedBy = 'cancel'), { capture: true });
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (closedBy === 'ok') void valueChanged();
    else if (closedBy === 'cancel' && current >= 0) void replaceDrumset(origin);
    if (opener?.isConnected) opener.focus();
  });

  for (let pitch = 0; pitch < 128; pitch += 1) fillRow(pitch);
  sortList();
  document.body.append(dialog.el);
  dialog.el.showModal();
  setEnabledPitchControls(true);
  setCurrent(data.pitch >= 0 && data.pitch < 128 ? data.pitch : order[0], true);
}
