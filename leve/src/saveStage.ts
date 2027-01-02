// The sign of a save (item L87 of docs/LEVE-REGISTRO.md): one for Google Drive, OneDrive and this device. While the score is
// on its way, the music is loose: a staff that twists in the air like a ribbon, with its notes floating over it. Kept, the five
// lines are pulled tight and ring like strings, the notes land in their places and the final barline closes the piece. Not
// kept, the staff hangs from one end and no barline comes.
//
// It lives in the menu band, by the search or over it, never over the score, and takes no press: what is under it still
// works. It only tells: main.ts writes the file without waiting for it, and the sentence for the screen reader is the
// message's (#toast), once. Nothing runs when it is not on the screen.
import './saveStage.css';
import { lang } from './i18n';
import { PLACES, STAGE_TEXTS, type SavePlace, type SaveState } from './saveStageTexts';

export type { SavePlace };

/** How long it is on the screen, in ms: `loose`, the least the ribbon is seen (the file may be written already); `read`, from
 *  the end of the save; `again`, the same for a save soon after another, which has no ribbon; `failed`. */
export const TIMES = { loose: 420, read: 2000, again: 1100, failed: 4000, leaving: 180 };
/** A save is "again" this soon after the one before */
const SOON = 30_000;

const SVG = 'http://www.w3.org/2000/svg';
const W = 84;
const MIDDLE = 20;
const GAP = 4.6;
/** The notes' places on the staff, in lines from the middle one: a short melody */
const MELODY = [1.5, 0, 1, -1];
const SLOTS = [11, 27, 43, 59];

const svgEl = (tag: string, attributes: Record<string, string>): SVGElement => {
  const el = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  return el;
};
const round = (n: number) => Math.round(n * 100) / 100;

/** The drawing: what it is now moves to what the state asks for, so that a state may change in the middle of another. */
class Ribbon {
  readonly svg = svgEl('svg', { viewBox: `0 0 ${W} 40`, class: 'ss-staff' });
  private readonly lines = svgEl('path', { class: 'ss-lines' });
  private readonly end = svgEl('path', { class: 'ss-end' });
  private readonly notes = MELODY.map((line, i) => {
    const el = svgEl('g', {});
    const up = line >= 0;
    el.append(
      svgEl('path', { class: 'ss-stem', d: up ? 'M3.1-.8V-12.500' : 'M-3.1.8V12.500' }),
      svgEl('ellipse', { class: 'ss-head', rx: '3.6', ry: '2.5', transform: 'rotate(-22)' }),
    );
    return { el, line, x: SLOTS[i], slot: SLOTS[i] };
  });
  private frame = 0;
  private last = 0;
  private time = 0;
  /** 1: in the air; 0: tight */
  private loose = 0;
  /** 1: hanging from its left end */
  private fallen = 0;
  /** Seconds since it was pulled tight */
  private rung = 9;
  private state: SaveState = 'saved';

  constructor() {
    this.svg.append(this.lines, ...this.notes.map(({ el }) => el), this.end);
  }

  /** `still`: as it ends, without moving there (less motion) */
  show(state: SaveState, still: boolean): void {
    if (state !== 'saving') {
      // (each note to the nearest place in the order they are now)
      const gap = state === 'downloaded' ? 0.84 : 1;
      [...this.notes].sort((a, b) => a.x - b.x).forEach((note, i) => (note.slot = SLOTS[i] * gap));
      this.rung = 0;
    }
    this.state = state;
    if (still) {
      this.stop();
      this.time = 0.9;
      this.loose = state === 'saving' ? 1 : 0;
      this.fallen = state === 'failed' ? 1 : 0;
      this.rung = 9;
      for (const note of this.notes) note.x = note.slot;
      this.draw();
    } else if (!this.frame) {
      this.last = performance.now();
      this.draw();
      this.frame = requestAnimationFrame(this.step);
    }
  }
  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private readonly step = (now: number): void => {
    // (back from another tab: on from where it was)
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    this.rung += dt;
    const saving = this.state === 'saving';
    const near = (rate: number) => 1 - Math.exp(-dt * rate);
    this.loose += ((saving ? 1 : 0) - this.loose) * near(saving ? 7 : 11);
    this.fallen += ((this.state === 'failed' ? 1 : 0) - this.fallen) * near(8);
    for (const note of this.notes) {
      if (saving) {
        note.x += 24 * dt;
        if (note.x > W + 4) note.x -= W + 8;
      } else note.x += (note.slot - note.x) * near(12);
    }
    const over = !saving && this.rung > 1;
    if (over) {
      this.loose = 0;
      this.fallen = this.state === 'failed' ? 1 : 0;
      for (const note of this.notes) note.x = note.slot;
    }
    this.draw();
    this.frame = over ? 0 : requestAnimationFrame(this.step);
  };

  /** Where the staff is at `x`: its middle, and how much of its height is seen (1 flat, 0 on its edge, -1 turned over) */
  private at(x: number): { y: number; turn: number } {
    const u = x / W;
    const t = this.time;
    const air = 4.5 * Math.sin(u * 5 - t * 3) + 1.5 * Math.sin(u * 9 + t * 1.8);
    return {
      y: MIDDLE + this.loose * air + this.fallen * 7 * u * u,
      turn: 1 - this.loose * (1 - Math.cos(u * 4.4 - t * 2.4)),
    };
  }
  private draw(): void {
    const ends = this.state === 'downloaded' ? W - 17 : W - 1;
    const ring = (1 - this.loose) * (this.state === 'failed' ? 0 : 1.7) * Math.exp(-6.5 * this.rung);
    let d = '';
    for (let line = -2; line <= 2; line += 1) {
      for (let i = 0; i <= 24; i += 1) {
        const x = (ends * i) / 24;
        const { y, turn } = this.at(x);
        const u = i / 24;
        const string = ring * Math.sin(Math.PI * u * (1 + (line & 1))) * Math.cos(38 * this.rung + line);
        // (the lines hang apart from each other)
        const slack = this.fallen * 1.3 * line * Math.sin(Math.PI * u) * u;
        d += `${i ? 'L' : 'M'}${round(x)} ${round(y + line * GAP * turn + string + slack)}`;
      }
    }
    this.lines.setAttribute('d', d);
    this.notes.forEach((note, i) => {
      const { y, turn } = this.at(note.x);
      const float = this.loose * (2.2 + 1.6 * Math.sin(this.time * 2.2 + i * 1.9));
      const lean = this.loose * 16 * Math.sin(this.time * 1.7 + i * 2.3) + this.fallen * (10 + 5 * i);
      const edge = Math.min(1, Math.max(0, Math.min(note.x + 2, W + 2 - note.x) / 10));
      note.el.setAttribute('transform', `translate(${round(note.x)} ${round(y + note.line * GAP * turn - float)}) rotate(${round(lean)})`);
      note.el.setAttribute('opacity', String(round(1 - this.loose * (1 - edge))));
    });
    const closed = this.state === 'saved' || this.state === 'downloaded' ? Math.min(1, Math.max(0, (this.rung - 0.16) / 0.26)) : 0;
    const drawn = 1 - (1 - closed) ** 3;
    const top = MIDDLE - 2 * GAP;
    const foot = round(top + 4 * GAP * drawn);
    // The final barline; or, where the browser takes the file to the downloads, the arrow that says so
    this.end.setAttribute(
      'd',
      !drawn
        ? ''
        : this.state === 'saved'
          ? `M${W - 7} ${top - 0.5}h1.200V${foot}h-1.200zM${W - 4} ${top - 0.5}h3.600V${foot}h-3.600z`
          : `M${W - 7} ${top}h2V${round(foot - 5)}h3.500l-4.500 5l-4.500-5h3.500zM${W - 12} ${MIDDLE + 2 * GAP}h12v1.800h-12z`,
    );
  }
}

const box = (selector: string): DOMRect | null => {
  const rect = document.querySelector(selector)?.getBoundingClientRect();
  return rect?.width ? rect : null;
};

/** (the exact widths: scrollWidth is rounded, and half a pixel too little cuts a word) */
function cut(el: HTMLElement): boolean {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width > el.getBoundingClientRect().width;
}

export class SaveStage {
  private readonly ribbon = new Ribbon();
  private readonly el = document.createElement('div');
  private readonly title = document.createElement('b');
  private readonly place = document.createElement('span');
  private readonly less = matchMedia('(prefers-reduced-motion: reduce)');
  private timer = 0;
  private began = 0;
  private lastEnd = -Infinity;
  private state: SaveState | null = null;

  constructor() {
    this.el.className = 'save-stage';
    // (said by the message, once)
    this.el.setAttribute('aria-hidden', 'true');
    const words = document.createElement('div');
    words.className = 'ss-words';
    words.append(this.title, this.place);
    const search = svgEl('svg', { class: 'i ss-search' });
    search.append(svgEl('use', { href: '#i-search' }));
    this.el.append(this.ribbon.svg, words, search);
  }

  /** The score is being written, or is on its way. */
  begin(place: SavePlace): void {
    this.began = performance.now();
    this.set('saving', place);
  }
  /** It is kept. Whether the sign says it (there is no band to say it in otherwise). */
  end(state: 'saved' | 'downloaded', place: SavePlace, name?: string): boolean {
    const now = performance.now();
    const again = now - this.lastEnd < SOON;
    // (the file is there already: what is left of the ribbon is only seen)
    const wait = again || this.less.matches ? 0 : Math.max(0, TIMES.loose - (now - this.began));
    this.lastEnd = now;
    if (!this.room()) {
      this.clear();
      return false;
    }
    const done = () => {
      this.set(state, place, name);
      this.timer = window.setTimeout(() => this.leave(), again ? TIMES.again : TIMES.read);
    };
    clearTimeout(this.timer);
    if (wait && this.state === 'saving') this.timer = window.setTimeout(done, wait);
    else done();
    return true;
  }
  /** It is not kept. `held`: a question is asked about it, and the sign stays until clear() */
  fail(place: SavePlace, held = false): void {
    this.lastEnd = -Infinity;
    this.set('failed', place);
    if (!held) this.timer = window.setTimeout(() => this.leave(), TIMES.failed);
  }
  /** Given up, or waiting for something else. */
  clear(): void {
    if (this.state) this.leave();
  }
  /** Nothing came of a save that began */
  settle(): void {
    if (this.state === 'saving' && !this.timer) this.leave();
  }

  private set(state: SaveState, place: SavePlace, name?: string): void {
    clearTimeout(this.timer);
    this.timer = 0;
    if (!this.room()) return;
    const texts = STAGE_TEXTS[lang];
    const where = place === 'device' || place === 'downloads' ? texts[place] : PLACES[place];
    this.state = state;
    this.el.dataset.state = state;
    this.title.textContent = texts[state];
    this.place.textContent = name ? `${where}: ${name}` : where;
    if (!this.el.isConnected) {
      document.querySelector('.head')!.append(this.el);
      window.addEventListener('resize', this.fit);
    }
    delete this.el.dataset.leaving;
    this.fit();
    this.ribbon.show(state, this.less.matches);
  }
  private leave(): void {
    clearTimeout(this.timer);
    this.state = null;
    this.el.dataset.leaving = '';
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.ribbon.stop();
      this.el.remove();
      window.removeEventListener('resize', this.fit);
    }, this.less.matches ? 0 : TIMES.leaving);
  }

  private room(): boolean {
    return !!box('.head');
  }
  /** Beside the search, where the band is free; else over it and, on a phone, over the score's name, with the magnifier where
   *  the search still takes the press. */
  private readonly fit = (): void => {
    const head = box('.head');
    if (!head) return;
    const ask = box('#ask-open');
    const from = Math.max(head.left, ...['.head .logo', '.head .menubar', '.head .menu1'].map((one) => box(one)?.right ?? 0)) + 6;
    const to = Math.min(head.right - 2, ...['.head .cat', '.head .areas', '.head .exp'].map((one) => box(one)?.left ?? Infinity)) - 2;
    let left = from;
    let width = Math.min(to - from, 340);
    let search = '';
    if (ask) {
      const before = ask.left - 6 - from;
      const after = to - ask.right - 6;
      if (before >= 260) left = ask.left - 6 - (width = Math.min(before, 300));
      else if (after >= 260) {
        left = ask.right + 6;
        width = Math.min(after, 300);
      } else if (ask.left - from >= after) {
        search = 'right';
        width = Math.min(ask.right - from, 340);
        left = ask.right - width;
      } else {
        search = 'left';
        left = ask.left;
        width = Math.min(to - left, 340);
      }
    }
    this.el.dataset.search = search;
    this.el.style.left = `${left - head.left}px`;
    this.el.style.width = `${width}px`;
    // (the long words of a language on a narrow phone: the same letters, condensed)
    for (const tight of ['', 'some', 'most']) {
      this.el.dataset.tight = tight;
      if (![this.title, this.place].some(cut)) break;
    }
  };
}
