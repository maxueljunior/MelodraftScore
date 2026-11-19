// Edit > Preferences (item L4e of docs/LEVE.md): MuseScore Studio's PreferencesDialog (PreferencesDialog.qml,
// PreferencesModel), in the app's dialog style. The pages are listed in MuseScore's order; each page that exists here
// is a function in PAGES below, and the others stay in the list, switched off, saying so. Today only Import
// (ImportPreferencesPage.qml): its settings change a copy, OK keeps it (PreferencesModel::apply) and Cancel, Esc or
// the cross drop it (rollbackSettings); "Reset preferences" asks first and puts the defaults back at once, as
// resetFactorySettings does. Downloaded the first time the dialog opens.
import { ask, button, makeDialog } from './dialog';
import { lang, t } from './i18n';
import { IMPORT_DEFAULTS, loadImportPrefs, saveImportPrefs, type ImportPrefs } from './importPrefs';
import { PREFERENCE_PAGES, PREFERENCE_TEXTS, SHORTEST_NOTES } from './preferencesData';

const tr = (key: keyof typeof PREFERENCE_TEXTS): string => PREFERENCE_TEXTS[key][lang];

/** The page last opened (PreferencesModel's preferencesDialogLastOpenedPageId), while the app is open. */
let lastPage = 'import';

/** A page of the dialog: it draws its settings into `panel` from `draft`, and draws them again after a reset. */
interface Page {
  build(panel: HTMLElement, draft: ImportPrefs): void;
}

let uid = 0;
const id = (name: string) => `prefs-${name}-${++uid}`;

function section(title: string): HTMLElement {
  const sec = document.createElement('section');
  sec.className = 'dlg-sec prefs-sec';
  const h = document.createElement('h3');
  h.id = id('sec');
  h.textContent = title;
  sec.setAttribute('aria-labelledby', h.id);
  sec.append(h);
  return sec;
}

function checkbox(text: string, checked: boolean, change?: (on: boolean) => void, hint?: string): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'dlg-check';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  if (change) input.addEventListener('change', () => change(input.checked));
  else input.disabled = true;
  const span = document.createElement('span');
  span.textContent = text;
  if (hint) {
    const small = document.createElement('small');
    small.className = 'dlg-hint';
    small.textContent = hint;
    span.append(small);
  }
  label.append(input, span);
  return label;
}

/** ComboBoxWithTitle: the title at the left and the choice beside it, at the column's width. */
function combo(title: string, options: { value: string; text: string }[], value: string, change?: (value: string) => void): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'prefs-combo';
  const span = document.createElement('span');
  span.textContent = title;
  span.id = id('title');
  const select = document.createElement('select');
  select.setAttribute('aria-labelledby', span.id);
  for (const option of options) select.add(new Option(option.text, option.value, false, option.value === value));
  if (change) select.addEventListener('change', () => change(select.value));
  else select.disabled = true;
  label.append(span, select);
  return label;
}

/** A setting of a format that does not open here yet: drawn as in MuseScore, switched off, with the reason. */
function notYetNote(format: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'dlg-text prefs-off';
  p.textContent = t('prefsFormatNotYet', format);
  return p;
}

/** Preferences > Import (ImportPreferencesPage.qml), its sections in MuseScore's order. */
const importPage: Page = {
  build(panel, draft) {
    const lead = document.createElement('p');
    lead.className = 'dlg-text prefs-lead';
    lead.textContent = t('prefsImportLead');
    panel.append(lead);

    // ImportStyleSection: "Built-in style", or "Use style file" with the file. Choosing "Use style file" without a
    // file keeps the built-in style, as in MuseScore (the setting is the file's path, empty for none).
    const style = section(tr('styleSection'));
    const group = id('style');
    const radio = (text: string, checked: boolean) => {
      const label = document.createElement('label');
      label.className = 'dlg-check';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = group;
      input.checked = checked;
      const span = document.createElement('span');
      span.textContent = text;
      label.append(input, span);
      return { label, input };
    };
    const builtIn = radio(tr('builtInStyle'), !draft.style);
    const useFile = radio(tr('useStyleFile'), !!draft.style);
    const fileRow = document.createElement('div');
    fileRow.className = 'prefs-file';
    const path = document.createElement('input');
    path.type = 'text';
    path.readOnly = true;
    path.value = draft.style?.name ?? '';
    path.placeholder = t('prefsNoFile');
    path.setAttribute('aria-label', tr('useStyleFile'));
    const choose = button(t('prefsChoose'), 'btn');
    choose.title = tr('chooseStyle');
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = '.mss';
    picker.hidden = true;
    picker.setAttribute('aria-label', `${tr('chooseStyle')} (${tr('styleFilter')} (*.mss))`);
    const filePart = (on: boolean) => {
      path.disabled = !on;
      choose.disabled = !on;
    };
    filePart(!!draft.style);
    builtIn.input.addEventListener('change', () => {
      draft.style = null;
      path.value = '';
      filePart(false);
    });
    useFile.input.addEventListener('change', () => filePart(true));
    choose.addEventListener('click', () => picker.click());
    picker.addEventListener('change', () => {
      const file = picker.files?.[0];
      picker.value = '';
      if (!file) return;
      void file.text().then((text) => {
        draft.style = { name: file.name, text };
        path.value = file.name;
      });
    });
    fileRow.append(path, choose, picker);
    style.append(builtIn.label, useFile.label, fileRow);

    // CharsetsSection: only Overture reads it, and Overture does not open yet (item L4b); MuseScore's default, GBK.
    const charsets = section(tr('charsets'));
    charsets.classList.add('prefs-disabled');
    charsets.append(combo(tr('overtureCharset'), [{ value: 'GBK', text: 'GBK' }], 'GBK'), notYetNote('Overture'));

    const musicXml = section(tr('musicXml'));
    musicXml.append(
      checkbox(tr('importLayout'), draft.musicXmlLayout, (on) => (draft.musicXmlLayout = on)),
      checkbox(tr('importBreaks'), draft.musicXmlBreaks, (on) => (draft.musicXmlBreaks = on)),
      checkbox(tr('defaultFont'), draft.musicXmlDefaultFont, (on) => (draft.musicXmlDefaultFont = on)),
      checkbox(tr('inferText'), draft.musicXmlInferText, (on) => (draft.musicXmlInferText = on)),
    );

    const midi = section(tr('midi'));
    midi.append(
      combo(
        tr('shortestNote'),
        SHORTEST_NOTES.map((note) => ({ value: String(note.value), text: note[lang] })),
        String(draft.midiShortestNote),
        (value) => (draft.midiShortestNote = Number(value)),
      ),
      checkbox(tr('roundTempo'), draft.midiRoundTempo, (on) => (draft.midiRoundTempo = on)),
    );

    const mei = section(tr('mei'));
    mei.append(checkbox(tr('meiLayout'), draft.meiLayout, (on) => (draft.meiLayout = on)));

    // MnxSection: MNX does not open yet (item L4c); on by default, with MuseScore's tooltip written out.
    const mnx = section(tr('mnx'));
    mnx.classList.add('prefs-disabled');
    mnx.append(checkbox(tr('mnxExact'), true, undefined, tr('mnxExactTip')), notYetNote('MNX'));

    panel.append(style, charsets, musicXml, midi, mei, mnx);
  },
};

/** The pages that exist here, by PreferencesModel's id. */
const PAGES: Record<string, Page> = { import: importPage };

/** Opens Edit > Preferences. The keyboard goes back to `opener` when it closes. */
export function showPreferences(opener: HTMLElement | null): void {
  if (document.getElementById('prefs-dlg')) return;
  const dialog = makeDialog('prefs-dlg', tr('title'));
  let draft: ImportPrefs = loadImportPrefs();
  if (!PAGES[lastPage]) lastPage = 'import';

  const layout = document.createElement('div');
  layout.className = 'prefs';
  const nav = document.createElement('div');
  nav.className = 'prefs-nav';
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', tr('title'));
  nav.setAttribute('aria-orientation', 'vertical');
  const side = document.createElement('div');
  side.className = 'prefs-main';
  const note = document.createElement('p');
  note.className = 'dlg-text prefs-note';
  note.setAttribute('role', 'status');
  const panel = document.createElement('div');
  panel.className = 'prefs-page';
  panel.setAttribute('role', 'tabpanel');
  panel.tabIndex = -1;
  side.append(note, panel);
  layout.append(nav, side);
  dialog.body.append(layout);
  dialog.body.classList.add('prefs-body');

  const tabs = PREFERENCE_PAGES.map((page) => {
    const tab = button(page[lang], 'prefs-tab');
    tab.id = `prefs-tab-${page.id}`;
    tab.setAttribute('role', 'tab');
    const exists = !!PAGES[page.id];
    if (!exists) {
      tab.setAttribute('aria-disabled', 'true');
      tab.title = t('notYet');
    }
    tab.addEventListener('click', () => {
      if (!exists) {
        note.textContent = t('notYetOf', page[lang]);
        return;
      }
      note.textContent = '';
      show(page.id);
    });
    nav.append(tab);
    return { tab, page };
  });
  // Up and down (and on a phone, where the list is a row, left and right) move along the list; Home and End.
  nav.addEventListener('keydown', (event) => {
    const list = tabs.map(({ tab }) => tab);
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    let j: number;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') j = (i + 1) % list.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') j = (i - 1 + list.length) % list.length;
    else if (event.key === 'Home') j = 0;
    else if (event.key === 'End') j = list.length - 1;
    else return;
    event.preventDefault();
    list[j].focus();
  });

  function show(pageId: string): void {
    lastPage = pageId;
    for (const { tab, page } of tabs) {
      const selected = page.id === pageId;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) panel.setAttribute('aria-labelledby', tab.id);
    }
    panel.replaceChildren();
    PAGES[pageId].build(panel, draft);
    tabs.find(({ page }) => page.id === pageId)?.tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // PreferencesButtonsPanel: "Reset preferences" at the left, then Cancel and OK
  const reset = button(tr('reset'), 'btn dlg-left');
  reset.addEventListener('click', () => {
    void ask(tr('resetAsk'), tr('resetText'), [
      { label: t('cancel'), value: 'cancel', primary: true },
      { label: tr('resetButton'), value: 'reset' },
    ]).then((answer) => {
      if (answer !== 'reset') return;
      draft = { ...IMPORT_DEFAULTS };
      saveImportPrefs(draft);
      show(lastPage);
    });
  });
  const ok = button(tr('ok'), 'btn primary');
  ok.addEventListener('click', () => {
    if (!saveImportPrefs(draft)) {
      note.textContent = t('prefsNotKept');
      return;
    }
    dialog.el.close();
  });
  dialog.foot.append(reset, dialog.cancel, ok);

  dialog.el.addEventListener('close', () => {
    dialog.el.remove();
    opener?.focus();
  });
  document.body.append(dialog.el);
  show(lastPage);
  dialog.el.showModal();
  tabs.find(({ page }) => page.id === lastPage)?.tab.focus();
}
