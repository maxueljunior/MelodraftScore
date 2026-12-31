// The pen's bar (docs/CANETA.md, "Barra da caneta"), the choices for the ink in doubt and the little bar of the notes chosen.
// The bar's structure is from 21st.dev, made again in plain DOM and the app's own tokens: the sliding choice from
// kuratlielia/segmented-control, the tools at the left and the action at the right from cnippet-dev/v-toolbar-3 and
// uiable/toggle-group-animated-toolbar, and the outline that fills from henriquegpb/microkit-progress-ring-check.
import './inkPanel.css';
import { menuButton, type MenuNode } from '../menus';
import { onPhone } from '../phone';
import { svg } from './inkLayer';
import type { ReadNote, ReadRest, Sign } from './inkRead';
import { it, type InkText } from './inkTexts';
import type { How, Wait } from './inkWhen';

export interface PanelSettings {
  how: How;
  wait: Wait;
  side: 'left' | 'center' | 'right' | 'top';
  zoomLock: boolean;
  /** A pen was used on this device: the fingers draw no more, but with `finger` */
  pen: boolean;
  finger: boolean;
}
/** Whether the fingers only move the score */
export const penOnly = ({ pen, finger }: { pen: boolean; finger: boolean }): boolean => pen && !finger;
export interface PanelHooks {
  convert(): void;
  undo(): void;
  canUndo(): boolean;
  redo(): void;
  canRedo(): boolean;
  set(change: Partial<PanelSettings>): void;
  save(): void;
  /** How many strokes there are to save */
  drawings(): number;
  /** The eraser taken, or put down */
  rub(on: boolean): void;
  choose(index: number): void;
  drop(): void;
  /** The choices put away, with the ink left as it is */
  dismiss(): void;
  duplicate(): void;
  erase(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(name: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const made = document.createElement(name);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
};
const icon = (id: string): SVGSVGElement => {
  const made = svg('svg', { class: 'i', 'aria-hidden': 'true' });
  made.append(svg('use', { href: `#${id}` }));
  return made;
};
const button = (className: string, run: () => void, text = ''): HTMLButtonElement => {
  const made = el('button', className);
  made.type = 'button';
  if (text) made.append(el('span', '', text));
  made.addEventListener('click', () => {
    if (made.getAttribute('aria-disabled') !== 'true') run();
  });
  return made;
};
/** A tool of the bar: only its drawing is seen, and its name is said */
const tool = (className: string, name: InkText, d: string, run: () => void): HTMLButtonElement => {
  const made = button(`b ic ${className}`, run);
  const drawn = svg('svg', { class: 'i', viewBox: '0 0 20 20', 'aria-hidden': 'true' });
  drawn.append(svg('path', { d }));
  made.append(drawn);
  made.title = it(name);
  made.setAttribute('aria-label', it(name));
  made.setAttribute('aria-pressed', 'false');
  return made;
};
/** The glass of the zoom with a padlock, open or closed */
const GLASS = 'M8.2 2.5a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4M4.9 10.5 2.2 13.2M11.5 13.5H18V18h-6.5z';
const OPEN = `${GLASS}M12.9 13.5v-2.2a1.85 1.85 0 0 1 3.6-.6`;
const SHUT = `${GLASS}M12.9 13.5v-1.4a1.85 1.85 0 0 1 3.7 0v1.4`;
const touches = (): boolean => matchMedia('(any-pointer: coarse)').matches;
const WAYS: [How, InkText][] = [['auto', 'auto'], ['bar', 'bybar'], ['hand', 'hand']];
const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A note or a rest drawn small, in the app's own strokes */
export function symbol({ base, type, dots }: { base: number; type: 'note' | 'rest'; dots: number }): SVGSVGElement {
  const made = svg('svg', { class: 'ink-symbol', viewBox: '0 0 24 32', 'aria-hidden': 'true' });
  const line = (d: string, width = 1.6): void => void made.append(svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const dot = (cx: number, cy: number, r: number): void => void made.append(svg('circle', { cx, cy, r, fill: 'currentColor' }));
  const flags = Math.max(0, Math.log2(base) - 2);
  if (type === 'note') {
    const open = base < 4;
    const [cx, cy] = base === 1 ? [12, 17] : [9, 25];
    made.append(svg('ellipse', { cx, cy, rx: base === 1 ? 6 : 4.9, ry: 3.6, transform: `rotate(-20 ${cx} ${cy})`, fill: open ? 'none' : 'currentColor', stroke: 'currentColor', 'stroke-width': open ? 2 : 0.8 }));
    if (base > 1) line('M13.5 23.4V4');
    for (let i = 0; i < flags; i += 1) line(`M13.5 ${4 + i * 4.6}c.6 3.4 5.6 4 4.6 9`, 1.9);
    if (dots) dot(18.8, base === 1 ? 19.5 : 26, 1.6);
  } else {
    if (base <= 2) {
      line('M5 16h14', 1.2);
      made.append(svg('rect', { x: 8, y: base === 1 ? 16 : 11.6, width: 8, height: 4.4, fill: 'currentColor' }));
    } else if (base === 4) line('M9.6 6l4.6 5.6c-3 2.4-3 4 .6 7.6-3.4-1.4-5.8.8-2.6 5.4', 2.3);
    else {
      const top = 15 - flags * 2.6;
      for (let i = 0; i < flags; i += 1) {
        dot(8.6 - i * 0.9, top + i * 5, 1.9);
        line(`M8.6 ${top + 1.4 + i * 5}c2.4 1.4 5 .6 7-1.6`, 1.5);
      }
      line(`M15.8 ${top - 0.6}L11 ${top + 7 + flags * 4}`, 1.5);
    }
    if (dots) dot(20, 15, 1.6);
  }
  return made;
}

/** The accidentals as text */
export const SIGNS: Record<Sign, string> = { sharp: '♯', flat: '♭', natural: '♮', sharp2: '×', flat2: '♭♭' };

/** The name of a note or a rest, as the app's language says it */
export function nameOf(item: ReadNote | ReadRest): string {
  const name = it(`${item.type === 'note' ? 'n' : 'r'}${item.base}` as InkText);
  const sign = item.type === 'note' ? item.heads.find((h) => h.sign)?.sign : undefined;
  return `${item.dots ? it('dotted', name) : name}${sign ? ` ${SIGNS[sign]}` : ''}`;
}

export class InkPanel {
  readonly el = el('div', 'ink-dock ink-ui');
  readonly ask = el('div', 'ink-ask ink-ui');
  readonly pick = el('div', 'ink-pick ink-ui');
  private readonly hooks: PanelHooks;
  private readonly how: Record<How, HTMLButtonElement>;
  private readonly action: HTMLButtonElement;
  private readonly label = el('span', 'ink-label');
  private readonly number = el('span', 'ink-count');
  private readonly rubber: HTMLButtonElement;
  private readonly lock: HTMLButtonElement;
  private readonly more: HTMLButtonElement;
  /** The three ways as one button, where the bar has no room for them */
  private readonly way: HTMLButtonElement;
  private readonly undo: HTMLButtonElement;
  private readonly redo: HTMLButtonElement;
  private readonly words = el('p', 'ink-say');
  private readonly heard = el('p', 'vh');
  private readonly ring: SVGRectElement;
  private settings: PanelSettings;
  private asked = '';
  private sayTimer = 0;

  constructor(settings: PanelSettings, hooks: PanelHooks) {
    this.hooks = hooks;
    this.settings = settings;
    this.words.hidden = true;
    this.heard.setAttribute('role', 'status');

    const bar = el('div', 'ink-bar');
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', it('bar'));
    const how = el('div', 'ink-how');
    how.setAttribute('role', 'group');
    how.setAttribute('aria-label', it('how'));
    this.how = { auto: button('b', () => hooks.set({ how: 'auto' }), it('auto')), bar: button('b', () => hooks.set({ how: 'bar' }), it('bybar')), hand: button('b', () => hooks.set({ how: 'hand' }), it('hand')) };
    how.append(this.how.auto, this.how.bar, this.how.hand);
    this.way = el('button', 'b ink-way');
    this.way.type = 'button';
    this.way.append(el('span', 'ink-way-name'), icon('i-chev'));
    this.way.setAttribute('aria-haspopup', 'menu');
    this.way.setAttribute('aria-expanded', 'false');
    menuButton(this.way, () => it('how'), () => WAYS.map(([way, text]) => ({ label: it(text), checked: this.settings.how === way, run: () => hooks.set({ how: way }) })), 'above');

    this.rubber = tool('ink-toggle', 'rubber', 'M8 16.5 3.2 11.7a1 1 0 0 1 0-1.4l7-7a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4L9.8 16.5M6.6 6.9l6.4 6.4M6 16.5h11', () => hooks.rub(this.rubber.getAttribute('aria-pressed') !== 'true'));
    this.lock = tool('ink-toggle ink-lock', 'zoomLock', OPEN, () => hooks.set({ zoomLock: !this.settings.zoomLock }));

    this.undo = button('b ic', () => hooks.undo());
    this.undo.append(icon('i-undo'));
    this.undo.title = it('undo');
    this.undo.setAttribute('aria-label', it('undo'));
    this.redo = button('b ic ink-redo', () => hooks.redo());
    this.redo.append(icon('i-redo'));
    this.redo.title = it('redo');
    this.redo.setAttribute('aria-label', it('redo'));
    const more = el('button', 'b ic ink-more');
    this.more = more;
    more.type = 'button';
    // (on a phone the lock is in this menu, and a small one here says that it is on)
    const mark = svg('svg', { class: 'ink-mark', viewBox: '0 0 10 12', 'aria-hidden': 'true' });
    mark.append(svg('path', { d: 'M1 5h8v6H1zM2.8 5V3.4a2.2 2.2 0 0 1 4.4 0V5' }));
    more.append(icon('i-more'), mark);
    more.title = it('more');
    more.setAttribute('aria-label', it('more'));
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    menuButton(more, () => it('more'), () => this.options(), 'above');

    this.action = button('ink-convert', () => hooks.convert());
    const outline = svg('svg', { class: 'ink-ring', 'aria-hidden': 'true' });
    this.ring = svg('rect', { x: 2.5, y: 2.5, width: 0, height: 0, pathLength: 1 });
    outline.append(this.ring);
    this.label.textContent = it('convert');
    this.action.append(outline, this.label, this.number);

    const tools = el('div', 'ink-tools');
    tools.append(this.rubber, this.undo, this.redo, this.lock, more);
    bar.append(how, this.way, tools, this.action);
    this.el.append(this.words, bar, this.heard);
    this.ask.hidden = true;
    this.pick.hidden = true;
    // (one tool after the other with the arrows too, as toolbars go)
    bar.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const all = [...bar.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.offsetParent);
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      if (at < 0) return;
      event.preventDefault();
      event.stopPropagation();
      all[(at + (event.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus();
    });
    this.ask.setAttribute('role', 'group');
    this.pick.setAttribute('role', 'toolbar');

    const hint = el('span', 'ink-hint', it('pickHint'));
    const twice = button('b', () => hooks.duplicate(), it('duplicate'));
    const copyIcon = svg('svg', { class: 'i', viewBox: '0 0 20 20', 'aria-hidden': 'true' });
    copyIcon.append(svg('path', { d: 'M7 7h9v9H7zM13 7V4H4v9h3' }));
    twice.prepend(copyIcon);
    const gone = button('b', () => hooks.erase(), it('erase'));
    gone.prepend(icon('i-trash'));
    this.pick.append(hint, twice, gone);
    this.show(settings);
    this.count(0, hooks.canUndo(), hooks.canRedo());
  }

  remove(): void {
    clearTimeout(this.sayTimer);
    this.sized.disconnect();
    this.el.remove();
  }

  private options(): MenuNode[] {
    const { settings, hooks } = this;
    const waits: [Wait, InkText][] = [['short', 'waitShort'], ['normal', 'waitNormal'], ['long', 'waitLong']];
    // (where the bar is as wide as the screen there is only over or under)
    const across = onPhone.matches || !!this.way.offsetParent;
    const sides: [PanelSettings['side'], InkText][] = across ? [['top', 'top'], ['center', 'bottom']] : [['left', 'left'], ['center', 'center'], ['right', 'right'], ['top', 'top']];
    const side = across && settings.side !== 'top' ? 'center' : settings.side;
    const none = !hooks.drawings();
    // (a phone has no room for its button)
    const redo: MenuNode[] = this.redo.offsetParent ? [] : [{ label: it('redo'), disabled: !hooks.canRedo(), run: () => hooks.redo() }, 'sep'];
    const lock: MenuNode[] = this.lock.offsetParent ? [] : [{ label: it('zoomLock'), checked: settings.zoomLock, run: () => hooks.set({ zoomLock: !settings.zoomLock }) }];
    // (once a pen was seen the fingers draw no more: here they do again)
    const draws: MenuNode[] = touches() && settings.pen ? [{ label: it('fingerDraws'), checked: settings.finger, run: () => hooks.set({ finger: !settings.finger }) }] : [];
    const fingers: MenuNode[] = touches() ? [...draws, { label: it('fingers'), run: () => this.tellFingers() }] : [];
    return [
      ...redo,
      ...lock,
      ...fingers,
      { label: it('knows'), run: () => this.say(it('knowsList')) },
      'sep',
      { label: it('wait'), sub: () => waits.map(([wait, text]) => ({ label: it(text), checked: settings.wait === wait, run: () => hooks.set({ wait }) })) },
      { label: it('side'), sub: () => sides.map(([one, text]) => ({ label: it(text), checked: side === one, run: () => hooks.set({ side: one }) })) },
      'sep',
      { label: it('save'), disabled: none, hint: it('saveHint'), run: () => hooks.save() },
    ];
  }

  show(settings: PanelSettings): void {
    this.settings = settings;
    for (const [how, made] of Object.entries(this.how)) made.setAttribute('aria-pressed', String(how === settings.how));
    this.el.dataset.side = settings.side;
    this.el.dataset.how = settings.how;
    this.lock.setAttribute('aria-pressed', String(settings.zoomLock));
    this.lock.querySelector('path')!.setAttribute('d', settings.zoomLock ? SHUT : OPEN);
    this.more.toggleAttribute('data-locked', settings.zoomLock);
    if (settings.zoomLock) this.more.setAttribute('aria-description', it('zoomLocked'));
    else this.more.removeAttribute('aria-description');
    const name = it(WAYS.find(([way]) => way === settings.how)![1]);
    this.way.firstElementChild!.textContent = name;
    this.way.setAttribute('aria-label', `${it('how')}: ${name}`);
  }
  /** The eraser in the hand, or not */
  rubbing(on: boolean): void {
    this.rubber.setAttribute('aria-pressed', String(on));
    this.say(on ? it('rubberOn') : '');
  }

  /** Fingers that would zoom, with the zoom locked: why nothing happens, and where to change it. Said once while it is seen */
  zoomHeld(): void {
    const text = it('zoomHeld', it(this.lock.offsetParent ? 'zoomLock' : 'more'));
    if (this.words.hidden || this.words.textContent !== text) this.say(text);
  }
  tellFingers(): void {
    this.say(`${it(penOnly(this.settings) ? 'drawsPen' : 'drawsFinger')}\n${this.moves()}`);
  }
  /** What the fingers do besides drawing */
  private moves(): string {
    return it(this.settings.zoomLock ? 'zoomLocked' : penOnly(this.settings) ? 'movesPen' : 'movesFinger');
  }

  /** How many strokes wait, on the button */
  count(strokes: number, undo: boolean, redo: boolean): void {
    this.number.textContent = strokes ? String(strokes) : '';
    this.action.setAttribute('aria-disabled', String(!strokes));
    this.action.setAttribute('aria-label', strokes ? `${it('convert')} ${strokes}` : it('convert'));
    this.undo.setAttribute('aria-disabled', String(!undo));
    this.redo.setAttribute('aria-disabled', String(!redo));
  }

  /** The wait shown: the button's outline fills and the ink dries, or with reduced motion the button says so */
  waiting(ms: number | null, layer: HTMLElement): void {
    const quiet = calm();
    this.label.textContent = it(ms !== null && quiet ? 'soon' : 'convert');
    this.action.toggleAttribute('data-waiting', ms !== null && !quiet);
    layer.toggleAttribute('data-waiting', ms !== null && !quiet);
    if (ms === null || quiet) return;
    const { offsetWidth: w, offsetHeight: h } = this.action;
    this.ring.setAttribute('width', String(w - 5));
    this.ring.setAttribute('height', String(h - 5));
    for (const made of [this.action, layer]) made.style.setProperty('--ink-wait', `${ms}ms`);
  }

  /** A line over the bar, for as long as it takes to read; '' takes it away */
  say(text: string): void {
    clearTimeout(this.sayTimer);
    this.words.textContent = text;
    this.words.hidden = !text;
    this.sized.disconnect();
    if (text) {
      this.sized.observe(document.querySelector('#score')!);
      this.place();
      this.heard.textContent = text;
      this.sayTimer = window.setTimeout(() => this.say(''), this.stay(text));
    }
  }
  /** On a phone (item L73) what it says lies on the score's foot, and not on a band open between the score and the bar */
  private readonly sized = new ResizeObserver(() => this.place());
  private place(): void {
    const bar = this.el.getBoundingClientRect();
    const score = document.querySelector('#score')!.getBoundingClientRect();
    this.words.style.setProperty('--say-foot', `${bar.bottom - score.bottom}px`);
    this.words.style.setProperty('--say-left', `${score.left - bar.left}px`);
    this.words.style.setProperty('--say-right', `${bar.right - score.right}px`);
  }
  /** As long as it takes to read. On a phone (item L73) it lies on the score, so no longer than a look at it */
  private stay(text: string): number {
    return Math.min(Math.max(3500, text.length * 75), onPhone.matches ? 9000 : Infinity);
  }
  /** How much of the score's foot (or of its top, with the bar there) is under the bar and what it says: on a phone the bar has
   *  a row of its own */
  get covers(): number {
    return onPhone.matches ? (this.words.hidden ? 0 : this.words.offsetHeight + 6) : this.el.offsetHeight;
  }
  /** Only for the screen reader */
  hear(text: string): void {
    this.heard.textContent = text;
  }

  /** The first time: what to do, and that this is still in testing, until the first stroke (on a phone, for as long as it takes
   *  to read: "What the fingers do" and "What it knows" say it again) */
  teach(pen: boolean): void {
    const text = it(this.settings.how === 'bar' ? 'teachBar' : this.settings.how === 'hand' ? 'teachHand' : pen || !touches() ? 'teachPen' : 'teachFinger');
    // (a phone on its side, or the narrowest, has no room for more under the staff)
    const room = !matchMedia(this.settings.how === 'bar' ? '(max-height: 500px), (max-width: 345px)' : '(max-width: 345px)').matches;
    this.say([text, ...(touches() && room ? [this.moves()] : []), it('beta')].join('\n'));
    if (!onPhone.matches) clearTimeout(this.sayTimer);
  }

  /** Beside the ink not understood: what is the matter with it, what it may be (to choose), or what was read of it. `acts`:
   *  what can be done instead, in words, one under the other */
  showAsk(why: string, choices: (ReadNote | ReadRest)[], read: (ReadNote | ReadRest)[] = [], acts: string[] = [], out: InkText = 'drop'): void {
    const key = why + acts.join('|') + JSON.stringify([choices, read].map((list) => list.map((c) => [c.type, c.base, c.dots, c.type === 'note' && c.heads.map((h) => h.sign)])));
    if (key === this.asked) return;
    this.asked = key;
    this.ask.setAttribute('aria-label', why);
    const head = el('div', 'ink-ask-head');
    const close = button('b ic', () => this.hooks.dismiss());
    close.append(icon('i-close'));
    close.title = it('closeAsk');
    close.setAttribute('aria-label', it('closeAsk'));
    head.append(el('p', 'ink-why', why), close);
    const row = el('div', acts.length ? 'ink-choices ink-acts' : 'ink-choices');
    acts.forEach((text, i) => row.append(button('b ink-act', () => this.hooks.choose(i), text)));
    choices.forEach((item, i) => {
      const made = button('b ink-choice', () => this.hooks.choose(i), nameOf(item));
      made.prepend(symbol(item));
      row.append(made);
    });
    const drop = button('b ink-drop', () => this.hooks.drop(), choices.length ? '' : it(out));
    drop.prepend(icon('i-trash'));
    drop.title = it(out);
    drop.setAttribute('aria-label', it(out));
    row.append(drop);
    this.ask.replaceChildren(head);
    if (read.length) {
      const list = el('p', 'ink-read');
      list.append(el('span', '', it('readAs')), ...read.slice(0, 6).map((item) => {
        const made = symbol(item);
        made.removeAttribute('aria-hidden');
        made.setAttribute('role', 'img');
        made.setAttribute('aria-label', nameOf(item));
        return made;
      }));
      this.ask.append(list);
    }
    this.ask.append(row);
  }
}

/** How much time that is, in the names of the notes that fill it: "Quarter note + 16th note" */
export function roomName(ticks: number): string {
  const names: string[] = [];
  let left = ticks;
  for (const base of [1, 2, 4, 8, 16, 32] as const) {
    if (names.length === 3) break;
    const one = 1920 / base;
    while (left >= one * 1.5 && base > 1 && left % one && left - one * 1.5 >= 0 && names.length < 3) {
      names.push(it('dotted', it(`n${base}`)));
      left -= one * 1.5;
    }
    while (left >= one && names.length < 3) {
      names.push(it(`n${base}`));
      left -= one;
    }
  }
  return names.join(' + ');
}
