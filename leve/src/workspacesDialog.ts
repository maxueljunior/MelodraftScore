// The Workspaces dialog (item L10s of docs/LEVE.md), as the desktop's WorkspacesDialog (src/framework/workspace): the
// workspaces in a list with one chosen, "Save layout as new workspace", Remove, a name changed by a double click, Reset for
// Default once it is edited, and Select, which keeps the list as it is and puts the workspace chosen on the window; Cancel
// leaves the list as it was (but for a name changed or a workspace reset, which the desktop does at once). And the dialog
// that asks the name of a new workspace (NewWorkspaceDialog). The model is workspaces.ts; downloaded when first opened.
import './workspacesDialog.css';
import { ask, button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import { WORKSPACE_TEXTS as text } from './workspacesData';
import { DEFAULT_WORKSPACE, MAX_NAME, byOrder, newNameError, renameError, type Snapshot, type Workspaces } from './workspaces';

const word = (key: keyof typeof text): string => text[key][lang];
const svgIcon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;
const program = 'Melodraft';

/** The question the New workspace dialog asks: the name, with what is wrong with it said under the field. Gives the name
 *  chosen, or null when it is cancelled. */
export function askWorkspaceName(names: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    document.getElementById('workspace-new-dlg')?.remove();
    const dialog = makeDialog('workspace-new-dlg', word('add'));
    const label = document.createElement('label');
    label.htmlFor = 'workspace-name';
    label.textContent = word('name');
    label.className = 'ws-label';
    const input = document.createElement('input');
    input.id = 'workspace-name';
    input.type = 'text';
    input.maxLength = MAX_NAME;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = word('fresh');
    input.setAttribute('aria-describedby', 'workspace-name-error');
    const error = document.createElement('p');
    error.id = 'workspace-name-error';
    error.className = 'ws-error';
    error.setAttribute('role', 'status');
    const create = button(word('create'), 'btn primary');
    create.id = 'workspace-create';
    dialog.foot.append(dialog.cancel, create);
    dialog.body.append(label, input, error);

    let chosen: string | null = null;
    const check = () => {
      const why = newNameError(input.value, names);
      error.textContent = why === 'exists' ? word('exists').replace('%1', input.value) : why === 'invalid' ? word('invalid').replace('%1', input.value) : '';
      input.setAttribute('aria-invalid', String(!!why));
      create.disabled = !input.value || !!why;
    };
    input.addEventListener('input', check);
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (!create.disabled) create.click();
    });
    create.addEventListener('click', () => {
      chosen = input.value;
      dialog.el.close();
    });
    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      resolve(chosen);
    });
    document.body.append(dialog.el);
    check();
    dialog.el.showModal();
    input.focus();
    input.select();
  });
}

/** One row of the list as the dialog holds it: a workspace of the list, or one made here (with the snapshot it takes). */
interface Row {
  name: string;
  snapshot?: Snapshot;
}

/** Opens the dialog; `done` runs after it closed with Select or Cancel, to give the focus back. */
export function openWorkspacesDialog(ws: Workspaces, done: () => void): void {
  document.getElementById('workspaces-dlg')?.remove();
  const dialog = makeDialog('workspaces-dlg', word('title'));
  const lead = document.createElement('p');
  lead.className = 'dlg-text ws-lead';
  lead.textContent = word('lead').replace('%1', program);
  const bar = document.createElement('div');
  bar.className = 'ws-bar';
  const save = button('', 'btn ws-save');
  save.innerHTML = svgIcon('plus');
  save.append(word('save'));
  const remove = button('', 'btn ic ws-remove');
  remove.innerHTML = svgIcon('trash');
  remove.setAttribute('aria-label', word('remove'));
  remove.title = word('remove');
  bar.append(save, remove);
  const list = document.createElement('div');
  list.className = 'ws-list';
  list.setAttribute('role', 'radiogroup');
  list.setAttribute('aria-label', word('title'));
  dialog.body.classList.add('ws-body');
  dialog.body.append(lead, bar, list);
  const select = button(word('select'), 'btn primary');
  select.id = 'workspaces-select';
  dialog.foot.append(dialog.cancel, select);

  let rows: Row[] = ws.names().map((name) => ({ name }));
  let chosen = ws.current;
  let renaming: string | null = null;

  /** The list drawn again; the control that had the focus (by its name and kind) gets it back. */
  const render = (focus?: { name: string; kind: string }) => {
    list.replaceChildren();
    const edited = new Map(ws.entries().map((e) => [e.name, e.edited]));
    for (const { name } of rows) {
      const builtin = name === DEFAULT_WORKSPACE;
      const row = document.createElement('div');
      row.className = 'ws-row';
      row.dataset.name = name;
      if (name === chosen) row.dataset.chosen = '';
      const pick = document.createElement('label');
      pick.className = 'ws-pick';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'workspace';
      radio.checked = name === chosen;
      radio.dataset.kind = 'radio';
      radio.addEventListener('change', () => {
        chosen = name;
        render({ name, kind: 'radio' });
      });
      pick.append(radio);
      if (renaming === name) {
        const field = document.createElement('input');
        field.type = 'text';
        field.className = 'ws-rename';
        field.maxLength = MAX_NAME;
        field.value = name;
        field.autocomplete = 'off';
        field.spellcheck = false;
        field.setAttribute('aria-label', t('rename'));
        field.dataset.kind = 'field';
        const why = document.createElement('span');
        why.className = 'ws-error';
        why.setAttribute('role', 'status');
        const problem = () => renameError(field.value, rows.map((r) => r.name), name);
        field.addEventListener('input', () => {
          const found = problem();
          why.textContent = found === 'empty' ? word('empty') : found === 'exists' ? word('taken') : '';
          field.setAttribute('aria-invalid', String(!!found));
        });
        let finished = false;
        const finish = (keep: boolean) => {
          if (finished) return;
          finished = true;
          renaming = null;
          if (keep && !problem() && field.value !== name) rename(name, field.value);
          else render({ name, kind: 'rename' });
        };
        field.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (problem()) return;
            finish(true);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            finish(false);
          }
        });
        field.addEventListener('blur', () => finish(true));
        pick.append(field, why);
        queueMicrotask(() => {
          field.focus();
          field.select();
        });
      } else {
        const label = document.createElement('span');
        label.className = 'ws-name';
        label.textContent = name;
        pick.append(label);
        pick.addEventListener('dblclick', () => startRename(name));
      }
      row.append(pick);
      if (builtin) {
        const reset = button('', 'btn ws-reset');
        reset.innerHTML = svgIcon('reload');
        reset.append(word('reset'));
        reset.disabled = !edited.get(name);
        reset.dataset.kind = 'reset';
        reset.addEventListener('click', () => void resetDefault());
        row.append(reset);
      } else if (renaming !== name) {
        const pencil = button('', 'btn ic ws-pencil');
        pencil.innerHTML = svgIcon('pencil');
        pencil.setAttribute('aria-label', `${t('rename')}: ${name}`);
        pencil.title = t('rename');
        pencil.dataset.kind = 'rename';
        pencil.addEventListener('click', () => startRename(name));
        row.append(pencil);
      }
      list.append(row);
    }
    remove.disabled = chosen === DEFAULT_WORKSPACE;
    if (focus) {
      const target = [...list.querySelectorAll<HTMLElement>('[data-kind]')].find(
        (el) => el.dataset.kind === focus.kind && el.closest<HTMLElement>('.ws-row')?.dataset.name === focus.name,
      );
      (target && !(target as HTMLButtonElement).disabled ? target : list.querySelector<HTMLElement>('input[type=radio]:checked'))?.focus();
    }
    list.querySelector('[data-chosen]')?.scrollIntoView({ block: 'nearest' });
  };

  const startRename = (name: string) => {
    if (name === DEFAULT_WORKSPACE) return;
    renaming = name;
    render();
  };
  /** Workspace::assignNewName, at once for a workspace that was there, in the list only for one made here. */
  const rename = (from: string, to: string) => {
    const at = rows.findIndex((r) => r.name === from);
    if (!rows[at].snapshot) ws.rename(from, to);
    rows[at] = { ...rows[at], name: to };
    rows.sort((a, b) => byOrder(a.name, b.name));
    if (chosen === from) chosen = to;
    render({ name: to, kind: 'rename' });
  };
  const resetDefault = async () => {
    const answer = await ask(word('resetting'), word('resetQuestion'), [
      { label: t('cancel'), value: 'cancel' },
      { label: word('resetButton'), value: 'reset', primary: true },
    ]);
    if (answer !== 'reset') return;
    ws.reset(DEFAULT_WORKSPACE);
    render({ name: DEFAULT_WORKSPACE, kind: 'reset' });
  };

  save.addEventListener('click', async () => {
    const name = await askWorkspaceName(rows.map((r) => r.name));
    if (name === null) {
      save.focus();
      return;
    }
    // (WorkspaceListModel::createNewWorkspace: a copy of the one chosen, which then is chosen)
    rows.push({ name, snapshot: rows.find((r) => r.name === chosen)?.snapshot ?? ws.snapshot(chosen) });
    rows.sort((a, b) => byOrder(a.name, b.name));
    chosen = name;
    render({ name, kind: 'radio' });
  });
  remove.addEventListener('click', () => {
    if (chosen === DEFAULT_WORKSPACE) return;
    rows = rows.filter((r) => r.name !== chosen);
    chosen = DEFAULT_WORKSPACE;
    render({ name: chosen, kind: 'radio' });
  });
  list.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.key === 'F2' && target.dataset.kind === 'radio') {
      event.preventDefault();
      startRename(target.closest<HTMLElement>('.ws-row')!.dataset.name!);
    }
  });
  select.addEventListener('click', () => {
    ws.apply(rows, chosen);
    dialog.el.close();
  });
  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    done();
  });
  document.body.append(dialog.el);
  render();
  dialog.el.showModal();
  list.querySelector<HTMLElement>('input[type=radio]:checked')?.focus();
}
