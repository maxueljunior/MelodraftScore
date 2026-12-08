// File > New's tab "Create from template" (item L10a2): MuseScore's CreateFromTemplatePage. Its categories and
// templates are TemplatesModel's (the categories in categories.json's order, the first one and its first template
// chosen; the search finds a template by its title or its category's, and the categories become those of what it
// found), and its preview is TemplatePaintView's: the template's first page, drawn by the engine, fitted to the view
// (TemplatePaintView::resolveDefaultScaling) and centred, with Zoom in and Zoom out. Made the first time the tab is
// shown: only then are the templates (res/templates.json) downloaded. Downloaded with newScore.ts.
import { drawPage } from './draw';
import { lang, t } from './i18n';
import type { TemplatePage } from './instrumentsDialog';
import { NEW_SCORE_CATEGORIES, NEW_SCORE_TEXTS } from './newScoreData';
import type { TemplateList, TemplatePreview } from './protocol';

/** What the tab asks of the page: the list, and a template's preview with its fonts ready (null: it did not read). */
export interface TemplateSource {
  list(): Promise<TemplateList>;
  preview(index: number): Promise<TemplatePreview | null>;
}

/** MuseScore's zoom steps (NotationConfiguration::possibleZoomPercentageList), as the score's (main.ts) */
const ZOOMS = [5, 10, 15, 25, 50, 75, 100, 150, 200, 400, 800, 1600];
/** TemplatePaintView::resolveDefaultScaling: "this value was found experimentally" */
const PROPORTION_FACTOR = 1.2;

export function templatePage(source: TemplateSource): TemplatePage {
  const word = (key: keyof typeof NEW_SCORE_TEXTS): string => NEW_SCORE_TEXTS[key][lang];
  const el = document.createElement('div');
  el.className = 'nt-cols';
  el.hidden = true;

  // --- TemplatesModel
  let list: TemplateList | null = null;
  let search = '';
  let category = -1;
  /** the templates shown, by their index in the list */
  let shown: number[] = [];
  let categories: number[] = [];
  let current: number | null = null;
  let saveCategory = false;
  const categoryTitle = (index: number) => {
    const en = list!.categories[index];
    return NEW_SCORE_CATEGORIES[en]?.[lang] ?? en;
  };
  const accepted = (text: string) => text.toLowerCase().includes(search.toLowerCase());
  const setCurrent = (index: number | null) => {
    if (current === index) return;
    current = index;
    page.changed();
    loadPreview();
  };
  const setShown = (next: number[]) => {
    if (next.length === shown.length && next.every((v, i) => v === shown[i])) return;
    shown = next;
    setCurrent(shown[0] ?? null);
  };
  const setCategories = (next: number[]) => {
    let chosen = next[0] ?? -1;
    if (saveCategory) {
      saveCategory = false;
      chosen = category;
    }
    categories = next;
    category = chosen;
  };
  const byCategory = () => setShown(list!.templates.map((_, i) => i).filter((i) => list!.templates[i].category === category));
  const loadAll = () => {
    setCategories([...new Set(list!.templates.map((templ) => templ.category))]);
    byCategory();
  };
  // updateTemplatesAndCategoriesBySearch
  const bySearch = () => {
    if (!search) {
      loadAll();
      return;
    }
    const found = list!.templates.map((_, i) => i).filter((i) => accepted(list!.templates[i].title) || accepted(categoryTitle(list!.templates[i].category)));
    setCategories([...new Set(found.map((i) => list!.templates[i].category))]);
    setShown(found);
    category = current === null ? -1 : list!.templates[current].category;
  };

  // --- The view: Category, Template (with its search), Preview and the zoom
  const column = (title: string, name: string) => {
    const col = document.createElement('section');
    col.className = `inst-col nt-${name}`;
    const h = document.createElement('h3');
    h.id = `nt-${name}-h`;
    h.textContent = title;
    col.setAttribute('aria-labelledby', h.id);
    col.append(h);
    return col;
  };
  const listbox = (label: string) => {
    const box = document.createElement('div');
    box.className = 'inst-list';
    box.setAttribute('role', 'listbox');
    box.setAttribute('aria-label', label);
    return box;
  };
  const categoryCol = column(word('category'), 'category');
  // (on a phone the categories are a menu, as the Instruments dialog's families)
  const categoryBox = document.createElement('select');
  categoryBox.className = 'nt-category-box';
  categoryBox.setAttribute('aria-label', word('category'));
  categoryBox.addEventListener('change', () => categoryClicked(Number(categoryBox.value)));
  const categoryList = listbox(word('category'));
  categoryCol.append(categoryBox, categoryList);

  const templateCol = column(word('templateList'), 'template');
  const searchBox = document.createElement('input');
  searchBox.type = 'search';
  searchBox.className = 'inst-search';
  searchBox.placeholder = t('search');
  searchBox.setAttribute('aria-label', `${word('templateList')}: ${t('search')}`);
  searchBox.addEventListener('input', () => {
    search = searchBox.value;
    bySearch();
    render();
  });
  const templateList = listbox(word('templateList'));
  templateCol.append(searchBox, templateList);

  const previewCol = column(word('preview'), 'preview');
  const view = document.createElement('div');
  view.className = 'nt-view';
  view.tabIndex = 0;
  view.setAttribute('role', 'img');
  const canvas = document.createElement('canvas');
  view.append(canvas);
  const zooms = document.createElement('div');
  zooms.className = 'nt-zooms';
  const zoomButton = (icon: string, label: string, step: 1 | -1) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'b ic';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${icon}"/></svg>`;
    b.addEventListener('click', () => zoom(step));
    zooms.append(b);
    return b;
  };
  const zoomInButton = zoomButton('i-plus', word('zoomIn'), 1);
  const zoomOutButton = zoomButton('i-minus', word('zoomOut'), -1);
  const previewRow = document.createElement('div');
  previewRow.className = 'nt-preview-row';
  previewRow.append(view, zooms);
  previewCol.append(previewRow);
  el.append(categoryCol, templateCol, previewCol);

  const status = document.createElement('p');
  status.className = 'nt-status';
  status.setAttribute('role', 'status');

  function categoryClicked(index: number) {
    category = index;
    byCategory();
    if (search) {
      saveCategory = true;
      searchBox.value = '';
      search = '';
      bySearch();
    }
    render();
  }

  function render() {
    if (!list) return;
    categoryBox.replaceChildren(...categories.map((c) => new Option(categoryTitle(c), String(c), false, c === category)));
    if (!categories.includes(category)) categoryBox.selectedIndex = -1;
    fill(
      categoryList,
      categories.map((c) => ({ text: categoryTitle(c), selected: c === category })),
      (row) => categoryClicked(categories[row]),
    );
    fill(
      templateList,
      shown.map((i) => ({ text: list!.templates[i].title, selected: i === current })),
      (row) => {
        setCurrent(shown[row]);
        if (search && current !== null) category = list!.templates[current].category;
        render();
      },
      () => current !== null && page.done(),
    );
    templateList.classList.toggle('none', !shown.length);
    templateList.dataset.none = word('noResults');
  }

  /** A list's rows, as the Instruments dialog's: one stop for Tab, the arrows move and choose, Enter is done */
  function fill(box: HTMLElement, rows: { text: string; selected: boolean }[], pick: (row: number) => void, activate?: () => void) {
    const focused = box.contains(document.activeElement) ? Number((document.activeElement as HTMLElement).closest<HTMLElement>('[data-row]')?.dataset.row ?? -1) : -1;
    const active = Math.min(rows.length - 1, Math.max(0, focused >= 0 ? focused : rows.findIndex((row) => row.selected)));
    box.replaceChildren(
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
        item.addEventListener('click', () => pick(at));
        item.addEventListener('dblclick', () => activate?.());
        item.addEventListener('keydown', (event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const next = at + (event.key === 'ArrowDown' ? 1 : -1);
            if (next < 0 || next >= rows.length) return;
            pick(next);
            box.querySelector<HTMLElement>(`[data-row="${next}"]`)?.focus();
          } else if (event.key === ' ') {
            event.preventDefault();
            pick(at);
            box.querySelector<HTMLElement>(`[data-row="${at}"]`)?.focus();
          } else if (event.key === 'Enter' && activate) {
            event.preventDefault();
            activate();
          }
        });
        return item;
      }),
    );
    if (focused >= 0) box.querySelector<HTMLElement>(`[data-row="${active}"]`)?.focus();
    box.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  // --- TemplatePaintView
  let preview: TemplatePreview | null = null;
  /** the page's scale, its fit's when null (adjustCanvas) */
  let scale: number | null = null;
  let previewRequest = 0;
  function loadPreview() {
    const index = current;
    const request = ++previewRequest;
    preview = null;
    scale = null;
    view.setAttribute('aria-label', `${word('preview')}: ${index === null ? '' : list!.templates[index].title}`);
    view.classList.add('loading');
    paint();
    if (index === null) return;
    void source.preview(index).then(
      (drawn) => {
        if (request !== previewRequest) return;
        preview = drawn;
        view.classList.remove('loading');
        paint();
      },
      () => {
        if (request === previewRequest) view.classList.remove('loading');
      },
    );
  }
  const fitScale = (p: TemplatePreview) => Math.min(view.clientWidth / p.size[0], view.clientHeight / p.size[1]) / PROPORTION_FACTOR;
  function zoom(step: 1 | -1) {
    if (!preview) return;
    const percent = (scale ?? fitScale(preview)) * 100;
    const next = step > 0 ? ZOOMS.find((z) => z > percent + 0.01) : [...ZOOMS].reverse().find((z) => z < percent - 0.01);
    if (next === undefined) return;
    scale = next / 100;
    paint();
  }
  function paint() {
    const ctx = canvas.getContext('2d');
    zoomInButton.disabled = zoomOutButton.disabled = !preview;
    if (!ctx || !preview || !view.clientWidth || !view.clientHeight) {
      canvas.width = canvas.height = 0;
      return;
    }
    const s = scale ?? fitScale(preview);
    const ratio = devicePixelRatio;
    const [pw, ph] = [preview.size[0] * s, preview.size[1] * s];
    // The page centred while it fits, and scrolled when zoomed past the view (StyledViewScrollAndZoomArea)
    const width = Math.max(view.clientWidth, pw);
    const height = Math.max(view.clientHeight, ph);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const left = (width - pw) / 2;
    const top = (height - ph) / 2;
    ctx.fillStyle = '#fff';
    ctx.fillRect(Math.round(left * ratio), Math.round(top * ratio), Math.round(pw * ratio), Math.round(ph * ratio));
    drawPage(ctx, preview.page, s * ratio, -left * ratio, -top * ratio);
    zoomInButton.disabled = s * 100 >= ZOOMS[ZOOMS.length - 1] - 0.01;
    zoomOutButton.disabled = s * 100 <= ZOOMS[0] + 0.01;
  }
  new ResizeObserver(() => paint()).observe(view);

  let loading = false;
  const page: TemplatePage = {
    el,
    changed: () => {},
    done: () => {},
    chosen: () => current,
    focus: () => (templateList.querySelector<HTMLElement>('[tabindex="0"]') ?? searchBox).focus(),
    show: () => {
      if (list || loading) return;
      loading = true;
      el.append(status);
      status.textContent = t('opening', word('templateList'));
      void source.list().then(
        (loaded) => {
          loading = false;
          list = loaded;
          status.remove();
          loadAll();
          render();
          if (el.contains(document.activeElement) || !el.hidden) page.focus();
        },
        () => {
          loading = false;
          status.textContent = t('downloadFailed', word('templateList'));
        },
      );
    },
  };
  return page;
}
