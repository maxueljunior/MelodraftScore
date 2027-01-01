// The notes to check of a converted score (item L23o of docs/LEVE.md): a ring around each note the converter was least
// sure of (doubts.ts), and a band under the score that goes from one to the next, each selected in the score, to be
// corrected or said right. A ring leaves when its note is corrected, and comes back with an undo. The rings are of the
// page, not of the score: they are never saved, printed nor exported. Downloaded when a converted score has any; what is
// left to check lives with the score's tab, in memory.
import './doubtBar.css';
import { dt } from './doubtTexts';
import { inOrder, locate, matchStaves, present, readWritten, type Doubt, type ScoreNote } from './doubts';
import type { FollowedData } from './followed';
import type { ScoreView } from './scoreView';

/** What is left to check in a score, kept with its tab. */
export interface Review {
  written: NonNullable<ReturnType<typeof readWritten>>;
  /** Found in the score the first time it is shown. */
  doubts?: Doubt[];
  /** All its notes then, and by FollowedData's `arranged`, the staff each staff was. */
  notes: ScoreNote[];
  staves: Map<number, Map<number, number>>;
  /** The ones the person said are right. */
  right: Set<Doubt>;
  /** The one gone to last. */
  at: Doubt | null;
  open: boolean;
}
/** The review of a converted file, or null when it has nothing to check. */
export function makeReview(file: ArrayBuffer): Review | null {
  const written = readWritten(file);
  return written && { written, notes: [], staves: new Map(), right: new Set(), at: null, open: true };
}

export interface DoubtHost {
  view: ScoreView;
  /** The score's measures (the Timeline's), or null when they can't be told now: a part shown, a text being edited. */
  timeline(): Promise<FollowedData | null>;
  /** The notes in these measures, or in all of them. */
  notes(measures: number[] | null): Promise<ScoreNote[] | null>;
  select(note: ScoreNote): Promise<void>;
  close(): void;
}

const SVG = 'http://www.w3.org/2000/svg';
/** The least a ring measures, in CSS pixels, so it is seen with the page small. */
const LEAST = 13;

export class DoubtBar {
  readonly el = document.createElement('section');
  private readonly rings = document.createElement('div');
  private readonly count = document.createElement('p');
  private readonly hint = document.createElement('p');
  private readonly before: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly right: HTMLButtonElement;
  private review: Review | null = null;
  /** The notes to check that are in the score now, in its order. */
  private found: { doubt: Doubt; note: ScoreNote }[] = [];
  private numbers: number[] = [];
  private loading = false;
  private again = false;
  private taught = false;
  private readonly host: DoubtHost;

  constructor(host: DoubtHost) {
    this.host = host;
    this.el.className = 'doubts score-only';
    this.el.id = 'doubts';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', dt('title'));
    this.rings.className = 'doubt-rings';
    this.rings.setAttribute('aria-hidden', 'true');
    this.count.className = 'doubt-count';
    this.count.setAttribute('role', 'status');
    this.hint.className = 'doubt-hint';
    this.hint.textContent = dt('hint');
    this.before = button('i-left', dt('before'), () => this.go(-1));
    this.next = button('i-right', dt('next'), () => this.go(1));
    this.right = button('i-check', dt('right'), () => this.sayRight());
    this.right.classList.add('doubt-right');
    this.right.append(Object.assign(document.createElement('span'), { textContent: dt('right') }));
    const text = document.createElement('div');
    text.className = 'doubt-text';
    text.append(this.count, this.hint);
    this.el.append(text, this.before, this.next, this.right, button('i-close', dt('close'), () => this.host.close()));
    host.view.watch(({ kind }) => {
      if (kind === 'reload' || kind === 'show') this.refresh();
      else if (kind === 'clear') this.rings.replaceChildren();
      else this.place();
    });
  }

  /** Shows what is left to check in a score, or nothing. */
  show(review: Review | null): void {
    if (review === this.review) return;
    this.review = review;
    this.found = [];
    this.rings.replaceChildren();
    this.el.hidden = true;
    this.refresh();
  }

  /** The score changed: which of the notes are still there, and where. */
  private refresh(): void {
    if (!this.review) return;
    if (this.loading) {
      this.again = true;
      return;
    }
    this.loading = true;
    void this.read(this.review)
      .catch((error: unknown) => console.error('doubts:', error))
      .finally(() => {
        this.loading = false;
        if (this.again) {
          this.again = false;
          this.refresh();
        }
      });
  }

  private async read(review: Review): Promise<void> {
    const data = await this.host.timeline();
    if (review !== this.review) return;
    if (!data) {
      this.found = [];
      this.el.hidden = true;
      this.place();
      return;
    }
    const { links, arranged } = data;
    if (!review.doubts) {
      const notes = await this.host.notes(null);
      if (!notes) return;
      // (changed before they were looked for: its measures as they were converted)
      review.notes = notes.flatMap((note) => ((links[note.measure] ?? null) === null ? [] : [{ ...note, measure: links[note.measure]! }]));
      review.doubts = locate(review.written, review.notes);
    }
    if (arranged && !review.staves.has(arranged)) {
      const all = await this.host.notes(null);
      if (!all || review !== this.review) return;
      review.staves.set(arranged, matchStaves(review.notes, all, links));
    }
    const left = review.doubts.filter((d) => !review.right.has(d));
    const wanted = new Set(left.map((d) => d.measure));
    const measures = links.flatMap((of, m) => (of !== null && wanted.has(of) ? [m] : []));
    const notes = measures.length ? await this.host.notes(measures) : [];
    if (!notes || review !== this.review) return;
    const now = present(left, links, notes, arranged ? review.staves.get(arranged) : undefined);
    this.numbers = data.measures;
    this.found = left.flatMap((doubt, i) => (now[i] ? [{ doubt, note: now[i] }] : [])).sort((a, b) => inOrder(a.note, b.note));
    this.el.hidden = !review.doubts.length;
    this.place();
  }

  /** The rings on the pages, and the band's text. */
  private place(): void {
    const { review, found } = this;
    const { view } = this.host;
    const at = found.findIndex(({ doubt }) => doubt === review?.at);
    const rings = found.flatMap(({ note }, i) => {
      const box = view.pageBox(note.page, [note.x, note.y, note.w, note.h]);
      if (!box) return [];
      const pad = (box.width / note.w) * note.space * 0.42;
      const width = Math.max(LEAST, box.width + 2 * pad);
      const height = Math.max(LEAST, box.height + 2 * pad);
      const ring = document.createElement('div');
      ring.className = i === at ? 'doubt-ring at' : 'doubt-ring';
      ring.style.left = `${box.left + (box.width - width) / 2}px`;
      ring.style.top = `${box.top + (box.height - height) / 2}px`;
      ring.style.width = `${width}px`;
      ring.style.height = `${height}px`;
      return [ring];
    });
    this.rings.replaceChildren(...rings);
    if (found.length) view.layOver(this.rings);

    const total = found.length;
    const text = !total ? dt('none') : at < 0 ? dt(total === 1 ? 'one' : 'many', total) : dt('at', at + 1, total, this.numbers[found[at].note.measure]);
    if (this.count.textContent !== text) this.count.textContent = text;
    this.hint.hidden = this.taught || !total;
    // (a button that has the focus keeps it: aria-disabled, and not disabled)
    for (const b of [this.before, this.next]) b.setAttribute('aria-disabled', String(!total));
    this.right.setAttribute('aria-disabled', String(at < 0));
  }

  /** To the next note to check, or the one before: from the one it is at, or from where that one was. */
  private go(way: 1 | -1): void {
    const { review, found } = this;
    if (!review || !found.length) return;
    this.taught = true;
    let to = found.findIndex(({ doubt }) => doubt === review.at);
    if (to >= 0) to += way;
    else {
      const after = review.at ? found.findIndex(({ doubt }) => inOrder(doubt, review.at!) > 0) : 0;
      to = after < 0 ? (way > 0 ? 0 : found.length - 1) : way > 0 ? after : after - 1;
    }
    const { doubt, note } = found[(to + found.length) % found.length];
    review.at = doubt;
    this.place();
    void this.host.select(note);
  }

  /** The note it is at is right as it is: its ring goes, and the next one comes. */
  private sayRight(): void {
    const { review } = this;
    if (!review?.at || !this.found.some(({ doubt }) => doubt === review.at)) return;
    review.right.add(review.at);
    this.found = this.found.filter(({ doubt }) => doubt !== review.at);
    if (this.found.length) this.go(1);
    else this.place();
  }
}

function button(icon: string, label: string, run: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'b ic';
  el.title = label;
  el.setAttribute('aria-label', label);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'i');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#${icon}`);
  svg.append(use);
  el.append(svg);
  el.addEventListener('click', run);
  return el;
}
