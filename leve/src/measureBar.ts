// The measures to check of a converted score (item L42b of docs/LEVE.md): the ones whose notes don't add up to their
// time signature (oddMeasures.ts), by their numbers in a band under the score, between the tempo to choose (tempoBar.ts)
// and the notes to check (doubtBar.ts). A number goes to its measure, in the score and in the original beside it; said
// right, it leaves the list; and where notes twice as long fill the measure, one press makes them so, in one step to
// undo. A measure put right leaves the list, and is back with an undo. With them (item L44b), the rests of many measures
// whose number the converter could not read: one measure in the score, until measures are added beside it. Nothing of it
// is saved. Downloaded with a score
// converted from a photo or a PDF; what is left to check lives with the score's tab, in memory.
import './measureBar.css';
import { listed, mt } from './measureTexts';
import { doubleArgs, measureTimes, oddMeasures, readTimes, restToCheck, stillOdd, timeText, type OddMeasure, type UnreadRest } from './oddMeasures';
import { follow, type Followed } from './originalPlaces';
import type { TimelineData } from './protocol';
import type { ScoreView } from './scoreView';

/** What is left to check in a score, kept with its tab. The measures are the score's as it was converted. */
export interface MeasureReview extends Followed {
  /** Found in the score the first time it is shown, with how many measures it had. */
  odd?: number[];
  /** Among them, the rests of many measures whose number could not be read. */
  rests: UnreadRest[];
  measures: number;
  /** How many the band has in its list, or had when it was closed. */
  left: number;
  /** The ones the person said are right. */
  right: Set<number>;
  /** The one gone to last. */
  at: number | null;
  open: boolean;
}
export const makeMeasureReview = (rests: UnreadRest[] = []): MeasureReview => ({ rests, measures: 0, left: 0, right: new Set(), at: null, open: true, known: new Map(), near: 0 });

export interface MeasureHost {
  view: ScoreView;
  /** The score's measures (the Timeline's), or null when they can't be told now: a part shown, a text being edited. */
  timeline(): Promise<TimelineData | null>;
  /** A script on the score shown; null when it can't be run now. */
  run(source: string): Promise<unknown>;
  select(measure: number, staff: number): Promise<unknown>;
  /** Makes the notes twice as long; false when it was not done. */
  double(args: string): Promise<boolean>;
  /** Whether there are any to check is known now, or changed. */
  found(): void;
  tell(text: string): void;
  /** The keyboard goes back to the score. */
  leave(): void;
  close(): void;
}

/** The most measures told by their numbers in the sentence; with more, how many they are. */
const TOLD = 4;

export class MeasureBar {
  readonly el = document.createElement('section');
  private readonly count = document.createElement('p');
  private readonly hint = document.createElement('p');
  private readonly list = document.createElement('div');
  private readonly double = document.createElement('button');
  private readonly right = document.createElement('button');
  private readonly host: MeasureHost;
  private review: MeasureReview | null = null;
  /** The ones in the score now, in its order: `key` is the measure as it was converted. */
  private found: { key: number; now: OddMeasure }[] = [];
  private numbers: number[] = [];
  private loading = false;
  private again = false;
  private busy = false;

  constructor(host: MeasureHost) {
    this.host = host;
    this.el.className = 'odd-measures score-only';
    this.el.id = 'odd-measures';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', mt('title'));
    this.count.className = 'odd-measures-count';
    this.count.setAttribute('role', 'status');
    this.hint.className = 'odd-measures-hint';
    const text = document.createElement('div');
    text.className = 'odd-measures-text';
    text.append(this.count, this.hint);
    this.list.className = 'odd-measures-list';
    this.list.setAttribute('role', 'group');
    this.list.setAttribute('aria-label', mt('title'));
    Object.assign(this.double, { type: 'button', className: 'btn go', textContent: mt('double') });
    this.double.addEventListener('click', () => void this.makeDouble());
    Object.assign(this.right, { type: 'button', className: 'b odd-measures-right' });
    this.right.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-check" /></svg><span></span>';
    this.right.querySelector('span')!.textContent = mt('right');
    this.right.addEventListener('click', () => this.sayRight());
    const does = document.createElement('div');
    does.className = 'odd-measures-does';
    // (the numbers stay where they are, with the button there or not)
    does.append(this.double, this.list, this.right);
    const close = document.createElement('button');
    Object.assign(close, { type: 'button', className: 'b ic', title: mt('close') });
    close.setAttribute('aria-label', mt('close'));
    close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close" /></svg>';
    close.addEventListener('click', () => host.close());
    const row = document.createElement('div');
    row.className = 'odd-measures-row';
    row.append(text, does, close);
    this.el.append(row);
    host.view.watch(({ kind }) => {
      if (kind === 'reload' || kind === 'show') this.refresh();
    });
  }

  /** Shows what is left to check in a score, or nothing. */
  show(review: MeasureReview | null): void {
    if (review === this.review) return;
    this.review = review;
    this.found = [];
    this.el.hidden = true;
    this.refresh();
  }

  /** The score changed: which of the measures still don't add up. */
  private refresh(): void {
    if (!this.review || this.busy) return;
    if (this.loading) {
      this.again = true;
      return;
    }
    this.loading = true;
    void this.read(this.review)
      .catch((error: unknown) => console.error('measures to check:', error))
      .finally(() => {
        this.loading = false;
        if (this.again) {
          this.again = false;
          this.refresh();
        }
      });
  }

  private async read(review: MeasureReview): Promise<void> {
    if (review.odd && !review.odd.length) return;
    const data = await this.host.timeline();
    if (review !== this.review) return;
    if (!data) {
      this.found = [];
      this.render();
      return;
    }
    const total = data.measures.length;
    if (!review.odd) {
      const times = readTimes(await this.host.run(measureTimes()));
      if (!times) return;
      const odd = [...oddMeasures(times), ...review.rests].map(({ measure }) => measure);
      review.odd = [...new Set(odd)].sort((a, b) => a - b);
      review.measures = total;
    }
    const links = follow(review, data.cells, total, review.measures);
    const wanted = new Set(review.odd.filter((m) => !review.right.has(m)));
    const there = links.flatMap((of, m) => (of !== null && wanted.has(of) ? [{ key: of, m }] : []));
    const times = there.length ? readTimes(await this.host.run(measureTimes(there.map(({ m }) => m)))) : [];
    if (!times || review !== this.review) return;
    this.numbers = data.measures;
    this.found = there.flatMap(({ key, m }, i) => {
      if (!times[i] || review.right.has(key)) return [];
      // (the measures a rest lacks were added after it, or before)
      const rest = links[m + 1] === null || links[m - 1] === null ? undefined : review.rests.find(({ measure }) => measure === key);
      const now = stillOdd(times[i], m) ?? (rest ? restToCheck(times[i], m, rest.staff) : null);
      return now ? [{ key, now }] : [];
    });
    review.left = this.found.length;
    this.render();
    this.host.found();
  }

  /** The one the band speaks of: the one gone to, or the only one there is. */
  private get at(): OddMeasure | null {
    const { found, review } = this;
    return (found.find(({ key }) => key === review?.at) ?? (found.length === 1 ? found[0] : null))?.now ?? null;
  }
  /** The measures the button would double: the one it speaks of, or all that would add up. */
  private get doubles(): OddMeasure[] {
    const { at } = this;
    return (at ? [at] : this.found.map(({ now }) => now)).filter(({ double }) => double.length);
  }

  private render(): void {
    const { at, doubles, found } = this;
    const held = this.el.contains(document.activeElement);
    const number = (m: OddMeasure) => this.numbers[m.measure];
    if (found.length) {
      const numbers = doubles.map(number);
      let text = mt('many', found.length);
      const rests = found.filter(({ now }) => now.rest).length;
      let hint = !rests ? mt('hint') : mt(rests === found.length ? 'hintRests' : 'hintBoth');
      if (at?.rest) {
        text = mt('rest', number(at));
        hint = mt('hintRest');
      } else if (at) {
        const [has, asked] = [timeText(at.has, at.beat), timeText(at.asked, at.beat)!];
        text = has ? mt('at', number(at), has, asked) : mt(at.has < at.asked ? 'less' : 'more', number(at), asked);
        hint = mt('hintOne');
        if (numbers.length) hint += `${gap}${mt('doubleIt')}`;
      } else if (numbers.length) {
        const told = numbers.length === 1 ? mt('doubleOne', numbers[0]) : numbers.length <= TOLD ? mt('doubleThese', listed(numbers)) : mt('doubleMany', numbers.length);
        hint += `${gap}${told}`;
      }
      if (this.count.textContent !== text) this.count.textContent = text;
      this.hint.textContent = hint;
      this.double.hidden = !numbers.length;
      const which = numbers.length ? `${mt('double')}: ${numbers.map((n) => mt('measure', n)).join(', ')}` : '';
      this.double.title = which;
      this.double.setAttribute('aria-label', which);
      this.right.setAttribute('aria-disabled', String(!at));
      this.chips(at);
    }
    this.el.hidden = !found.length;
    // (what had the keyboard is gone)
    if (held && (this.el.hidden || !this.el.contains(document.activeElement) || (document.activeElement as HTMLElement).hidden)) {
      const chip = this.el.hidden ? null : (this.list.querySelector<HTMLElement>('[aria-pressed="true"]') ?? this.list.querySelector<HTMLElement>('button'));
      if (chip) chip.focus();
      else this.host.leave();
    }
  }

  private chips(at: OddMeasure | null): void {
    const { found } = this;
    const old = [...this.list.children] as HTMLButtonElement[];
    const chips = found.map(({ key, now }) => {
      const chip = old.find((b) => b.dataset.key === String(key)) ?? document.createElement('button');
      if (!chip.dataset.key) {
        Object.assign(chip, { type: 'button', className: 'b' });
        chip.dataset.key = String(key);
        chip.addEventListener('click', () => this.go(key));
      }
      const label = mt('measure', this.numbers[now.measure]);
      chip.textContent = String(this.numbers[now.measure]);
      chip.title = label;
      chip.setAttribute('aria-label', label);
      chip.setAttribute('aria-pressed', String(now === at));
      return chip;
    });
    // (left where they are, a chip with the keyboard keeps it)
    if (chips.length !== old.length || chips.some((chip, i) => chip !== old[i])) this.list.replaceChildren(...chips);
  }

  /** To a measure, in the score and in the original beside it. */
  private go(key: number): void {
    const to = this.found.find((f) => f.key === key);
    if (!this.review || !to) return;
    this.review.at = key;
    this.render();
    this.list.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    void this.host.select(to.now.measure, to.now.staff);
  }

  /** The one it speaks of is right as it is: it leaves the list, and the next one comes. */
  private sayRight(): void {
    const { review, at } = this;
    const i = this.found.findIndex(({ now }) => now === at);
    if (!review || i < 0) return;
    review.right.add(this.found[i].key);
    this.found = this.found.filter((_, k) => k !== i);
    review.left = this.found.length;
    if (this.found.length) this.go(this.found[i % this.found.length].key);
    else this.render();
    this.host.found();
  }

  private async makeDouble(): Promise<void> {
    const { review, doubles } = this;
    if (this.busy || !review || !doubles.length) return;
    this.busy = true;
    this.double.setAttribute('aria-busy', 'true');
    const done = await this.host.double(doubleArgs(doubles)).catch(() => false);
    this.busy = false;
    this.double.removeAttribute('aria-busy');
    this.host.tell(mt(done ? 'done' : 'failed'));
    this.refresh();
  }
}
/** Between two sentences: Japanese and Chinese have no space there. */
const gap = /[。]$/.test(mt('hint')) ? '' : ' ';
