// Item L11: the guide "Your first score" (decision of the user of 2026-12-07; the mockups of item L11a,
// .impeccable/mocks/leve/guia/, and its passos.md). Balloons over the real screen, one step at a time, each pointing at
// the element where it is done (a ring of card and ink, and a light veil of 30% over the rest, which stays usable) and
// waiting for the user to do it: the step goes on by itself when the app says it was done (main.ts's signals). Next and
// Back are always there, for who only wants to read. The balloon takes no focus, so the keys still go to the score, and
// Esc stays the app's. It is a manual popover, in the top layer: inside the modal dialog open (New score, Export), else
// in the page. On a phone it is a sheet on the edge away from the target. Downloaded when it first opens.
import './guide.css';
import { lang } from './i18n';
import { GUIDE_TEXTS, type StepId, type StepText } from './guideTexts';
import { NEW_SCORE_TEXTS } from './newScoreData';

/** What main.ts tells the guide: an action of the note input done (its MuseScore code), a new score made, Play pressed,
 *  the score saved, a file exported, and anything else that may have changed what the screen shows. */
export type GuideSignal =
  | { type: 'action'; code: string; done: boolean }
  | { type: 'score' }
  | { type: 'play' }
  | { type: 'saved'; name: string }
  | { type: 'exported' }
  | { type: 'state' };

/** What the guide asks the app. */
export interface GuideHost {
  area(): string;
  hasScore(): boolean;
  /** a new score being made (the New score dialog's Done pressed, the engine not done yet) */
  creating(): boolean;
  inNoteInput(): boolean;
  scoreName(): string;
  /** the menu bar's title `index` (0 File, 3 Add), or the phone's Menu button */
  menu(index: number): HTMLElement | null;
  /** the app's names in its language (guideTexts.ts, the words in braces) */
  words: Record<string, string>;
  /** the four notes' picture (Home's strip has it) */
  picture: string;
  closed(): void;
  /** its end reached (item L22) */
  ended(): void;
}

type Need = 'dialog' | 'score' | 'input';
type Check = 'duration' | 'rest' | 'pitch' | 'octave';
interface Step {
  id: StepId;
  need?: Need;
  /** the keys shown in "Do this" on a keyboard, in groups ('mod', 'up', 'down' and 'space' are named) */
  keys?: string[][];
  checks?: Check[];
  /** the notes the step counts */
  count?: number;
  /** on a phone the sheet folds to one line, so the score stays in view while the step is done on it */
  fold?: boolean;
  /** what the balloon must not cover besides the target (the list to choose from) */
  avoid?: () => (Element | null)[];
  target(touch: boolean, phone: boolean): Element | null;
}

const $ = (selector: string, root: ParentNode = document): HTMLElement | null => root.querySelector<HTMLElement>(selector);
const shown = (el: Element | null): el is HTMLElement => {
  if (!el || !(el instanceof HTMLElement) || !el.isConnected) return false;
  if (el.checkVisibility && !el.checkVisibility()) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};
/** The first of the selectors with an element on the screen */
const first = (...selectors: string[]): HTMLElement | null => {
  for (const selector of selectors) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) if (shown(el)) return el;
  }
  return null;
};
/** The modal dialog open last (the guide goes inside it: the rest of the page is inert while it is open) */
const modal = (): HTMLDialogElement | null => {
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter((d) => d.matches(':modal'));
  return open.at(-1) ?? null;
};
/** File > New's dialog (newScore.ts in instrumentsDialog.ts), its second page, and its parts */
const newDialog = (): HTMLDialogElement | null => document.querySelector<HTMLElement>('dialog[open] .ns-tabs')?.closest('dialog') ?? null;
const secondPage = (dialog: HTMLElement): boolean => {
  const page = dialog.querySelector('.ns-options')?.closest<HTMLElement>('.ns-page');
  return !!page && !page.hidden;
};

let host: GuideHost;

const STEPS: Step[] = [
  {
    id: 'new',
    keys: [['mod', 'N']],
    target: () => first('#new-score', '.tabs [data-a="file-new"]'),
  },
  {
    id: 'instrument',
    need: 'dialog',
    avoid: () => [document.querySelector('dialog[open] .inst-cols > :nth-child(2) .inst-list')],
    target: () => {
      const dialog = newDialog();
      if (!dialog || secondPage(dialog)) return null;
      // (opened on "Create from template", the last mode used, item L10a2: first the tab of the instruments)
      if ($('.inst-cols', dialog)?.hidden) return $('#ns-tab-0', dialog);
      const chosen = $('.inst-empty', dialog)?.hidden;
      if (chosen) return $('.ns-next', dialog);
      if ($('.inst-cols > :nth-child(2) .inst-row[aria-selected="true"]', dialog)) return $('.inst-add', dialog);
      // (the instruments' search: the templates' has the same class)
      return $('.inst-cols .inst-search', dialog);
    },
  },
  {
    id: 'info',
    need: 'dialog',
    avoid: () => [document.querySelector('dialog[open] .ns-options')],
    target: () => {
      const dialog = newDialog();
      if (!dialog || !secondPage(dialog)) return null;
      const title = dialog.querySelector<HTMLInputElement>('.ns-title input');
      return title && !title.value ? title : $('.dlg-foot .btn.primary', dialog);
    },
  },
  {
    id: 'input',
    need: 'score',
    keys: [['N']],
    target: (_touch, phone) =>
      phone ? first('.tp [data-a="note-input"]', '#notes > button:first-child') : first('#notes > button:first-child', '.tp [data-a="note-input"]'),
  },
  {
    id: 'notes',
    need: 'input',
    keys: [['C'], ['D'], ['E'], ['F']],
    count: 4,
    fold: true,
    target: (touch) => (touch ? first('#note-keys .knotes') : first('#notes [data-a="pad-note-4"]')),
  },
  {
    id: 'durations',
    need: 'input',
    keys: [['0'], ['4']],
    checks: ['rest', 'duration'],
    // (on a touch screen the rest and the letters are on the keys under the toolbar)
    avoid: () => [document.querySelector('#note-keys')],
    fold: true,
    target: () => first('#notes [data-a="pad-note-8"]'),
  },
  {
    id: 'pitch',
    need: 'input',
    keys: [['up'], ['down'], ['mod', 'up']],
    checks: ['pitch', 'octave'],
    fold: true,
    // (on a keyboard the arrows have no button: the balloon waits in the corner)
    target: (touch) => (touch ? first('#note-keys .kgroup:has(#key-up)') : null),
  },
  {
    id: 'measures',
    need: 'score',
    keys: [['mod', 'B']],
    target: () => host.menu(3),
  },
  {
    id: 'play',
    need: 'score',
    keys: [['space']],
    target: () => first('#play'),
  },
  {
    id: 'save',
    need: 'score',
    keys: [['mod', 'S']],
    target: () => (modal() ? $('.dlg-foot .btn.primary', modal()!) : host.menu(0)),
  },
  {
    id: 'export',
    need: 'score',
    target: (_touch, phone) => {
      const dialog = modal();
      if (dialog) return $('.dlg-foot .btn.primary', dialog);
      return phone ? first('.head .exp', '.tool .btn.exp') : first('.tool .btn.exp', '.head .exp');
    },
  },
];
const END = STEPS.length + 1;

const touchQuery = matchMedia('(pointer: coarse), (max-width: 600px)');
const phoneQuery = matchMedia('(max-width: 600px)');
const text = () => GUIDE_TEXTS[lang];

// --- The state

/** 0 the welcome, 1 to 11 the steps, END the end */
let index = 0;
/** The way back to the step, when the user left it: Home instead of the score, or the note input turned off */
let detour: 'toScore' | 'toInput' | null = null;
/** The step's need (the dialog, the score, the note input) was there while on it: losing it is leaving the path */
let met = false;
let notes = 0;
const checked = new Set<Check>();
let flags = { score: false, play: false, saved: false, exported: false, measures: false };
let savedName = '';
/** The step found done: it shows "Done" a moment before the next */
let doneTimer = 0;
let expanded = false;
let areaAtOpen = '';
let open = false;

// --- The elements

const tip = document.createElement('section');
tip.className = 'g-tip';
tip.setAttribute('popover', 'manual');
tip.setAttribute('role', 'dialog');
tip.setAttribute('aria-modal', 'false');
tip.setAttribute('aria-labelledby', 'g-title');
const spot = document.createElement('div');
spot.className = 'g-spot';
spot.setAttribute('popover', 'manual');
spot.setAttribute('aria-hidden', 'true');
const live = document.createElement('p');
live.className = 'vh';
live.setAttribute('aria-live', 'polite');

const icon = (name: string, cls = 'i') => `<svg class="${cls}" aria-hidden="true"><use href="#${name}" /></svg>`;
const words = (s: string): string =>
  s.replace(/\{(\w+)\}/g, (_, key: string) => (key === 'name' ? savedName || host.scoreName() : (host.words[key] ?? key)));
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', content = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
};
/** A button that leaves the focus where it was (the score keeps the keys), as the note input toolbar's do */
function button(label: string, className: string, run: () => void, iconName?: string): HTMLButtonElement {
  const b = el('button', className);
  b.type = 'button';
  if (iconName) {
    b.innerHTML = icon(iconName);
    b.setAttribute('aria-label', label);
    b.title = label;
  } else {
    b.textContent = label;
  }
  b.addEventListener('mousedown', (event) => event.preventDefault());
  b.addEventListener('click', run);
  return b;
}

// --- What each step waits for

function current(): Step | undefined {
  return index >= 1 && index <= STEPS.length ? STEPS[index - 1] : undefined;
}

function needMet(need: Need | undefined): boolean {
  if (!need) return true;
  if (need === 'dialog') return !!newDialog();
  if (!host.hasScore() || host.area() !== 'score') return false;
  return need === 'score' || host.inNoteInput();
}

function complete(step: Step): boolean {
  switch (step.id) {
    case 'new':
      return !!newDialog() || flags.score;
    case 'instrument': {
      const dialog = newDialog();
      return (!!dialog && secondPage(dialog)) || flags.score;
    }
    case 'info':
      return flags.score;
    case 'input':
      return host.hasScore() && host.area() === 'score' && host.inNoteInput();
    case 'notes':
      return notes >= (step.count ?? 0);
    case 'durations':
    case 'pitch':
      return step.checks!.every((c) => checked.has(c));
    case 'measures':
      return flags.measures;
    case 'play':
      return flags.play;
    case 'save':
      return flags.saved;
    case 'export':
      return flags.exported;
  }
}

/** Follows the user: leaving the path, coming back to it, a step done */
function follow(): void {
  if (index === 0) {
    // (the welcome goes away by itself when the user went on another way: a score opened from Home)
    if (host.area() !== areaAtOpen) close();
    return;
  }
  const step = current();
  if (!step) return;
  // A new score made while creating it: the steps of its dialog are done
  if (flags.score && index <= 3) {
    go(4);
    return;
  }
  const need = step.need;
  if (needMet(need)) {
    met = true;
    if (detour) {
      detour = null;
      render();
    }
  } else if (met) {
    if (need === 'dialog') {
      // the dialog closed without a score (Cancel, Esc): back to creating one
      if (!host.creating() && !flags.score) go(1);
      return;
    }
    if (!host.hasScore()) {
      go(1);
      return;
    }
    const way = host.area() !== 'score' ? 'toScore' : need === 'input' && !host.inNoteInput() ? 'toInput' : null;
    if (way !== detour) {
      detour = way;
      render();
    }
  }
  if (!doneTimer && !detour && complete(step)) {
    render(true);
    const at = index;
    doneTimer = window.setTimeout(() => {
      doneTimer = 0;
      if (open && index === at) go(index + 1);
    }, 900);
  }
}

function go(to: number): void {
  clearTimeout(doneTimer);
  doneTimer = 0;
  index = Math.max(0, Math.min(END, to));
  detour = null;
  met = false;
  notes = 0;
  checked.clear();
  flags = { ...flags, play: false, saved: false, exported: false, measures: false };
  if (index <= 1) flags.score = false;
  expanded = false;
  render();
  if (index === END) host.ended();
  const step = current();
  if (step || index === END) {
    const t = text();
    const shownText = step ? stepText(step) : null;
    live.textContent = step
      ? t.step.replace('%1', String(index)).replace('%2', String(STEPS.length)).replace('%3', `${words(shownText!.title)}. ${words(shownText!.text)} ${words(shownText!.do)}`)
      : `${t.end.title}. ${words(t.end.text)}`;
  }
  schedule();
}

/** The texts of the step (or of its way back), for touch or keys */
function stepText(step: Step): { title: string; text: string; do: string; fine?: string } {
  const t = text();
  const source: StepText = detour ? t[detour] : t.steps[step.id];
  const touch = touchQuery.matches;
  return {
    title: source.title,
    text: (touch && source.touch) || source.text,
    do: (touch && source.doTouch) || source.do,
    fine: detour ? undefined : source.fine,
  };
}

// --- Drawing the balloon

function keysOf(groups: string[][]): HTMLElement {
  const box = el('span', 'g-keys');
  for (const group of groups) {
    const combo = el('span', 'g-combo');
    for (const key of group) {
      const kbd = el('kbd');
      if (key === 'up' || key === 'down') {
        kbd.innerHTML = `${icon(key === 'up' ? 'i-up' : 'i-down')}<span class="vh">${key === 'up' ? '↑' : '↓'}</span>`;
      } else {
        kbd.textContent = key === 'mod' ? host.words.mod : key === 'space' ? text().space : key;
      }
      combo.append(kbd);
    }
    box.append(combo);
  }
  return box;
}

/** How far the step has gone: waiting, the notes counted, the two things checked, done */
function waitOf(step: Step | undefined, done: boolean): HTMLElement {
  const t = text();
  const wait = el('span', 'g-wait');
  if (done) {
    wait.dataset.done = '';
    wait.innerHTML = icon('i-check');
    wait.append(t.done);
    return wait;
  }
  if (step?.count && !detour) {
    const dots = el('span', 'g-count');
    dots.setAttribute('aria-hidden', 'true');
    for (let n = 0; n < step.count; n += 1) {
      const dot = el('i');
      if (n < notes) dot.dataset.on = '';
      dots.append(dot);
    }
    wait.append(dots, t.of.replace('%1', String(Math.min(notes, step.count))).replace('%2', String(step.count)));
    return wait;
  }
  if (step?.checks && !detour) {
    wait.classList.add('g-checks');
    for (const check of step.checks) {
      const mark = el('span', 'g-check');
      const dot = el('i');
      if (checked.has(check)) dot.dataset.on = '';
      mark.append(dot, t.checks[check]);
      wait.append(mark);
    }
    return wait;
  }
  wait.textContent = t.waiting;
  return wait;
}

function progress(): HTMLElement {
  const box = el('span', 'g-prog');
  const ticks = el('span', 'g-ticks');
  ticks.setAttribute('aria-hidden', 'true');
  for (let n = 1; n <= STEPS.length; n += 1) {
    const tick = el('i');
    if (n < index || index === END) tick.dataset.done = '';
    else if (n === index) tick.dataset.now = '';
    ticks.append(tick);
  }
  box.append(ticks, el('span', '', text().of.replace('%1', String(Math.min(index, STEPS.length))).replace('%2', String(STEPS.length))));
  return box;
}

function render(done = false): void {
  const t = text();
  const step = current();
  const touch = touchQuery.matches;
  tip.replaceChildren();
  tip.classList.toggle('has-mini', false);
  const closeButton = () => button(t.close, 'b ic g-x', close, 'i-close');

  let title: string;
  const body = el('div', 'g-body');
  const foot = el('div', 'g-foot');
  if (index === 0) {
    title = t.welcome.title;
    const pic = el('img', 'g-pic');
    pic.src = host.picture;
    pic.alt = t.welcome.alt;
    pic.width = 400;
    pic.height = 272;
    body.append(pic, ...t.welcome.text.map((line) => el('p', '', line)), el('p', 'g-fine', words(t.welcome.fine)));
    foot.append(button(t.welcome.skip, 'btn g-left', close), button(t.welcome.start, 'btn primary', () => go(1)));
  } else if (step) {
    const shownText = stepText(step);
    title = shownText.title;
    body.append(el('p', '', words(shownText.text)));
    const action = el('div', 'g-do');
    const keys = detour === 'toInput' ? [['N']] : detour ? undefined : step.keys;
    if (keys && !touch) action.append(keysOf(keys));
    action.append(el('span', 'g-do-text', words(shownText.do)), waitOf(step, done));
    body.append(action);
    if (shownText.fine) body.append(el('p', 'g-fine', words(shownText.fine)));
    foot.append(
      progress(),
      button(t.back, 'btn', () => go(Math.max(1, index - 1))),
      button(t.next, 'btn primary', () => go(index + 1)),
    );
    // The phone's folded sheet: one line with the step, what to do and how far it has gone
    if (step.fold && phoneQuery.matches) {
      const mini = el('div', 'g-mini');
      mini.append(
        el('span', 'g-mini-step', t.of.replace('%1', String(index)).replace('%2', String(STEPS.length))),
        el('span', 'g-mini-text', words(shownText.do)),
        waitOf(step, done),
        button(t.expand, 'b ic g-x', () => {
          expanded = true;
          render();
          schedule();
        }, 'i-chev'),
        closeButton(),
      );
      mini.lastElementChild?.previousElementSibling?.setAttribute('aria-expanded', 'false');
      tip.append(mini);
      tip.classList.toggle('has-mini', !expanded);
    }
  } else {
    title = t.end.title;
    const end = el('p');
    // the file's name in bold, as the end's mockup has it
    const [before, after] = t.end.text.split('{name}');
    end.append(words(before), el('b', '', savedName || host.scoreName()), words(after ?? ''));
    body.append(end, el('p', 'g-fine', words(t.end.fine)));
    foot.append(progress(), button(t.end.finish, 'btn primary', close));
  }

  const head = el('div', 'g-head');
  const h2 = el('h2', '', title);
  h2.id = 'g-title';
  head.append(h2);
  if (step?.fold && phoneQuery.matches && expanded) {
    const fold = button(t.collapse, 'b ic g-x g-fold', () => {
      expanded = false;
      render();
      schedule();
    }, 'i-chev');
    fold.setAttribute('aria-expanded', 'true');
    head.append(fold);
  }
  head.append(closeButton());
  tip.append(head, body, foot, live);
  tip.dataset.step = index === 0 ? 'welcome' : index === END ? 'end' : step!.id;
  if (detour) tip.dataset.detour = detour;
  else delete tip.dataset.detour;
  if (done) tip.dataset.done = '';
  else delete tip.dataset.done;
}

// --- Placing it

/** What the balloon points at now: the step's element, or the way back's */
function target(): HTMLElement | null {
  const touch = touchQuery.matches;
  const phone = phoneQuery.matches;
  if (index === END) return first('.tablist [role="tab"][aria-selected="true"]', '.title-sel');
  const step = current();
  if (!step) return null;
  if (detour === 'toScore') return first('.areas [data-area-go="score"]');
  const found = (detour === 'toInput' ? STEPS[3] : step).target(touch, phone);
  return shown(found) ? found : null;
}

/** In the modal dialog open, else in the page; shown again after a move (a popover moved is closed) */
function rehost(): void {
  const parent = modal() ?? document.body;
  if (tip.parentElement === parent && tip.matches(':popover-open')) return;
  if (spot.matches(':popover-open')) spot.hidePopover();
  if (tip.matches(':popover-open')) tip.hidePopover();
  parent.append(spot, tip);
  spot.showPopover();
  tip.showPopover();
}

/** The app's menus open (the menu bar's, the phone's Menu): the balloon keeps clear of them */
const openMenus = (): DOMRect[] =>
  [...document.querySelectorAll('[role="menu"]')].filter((m) => !tip.contains(m) && shown(m)).map((m) => m.getBoundingClientRect());

/** Places the balloon; over a menu open it steps aside (transparent, and the taps go through), until the menu closes */
function place(): void {
  placeTip();
  const b = tip.getBoundingClientRect();
  const over = openMenus().some((k) => b.right > k.left && b.left < k.right && b.bottom > k.top && b.top < k.bottom);
  tip.classList.toggle('aside', over);
}

function placeTip(): void {
  const r = target()?.getBoundingClientRect();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pad = 4;
  if (r) {
    // The ring stays whole on the screen (5px of it lies outside the box): a target at the edge pulls it in
    const x0 = Math.max(r.left - pad, 6);
    const y0 = Math.max(r.top - pad, 6);
    const x1 = Math.min(r.right + pad, w - 6);
    const y1 = Math.min(r.bottom + pad, h - 6);
    // (moved by the transform, which glides; guide.css)
    Object.assign(spot.style, { transform: `translate(${x0}px, ${y0}px)`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    spot.classList.remove('off');
    // At the end there is nothing left to do: only the ring, on the saved score's name
    spot.classList.toggle('bare', index === END);
  } else {
    spot.classList.add('off');
  }
  const style = tip.style;
  style.left = style.right = style.top = style.bottom = style.width = '';
  tip.style.removeProperty('--g-arrow');
  tip.style.removeProperty('--g-arrow-y');
  if (phoneQuery.matches) {
    tip.classList.add('sheet');
    delete tip.dataset.side;
    const edge = r && r.top + r.height / 2 > h / 2 ? 'top' : 'bottom';
    tip.dataset.edge = edge;
    style.left = style.right = '0';
    style.width = 'auto';
    if (edge === 'top') style.top = '0';
    else style.bottom = '0';
    return;
  }
  tip.classList.remove('sheet');
  delete tip.dataset.edge;
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  if (!r) {
    // No target (the welcome, the arrows on a keyboard): the corner of the work area
    delete tip.dataset.side;
    style.right = '24px';
    style.bottom = '24px';
    return;
  }
  const gap = 14;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  // What must stay in view besides the target (the list to choose from): the balloon goes where it covers neither
  const keep = [r, ...(current()?.avoid?.() ?? []).filter(shown).map((e) => e.getBoundingClientRect()), ...openMenus()];
  const box = (x: number, y: number) => ({ left: x, top: y, right: x + tw, bottom: y + th });
  const free = (b: ReturnType<typeof box>) =>
    b.left >= 8 && b.top >= 8 && b.right <= w - 8 && b.bottom <= h - 8 && keep.every((k) => b.right <= k.left || b.left >= k.right || b.bottom <= k.top || b.top >= k.bottom);
  const x = Math.min(Math.max(cx - 48, 12), w - tw - 12);
  const y = Math.min(Math.max(cy - 40, 8), h - th - 8);
  const lowest = Math.max(...keep.map((k) => k.bottom));
  const highest = Math.min(...keep.map((k) => k.top));
  const modalBox = modal()?.getBoundingClientRect();
  const candidates: [string, number, number][] = [
    ['below', x, r.bottom + pad + gap],
    ['above', x, r.top - pad - gap - th],
    ['right', r.right + pad + gap, y],
    ['left', r.left - pad - gap - tw, y],
    // away from all of it: under or over what must stay in view, or under the dialog
    ['none', x, lowest + gap],
    ['none', x, highest - gap - th],
    ...(modalBox ? ([['none', x, modalBox.bottom + gap]] as [string, number, number][]) : []),
  ];
  let [side, left, top] = candidates.find(([, cx0, cy0]) => free(box(cx0, cy0))) ?? candidates[0];
  if (!free(box(left, top))) {
    // Nothing is free: below, or over the screen's other half without the arrow
    top = r.bottom + pad + gap;
    if (top + th > h - 8) top = r.top - pad - gap - th;
    if (top < 8) {
      side = 'none';
      top = cy > h / 2 ? 8 : h - th - 8;
    }
  }
  tip.dataset.side = side;
  style.left = `${left}px`;
  style.top = `${Math.max(8, top)}px`;
  if (side === 'left' || side === 'right') tip.style.setProperty('--g-arrow-y', `${Math.min(Math.max(cy - Math.max(8, top), 20), th - 20)}px`);
  else tip.style.setProperty('--g-arrow', `${Math.min(Math.max(cx - left, 20), tw - 20)}px`);
}

let frame = 0;
function schedule(): void {
  if (!open || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!open) return;
    rehost();
    follow();
    if (open) place();
  });
}

// --- Opening and closing

let ticker = 0;
const observer = new MutationObserver(schedule);
const onChange = () => schedule();
const media = [touchQuery, phoneQuery];
const redraw = () => {
  render();
  schedule();
};

/** Opens the guide at its welcome (again, when it is open). */
export function openGuide(guideHost: GuideHost): void {
  // (the New score dialog's Next and Done, from its own texts)
  host = { ...guideHost, words: { next: NEW_SCORE_TEXTS.next[lang], done: NEW_SCORE_TEXTS.done[lang], ...guideHost.words } };
  areaAtOpen = host.area();
  savedName = '';
  flags.score = false;
  if (!open) {
    open = true;
    document.documentElement.dataset.guide = '';
    ticker = window.setInterval(schedule, 300);
    observer.observe(document.body, { childList: true });
    window.addEventListener('resize', onChange);
    document.addEventListener('scroll', onChange, true);
    document.addEventListener('close', onChange, true);
    document.addEventListener('click', onChange, true);
    for (const query of media) query.addEventListener('change', redraw);
  }
  index = 0;
  go(0);
  live.textContent = `${text().welcome.title}. ${text().welcome.text.join(' ')}`;
}

/** Closes it (Skip, the cross, Finish, or the welcome left behind); it does not come back by itself. */
export function close(): void {
  if (!open) return;
  open = false;
  clearTimeout(doneTimer);
  doneTimer = 0;
  clearInterval(ticker);
  cancelAnimationFrame(frame);
  frame = 0;
  observer.disconnect();
  window.removeEventListener('resize', onChange);
  document.removeEventListener('scroll', onChange, true);
  document.removeEventListener('close', onChange, true);
  document.removeEventListener('click', onChange, true);
  for (const query of media) query.removeEventListener('change', redraw);
  if (tip.matches(':popover-open')) tip.hidePopover();
  if (spot.matches(':popover-open')) spot.hidePopover();
  tip.remove();
  spot.remove();
  delete document.documentElement.dataset.guide;
  host.closed();
}

export const isOpen = (): boolean => open;

/** What the app did (main.ts): counted for the step shown */
export function signal(s: GuideSignal): void {
  if (!open) return;
  const step = current();
  switch (s.type) {
    case 'score':
      flags.score = true;
      break;
    case 'play':
      if (step?.id === 'play') flags.play = true;
      break;
    case 'saved':
      savedName = s.name;
      if (step?.id === 'save') flags.saved = true;
      break;
    case 'exported':
      if (step?.id === 'export') flags.exported = true;
      break;
    case 'action': {
      if (!s.done || !step || detour) break;
      const code = s.code;
      if (step.id === 'notes' && /^(note-[a-g]|chord-[a-g]|insert-[a-g]|put-note|note-action|drum-note)$/.test(code)) {
        notes += 1;
        render();
      } else if (step.id === 'durations') {
        if (/^(pad-note-\d+|note-breve|note-longa)$/.test(code) && code !== 'pad-note-4') checked.add('duration');
        if (/^(rest|pad-rest|rest-TAB)$/.test(code)) checked.add('rest');
        render();
      } else if (step.id === 'pitch') {
        if (/^pitch-(up|down)$/.test(code)) checked.add('pitch');
        if (/^pitch-(up|down)-octave$/.test(code)) checked.add('octave');
        render();
      } else if (step.id === 'measures' && /^(append|insert)-measures?(-|$)/.test(code)) {
        flags.measures = true;
      }
      break;
    }
  }
  schedule();
}
