import { EngineClient } from '../engine/engineClient';
import { addInstrument } from '../edit/musicxmlEdit';
import { NoteInput, clearBars, inputToken } from '../edit/noteInput';
import { ScoreDocument } from '../edit/scoreDocument';
import { removeScore, listScores, saveScore, type StoredScore } from '../library/store';
import { buildScoreModel, type ScoreModel } from '../score/model';
import { prepareScore } from '../score/open';
import {
  INSTRUMENTS,
  PALETTES,
  TEMPLATES,
  filterPalettes,
  searchInstruments,
  searchTemplates,
  type Instrument,
  type PaletteCell,
} from '../search/catalogs';
import { filterContains, shortcutSearchKey, type ShortcutEntry } from '../search/filter';
import { SearchController } from '../search/searchController';
import { NO_SELECTION, selectionStatus, type Selection } from '../search/selection';
import { ScoreView } from '../view/scoreView';
import { SearchBar } from './searchBar';

const IS_MAC = /mac/i.test(navigator.platform);
const MOD = IS_MAC ? 'Cmd' : 'Ctrl';

const SHORTCUTS: ShortcutEntry[] = [
  { code: 'find', title: 'Find / Go to', description: 'Find / Go to', sequence: `${MOD}+F` },
  { code: 'undo', title: 'Undo', description: 'Undo', sequence: `${MOD}+Z` },
  { code: 'redo', title: 'Redo', description: 'Redo', sequence: `${MOD}+Y` },
  { code: 'file-save', title: 'Save', description: 'Save score', sequence: `${MOD}+S` },
  { code: 'zoomin', title: 'Zoom in', description: 'Zoom in', sequence: `${MOD}+=` },
  { code: 'zoomout', title: 'Zoom out', description: 'Zoom out', sequence: `${MOD}+-` },
  { code: 'note-input', title: 'Note input', description: 'Enter or leave note input', sequence: 'N' },
  { code: 'pad-note', title: 'Note duration', description: '64th to whole note', sequence: '1-7' },
  { code: 'pad-dot', title: 'Dot', description: 'Augmentation dot', sequence: '.' },
  { code: 'pad-rest', title: 'Rest', description: 'Enter a rest', sequence: '0' },
  { code: 'note-c', title: 'Enter note', description: 'Enter a note by name', sequence: 'A-G' },
  { code: 'chord-c', title: 'Add to chord', description: 'Add a note above the chord', sequence: 'Shift+A-G' },
  { code: 'tie', title: 'Tie', description: 'Add a tied note', sequence: 'T' },
  { code: 'pitch-up', title: 'Up a semitone', description: 'Raise the pitch', sequence: 'Up' },
  { code: 'pitch-down', title: 'Down a semitone', description: 'Lower the pitch', sequence: 'Down' },
  { code: 'pitch-up-octave', title: 'Up an octave', description: 'Raise an octave', sequence: `${MOD}+Up` },
  { code: 'pitch-down-octave', title: 'Down an octave', description: 'Lower an octave', sequence: `${MOD}+Down` },
  { code: 'voice-1', title: 'Voices 1 to 4', description: 'Change voice', sequence: `${MOD}+Alt+1-4` },
  { code: 'delete', title: 'Delete', description: 'Clear the selected measures', sequence: 'Del' },
];

const INPUT_DURATIONS: [string, string, string][] = [
  ['1', '1/64', '64th note'],
  ['2', '1/32', '32nd note'],
  ['3', '1/16', '16th note'],
  ['4', '1/8', 'Eighth note'],
  ['5', '1/4', 'Quarter note'],
  ['6', '1/2', 'Half note'],
  ['7', '1', 'Whole note'],
];
const DURATION_NAMES: Record<string, string> = { 1: '64th', 2: '32nd', 3: '16th', 4: 'eighth', 5: 'quarter', 6: 'half', 7: 'whole' };

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = element('button', { type: 'button', className }, label);
  node.addEventListener('click', onClick);
  return node;
}

function searchField(label: string, onInput: (text: string) => void): HTMLInputElement {
  const input = element('input', { type: 'search', placeholder: 'Search', autocomplete: 'off' });
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

/** A modal with a search field over a list. Rows are chosen by clicking them. */
function pickerDialog(title: string, searchLabel: string, render: (query: string, list: HTMLElement) => number, extra?: Node): {
  dialog: HTMLDialogElement;
  open: () => void;
} {
  const dialog = element('dialog', { className: 'shortcuts-dialog' });
  const list = element('ul', { className: 'pick-list' });
  const empty = element('p', { className: 'empty-message', hidden: true }, 'No results found');
  let query = '';
  const refresh = (): void => {
    const count = render(query, list);
    empty.hidden = count > 0;
    list.hidden = count === 0;
  };
  const search = searchField(searchLabel, (text) => {
    query = text;
    refresh();
  });
  const close = button('Close', 'secondary-button', () => dialog.close());
  dialog.append(element('h2', {}, title), search, ...(extra ? [extra] : []), empty, list, close);
  return {
    dialog,
    open: () => {
      search.value = '';
      query = '';
      refresh();
      dialog.showModal();
      search.focus();
    },
  };
}

export class App {
  private readonly engine = new EngineClient();
  private readonly view = new ScoreView(
    (page) => this.engine.renderPage(page),
    (hit) => {
      if (this.input?.active) {
        if (hit) this.placeFromClick(hit.renderId, hit.staff, hit.clientX, hit.clientY);
      } else if (hit) {
        this.selectMeasure(hit.renderId, hit.staff, hit.extend);
      } else {
        this.clearSelection();
      }
    },
  );
  private readonly searchBar: SearchBar;
  private controller: SearchController | null = null;
  private model: ScoreModel | null = null;
  private document: ScoreDocument | null = null;
  private input: NoteInput | null = null;
  private reloadQueued = false;
  private selection: Selection = NO_SELECTION;
  private scoreName = '';
  private isApplying = false;
  private scores: StoredScore[] = [];
  private libraryQuery = '';
  private paletteSearchOpen = false;
  private paletteQuery = '';
  private instrumentGroup = '';

  private readonly homePage = element('section', { className: 'home-page' });
  private readonly scorePage = element('section', { className: 'score-page-layout', hidden: true });
  private readonly libraryList = element('ul', { className: 'score-list' });
  private readonly libraryEmpty = element('p', { className: 'empty-message', hidden: true });
  private readonly notice = element('p', { className: 'notice', hidden: true });
  private readonly status = element('div', { className: 'status-text' });
  private readonly zoomLabel = element('span', { className: 'zoom-label' }, '100%');
  private readonly tabHome = button('Home', 'tab', () => this.showPage('home'));
  private readonly tabScore = button('Score', 'tab', () => this.showPage('score'));
  private readonly findButton = button('Find / Go to', 'tab', () => this.searchBar.show());
  private readonly undoButton = button('Undo', 'tab', () => void this.undo());
  private readonly redoButton = button('Redo', 'tab', () => void this.redo());
  private readonly saveButton = button('Save', 'tab', () => this.save());
  private readonly fileInput = element('input', {
    type: 'file',
    accept: '.mscz,.mscx,.musicxml,.xml,.mxl,.mei',
    hidden: true,
  });
  private readonly shortcutsDialog = element('dialog', { className: 'shortcuts-dialog' });
  private readonly inputToolbar = element('div', { className: 'input-toolbar', hidden: true });
  private readonly inputButtons = new Map<string, HTMLButtonElement>();
  private tupletMenu: HTMLSelectElement | null = null;
  private readonly inputToggle = button('Note input', 'input-button', () => this.toggleInput());

  private readonly sidePanel = element('aside', { className: 'side-panel' });
  private readonly palettesBody = element('div', { className: 'panel-body' });
  private readonly instrumentsBody = element('div', { className: 'panel-body', hidden: true });
  private readonly paletteToolbar = element('div', { className: 'panel-tools' });
  private readonly paletteList = element('div');
  private readonly partList = element('ul', { className: 'part-list' });
  private readonly paletteTab = button('Palettes', 'tab is-active', () => this.showPanel('palettes'));
  private readonly instrumentTab = button('Instruments', 'tab', () => this.showPanel('instruments'));

  private readonly instrumentPicker = pickerDialog(
    'Add instruments',
    'Search instruments',
    (query, list) => this.renderInstruments(query, list),
    this.instrumentGroupFilter(),
  );
  private readonly templatePicker = pickerDialog('Create from template', 'Search templates', (query, list) =>
    this.renderTemplates(query, list),
  );

  constructor(private readonly root: HTMLElement) {
    this.searchBar = new SearchBar(
      (text) => void this.controller?.search(text),
      () => this.view.element.focus(),
    );
    this.tabScore.disabled = true;
    this.findButton.disabled = true;
    this.buildLayout();
    this.bindEvents();
    this.refreshToolbar();
    void this.refreshLibrary();
  }

  private buildLayout(): void {
    const shortcuts = button('Shortcuts', 'tab', () => this.shortcutsDialog.showModal());
    const panelToggle = button('Panel', 'tab panel-toggle', () => this.sidePanel.classList.toggle('is-open'));

    const header = element(
      'header',
      { className: 'app-header' },
      element('nav', { className: 'tabs' }, this.tabHome, this.tabScore),
      element('div', { className: 'header-actions' }, panelToggle, this.undoButton, this.redoButton, this.saveButton, this.findButton, shortcuts),
    );

    const zoomOut = button('−', 'icon-button', () => this.stepZoom(-1));
    zoomOut.setAttribute('aria-label', 'Zoom out');
    const zoomIn = button('+', 'icon-button', () => this.stepZoom(1));
    zoomIn.setAttribute('aria-label', 'Zoom in');

    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    const statusBar = element(
      'footer',
      { className: 'status-bar' },
      this.status,
      element('div', { className: 'zoom-controls' }, zoomOut, this.zoomLabel, zoomIn),
    );

    this.buildSidePanel();
    this.buildInputToolbar();
    this.scorePage.append(this.sidePanel, element('div', { className: 'score-main' }, this.inputToolbar, this.view.element, this.searchBar.element, statusBar));
    this.buildHome();
    this.buildShortcuts();
    this.root.append(
      header,
      this.notice,
      this.homePage,
      this.scorePage,
      this.fileInput,
      this.shortcutsDialog,
      this.instrumentPicker.dialog,
      this.templatePicker.dialog,
    );
  }

  private buildInputToolbar(): void {
    const inputButton = (token: string, label: string, title: string): HTMLButtonElement => {
      const node = button(label, 'input-button', () => {
        this.pressInput(token);
        this.view.element.focus();
      });
      node.title = title;
      node.setAttribute('aria-label', title);
      this.inputButtons.set(token, node);
      return node;
    };
    const group = (...buttons: HTMLButtonElement[]): HTMLElement => element('div', { className: 'input-group' }, ...buttons);

    this.inputToolbar.setAttribute('role', 'toolbar');
    this.inputToolbar.setAttribute('aria-label', 'Note input');
    this.inputToggle.title = 'Note input (N)';
    this.inputToolbar.append(
      group(this.inputToggle),
      group(...INPUT_DURATIONS.map(([token, label, title]) => inputButton(token, label, `${title} (${token})`))),
      group(inputButton('.', '.', 'Dot (.)'), inputButton('0', 'Rest', 'Rest (0)')),
      group(inputButton('num+', '♯', 'Sharp (+)'), inputButton('num-', '♭', 'Flat (-)'), inputButton('nat', '♮', 'Natural (=)')),
      group(inputButton('t', 'Tie', 'Tie (T)')),
      element('div', { className: 'input-group' }, this.buildTupletMenu()),
      group(...[1, 2, 3, 4].map((voice) => inputButton(`ctrl+alt+${voice}`, `V${voice}`, `Voice ${voice} (${MOD}+Alt+${voice})`))),
    );
  }

  /** The toolbar's tuplet menu, with the original's names and shortcuts. */
  private buildTupletMenu(): HTMLSelectElement {
    const names = ['Duplet', 'Triplet', 'Quadruplet', 'Quintuplet', 'Sextuplet', 'Septuplet', 'Octuplet', 'Nonuplet'];
    const menu = document.createElement('select');
    menu.className = 'input-tuplet';
    menu.title = 'Tuplet';
    menu.setAttribute('aria-label', 'Tuplet');
    menu.append(new Option('Tuplet', ''), ...names.map((name, index) => new Option(`${name} (${MOD}+${index + 2})`, `ctrl+${index + 2}`)));
    menu.addEventListener('change', () => {
      const token = menu.value;
      menu.value = '';
      if (token) this.pressInput(token);
      this.view.element.focus();
    });
    this.tupletMenu = menu;
    return menu;
  }

  private buildSidePanel(): void {
    this.palettesBody.append(this.paletteToolbar, this.paletteList);
    this.instrumentsBody.append(
      element('div', { className: 'panel-tools' }, button('Add', 'secondary-button', () => this.instrumentPicker.open())),
      this.partList,
    );
    this.sidePanel.append(element('div', { className: 'panel-tabs' }, this.paletteTab, this.instrumentTab), this.palettesBody, this.instrumentsBody);
    this.renderPaletteToolbar();
    this.renderPalettes();
  }

  private showPanel(panel: 'palettes' | 'instruments'): void {
    this.palettesBody.hidden = panel !== 'palettes';
    this.instrumentsBody.hidden = panel !== 'instruments';
    this.paletteTab.classList.toggle('is-active', panel === 'palettes');
    this.instrumentTab.classList.toggle('is-active', panel === 'instruments');
  }

  private renderPaletteToolbar(): void {
    if (!this.paletteSearchOpen) {
      this.paletteToolbar.replaceChildren(
        button('Search palettes', 'secondary-button', () => {
          this.paletteSearchOpen = true;
          this.renderPaletteToolbar();
          this.renderPalettes();
        }),
      );
      return;
    }
    const field = searchField('Search palettes', (text) => {
      this.paletteQuery = text;
      this.renderPalettes();
    });
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closePaletteSearch();
    });
    const close = button('×', 'icon-button', () => this.closePaletteSearch());
    close.setAttribute('aria-label', 'Close palette search');
    this.paletteToolbar.replaceChildren(field, close);
    field.focus();
  }

  private closePaletteSearch(): void {
    this.paletteSearchOpen = false;
    this.paletteQuery = '';
    this.renderPaletteToolbar();
    this.renderPalettes();
  }

  private renderPalettes(): void {
    const searching = this.paletteSearchOpen;
    if (searching && !this.paletteQuery) {
      this.paletteList.replaceChildren(element('p', { className: 'panel-hint' }, 'Start typing to search all palettes'));
      return;
    }
    const palettes = searching ? filterPalettes(PALETTES, this.paletteQuery) : PALETTES;
    if (palettes.length === 0) {
      this.paletteList.replaceChildren(element('p', { className: 'panel-hint' }, 'No results found'));
      return;
    }
    this.paletteList.replaceChildren(
      ...palettes.map((palette) => {
        const cells = palette.cells.map((cell) => button(cell.name, 'palette-cell', () => void this.applyCell(cell)));
        return element(
          'details',
          { className: 'palette', open: searching },
          element('summary', {}, palette.name),
          element('div', { className: 'palette-cells' }, ...cells),
        );
      }),
    );
  }

  private instrumentGroupFilter(): HTMLSelectElement {
    const groups = [...new Set(INSTRUMENTS.map((instrument) => instrument.group))];
    const select = element('select', { className: 'dialog-filter' });
    select.setAttribute('aria-label', 'Instrument family');
    select.append(element('option', { value: '' }, 'All families'), ...groups.map((group) => element('option', { value: group }, group)));
    select.addEventListener('change', () => {
      this.instrumentGroup = select.value;
      this.instrumentPicker.dialog.querySelector('input')?.dispatchEvent(new Event('input'));
    });
    return select;
  }

  private renderInstruments(query: string, list: HTMLElement): number {
    // Like the real dialog, searching looks across every family.
    const instruments = query
      ? searchInstruments(INSTRUMENTS, query)
      : INSTRUMENTS.filter((instrument) => !this.instrumentGroup || instrument.group === this.instrumentGroup);
    list.replaceChildren(
      ...instruments.map((instrument) => {
        // In the source, '*' marks the default transposition and parentheses are decoration.
        const trait = instrument.trait?.replace(/[*()]/g, '').trim();
        const label = trait ? `${instrument.name} (${trait})` : instrument.name;
        const row = element('button', { type: 'button' }, element('span', {}, label), element('span', { className: 'pick-note' }, instrument.group));
        row.addEventListener('click', () => void this.addInstrument(instrument));
        return element('li', {}, row);
      }),
    );
    return instruments.length;
  }

  private renderTemplates(query: string, list: HTMLElement): number {
    const templates = query ? searchTemplates(TEMPLATES, query) : TEMPLATES;
    list.replaceChildren(
      ...templates.map((template) => {
        const row = element('button', { type: 'button' }, element('span', {}, template.title), element('span', { className: 'pick-note' }, template.category));
        row.addEventListener('click', () => void this.openTemplate(template.file, template.title));
        return element('li', {}, row);
      }),
    );
    return templates.length;
  }

  private buildHome(): void {
    const search = searchField('Search recent scores', (text) => {
      this.libraryQuery = text;
      this.renderLibrary();
    });

    this.homePage.append(
      element(
        'div',
        { className: 'home-heading' },
        element('h1', {}, 'Scores'),
        search,
        element(
          'div',
          { className: 'home-actions' },
          button('New score', 'primary-button', () => this.templatePicker.open()),
          button('Open file', 'secondary-button', () => this.fileInput.click()),
          button('Open sample score', 'secondary-button', () => void this.openSample()),
        ),
      ),
      element(
        'p',
        { className: 'home-hint' },
        'Open a MuseScore (.mscz, .mscx), MusicXML (.musicxml, .xml, .mxl) or MEI file, or drop one here. Files stay in this browser.',
      ),
      this.libraryEmpty,
      this.libraryList,
    );
  }

  private buildShortcuts(): void {
    const list = element('ul', { className: 'shortcut-list' });
    const empty = element('p', { className: 'empty-message', hidden: true }, 'No results found');
    const render = (query: string): void => {
      const matches = filterContains(SHORTCUTS, query, shortcutSearchKey);
      empty.hidden = matches.length > 0;
      list.replaceChildren(
        ...matches.map((shortcut) =>
          element('li', {}, element('span', {}, shortcut.title), element('kbd', {}, shortcut.sequence)),
        ),
      );
    };
    this.shortcutsDialog.append(
      element('h2', {}, 'Shortcuts'),
      searchField('Search shortcuts', render),
      empty,
      list,
      button('Close', 'secondary-button', () => this.shortcutsDialog.close()),
    );
    render('');
  }

  private bindEvents(): void {
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (file) void this.openFile(file);
    });

    this.homePage.addEventListener('dragover', (event) => event.preventDefault());
    this.homePage.addEventListener('drop', (event) => {
      event.preventDefault();
      const file = event.dataTransfer?.files[0];
      if (file) void this.openFile(file);
    });

    window.addEventListener('beforeunload', (event) => {
      if (this.document?.isDirty) event.preventDefault();
    });

    window.addEventListener('keydown', (event) => {
      if (!this.handleInputKey(event)) this.handleShortcut(event);
    });
  }

  // Note input

  /** Returns whether the key was used. */
  private handleInputKey(event: KeyboardEvent): boolean {
    if (this.scorePage.hidden || !this.model || document.querySelector('dialog[open]')) return false;
    const target = event.target as HTMLElement;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return false;
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    const isToggle = plain && !event.shiftKey && event.key.toLowerCase() === 'n';

    if (!this.input?.active) {
      if (isToggle) {
        event.preventDefault();
        this.toggleInput();
        return true;
      }
      if (plain && event.key === 'Delete' && this.selection.state === 'range' && this.document) {
        event.preventDefault();
        const { first, last, staff } = this.selection;
        void this.applyEdit((doc) => clearBars(doc, { first, last, staff }), 'These measures could not be cleared.');
        return true;
      }
      return false;
    }

    if (isToggle || (plain && event.key === 'Escape')) {
      event.preventDefault();
      this.stopInput();
      return true;
    }
    const token = inputToken(event, IS_MAC);
    if (!token) return false;
    event.preventDefault();
    this.pressInput(token);
    return true;
  }

  private toggleInput(): void {
    if (this.input?.active) {
      this.stopInput();
      return;
    }
    if (!this.input || !this.model) {
      this.showNotice('This file can be viewed but not edited. Open a MuseScore or MusicXML file to edit.', true);
      return;
    }
    const range = this.selection.state === 'range' ? this.selection : null;
    const bar = range ? range.first : (this.model.pages[this.view.visiblePage]?.firstMeasureIndex ?? 0);
    this.setSelection(NO_SELECTION);
    this.input.start(bar, range ? range.staff : 0);
    this.refreshInputUi();
    this.view.element.focus();
  }

  private stopInput(): void {
    this.input?.stop();
    this.view.setInputCursor(null);
    this.refreshInputUi();
    this.showSelectionStatus();
  }

  private pressInput(token: string): void {
    const input = this.input;
    if (!input?.active) return;
    const bar = input.state.bar;
    this.afterInput(input.key(token), bar);
  }

  private placeFromClick(renderId: string, staff: number, clientX: number, clientY: number): void {
    const input = this.input;
    const measure = this.model?.measures.find((candidate) => candidate.renderId === renderId);
    if (!input?.active || !measure) return;
    if (staff !== input.state.staff) {
      input.state.staff = staff;
      input.state.selected = null;
    }
    const layout = input.voiceLayout(measure.index);
    const position = layout && this.view.staffPosition(renderId, staff, layout.layerIndex, clientX, clientY);
    if (!layout || !position) return;
    const tick = position.eventIndex === null ? 0 : (layout.starts[position.eventIndex] ?? 0);
    const bar = input.state.bar;
    this.afterInput(input.placeAt(measure.index, tick, position.stepsFromTopLine), bar);
  }

  private afterInput(outcome: { kind: string; message?: string }, barBefore: number): void {
    if (outcome.message) this.showNotice(outcome.message, true);
    else if (outcome.kind !== 'ignored') this.showNotice('');
    this.refreshInputUi();
    if (outcome.kind === 'edit') void this.reloadLatest();
    const measure = this.model?.measures[this.input?.state.bar ?? 0];
    if (measure && this.input?.state.bar !== barBefore) void this.view.showItem({ kind: 'measure', measure });
  }

  /** Reflects the input state in the toolbar, status bar and cursor. */
  private refreshInputUi(): void {
    const input = this.input;
    const active = !!input?.active;
    this.inputToolbar.hidden = !input;
    this.inputToggle.classList.toggle('is-active', active);
    this.inputToggle.setAttribute('aria-pressed', String(active));
    for (const [token, node] of this.inputButtons) {
      node.disabled = !active;
      const state = input?.state;
      const on =
        !!state &&
        active &&
        (DURATION_NAMES[token] === state.duration ||
          (token === '.' && state.dots > 0) ||
          (token === 'num+' && state.accidental === 1) ||
          (token === 'num-' && state.accidental === -1) ||
          (token === 'nat' && state.accidental === 0) ||
          token === `ctrl+alt+${state.voice}`);
      node.classList.toggle('is-active', on);
    }
    if (this.tupletMenu) this.tupletMenu.disabled = !active;
    if (!active || !input) {
      this.view.setInputCursor(null);
      return;
    }
    const { bar, tick, staff, voice, duration, dots } = input.state;
    const layout = input.voiceLayout(bar);
    this.view.setInputCursor({
      measureIndex: bar,
      staff,
      layerIndex: layout?.layerIndex ?? -1,
      eventIndex: layout ? layout.starts.indexOf(tick) : -1,
      fraction: layout && layout.length > 0 ? tick / layout.length : 0,
    });
    this.status.textContent = `Note input; Measure: ${bar + 1}; Voice: ${voice}; Duration: ${dots ? 'dotted ' : ''}${duration}`;
  }

  /** Typing can outrun drawing. Only the newest version of the score needs to reach the screen. */
  private async reloadLatest(): Promise<void> {
    if (this.isApplying) {
      this.reloadQueued = true;
      return;
    }
    do {
      this.reloadQueued = false;
      await this.reloadDocument();
    } while (this.reloadQueued);
  }

  private handleShortcut(event: KeyboardEvent): void {
    const modifier = IS_MAC ? event.metaKey : event.ctrlKey;
    if (!modifier || event.altKey) return;
    if (this.scorePage.hidden || !this.controller || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();

    if (key === 'z' || key === 'y') {
      // Text fields keep their own undo.
      if ((event.target as HTMLElement).tagName === 'INPUT') return;
      event.preventDefault();
      void (key === 'y' || event.shiftKey ? this.redo() : this.undo());
    } else if (event.shiftKey) {
      return;
    } else if (key === 'f') {
      // Only with a score open, like the action's CTX_NOTATION_OPENED context.
      event.preventDefault();
      this.searchBar.show();
    } else if (key === 's') {
      event.preventDefault();
      this.save();
    } else if (key === '=' || key === '+') {
      event.preventDefault();
      this.stepZoom(1);
    } else if (key === '-') {
      event.preventDefault();
      this.stepZoom(-1);
    }
  }

  private stepZoom(direction: number): void {
    const current = ZOOM_STEPS.indexOf(this.view.zoomLevel);
    const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, current + direction))];
    this.view.setZoom(next);
    this.zoomLabel.textContent = `${Math.round(next * 100)}%`;
  }

  private showPage(page: 'home' | 'score'): void {
    this.homePage.hidden = page !== 'home';
    this.scorePage.hidden = page !== 'score';
    this.tabHome.classList.toggle('is-active', page === 'home');
    this.tabScore.classList.toggle('is-active', page === 'score');
    this.findButton.disabled = page !== 'score' || !this.controller;
    this.refreshToolbar();
  }

  private refreshToolbar(): void {
    const onScore = !this.scorePage.hidden && !!this.document;
    this.undoButton.disabled = !onScore || !this.document?.canUndo;
    this.redoButton.disabled = !onScore || !this.document?.canRedo;
    this.saveButton.disabled = !onScore;
    if (this.scoreName) this.tabScore.textContent = `${this.document?.isDirty ? '*' : ''}${this.scoreName}`;
  }

  private showNotice(message: string, isError = false): void {
    this.notice.textContent = message;
    this.notice.hidden = message === '';
    this.notice.classList.toggle('is-error', isError);
  }

  // Selection

  private setSelection(selection: Selection): void {
    // Find / Go to selects bars, which ends note input, as its key sequence does in the real app.
    if (selection.state !== 'none' && this.input?.active) this.stopInput();
    this.selection = selection;
    this.view.setSelection(selection);
  }

  private showSelectionStatus(): void {
    this.status.textContent = this.model ? selectionStatus(this.model, this.selection) : '';
  }

  private clearSelection(): void {
    this.setSelection(NO_SELECTION);
    this.showSelectionStatus();
  }

  /** Clicking selects a bar on one staff. Shift+click extends, like the real app. */
  private selectMeasure(renderId: string, staff: number, extend: boolean): void {
    const measures = this.model?.measures.filter((measure) => measure.renderId === renderId);
    if (!measures?.length) return;
    const first = measures[0].index;
    const last = measures[measures.length - 1].index;
    const current = this.selection;
    this.setSelection(
      extend && current.state === 'range'
        ? { ...current, first: Math.min(current.first, first), last: Math.max(current.last, last) }
        : { state: 'range', first, last, staff },
    );
    this.showSelectionStatus();
  }

  // Editing

  private async applyEdit(change: (doc: Document) => boolean, failure: string): Promise<void> {
    if (this.isApplying) return;
    if (!this.document) {
      this.showNotice('This file can be viewed but not edited. Open a MuseScore or MusicXML file to edit.', true);
      return;
    }
    if (!this.document.edit(change)) {
      this.showNotice(failure, true);
      return;
    }
    await this.reloadLatest();
  }

  private async applyCell(cell: PaletteCell): Promise<void> {
    if (this.selection.state !== 'range') {
      this.showNotice('Select one or more measures first.', true);
      return;
    }
    const { first, last, staff } = this.selection;
    await this.applyEdit((doc) => cell.apply(doc, { first, last, staff }), `${cell.name} can't be applied to this selection.`);
  }

  private async addInstrument(instrument: Instrument): Promise<void> {
    this.instrumentPicker.dialog.close();
    await this.applyEdit((doc) => addInstrument(doc, instrument), `${instrument.name} could not be added.`);
  }

  private async undo(): Promise<void> {
    if (!this.document?.undo()) return;
    this.input?.syncWithDocument();
    this.refreshInputUi();
    await this.reloadLatest();
  }

  private async redo(): Promise<void> {
    if (!this.document?.redo()) return;
    this.input?.syncWithDocument();
    this.refreshInputUi();
    await this.reloadLatest();
  }

  private async reloadDocument(): Promise<void> {
    if (!this.document) return;
    this.isApplying = true;
    try {
      await this.showScore({ kind: 'text', data: this.document.xml }, true);
      this.showNotice('');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error.';
      this.showNotice(`The score could not be updated. ${reason}`, true);
    } finally {
      this.isApplying = false;
      this.refreshToolbar();
      this.refreshInputUi();
    }
  }

  private save(): void {
    if (!this.document) return;
    const base = this.scoreName.replace(/\.[^.]+$/, '');
    const name = `${base}.musicxml`;
    const bytes = new TextEncoder().encode(this.document.xml);
    const link = element('a', { href: URL.createObjectURL(new Blob([bytes], { type: 'application/xml' })), download: name });
    link.click();
    URL.revokeObjectURL(link.href);
    this.document.markSaved();
    this.refreshToolbar();
    void saveScore({ name, bytes, lastOpened: Date.now() }).then(() => this.refreshLibraryKeepingPage());
  }

  // Library

  private async refreshLibrary(): Promise<void> {
    await this.refreshLibraryKeepingPage().catch(() => {
      this.scores = [];
      this.renderLibrary();
    });
    this.showPage('home');
  }

  private renderLibrary(): void {
    const matches = filterContains(this.scores, this.libraryQuery, (score) => score.name);
    this.libraryEmpty.hidden = !(this.libraryQuery && matches.length === 0);
    this.libraryEmpty.textContent = 'No results found';
    this.libraryList.replaceChildren(
      ...matches.map((score) => {
        const open = button(score.name, 'score-open', () => void this.openBytes(score.name, score.bytes));
        const remove = button('×', 'icon-button', () => void removeScore(score.name).then(() => this.refreshLibraryKeepingPage()));
        remove.setAttribute('aria-label', `Remove ${score.name} from recent scores`);
        return element('li', {}, open, remove);
      }),
    );
  }

  private async refreshLibraryKeepingPage(): Promise<void> {
    this.scores = await listScores();
    this.renderLibrary();
  }

  // Opening

  private async openSample(): Promise<void> {
    const response = await fetch(`${import.meta.env.BASE_URL}samples/search-fixture.musicxml`);
    if (!response.ok) {
      this.showNotice('The sample score could not be loaded.', true);
      return;
    }
    await this.openBytes('search-fixture.musicxml', new Uint8Array(await response.arrayBuffer()));
  }

  private async openTemplate(file: string, title: string): Promise<void> {
    this.templatePicker.dialog.close();
    const response = await fetch(`${import.meta.env.BASE_URL}templates/${file}`);
    if (!response.ok) {
      this.showNotice(`The template ${title} could not be loaded.`, true);
      return;
    }
    await this.openBytes(`${title}.mscx`, new Uint8Array(await response.arrayBuffer()));
  }

  private async openFile(file: File): Promise<void> {
    await this.openBytes(file.name, new Uint8Array(await file.arrayBuffer()));
  }

  /** Loads into the engine and rebuilds everything derived from the score. */
  private async showScore(input: { kind: 'text'; data: string } | { kind: 'zip'; data: ArrayBuffer }, keepView: boolean): Promise<void> {
    const loaded = await this.engine.load(input);
    const model = buildScoreModel(loaded.mei, loaded.pageCount, new Map(loaded.pageOfRenderId), loaded.timemap);
    const previous = this.selection;

    this.model = model;
    this.view.open(model, keepView);
    this.controller = new SearchController(
      model,
      { setSelection: (selection) => this.setSelection(selection), showItem: (item) => this.view.showItem(item) },
      (status) => {
        this.status.textContent = status;
      },
    );

    if (keepView && previous.state === 'range' && previous.last < model.measures.length) {
      this.setSelection(previous);
    } else {
      this.setSelection(NO_SELECTION);
    }
    this.showSelectionStatus();
    this.renderParts(input.kind === 'text' ? input.data : '');
  }

  private renderParts(xml: string): void {
    const parts = xml ? new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('part-name') : [];
    this.partList.replaceChildren(
      ...Array.from(parts).map((part) => element('li', {}, part.textContent?.trim() ?? '')),
    );
  }

  private async openBytes(name: string, bytes: Uint8Array): Promise<void> {
    if (this.document?.isDirty && !window.confirm(`Discard unsaved changes to ${this.scoreName}?`)) return;
    this.showNotice(`Opening ${name}…`);
    try {
      const prepared = prepareScore(name, bytes);
      await this.showScore(prepared.input, false);

      const text = prepared.input.kind === 'text' ? prepared.input.data : '';
      this.document = ScoreDocument.isEditable(text) ? new ScoreDocument(text) : null;
      this.input = this.document ? new NoteInput(this.document) : null;
      this.refreshInputUi();
      this.scoreName = name;
      this.searchBar.reset();
      this.tabScore.disabled = false;
      this.showPage('score');
      this.view.element.focus();

      this.showNotice(
        prepared.warnings.length > 0 ? `Some notation may be missing or misplaced: ${prepared.warnings.join(', ')}.` : '',
      );
      await saveScore({ name, bytes, lastOpened: Date.now() });
      await this.refreshLibraryKeepingPage();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error.';
      this.showNotice(`Could not open ${name}. ${reason}`, true);
    }
  }
}
