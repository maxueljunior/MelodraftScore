// The Instruments dialog (item L5l6 of docs/LEVE.md): MuseScore's InstrumentsDialog (InstrumentsDialog.qml,
// ChooseInstrumentsPage.qml, FamilyView, InstrumentsView, InstrumentsOnScoreView) with its two models, ported here:
// InstrumentListModel (the genres, the families of a genre, the instruments of a family or of a search, each with its
// traits) and InstrumentsOnScoreListModel ("Your score": the score's instruments and the ones added, sorted by the score
// order, ScoreOrder::instrumentSortingIndex, with the order's "(Customized)" copy when they leave it). Add > New
// instrument opens it to add or remove instruments ("Add or remove instruments"); an instrument's "Replace instrument"
// opens it to choose one ("Select instrument"). Its data come from the engine (leve_instruments); OK gives back what the
// desktop's dialog gives (SelectInstrumentsScenario). Downloaded the first time it opens, with its stylesheet. The names
// are in the app's language (item L5l11): the engine translates the catalog, and gives the name the UI gives each
// template (formatInstrumentTitle, "title").
import './instrumentsDialog.css';
import { button, makeDialog } from './dialog';
import { t } from './i18n';
import type { InstrumentsCatalog, InstrumentSort, InstrumentTemplateData, ScoreOrderData } from './protocol';

/** The dialog's OK when it adds or removes instruments (InstrumentsOnScoreListModel::instruments and currentOrder):
 *  each row, an instrument of the score (its index there) or a new one (-1), with its id and soloist. */
export interface InstrumentsChoice {
  instruments: { part: number; instrument: string; soloist: boolean }[];
  order: string;
  customized: boolean;
}

/** Item L10a2: what the tab "Create from template" gives: the template chosen, by its index in the list. */
export interface TemplateChoice {
  template: number;
}

/** Item L10a2: the tab "Create from template" (newScoreTemplates.ts): its content, made the first time the tab is shown,
 *  whether a template is chosen, and where the keyboard goes. `show` is called each time the tab is shown. `changed` is called when the choice changes, and `done`
 *  when a template is double-clicked (CreateFromTemplatePage's done: the dialog's Done). */
export interface TemplatePage {
  el: HTMLElement;
  show(): void;
  focus(): void;
  chosen(): number | null;
  changed: () => void;
  done: () => void;
}

const ALL_INSTRUMENTS = 'ALL_INSTRUMENTS';
const COMMON = 'common';

/** InstrumentListModel's CombinedInstrument: the templates of one track name (the default trait first), the one chosen. */
interface Combined {
  name: string;
  templates: InstrumentTemplateData[];
  current: number;
}

/** InstrumentsOnScoreListModel's InstrumentItem. */
interface ScoreItem {
  id: string;
  part: number;
  name: string;
  soloist: boolean;
  description: string;
  sort: InstrumentSort | null;
}

/** ScoreOrder::instrumentSortingIndex: the group of the order the instrument is sorted with (the soloists' for a
 *  soloist; its family's, or the instrumentMap's; else its unsorted group's; else the order's unsorted one), times
 *  every template's count, plus its sequence order. 0 for an instrument without a template. */
function sortingIndex(order: ScoreOrderData, count: number, id: string, sort: InstrumentSort | null, soloist: boolean): number {
  if (!sort) return 0;
  const [templateFamily, group, seq] = sort;
  const family = order.map[id] ?? templateFamily;
  let index = order.groups.length;
  let priority = 0;
  for (let i = 0; i < order.groups.length; i++) {
    const [groupFamily, unsorted] = order.groups[i];
    if (groupFamily === '<soloists>' && soloist) return i * count + seq;
    else if (priority < 3 && groupFamily === family) [index, priority] = [i, 3];
    else if (priority < 2 && groupFamily === '<unsorted>' && unsorted === group) [index, priority] = [i, 2];
    else if (priority < 1 && groupFamily === '<unsorted>' && unsorted === '') [index, priority] = [i, 1];
  }
  return index * count + seq;
}

/** ItemMultiSelectionModel::select on a list of rows: one alone; Ctrl (or ⌘) adds or takes away; Shift, the range from
 *  the last one selected. `single`: always one (setSingleItemSelectionMode). Gives the rows selected, the last last. */
function selectRow(selected: number[], row: number, event: MouseEvent | KeyboardEvent | undefined, single: boolean): number[] {
  const ctrl = !single && !!event && (event.ctrlKey || event.metaKey);
  const shift = !single && !!event && event.shiftKey && !ctrl;
  if (ctrl) return selected.includes(row) ? selected.filter((r) => r !== row) : [...selected, row];
  if (shift && selected.length) {
    const start = selected[selected.length - 1];
    const range: number[] = [];
    for (let r = Math.min(start, row); r <= Math.max(start, row); r++) if (r !== row) range.push(r);
    return [...selected.filter((r) => !range.includes(r) && r !== row), ...range, row];
  }
  return [row];
}

/** Item L10a: File > New's second page (newScore.ts), shown after Next: its content, and where the keyboard goes. */
export interface NewScorePage {
  el: HTMLElement;
  focus(): void;
  /** The dialog's texts, MuseScore's (newScoreData.ts) */
  words: { title: string; choose: string; template: string; back: string; next: string; done: string };
  /** Item L10a2: the tab "Create from template", and the tab the dialog opens on (preferredScoreCreationMode) */
  templates: TemplatePage;
  fromTemplate: boolean;
}

/** Opens the dialog. With `replace` (an instrument's id and name; item L10g7: both empty for an instrument change's
 *  instrument), it chooses one instrument ("Select instrument") and
 *  gives its template's id; else it gives the list of "Your score". null when it was cancelled. The keyboard goes back
 *  to `opener` when it closes. With `newScore` (item L10a), it is the New score dialog (NewScoreDialog.qml): its first
 *  page chooses the instruments of a new score (from none, in the first order), Next and Back go to `newScore`'s page
 *  and back, and Done, on either, gives the list. */
export function showInstrumentsDialog(
  catalog: InstrumentsCatalog,
  opener: HTMLElement | null,
  replace?: { instrument: string; name: string },
  newScore?: NewScorePage,
): Promise<InstrumentsChoice | TemplateChoice | string | null> {
  const single = !!replace;
  // The arrow, in the stroke of the Layout panel's icons (which the panel puts in the page)
  if (!document.getElementById('i-inst-right')) {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<svg xmlns="http://www.w3.org/2000/svg" style="display:none"><symbol id="i-inst-right" viewBox="0 0 20 20"><path d="M4 10h11.5M10.5 5l5 5-5 5"/></symbol></svg>',
    );
  }
  return new Promise((resolve) => {
    const dialog = makeDialog('inst-dlg', newScore ? newScore.words.title : t(single ? 'instSelect' : 'instAddRemove'));
    dialog.el.classList.add('dlg-inst');
    dialog.el.classList.toggle('new-score', !!newScore);
    dialog.el.classList.toggle('single', single);
    let result: InstrumentsChoice | TemplateChoice | string | null = null;
    /** Item L10a2: the tab "Create from template" is the one shown */
    let onTemplates = false;

    // --- InstrumentListModel
    const templates = catalog.templates;
    const byId = new Map(templates.map((templ) => [templ.id, templ]));
    // loadGenres: Common first, then "All instruments", then the others
    const common = catalog.genres.find((genre) => genre.id === COMMON);
    const genres = [...(common ? [common] : []), { id: ALL_INSTRUMENTS, name: t('instAll') }, ...catalog.genres.filter((genre) => genre.id !== COMMON)];
    let genre = '';
    let group = '';
    let search = '';
    let savedGenre = '';
    let savedGroup = '';
    let saveGroup = false;
    let groups: { id: string; name: string }[] = [];
    let instruments: Combined[] = [];
    let chosen: number[] = [];

    const searching = () => search !== '';
    const accepted = (templ: InstrumentTemplateData, byGroup = true) => {
      if (searching()) return templ.track.toLowerCase().includes(search.toLowerCase());
      if (byGroup && templ.group !== group) return false;
      return genre === ALL_INSTRUMENTS || templ.genres.includes(genre);
    };
    const loadGroups = () => {
      const next = catalog.groups.filter((g) => templates.some((templ) => templ.group === g.id && accepted(templ, false)));
      if (next.length === groups.length && next.every((g, i) => g === groups[i])) return;
      groups = next;
      if (!groups.some((g) => g.id === group) && !searching()) setGroup(groups[0]?.id ?? '');
    };
    const loadInstruments = () => {
      const byName = new Map<string, InstrumentTemplateData[]>();
      for (const templ of templates) {
        if (!accepted(templ)) continue;
        const list = byName.get(templ.track) ?? [];
        if (templ.isDefault) list.unshift(templ);
        else list.push(templ);
        byName.set(templ.track, list);
      }
      const next: Combined[] = [...byName].map(([track, list]) => ({
        name: list.length === 1 ? list[0].title : track,
        templates: list,
        current: 0,
      }));
      // sortInstruments: where the search text is in the name, then the sequence order (ties as they came)
      const lower = search.toLowerCase();
      next.sort((a, b) => {
        const pa = a.name.toLowerCase().indexOf(lower);
        const pb = b.name.toLowerCase().indexOf(lower);
        return pa === pb ? a.templates[a.current].seq - b.templates[b.current].seq : pa - pb;
      });
      const same = next.length === instruments.length && next.every((c, i) => c.name === instruments[i].name && c.templates.length === instruments[i].templates.length);
      if (same) return;
      instruments = next;
      chosen = [];
    };
    const setGenre = (id: string) => {
      if (genre === id) return;
      genre = id;
      loadGroups();
      loadInstruments();
    };
    const setGroup = (id: string) => {
      group = id;
      loadInstruments();
    };
    // updateStateBySearch
    const searchChanged = () => {
      if (saveGroup && !searching()) savedGenre = '';
      const genreSaved = savedGenre !== '';
      if (searching() && !genreSaved && genre !== ALL_INSTRUMENTS) {
        savedGenre = genre;
        setGenre(ALL_INSTRUMENTS);
      } else if (!searching() && genreSaved) {
        setGenre(savedGenre);
        savedGenre = '';
      } else {
        loadGroups();
        loadInstruments();
      }
      if (searching() && !savedGroup) {
        savedGroup = group;
        setGroup('');
      } else if (!searching()) {
        setGroup(savedGroup);
        savedGroup = '';
      }
      saveGroup = false;
    };
    // load: Common, and the first family, or the family of the instrument replaced
    setGenre(COMMON);
    setGroup(replace ? (byId.get(replace.instrument)?.group ?? groups[0]?.id ?? '') : (groups[0]?.id ?? ''));

    const chosenTemplate = (row: number) => instruments[row].templates[instruments[row].current];

    // --- InstrumentsOnScoreListModel
    const count = catalog.count;
    const orders: ScoreOrderData[] = [...catalog.orders];
    let orderIndex = 0;
    let items: ScoreItem[] = [];
    let picked: ScoreItem[] = [];
    if (newScore) {
      // NewScoreModel: no instruments yet, the repository's first order (Orchestra), and the custom one after them
      if (!orders.some((order) => order.id === catalog.custom.id)) orders.push(catalog.custom);
    } else if (!single) {
      items = catalog.parts.map((part) => ({
        id: part.instrument,
        part: part.part,
        name: part.name,
        soloist: part.soloist,
        description: byId.get(part.instrument)?.description ?? '',
        sort: part.sort,
      }));
      // loadOrders: the custom order when missing, the score's own when it is none of them, and its "(Customized)" copy
      // when the instruments are out of it
      if (!orders.some((order) => order.id === catalog.custom.id)) orders.push(catalog.custom);
      const current = catalog.current ?? orders[0];
      if (!orders.some((order) => order.id === current.id)) orders.push({ ...current, customized: false });
      orderIndex = Math.max(0, orders.findIndex((order) => order.id === current.id));
      if (current.customized) orderIndex = customize(orders[orderIndex]);
    }
    function order(): ScoreOrderData {
      return orders[orderIndex];
    }
    function indexOf(item: ScoreItem): number {
      return sortingIndex(order(), count, item.id, item.sort, item.soloist);
    }
    function customize(of: ScoreOrderData): number {
      orders.splice(orderIndex + 1, 0, { ...of, customized: true });
      return orderIndex + 1;
    }
    // verifyScoreOrder: into the "(Customized)" copy when the list leaves the order, back when it follows it again
    const verifyOrder = () => {
      const current = order();
      const indices = items.map(indexOf);
      const matching = current.id === 'custom' || indices.every((value, i) => i === 0 || value >= indices[i - 1]);
      if (matching !== current.customized) return;
      if (!matching) {
        orderIndex = customize(current);
        return;
      }
      if (!current.customized) return;
      const plain = orders.findIndex((o) => !o.customized && o.id === current.id);
      if (plain >= 0) {
        orderIndex = plain;
        orders.splice(plain + 1, 1);
      }
    };
    // insertInstrument: before the first with a greater index
    const insert = (list: ScoreItem[], item: ScoreItem) => {
      const value = indexOf(item);
      const at = list.findIndex((other) => indexOf(other) > value);
      if (at < 0) list.push(item);
      else list.splice(at, 0, item);
    };
    const addSelected = () => {
      const next = [...items];
      for (const row of [...chosen].sort((a, b) => a - b)) {
        const templ = chosenTemplate(row);
        insert(next, {
          id: templ.id,
          part: -1,
          name: templ.title,
          soloist: false,
          description: templ.description,
          sort: [templ.family, templ.group, templ.seq],
        });
      }
      items = next;
      picked = [];
      verifyOrder();
      render();
      scoreList.lastElementChild?.scrollIntoView({ block: 'nearest' });
    };
    const removeSelected = () => {
      if (!picked.length) return;
      items = items.filter((item) => !picked.includes(item));
      picked = [];
      verifyOrder();
      render();
    };
    // SelectableItemListModel::moveSelectionUp and moveSelectionDown (moveRows, with QList::move)
    const move = (down: boolean) => {
      const rows = picked.map((item) => items.indexOf(item)).sort((a, b) => a - b);
      if (!rows.length) return;
      const source = rows[0];
      const destination = down ? rows[rows.length - 1] + 1 : source - 1;
      const step = source > destination ? 1 : 0;
      for (let i = 0, offset = 0; i < rows.length; i++, offset += step) {
        const [item] = items.splice(source + offset, 1);
        items.splice(destination + offset, 0, item);
      }
      verifyOrder();
      render();
    };
    const toggleSoloist = (item: ScoreItem) => {
      item.soloist = !item.soloist;
      const next = items.filter((other) => other !== item);
      insert(next, item);
      items = next;
      picked = [];
      verifyOrder();
      render();
    };
    const setOrder = (index: number) => {
      if (index === orderIndex) return;
      orderIndex = index;
      // updateInstrumentsOrder (ties as they are)
      items = items.map((item, at) => ({ item, at })).sort((a, b) => indexOf(a.item) - indexOf(b.item) || a.at - b.at).map(({ item }) => item);
      picked = [];
      render();
    };
    const orderName = (o: ScoreOrderData) => {
      const name = o.id === 'custom' ? t('instCustom') : o.title;
      return o.customized ? t('instCustomized', name) : name;
    };

    // --- The view
    const help = document.createElement('p');
    help.className = 'dlg-text inst-help';
    // (item L10g7: an instrument change's instrument, NotationInteraction::selectInstrument, has none replaced)
    help.textContent = single ? (replace!.name ? t('instReplaceHelp', replace!.name) : t('instChangeHelp')) : t('instHelp');

    const cols = document.createElement('div');
    cols.className = 'inst-cols';

    // FamilyView: the genre and the families of it
    const familyCol = column(t('instFamily'), 'inst-family-h');
    const genreBox = document.createElement('select');
    genreBox.setAttribute('aria-label', t('instFamily'));
    genres.forEach((g) => genreBox.add(new Option(g.name, g.id)));
    genreBox.addEventListener('change', () => {
      setGenre(genreBox.value);
      clearSearch();
      render();
    });
    // On a phone the families are a second menu
    const groupBox = document.createElement('select');
    groupBox.className = 'inst-group-box';
    groupBox.setAttribute('aria-label', t('instFamily'));
    groupBox.addEventListener('change', () => groupSelected(groupBox.value));
    const groupList = listbox(t('instFamily'));
    groupList.classList.add('inst-groups');
    familyCol.append(genreBox, groupBox, groupList);

    // InstrumentsView: the search and the instruments, each with its traits
    const instCol = column(t('instInstruments'), 'inst-inst-h');
    const searchBox = document.createElement('input');
    searchBox.type = 'search';
    searchBox.className = 'inst-search';
    searchBox.placeholder = t('search');
    searchBox.setAttribute('aria-label', `${t('instInstruments')}: ${t('search')}`);
    searchBox.addEventListener('input', () => {
      search = searchBox.value;
      searchChanged();
      render();
    });
    const instList = listbox(t('instInstruments'));
    instList.setAttribute('aria-multiselectable', String(!single));
    instCol.append(searchBox, instList);
    function clearSearch() {
      if (!search) return;
      searchBox.value = '';
      search = '';
      searchChanged();
    }
    function groupSelected(id: string) {
      setGroup(id);
      if (searching()) {
        saveGroup = true;
        clearSearch();
      }
      render();
    }

    // The arrow between the lists: "Add selected instruments to score"
    const addCol = document.createElement('div');
    addCol.className = 'inst-arrow';
    const addButton = iconButton('i-inst-right', t('instAddSelected'), () => addSelected());
    addButton.classList.add('inst-add');
    const addLabel = document.createElement('span');
    addLabel.textContent = t('instAddSelected');
    addButton.append(addLabel);
    addCol.append(addButton);

    // InstrumentsOnScoreView: the order, Remove, the list, and the moves beside it
    const scoreCol = column(t('instYourScore'), 'inst-score-h');
    const orderRow = document.createElement('div');
    orderRow.className = 'inst-order';
    const orderBox = document.createElement('select');
    orderBox.setAttribute('aria-label', t('instOrder'));
    orderBox.addEventListener('change', () => setOrder(Number(orderBox.value)));
    const removeButton = iconButton('i-del', t('instRemove'), () => removeSelected());
    orderRow.append(orderBox, removeButton);
    const scoreList = listbox(t('instYourScore'));
    scoreList.setAttribute('aria-multiselectable', 'true');
    const empty = document.createElement('p');
    empty.className = 'inst-empty';
    empty.textContent = t('instChoose');
    scoreCol.append(orderRow, scoreList, empty);
    const movesCol = document.createElement('div');
    movesCol.className = 'inst-moves';
    const upButton = iconButton('i-up', t('instMoveUp'), () => move(false));
    const downButton = iconButton('i-down', t('instMoveDown'), () => move(true));
    movesCol.append(upButton, downButton);

    if (single) cols.append(familyCol, instCol);
    else cols.append(familyCol, instCol, addCol, scoreCol, movesCol);
    let nextButton: HTMLButtonElement | null = null;

    // The description of the instrument selected, then Cancel and OK
    const description = document.createElement('p');
    description.className = 'dlg-where inst-desc';
    description.setAttribute('aria-live', 'polite');
    const ok = button(newScore ? newScore.words.done : t('ok'), 'btn primary');
    ok.addEventListener('click', () => submit());

    if (newScore) {
      // NewScoreDialog: the first page (ChooseInstrumentsAndTemplatesPage: its tabs "Choose instruments" and, item
      // L10a2, "Create from template"), Next to the second (ScoreInfoPage) and Back, and Done on both
      const first = document.createElement('div');
      first.className = 'ns-page';
      const tabs = document.createElement('div');
      tabs.className = 'ns-tabs';
      tabs.setAttribute('role', 'tablist');
      const chooseTab = button(newScore.words.choose, 'ns-tab');
      const templateTab = button(newScore.words.template, 'ns-tab');
      const templates = newScore.templates;
      templates.el.classList.add('ns-panel');
      cols.classList.add('ns-panel');
      const tabList = [chooseTab, templateTab];
      tabList.forEach((tab, i) => {
        const panel = i ? templates.el : cols;
        tab.setAttribute('role', 'tab');
        tab.id = `ns-tab-${i}`;
        panel.id = `ns-panel-${i}`;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        tab.setAttribute('aria-controls', panel.id);
        tab.addEventListener('click', () => showTab(i === 1, true));
      });
      // The arrows move between the tabs, as the desktop's tab bar (one stop for Tab)
      tabs.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        showTab(!onTemplates, false);
        tabList[onTemplates ? 1 : 0].focus();
      });
      /** ChooseInstrumentsAndTemplatesPage's bar: the page of the tab, and the keyboard into it (focusOnSelected) */
      const showTab = (toTemplates: boolean, focusPage: boolean) => {
        onTemplates = toTemplates;
        tabList.forEach((tab, i) => {
          const on = (i === 1) === toTemplates;
          tab.setAttribute('aria-selected', String(on));
          tab.tabIndex = on ? 0 : -1;
        });
        cols.hidden = toTemplates;
        templates.el.hidden = !toTemplates;
        // (the templates are downloaded the first time; again after a download that failed)
        if (toTemplates) templates.show();
        render();
        if (!focusPage) return;
        if (toTemplates) templates.focus();
        else (searchBox.value ? searchBox : instList.querySelector<HTMLElement>('[tabindex="0"]') ?? searchBox).focus();
      };
      templates.changed = () => render();
      templates.done = () => submit();
      tabs.append(chooseTab, templateTab);
      // (no help line: ChooseInstrumentsPage has none, and the Instruments dialog's speaks of its OK)
      first.append(tabs, cols, templates.el);
      showTab(newScore.fromTemplate, false);
      newScore.el.classList.add('ns-page');
      newScore.el.hidden = true;
      dialog.body.append(first, newScore.el);
      const back = button(newScore.words.back, 'btn');
      // (ns-next: the guide of item L11 points at it)
      const next = button(newScore.words.next, 'btn ns-next');
      const showPage = (second: boolean) => {
        first.hidden = second;
        newScore.el.hidden = !second;
        back.hidden = !second;
        next.hidden = second;
        description.textContent = '';
        if (second) newScore.focus();
        else if (onTemplates) newScore.templates.focus();
        else (searchBox.value ? searchBox : instList.querySelector<HTMLElement>('[tabindex="0"]') ?? searchBox).focus();
      };
      back.hidden = true;
      back.addEventListener('click', () => showPage(false));
      next.addEventListener('click', () => ready() && showPage(true));
      nextButton = next;
      dialog.foot.append(description, dialog.cancel, back, next, ok);
    } else {
      dialog.body.append(help, cols);
      dialog.foot.append(description, dialog.cancel, ok);
    }

    /** ChooseInstrumentsAndTemplatesPage::hasSelection: instruments chosen, or (item L10a2) a template */
    function ready(): boolean {
      return onTemplates ? newScore?.templates.chosen() != null : items.length > 0;
    }

    function submit() {
      if (onTemplates) {
        const template = newScore!.templates.chosen();
        if (template == null) return;
        result = { template };
        dialog.el.close();
        return;
      }
      if (single) {
        if (chosen.length !== 1) return;
        result = chosenTemplate(chosen[0]).id;
      } else {
        if (!items.length) return;
        result = {
          instruments: items.map((item) => ({ part: item.part, instrument: item.id, soloist: item.soloist })),
          order: order().id,
          customized: order().customized,
        };
      }
      dialog.el.close();
    }

    function render() {
      // Families
      genreBox.value = genre;
      groupBox.replaceChildren(...groups.map((g) => new Option(g.name, g.id, false, g.id === group)));
      if (!groups.some((g) => g.id === group)) groupBox.selectedIndex = -1;
      fill(
        groupList,
        groups.map((g) => ({ text: g.name, selected: g.id === group })),
        (row) => groupSelected(groups[row].id),
      );
      // Instruments
      fill(
        instList,
        instruments.map((combined, row) => ({ text: combined.name, selected: chosen.includes(row), traits: combined })),
        (row, event) => {
          chosen = selectRow(chosen, row, event, single);
          // selectInstrument while searching: the family of the one selected, or none
          if (searching()) group = chosen.length === 1 ? chosenTemplate(chosen[0]).group : '';
          render();
        },
        () => (single ? submit() : chosen.length && addSelected()),
      );
      instList.classList.toggle('none', !instruments.length);
      instList.dataset.none = searching() ? t('instNone', search) : '';
      const one = chosen.length === 1 ? chosenTemplate(chosen[0]) : null;
      description.textContent = one?.description ?? (picked.length === 1 ? picked[0].description : '');
      addButton.disabled = !chosen.length;
      // Your score
      orderBox.replaceChildren(...orders.map((o, i) => new Option(`${t('instOrder')} ${orderName(o)}`, String(i), false, i === orderIndex)));
      fill(
        scoreList,
        items.map((item) => ({ text: item.soloist ? `${t('instSoloist')} ${item.name}` : item.name, selected: picked.includes(item), soloist: item })),
        (row, event) => {
          const rows = selectRow(
            picked.map((item) => items.indexOf(item)),
            row,
            event,
            false,
          );
          picked = rows.map((r) => items[r]);
          render();
        },
        undefined,
        () => removeSelected(),
      );
      scoreList.hidden = !items.length;
      empty.hidden = items.length > 0;
      const rows = picked.map((item) => items.indexOf(item)).sort((a, b) => a - b);
      removeButton.disabled = !rows.length;
      upButton.disabled = !rows.length || rows[0] <= 0;
      downButton.disabled = !rows.length || rows[rows.length - 1] >= items.length - 1;
      ok.disabled = single ? chosen.length !== 1 : !ready();
      if (nextButton) nextButton.disabled = !ready();
      // (the instruments' description is the first tab's: ChooseInstrumentsAndTemplatesPage's description)
      if (onTemplates) description.textContent = '';
    }

    /** A list's rows (a listbox: one stop for Tab, the arrows move and select, Shift with them a range). */
    function fill(
      list: HTMLElement,
      rows: { text: string; selected: boolean; traits?: Combined; soloist?: ScoreItem }[],
      pick: (row: number, event?: MouseEvent | KeyboardEvent) => void,
      activate?: () => void,
      remove?: () => void,
    ) {
      const focused = list.contains(document.activeElement) ? Number((document.activeElement as HTMLElement).closest<HTMLElement>('[data-row]')?.dataset.row ?? -1) : -1;
      const active = Math.min(rows.length - 1, Math.max(0, focused >= 0 ? focused : rows.findIndex((row) => row.selected)));
      list.replaceChildren(
        ...rows.map((row, at) => {
          const item = document.createElement('div');
          item.className = 'inst-row';
          item.dataset.row = String(at);
          item.setAttribute('role', 'option');
          item.setAttribute('aria-selected', String(row.selected));
          item.tabIndex = at === active ? 0 : -1;
          const name = document.createElement('span');
          name.className = 'inst-name';
          name.textContent = row.text;
          item.append(name);
          if (row.traits && row.traits.templates.length > 1) {
            const combined = row.traits;
            const traits = document.createElement('select');
            traits.className = 'inst-traits';
            traits.setAttribute('aria-label', `${combined.name} ${t('instTraits')}`);
            combined.templates.forEach((templ, i) => traits.add(new Option(templ.trait, String(i), false, i === combined.current)));
            traits.addEventListener('click', (event) => event.stopPropagation());
            traits.addEventListener('keydown', (event) => event.stopPropagation());
            traits.addEventListener('change', () => {
              combined.current = Number(traits.value);
              pick(at);
            });
            item.append(traits);
          }
          if (row.soloist && row.selected) {
            const solo = button(t(row.soloist.soloist ? 'instUndoSoloist' : 'instMakeSoloist'), 'btn inst-solo');
            const of = row.soloist;
            solo.addEventListener('click', (event) => {
              event.stopPropagation();
              toggleSoloist(of);
            });
            solo.addEventListener('keydown', (event) => event.stopPropagation());
            item.append(solo);
          }
          item.addEventListener('click', (event) => pick(at, event));
          item.addEventListener('dblclick', () => activate?.());
          item.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const next = at + (event.key === 'ArrowDown' ? 1 : -1);
              if (next < 0 || next >= rows.length) return;
              pick(next, event.shiftKey ? event : undefined);
              list.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus();
            } else if (event.key === ' ') {
              event.preventDefault();
              pick(at, event);
              list.querySelector<HTMLElement>(`[data-row="${at}"]`)?.focus();
            } else if (event.key === 'Enter' && activate) {
              event.preventDefault();
              activate();
            } else if ((event.key === 'Delete' || event.key === 'Backspace') && remove) {
              event.preventDefault();
              remove();
              scoreList.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
            }
          });
          return item;
        }),
      );
      if (focused >= 0) list.querySelector<HTMLElement>(`[data-row="${active}"]`)?.focus();
    }

    dialog.el.addEventListener('close', () => {
      dialog.el.remove();
      opener?.focus();
      resolve(result);
    });
    render();
    document.body.append(dialog.el);
    dialog.el.showModal();
    // onNavigationActivateRequested: the family list first; on a phone, the search. Item L10a: New score's first page
    // starts in the search (InstrumentsView's search field takes the focus there)
    if (newScore && onTemplates) newScore.templates.focus();
    else (newScore || matchMedia('(max-width: 760px)').matches ? searchBox : groupList.querySelector<HTMLElement>('[tabindex="0"]'))?.focus();
  });
}

/** A column of the dialog: its title over its controls. */
function column(text: string, id: string): HTMLElement {
  const col = document.createElement('section');
  col.className = 'inst-col';
  col.setAttribute('aria-labelledby', id);
  const h = document.createElement('h3');
  h.id = id;
  h.textContent = text;
  col.append(h);
  return col;
}

function listbox(label: string): HTMLElement {
  const list = document.createElement('div');
  list.className = 'inst-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label);
  return list;
}

/** One of the dialog's icon buttons (FlatButton with an icon), its name the desktop's tooltip. */
function iconButton(icon: string, label: string, run: () => void): HTMLButtonElement {
  const b = button('', 'b ic');
  b.setAttribute('aria-label', label);
  b.title = label;
  b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}"/></svg>`;
  b.addEventListener('click', run);
  return b;
}
