// Edit strings (item L9r11): MuseScore's "String data" dialog (EditStringData, editstringdata.ui), which the action
// "edit-strings" opens (NotationActionController::openEditStringsDialog) from the Inspector's "Edit strings" of a string
// tunings (StringTuningsSettingsModel::editStrings). It shows the strings of the string tunings' instrument from the
// highest (in reversed order, as init does), each with "Always open" and its pitch, and the number of frets (a spin box
// from 0 to 99). New string… asks for a pitch (EditPitch: "Note selection") and adds the string below the one selected
// (or at the end), Edit string… (and a double click) changes the selected string's pitch, Delete string takes it away.
// OK applies only when something changed (accept: _modified, or the frets), else it closes as Cancel does.
import './editStrings.css';
import { button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import type { StringsData } from './protocol';

type Words = typeof import('./stringsData').STRINGS_DIALOG;
type InstrString = StringsData['strings'][number];

const SHARP_NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** muse::pitchToString (sharps, with the octave), as EditStringData::midiCodeToStr shows a string's pitch. */
export const pitchName = (pitch: number): string => `${SHARP_NOTES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
const MAX_PITCH = 127;
const MAX_FRETS = 99;

/** The args of the action "edit-strings" (leveedit.cpp): "frets;pitch,open,startFret,useFlat;…" from the lowest string. */
export function stringsArgs(frets: number, strings: InstrString[]): string {
  return [String(frets), ...strings.map((s) => s.join(','))].join(';');
}

/** Opens the dialog on `data`; `apply` gets the args of "edit-strings" when OK changed something (and, item L10h5, the
 *  frets and the strings). Focus goes back to where it was when it closes. */
export async function openEditStrings(data: StringsData, apply: (args: string, frets: number, strings: InstrString[]) => void): Promise<void> {
  const { STRINGS_DIALOG: text } = await import('./stringsData');
  const word = (key: Exclude<keyof Words, 'octaves'>): string => text[key][lang];
  document.getElementById('strings-dlg')?.remove();

  // The working copy, from the highest string (EditStringData::_stringsLoc)
  const local: InstrString[] = data.strings.map((s) => [...s] as InstrString).reverse();
  let current = local.length ? 0 : -1;
  let modified = false;

  const dialog = makeDialog('strings-dlg', word('title'));
  const label = document.createElement('p');
  label.className = 'str-label';
  label.id = 'strings-dlg-tuning';
  label.textContent = word('tuning');

  const table = document.createElement('table');
  table.className = 'str-table';
  table.setAttribute('aria-labelledby', label.id);
  const head = table.createTHead().insertRow();
  // The column's tooltip, written out under the table (the desktop shows it on the header): its bold title left out
  const tip = word('alwaysOpenTip');
  const tipText = tip.replace(/^<b>.*?<\/b><br>/, '');
  for (const [title, cls] of [
    [word('alwaysOpen'), 'str-open'],
    [word('pitch'), 'str-pitch'],
  ]) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.className = cls;
    th.textContent = title;
    head.append(th);
  }
  (head.firstElementChild as HTMLElement).title = tipText;
  const body = table.createTBody();
  const hint = document.createElement('p');
  hint.className = 'str-hint';
  hint.id = 'strings-dlg-hint';
  hint.textContent = tipText;

  const newString = button(word('newString'), 'btn');
  const editString = button(word('editString'), 'btn');
  const deleteString = button(word('deleteString'), 'btn');
  const actions = document.createElement('div');
  actions.className = 'str-actions';
  actions.append(newString, editString, deleteString);

  const fretsId = 'strings-dlg-frets';
  const fretsLabel = document.createElement('label');
  fretsLabel.htmlFor = fretsId;
  fretsLabel.textContent = word('frets');
  const frets = document.createElement('input');
  frets.id = fretsId;
  frets.type = 'number';
  frets.min = '0';
  frets.max = String(MAX_FRETS);
  frets.step = '1';
  frets.inputMode = 'numeric';
  frets.value = String(data.frets);
  let fretsValue = data.frets;
  frets.addEventListener('change', () => {
    const value = Math.round(Number(frets.value));
    if (frets.value.trim() !== '' && !Number.isNaN(value)) fretsValue = Math.min(MAX_FRETS, Math.max(0, value));
    frets.value = String(fretsValue);
  });
  const fretsRow = document.createElement('div');
  fretsRow.className = 'dlg-num str-frets';
  fretsRow.append(fretsLabel, frets);

  dialog.body.append(label, table, hint, actions, fretsRow);

  /** The rows again, with the one selected (QTableWidget's current row) as the table's tab stop. */
  const render = (focus = false) => {
    body.replaceChildren();
    local.forEach((string, row) => {
      const tr = body.insertRow();
      tr.dataset.row = String(row);
      tr.setAttribute('aria-selected', String(row === current));
      const openCell = tr.insertCell();
      openCell.className = 'str-open';
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = string[1] === 1;
      check.setAttribute('aria-label', `${word('alwaysOpen')}: ${pitchName(string[0])}`);
      check.setAttribute('aria-describedby', hint.id);
      check.tabIndex = row === current ? 0 : -1;
      // listItemClicked: the check box flips the string's openness
      check.addEventListener('change', () => {
        local[row][1] = check.checked ? 1 : 0;
        modified = true;
        select(row, false);
      });
      openCell.append(check);
      const pitchCell = tr.insertCell();
      pitchCell.className = 'str-pitch';
      const pitch = button(pitchName(string[0]), 'b str-name');
      pitch.tabIndex = row === current ? 0 : -1;
      pitch.addEventListener('click', () => select(row, false));
      pitch.addEventListener('dblclick', () => void edit());
      pitchCell.append(pitch);
      tr.addEventListener('keydown', (event) => {
        const to = event.key === 'ArrowDown' ? row + 1 : event.key === 'ArrowUp' ? row - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? local.length - 1 : -2;
        if (to === -2) {
          if (event.key === 'Enter' && event.target === pitch) {
            event.preventDefault();
            void edit();
          }
          return;
        }
        event.preventDefault();
        if (to >= 0 && to < local.length) select(to, true, event.target === check ? 'check' : 'pitch');
      });
    });
    editString.disabled = deleteString.disabled = local.length === 0;
    if (focus && current >= 0) body.rows[current]?.querySelector<HTMLElement>('.str-name')?.focus();
  };
  const select = (row: number, focus: boolean, where: 'check' | 'pitch' = 'pitch') => {
    current = row;
    for (const tr of body.rows) {
      const on = Number(tr.dataset.row) === row;
      tr.setAttribute('aria-selected', String(on));
      for (const el of tr.querySelectorAll<HTMLElement>('input, button')) el.tabIndex = on ? 0 : -1;
    }
    if (focus) body.rows[row]?.querySelector<HTMLElement>(where === 'check' ? 'input' : '.str-name')?.focus();
  };

  // editStringClicked
  const edit = async () => {
    if (current < 0) return;
    const pitch = await choosePitch(text, local[current][0]);
    if (pitch === null) return;
    local[current][0] = pitch;
    modified = true;
    render(true);
  };
  editString.addEventListener('click', () => void edit());
  // newStringClicked: below the string selected, or at the end; { newCode, 0 } (fretted)
  newString.addEventListener('click', async () => {
    const pitch = await choosePitch(text, null);
    if (pitch === null) return;
    const at = current + 1 <= 0 ? local.length : current + 1;
    local.splice(at, 0, [pitch, 0, 0, 0]);
    current = at;
    modified = true;
    render(true);
  });
  // deleteStringClicked
  deleteString.addEventListener('click', () => {
    if (current < 0) return;
    local.splice(current, 1);
    current = local.length ? Math.min(current, local.length - 1) : -1;
    modified = true;
    render(true);
    if (current < 0) newString.focus();
  });

  const ok = button(t('ok'), 'btn primary');
  ok.id = 'strings-ok';
  dialog.foot.append(dialog.cancel, ok);
  frets.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      ok.click();
    }
  });
  // accept: the strings back from the lowest, when changed; the frets when changed; nothing applied when neither
  ok.addEventListener('click', () => {
    frets.dispatchEvent(new Event('change'));
    const strings = modified ? [...local].reverse() : data.strings;
    const changed = modified || fretsValue !== data.frets;
    dialog.el.close();
    if (changed) apply(stringsArgs(fretsValue, strings), fretsValue, strings);
  });

  render();
  dialog.el.addEventListener('close', () => dialog.el.remove());
  document.body.append(dialog.el);
  dialog.el.showModal();
  (body.rows[current]?.querySelector<HTMLElement>('.str-name') ?? newString).focus();
}

/** Item L10h5: EditPitch for another dialog (Staff/Part properties' usable pitches) */
export async function pickPitch(pitch: number): Promise<number | null> {
  const { STRINGS_DIALOG } = await import('./stringsData');
  return choosePitch(STRINGS_DIALOG, pitch);
}

/** EditPitch ("Note selection"): a grid of the MIDI pitches, a row for each octave from 9 down to -1 and a column for
 *  each note from C to B and the next C (»C); above G9 there is none. It starts on `pitch`, or on middle C. A click
 *  selects, a double click (and Enter) chooses, OK chooses the one selected. Gives the pitch, or null for Cancel. */
function choosePitch(text: Words, pitch: number | null): Promise<number | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog('pitch-dlg', text.noteTitle[lang]);
    const label = document.createElement('p');
    label.className = 'str-label';
    label.id = 'pitch-dlg-label';
    label.textContent = text.selectNote[lang];
    const grid = document.createElement('table');
    grid.className = 'pitch-grid';
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-labelledby', label.id);
    const head = grid.createTHead().insertRow();
    head.append(document.createElement('td'));
    for (const name of [...SHARP_NOTES, '»C']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = name;
      head.append(th);
    }
    const ROWS = 11;
    const COLS = 13;
    const pitchAt = (row: number, col: number) => (ROWS - 1 - row) * 12 + col;
    let row = pitch === null ? ROWS - 1 - 5 : ROWS - 1 - Math.floor(pitch / 12);
    let col = pitch === null ? 0 : pitch % 12;
    let chosen: number | null = null;
    const cells: (HTMLButtonElement | null)[][] = [];
    const body = grid.createTBody();
    for (let r = 0; r < ROWS; r += 1) {
      const tr = body.insertRow();
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = text.octaves[r][lang];
      tr.append(th);
      cells.push([]);
      for (let c = 0; c < COLS; c += 1) {
        const td = tr.insertCell();
        // Skip MIDI notes above G9
        if (r === 0 && c > 7) {
          cells[r].push(null);
          continue;
        }
        const p = pitchAt(r, c);
        const cell = button(pitchName(Math.min(p, MAX_PITCH)), 'b pitch-cell');
        cell.setAttribute('role', 'gridcell');
        cell.tabIndex = -1;
        cell.addEventListener('click', () => move(r, c, false));
        cell.addEventListener('dblclick', () => choose());
        td.append(cell);
        cells[r].push(cell);
      }
    }
    const move = (r: number, c: number, focus = true) => {
      if (!cells[r]?.[c]) return;
      cells[row][col]?.setAttribute('aria-selected', 'false');
      if (cells[row][col]) cells[row][col]!.tabIndex = -1;
      row = r;
      col = c;
      const cell = cells[r][c]!;
      cell.setAttribute('aria-selected', 'true');
      cell.tabIndex = 0;
      if (focus) cell.focus();
      cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    // on_tableWidget_cellDoubleClicked: the pitch, at most MAX_PITCH
    const choose = () => {
      chosen = Math.min(pitchAt(row, col), MAX_PITCH);
      dialog.el.close();
    };
    grid.addEventListener('keydown', (event) => {
      const steps: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        choose();
        return;
      }
      const step = steps[event.key];
      if (!step) return;
      event.preventDefault();
      move(row + step[0], col + step[1]);
    });
    const wrap = document.createElement('div');
    wrap.className = 'pitch-wrap';
    wrap.append(grid);
    dialog.body.append(label, wrap);
    const ok = button(t('ok'), 'btn primary');
    ok.addEventListener('click', choose);
    dialog.foot.append(dialog.cancel, ok);
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      resolve(chosen);
    });
    document.body.append(dialog.el);
    dialog.el.showModal();
    for (const line of cells) for (const cell of line) cell?.setAttribute('aria-selected', 'false');
    move(row, col);
  });
}
