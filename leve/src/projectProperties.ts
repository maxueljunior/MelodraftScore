// File > Project properties (item L10o): MuseScore's ProjectPropertiesDialog (ProjectPropertiesView, PropertyItem and
// ProjectPropertiesFileInfoPanel.qml), downloaded the first time it opens. The score's information, one row each: the
// fourteen standard properties in the model's order (Copyright on several lines), then the score's other tags, whose
// name is edited too and which Delete takes away; New property adds an empty one at the end. Under them, always in view,
// the file's: its path, the version and revision of the program that saved it and its API level. OK gives the engine
// every tag the score is to have, in one undo, but only when the information changed (projectPropertiesModel.ts); Cancel
// and Esc leave it as it was.
import './projectProperties.css';
import { button, makeDialog } from './dialog';
import { t, type MessageKey } from './i18n';
import { revisionText, rowsOf, tagsArgs, tagsFromRows, type ProjectData, type PropertyRow } from './projectPropertiesModel';

export type { ProjectData } from './projectPropertiesModel';

let made = 0;

/** Opens the dialog on the engine's `data`; `filePath` is the file's (empty for a score not saved yet). `apply` gets the
 *  action's args when OK changed the information. Focus goes back to where it was when it closes. */
export function openProjectProperties(data: ProjectData, filePath: string, apply: (args: string) => void): void {
  document.getElementById('props-dlg')?.remove();
  const dialog = makeDialog('props-dlg', t('ppTitle'));
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const rows = rowsOf(data.tags);

  const list = document.createElement('div');
  list.className = 'pp-list';
  const add = button(t('ppNewProperty'), 'btn dlg-left');

  const field = (row: PropertyRow, id: string): HTMLInputElement | HTMLTextAreaElement => {
    const input = row.multiLine ? document.createElement('textarea') : document.createElement('input');
    if (input instanceof HTMLInputElement) input.type = 'text';
    else input.rows = 2;
    input.id = id;
    input.className = 'pp-text pp-value';
    input.value = row.value;
    input.spellcheck = false;
    input.addEventListener('input', () => {
      row.value = input.value;
    });
    return input;
  };

  /** A row's line: its name (a label, or a field for one of the user's own), its value, and Delete for the user's own */
  const line = (row: PropertyRow): HTMLElement => {
    const el = document.createElement('div');
    el.className = row.label ? 'pp-row' : 'pp-row pp-own';
    if (row.multiLine) el.classList.add('pp-multi');
    const id = `pp-${++made}`;
    const value = field(row, `${id}-value`);
    if (row.label) {
      const label = document.createElement('label');
      label.className = 'pp-name';
      label.htmlFor = value.id;
      label.textContent = t(row.label);
      el.append(label, value);
      return el;
    }
    // PropertyItem's name field and value field, with the desktop's hints ("Property" and "Value")
    const name = document.createElement('input');
    name.type = 'text';
    name.id = `${id}-name`;
    name.className = 'pp-text pp-name';
    name.value = row.name;
    name.placeholder = t('ppProperty');
    name.setAttribute('aria-label', t('ppProperty'));
    name.spellcheck = false;
    value.placeholder = t('ppValue');
    const remove = button('', 'b ic pp-delete');
    remove.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-del"/></svg>';
    const named = () => {
      value.setAttribute('aria-label', row.name ? `${row.name}: ${t('ppValue')}` : t('ppValue'));
      const label = row.name ? `${t('delete')}: ${row.name}` : t('delete');
      remove.setAttribute('aria-label', label);
      remove.title = label;
    };
    named();
    name.addEventListener('input', () => {
      row.name = name.value;
      named();
    });
    remove.addEventListener('click', () => {
      // ProjectPropertiesModel::deleteProperty; the focus goes to the next row, else the previous one, else New property
      rows.splice(rows.indexOf(row), 1);
      const next = el.nextElementSibling ?? el.previousElementSibling;
      el.remove();
      ((next?.querySelector('input.pp-name, .pp-value') as HTMLElement | null) ?? add).focus();
    });
    el.append(name, value, remove);
    return el;
  };
  list.append(...rows.map(line));

  // ProjectPropertiesFileInfoPanel: the file's path, and the version, revision and API level of the program that saved it
  const info = document.createElement('dl');
  info.className = 'pp-info';
  const fact = (label: MessageKey, value: string, wide = false) => {
    const pair = document.createElement('div');
    pair.className = wide ? 'pp-fact pp-path' : 'pp-fact';
    const dt = document.createElement('dt');
    dt.textContent = t(label).trim();
    const dd = document.createElement('dd');
    dd.textContent = value;
    pair.append(dt, dd);
    return pair;
  };
  const versions = document.createElement('div');
  versions.className = 'pp-versions';
  versions.append(fact('ppVersion', data.version), fact('ppRevision', revisionText(data.revision)), fact('ppApiLevel', String(data.mscVersion)));
  info.append(fact('ppFilePath', filePath, true), versions);
  dialog.body.append(list, info);

  add.addEventListener('click', () => {
    // ProjectPropertiesModel::newProperty: an empty row at the end, shown, with its name's field focused
    const row: PropertyRow = { key: '', name: '', value: '' };
    rows.push(row);
    const el = line(row);
    list.append(el);
    el.scrollIntoView({ block: 'nearest' });
    el.querySelector<HTMLInputElement>('input.pp-name')?.focus();
  });
  const ok = button(t('ok'), 'btn primary');
  dialog.foot.append(add, dialog.cancel, ok);
  ok.addEventListener('click', () => {
    const tags = tagsFromRows(data.tags, rows);
    dialog.el.close();
    if (tags) apply(tagsArgs(tags));
  });
  // Enter in a one-line field is OK, as in the app's other dialogs
  list.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.isComposing) {
      event.preventDefault();
      ok.click();
    }
  });

  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    if (opener?.isConnected) opener.focus();
  });
  document.body.append(dialog.el);
  dialog.el.showModal();
  list.querySelector<HTMLElement>('.pp-value')?.focus();
}
