// File > Convert file…, a PDF of more pages than one conversion takes (item L43 of docs/LEVE.md): the person sees which
// pages go, all of them at first (item L43c), and can choose only some, by their small pictures or by writing them ("1-5, 8").
// What is converted is a new PDF of those pages only, a few at a time (convertFile.ts), made here (pdfPages.worker.ts's
// `take`), so the service and the converter in the browser stay as they are. Every PDF is
// opened here when it is chosen, to count its pages; one that fits shows nothing, one PDFium cannot open goes on as it did
// before (the converter says what is wrong with it), and one with a password is said at once. The pictures are drawn one
// at a time and only near what is in view, and given back when they leave it: a book of hundreds of pages on a phone.
import './convertPages.css';
import { firstPages, pagesText, readPages } from './convertRules';
import { cn, ct, sentences } from './convertTexts';
import { button } from './dialog';
import type { PdfAnswer, PdfRequest } from './pdfPages.worker';

/** What the PDF is: it goes whole, its pages are to be chosen, it wants a password, or PDFium could not say. */
export type PdfState = 'whole' | 'choose' | 'locked' | 'unknown';

export interface PagesHost {
  /** the pages one conversion takes now; a longer PDF goes in several, and its pages can be chosen */
  atOnce(): number;
  /** how long `pages` pages take, in words; and the pages (or minutes of music) a person can convert in a day */
  time(pages: number): string;
  day(): number;
  /** what scrolls around the pages */
  scroller: HTMLElement;
  /** the pages of this PDF converted already, and the ones chosen before (a conversion that came back) */
  done: ReadonlySet<number>;
  chosen?: number[];
}

export interface PagesPicker {
  readonly file: File;
  readonly el: HTMLElement;
  readonly state: PdfState | null;
  readonly total: number;
  readonly pages: number[];
  /** settles once the PDF is open, or after a while without it */
  readonly ready: Promise<PdfState>;
  /** The pages to convert, or null once it was said, and shown, what is wrong with the choice. */
  check(): number[] | null;
  /** A PDF of those pages alone; null when it cannot be made (the file is gone, or no memory). */
  take(pages: number[]): Promise<File | null>;
  /** The limits changed. */
  refresh(): void;
  focus(): void;
  drop(): void;
}

/** A network that never gives PDFium must not hold the conversion. */
const WAIT_MS = 20_000;
/** A PDF that opens at once says nothing of it. */
const QUIET_MS = 400;
/** The pictures' size: the box they fit in (convertPages.css), as sharp as a phone's memory likes. */
const [WIDE, TALL] = [112, 149];
const SHARP = Math.min(2, globalThis.devicePixelRatio || 1);

/** Item L43c: a PDF of those pages of `file`, made with no choice open (the pieces of a long one after the first); null when
 *  it cannot be made. The worker ends with it: PDFium keeps tens of megabytes. */
export function takePages(file: File, pages: number[]): Promise<File | null> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./pdfPages.worker.ts', import.meta.url), { type: 'module', name: 'pdf-pages' });
    const end = (bytes: ArrayBuffer | null) => {
      clearTimeout(waiting);
      worker.terminate();
      resolve(bytes && new File([bytes], file.name, { type: 'application/pdf' }));
    };
    const waiting = window.setTimeout(() => end(null), WAIT_MS * 3);
    worker.onerror = () => end(null);
    worker.onmessage = ({ data }: MessageEvent<PdfAnswer>) => {
      if (data.type === 'count') worker.postMessage({ type: 'take', pages } satisfies PdfRequest);
      else end(data.type === 'taken' ? data.bytes : null);
    };
    worker.postMessage({ type: 'open', file } satisfies PdfRequest);
  });
}

export function pagesPicker(file: File, host: PagesHost): PagesPicker {
  const el = document.createElement('div');
  el.className = 'cv-pages';
  const said = document.createElement('p');
  said.className = 'cv-pages-said';
  said.setAttribute('role', 'status');
  el.append(said);

  let state: PdfState | null = null;
  let total = 0;
  let pages: number[] = [];
  let wrong: 'none' | 'text' | 'missing' | null = null;
  /** the person changed the choice: the limits no longer do */
  let touched = !!host.chosen;
  let field: HTMLInputElement | null = null;
  let about: HTMLElement | null = null;
  let day: HTMLElement | null = null;
  let cells: { el: HTMLElement; box: HTMLInputElement; sheet: HTMLElement }[] = [];
  let near: IntersectionObserver | null = null;
  const inView = new Set<number>();
  const drawn = new Set<number>();
  let drawing: number | null = null;
  let taking: ((bytes: ArrayBuffer | null) => void) | null = null;

  let settle: (to: PdfState) => void = () => {};
  const ready = new Promise<PdfState>((resolve) => (settle = resolve));
  const waiting = window.setTimeout(() => settle('unknown'), WAIT_MS);
  const opening = window.setTimeout(() => {
    if (!state) said.textContent = ct('pagesOpening');
  }, QUIET_MS);
  const become = (to: PdfState): void => {
    clearTimeout(waiting);
    clearTimeout(opening);
    state = to;
    said.textContent = '';
    if (to === 'choose' && !field) build();
    settle(to);
  };

  const worker = new Worker(new URL('./pdfPages.worker.ts', import.meta.url), { type: 'module', name: 'pdf-choice' });
  const ask = (request: PdfRequest): void => worker.postMessage(request);
  worker.onerror = (event) => {
    console.warn('pages:', event.message);
    taking?.(null);
    if (!state) become('unknown');
  };
  worker.onmessage = ({ data }: MessageEvent<PdfAnswer>) => {
    if (data.type === 'count') {
      total = data.count;
      become(!total ? 'unknown' : total > host.atOnce() ? 'choose' : 'whole');
    } else if (data.type === 'taken') taking?.(data.bytes);
    else if (data.type === 'drawn') {
      put(data);
      draw();
    } else if (data.type === 'error') {
      if (data.id !== undefined) {
        // (a page that cannot be drawn keeps its number, and can be chosen all the same)
        drawing = null;
        draw();
      } else if (!state) become(data.locked ? 'locked' : 'unknown');
      else taking?.(null);
    }
  };
  ask({ type: 'open', file });

  // --- The pictures

  function draw(): void {
    if (drawing !== null) return;
    const next = [...inView].filter((page) => !drawn.has(page)).sort((a, b) => a - b)[0];
    if (next === undefined) return;
    drawing = next;
    drawn.add(next);
    ask({ type: 'draw', id: next, page: next, width: WIDE * SHARP, height: TALL * SHARP });
  }
  function put({ id, width, height, rgba }: Extract<PdfAnswer, { type: 'drawn' }>): void {
    drawing = null;
    if (!inView.has(id)) {
      drawn.delete(id);
      return;
    }
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width, height];
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    cells[id].sheet.replaceChildren(canvas);
  }
  function seen(entries: IntersectionObserverEntry[]): void {
    for (const entry of entries) {
      const page = Number((entry.target as HTMLElement).dataset.page);
      if (entry.isIntersecting) inView.add(page);
      else if (inView.delete(page) && page !== drawing) {
        drawn.delete(page);
        const canvas = cells[page].sheet.querySelector('canvas');
        // (a canvas gives its memory back when it has no size)
        if (canvas) canvas.width = canvas.height = 0;
        cells[page].sheet.replaceChildren();
      }
    }
    draw();
  }

  // --- The choice

  function build(): void {
    const title = document.createElement('h3');
    title.id = 'cv-pages-title';
    title.textContent = cn('pagesT', total);
    about = document.createElement('p');
    about.id = 'cv-pages-about';
    day = document.createElement('p');
    day.className = 'cv-pages-day';
    const head = document.createElement('div');
    head.className = 'cv-pages-head';
    head.append(title, about);
    if (host.done.size) {
      const done = document.createElement('p');
      done.textContent = ct('pagesDone', pagesText([...host.done]));
      head.append(done);
    }
    head.append(day);

    const bar = document.createElement('div');
    bar.className = 'cv-pages-bar';
    const label = document.createElement('label');
    label.htmlFor = 'cv-pages-field';
    label.textContent = ct('pagesField');
    field = document.createElement('input');
    field.id = 'cv-pages-field';
    field.type = 'text';
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.setAttribute('enterkeyhint', 'done');
    said.id = 'cv-pages-said';
    field.setAttribute('aria-describedby', 'cv-pages-about cv-pages-said');
    field.addEventListener('input', () => {
      touched = true;
      const read = readPages(field!.value, total);
      if ('pages' in read) choose(read.pages, true);
      else {
        // (said once it is left, or at Convert: "1-" is on its way to "1-5")
        wrong = read.wrong;
        pages = [];
        tick();
        field!.removeAttribute('aria-invalid');
        delete said.dataset.wrong;
        said.textContent = '';
      }
    });
    field.addEventListener('change', () => {
      if (wrong) tell();
      else field!.value = pagesText(pages);
    });
    field.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      field!.blur();
    });
    const clear = button(ct('pagesClear'), 'btn');
    clear.addEventListener('click', () => {
      touched = true;
      choose([]);
      field!.focus();
    });
    bar.append(label, field, clear, said);

    const grid = document.createElement('div');
    grid.className = 'cv-sheets';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', ct('pagesSheets'));
    cells = Array.from({ length: total }, (_, page) => {
      const cell = document.createElement('label');
      cell.className = 'cv-sheet';
      cell.dataset.page = String(page);
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.setAttribute('aria-label', ct('page', page + 1));
      // (one stop of the Tab key for all of them, and the arrows from one to the next)
      box.tabIndex = page ? -1 : 0;
      box.addEventListener('focus', () => {
        for (const other of cells) other.box.tabIndex = other.box === box ? 0 : -1;
      });
      box.addEventListener('change', () => {
        touched = true;
        choose(cells.flatMap((c, i) => (c.box.checked ? [i] : [])));
      });
      const sheet = document.createElement('span');
      sheet.className = 'cv-sheet-pic';
      const number = document.createElement('span');
      number.className = 'cv-sheet-no';
      number.setAttribute('aria-hidden', 'true');
      number.textContent = String(page + 1);
      cell.append(sheet, box, number);
      return { el: cell, box, sheet };
    });
    grid.append(...cells.map((c) => c.el));
    grid.addEventListener('keydown', (event) => {
      const at = cells.findIndex((c) => c.box === event.target);
      if (at < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
      const top = cells[0].el.offsetTop;
      const across = cells.findIndex((c) => c.el.offsetTop > top);
      const row = across < 0 ? total : across;
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - row, ArrowDown: at + row, Home: 0, End: total - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      if (to >= 0 && to < total) cells[to].box.focus();
    });

    el.setAttribute('role', 'group');
    el.setAttribute('aria-labelledby', title.id);
    el.replaceChildren(head, bar, grid);
    near = new IntersectionObserver(seen, { root: host.scroller, rootMargin: '50% 0px' });
    for (const cell of cells) near.observe(cell.el);
    choose(host.chosen ?? firstPages(total, host.day(), host.done));
    refresh();
  }

  const tick = (): void => {
    const on = new Set(pages);
    cells.forEach((c, i) => (c.box.checked = on.has(i)));
  };
  function choose(to: number[], written = false): void {
    pages = to;
    wrong = to.length ? null : 'none';
    tick();
    if (!written) field!.value = pagesText(to);
    tell();
  }
  /** How many are chosen and how long they take, or what is wrong. */
  function tell(): void {
    const most = host.day();
    const over = pages.length - most;
    const text = wrong
      ? ct(wrong === 'none' ? 'pagesNone' : wrong === 'text' ? 'pagesWrong' : 'pagesMissing', total)
      : over > 0
        ? ct('pagesOver', pages.length, most, over)
        : sentences(cn('pagesChosen', pages.length), host.time(pages.length));
    const bad = !!wrong || over > 0;
    said.toggleAttribute('data-wrong', bad);
    field!.setAttribute('aria-invalid', String(bad));
    if (said.textContent !== text) said.textContent = text;
  }
  function refresh(): void {
    if (state === 'whole' && total > host.atOnce()) become('choose');
    if (!about) return;
    about.textContent = ct('pagesHow', host.atOnce());
    day!.textContent = ct('pagesDay', host.day());
    if (!touched) choose(firstPages(total, host.day(), host.done));
    else if (!wrong) tell();
  }

  return {
    file,
    el,
    get state() {
      return state;
    },
    get total() {
      return total;
    },
    get pages() {
      return pages;
    },
    ready,
    check() {
      tell();
      if (!wrong && pages.length <= host.day()) return pages;
      field!.focus();
      return null;
    },
    async take(chosen) {
      const bytes = await new Promise<ArrayBuffer | null>((resolve) => {
        taking = resolve;
        ask({ type: 'take', pages: chosen });
      });
      taking = null;
      return bytes && new File([bytes], file.name, { type: 'application/pdf' });
    },
    refresh,
    focus: () => field?.focus(),
    drop() {
      clearTimeout(waiting);
      clearTimeout(opening);
      near?.disconnect();
      worker.terminate();
      taking?.(null);
      settle('unknown');
      for (const { sheet } of cells) sheet.replaceChildren();
    },
  };
}
