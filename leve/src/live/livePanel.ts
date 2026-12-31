// The panel of "Play and write" (item L71): a slip over the score's foot. Before playing, what to choose and where to
// start; while playing, the measure, the beat and Stop. What it has to say comes over it, and to screen readers.
import { svg } from '../svgElement';
import type { MidiState } from '../midiDevices';
import { lt, type LiveText } from './liveTexts';

export interface LiveSettings {
  /** The metronome's beats of a minute; null as in the score */
  bpm: number | null;
  /** Measures counted first */
  count: number;
  /** In the two staves of a piano */
  two: boolean;
  /** The lowest key of the right hand */
  split: number;
  /** The shortest note written: 4 a quarter… */
  least: number;
  triplets: boolean;
  click: boolean;
  hear: boolean;
  /** Milliseconds the keys come late by */
  delay: number;
}
export interface LivePanelHooks {
  set(change: Partial<LiveSettings>): void;
  start(): void;
  stop(): void;
  close(): void;
  splitByKey(on: boolean): void;
  connect(): void;
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** Middle C is C4, as in the app's status bar */
export const keyName = (key: number): string => `${NAMES[key % 12]}${Math.floor(key / 12) - 1}`;
export const BPM: [least: number, most: number] = [20, 300];

const el = <K extends keyof HTMLElementTagNameMap>(name: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const made = document.createElement(name);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
};
let ids = 0;

export class LivePanel {
  readonly el = el('section', 'live-panel');
  private readonly hooks: LivePanelHooks;
  private readonly said = el('p', 'live-say');
  private readonly setup = el('div', 'live-setup');
  private readonly now = el('div', 'live-now');
  private readonly start: HTMLButtonElement;
  private readonly stop: HTMLButtonElement;
  private readonly look: HTMLButtonElement;
  private readonly keyboard = el('span', 'live-keyboard');
  private readonly measure = el('b', 'live-measure');
  private readonly how = el('span', 'live-how');
  private readonly beats = el('span', 'live-beats');
  private readonly bpm = el('input');
  private readonly ofScore: HTMLButtonElement;
  private readonly count: HTMLSelectElement;
  private readonly staves: HTMLSelectElement;
  private readonly least: HTMLSelectElement;
  private readonly split: HTMLSelectElement;
  private readonly splitKey: HTMLButtonElement;
  private readonly delay = el('input');
  private readonly checks: [HTMLInputElement, 'triplets' | 'click' | 'hear'][] = [];
  private readonly more = el('div', 'live-more');
  private readonly end = el('div', 'live-row live-end');
  private scoreBpm = 120;
  private settings: LiveSettings;
  private connected = false;
  /** What to say while nothing else is: the state of the keyboard, or what to do */
  private usual = '';
  private lit = 0;

  constructor(settings: LiveSettings, hooks: LivePanelHooks) {
    this.hooks = hooks;
    this.settings = settings;
    this.el.setAttribute('aria-label', lt('bar'));
    this.said.setAttribute('role', 'status');

    // Before playing
    Object.assign(this.bpm, { type: 'number', min: String(BPM[0]), max: String(BPM[1]), step: '1', inputMode: 'numeric', title: lt('speedHint') });
    const typed = (): void => {
      const value = Math.round(Number(this.bpm.value));
      if (value >= BPM[0] && value <= BPM[1]) hooks.set({ bpm: value });
      else this.show(this.settings);
    };
    this.bpm.addEventListener('change', typed);
    this.ofScore = this.button('b live-link', lt('ofScore'), () => {
      hooks.set({ bpm: null });
      this.bpm.focus();
    });
    this.count = this.choice([0, 1, 2].map((n) => [String(n), lt(`count${n}` as LiveText)]), (v) => hooks.set({ count: Number(v) }));
    this.staves = this.choice([['two', lt('two')], ['one', lt('one')]], (v) => hooks.set({ two: v === 'two' }));
    this.least = this.choice([4, 8, 16, 32].map((n) => [String(n), lt(`least${n}` as LiveText)]), (v) => hooks.set({ least: Number(v) }));
    this.split = this.choice(Array.from({ length: 49 }, (_, i) => [String(36 + i), keyName(36 + i)]), (v) => hooks.set({ split: Number(v) }));
    this.splitKey = this.button('b live-link', lt('splitTell'), () => {
      const on = this.splitKey.getAttribute('aria-pressed') !== 'true';
      this.asking(on);
      hooks.splitByKey(on);
    });
    this.splitKey.setAttribute('aria-pressed', 'false');
    const speed = this.field('speed', this.bpm);
    speed.append(this.ofScore);
    const more = this.button('b live-open', lt('more'), () => this.opened(!!this.more.hidden));
    more.setAttribute('aria-expanded', 'false');
    this.more.id = `live-more-${(ids += 1)}`;
    more.setAttribute('aria-controls', this.more.id);
    this.start = this.button('btn go live-start', lt('startNone'), () => hooks.start());
    this.look = this.button('btn', lt('connect'), () => hooks.connect());
    const close = this.button('b ic', '', () => hooks.close());
    close.setAttribute('aria-label', lt('close'));
    close.title = lt('close');
    const cross = svg('svg', { class: 'i', viewBox: '0 0 20 20', 'aria-hidden': 'true' });
    cross.append(svg('path', { d: 'M5 5l10 10M15 5L5 15' }));
    close.append(cross);

    const split = this.field('split', this.split);
    split.append(this.splitKey);
    Object.assign(this.delay, { type: 'number', min: '-300', max: '500', step: '10', title: lt('delayHint') });
    this.delay.addEventListener('change', () => {
      const value = Math.round(Number(this.delay.value));
      hooks.set({ delay: Number.isFinite(value) ? Math.min(500, Math.max(-300, value)) : 0 });
    });
    const delay = this.field('delay', this.delay);
    delay.append(el('span', '', 'ms'));
    const hint = el('p', 'live-hint', lt('delayHint'));
    hint.id = `live-hint-${(ids += 1)}`;
    this.delay.setAttribute('aria-describedby', hint.id);
    this.more.append(this.field('least', this.least), split, this.check('triplets'), this.check('click'), this.check('hear'), delay, hint);
    this.more.hidden = true;
    const row = el('div', 'live-row');
    row.append(speed, this.field('count', this.count), this.field('staves', this.staves), this.keyboard);
    this.end.append(more, this.look, this.start, close);
    this.setup.append(this.more, row, this.end);

    // While playing
    this.stop = this.button('btn go live-stop', lt('stop'), () => hooks.stop());
    this.beats.setAttribute('aria-hidden', 'true');
    this.now.append(this.measure, this.beats, this.how, this.stop);
    this.now.hidden = true;
    this.el.append(this.said, this.setup, this.now);
    this.show(settings);
  }

  private button(className: string, text: string, run: () => void): HTMLButtonElement {
    const made = el('button', className, text);
    made.type = 'button';
    made.addEventListener('click', run);
    return made;
  }
  private choice(options: string[][], chosen: (value: string) => void): HTMLSelectElement {
    const made = el('select');
    for (const [value, text] of options) made.append(new Option(text, value));
    made.addEventListener('change', () => chosen(made.value));
    return made;
  }
  private field(name: LiveText, input: HTMLElement): HTMLElement {
    const made = el('div', 'live-field');
    const label = el('label', '', lt(name));
    input.id = `live-${name}-${(ids += 1)}`;
    label.htmlFor = input.id;
    made.append(label, input);
    return made;
  }
  private check(name: 'triplets' | 'click' | 'hear'): HTMLElement {
    const made = el('label', 'live-check');
    const box = el('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => this.hooks.set({ [name]: box.checked }));
    this.checks.push([box, name]);
    made.append(box, el('span', '', lt(name)));
    return made;
  }

  private opened(on: boolean): void {
    this.more.hidden = !on;
    this.setup.querySelector('.live-open')!.setAttribute('aria-expanded', String(on));
  }
  private asking(on: boolean): void {
    this.splitKey.setAttribute('aria-pressed', String(on));
    this.splitKey.textContent = lt(on ? 'splitPress' : 'splitTell');
  }
  splitDone(): void {
    this.asking(false);
  }

  show(settings: LiveSettings): void {
    this.settings = settings;
    this.bpm.value = String(settings.bpm ?? this.scoreBpm);
    this.ofScore.hidden = settings.bpm === null;
    this.count.value = String(settings.count);
    this.staves.value = settings.two ? 'two' : 'one';
    this.least.value = String(settings.least);
    this.split.value = String(settings.split);
    this.split.closest<HTMLElement>('.live-field')!.hidden = !settings.two;
    this.delay.value = String(settings.delay);
    for (const [box, name] of this.checks) box.checked = settings[name];
  }

  /** What has to be done about the keyboard, or '' */
  noDevice(state: MidiState): string {
    return lt(state === 'denied' ? 'denied' : state === 'error' ? 'error' : 'none');
  }
  device(state: MidiState, name: string): void {
    this.connected = !!name;
    this.keyboard.textContent = this.keyboard.title = name ? lt('connected', name) : '';
    this.look.hidden = !!name;
    this.start.setAttribute('aria-disabled', String(!name));
    const usual = name ? lt('teach') : state === 'prompt' ? '' : this.noDevice(state);
    if (usual === this.usual) return;
    const kept = this.said.textContent;
    const was = this.usual;
    this.usual = usual;
    // (what is being said for another reason stays)
    if (kept !== was && kept) return;
    this.sticky = false;
    this.note('');
  }
  /** A key goes down: the keyboard's name says it was heard */
  heard(): void {
    this.keyboard.dataset.heard = '';
    clearTimeout(this.lit);
    this.lit = window.setTimeout(() => delete this.keyboard.dataset.heard, 180);
  }

  ready(measure: number, bpm: number): void {
    this.scoreBpm = Math.min(BPM[1], Math.max(BPM[0], bpm));
    this.start.textContent = lt('start', measure);
    // (only this: what is being typed in the others stays)
    if (this.settings.bpm === null) this.bpm.value = String(this.scoreBpm);
  }

  /** Something to be known, which stays until what comes next */
  say(text: string, alert = false): void {
    // (in the panel's own last row, not over the score: item L71c. Over it only what stops the person, and while playing)
    const quiet = !alert && !this.setup.hidden;
    const place = quiet ? this.end : this.el;
    if (this.said.parentElement !== place) place.prepend(this.said);
    this.said.toggleAttribute('data-quiet', quiet);
    this.said.textContent = text;
    this.said.hidden = !text;
    this.said.toggleAttribute('data-alert', alert);
    this.sticky = !!text;
  }
  private sticky = false;
  /** A word about what the pointer is on; '' leaves what to do */
  note(text: string): void {
    // (what stopping said stays until a measure is looked at)
    if (this.sticky && !text) return;
    this.say(text || this.usual, !text && !this.connected);
    this.sticky = false;
  }

  playing(measure: number, how: 'getting' | 'count' | 'play' | 'ending'): void {
    const first = this.now.hidden;
    this.el.dataset.how = how;
    this.setup.hidden = true;
    this.now.hidden = false;
    this.measure.textContent = lt('measure', measure);
    this.how.textContent = lt(how === 'count' ? 'counting' : how === 'play' ? 'playing' : how);
    this.stop.setAttribute('aria-disabled', String(how === 'ending'));
    if (!first) return;
    this.say('');
    this.beats.replaceChildren();
    this.stop.focus({ preventScroll: true });
  }
  beat(at: number, of: number, _left: number): void {
    if (this.beats.childElementCount !== of) this.beats.replaceChildren(...Array.from({ length: of }, () => el('i')));
    [...this.beats.children].forEach((dot, i) => dot.toggleAttribute('data-on', i === at));
  }
  idle(): void {
    delete this.el.dataset.how;
    const held = this.now.contains(document.activeElement);
    this.now.hidden = true;
    this.setup.hidden = false;
    this.sticky = false;
    this.note('');
    if (held) this.start.focus({ preventScroll: true });
  }
}
