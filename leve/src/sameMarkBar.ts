// The same mark on almost every note (item L50c of docs/LEVE.md): a converted score where one is (sameMark.ts), as it
// opens or after a command given to all of it without meaning to, says so in a band under the score, before the others
// (tempoBar.ts, measureBar.ts, doubtBar.ts), which come after the answer. Nothing is taken out by itself: a page of
// staccato exercises has them on all its notes. Said right, it is not asked again; taken out, it is one step to undo.
// Downloaded with a converted score.
import './sameMarkBar.css';
import { bareIn, chordsOf, COUNT, FEWEST, readCount, TAKE_OUT, type SameMark } from './sameMark';
import { st } from './sameMarkTexts';
import type { ScoreView } from './scoreView';

/** What the score's tab keeps. */
export interface SameMarkAsk {
  /** The marks the person said are right. */
  right: Set<string>;
  /** How many chords it has, or had when they were last counted: so most counts end in the first pages. */
  chords: number;
}
export const makeSameMark = (xml: string): SameMarkAsk => ({ right: new Set(), chords: chordsOf(xml) });
/** An edit is looked at this long after it, once for a row of them (and once for a score that comes with its pages). */
const PAUSE = 200;

export interface SameMarkHost {
  view: ScoreView;
  /** A script on the score shown; null when it can't be run now: a part shown, a text being edited. */
  run(source: string, changes?: boolean): Promise<unknown>;
  tell(text: string): void;
  /** The keyboard goes back to the score. */
  leave(): void;
}

export class SameMarkBar {
  readonly el = document.createElement('section');
  private readonly said = document.createElement('p');
  private readonly out = document.createElement('button');
  private readonly host: SameMarkHost;
  private ask: SameMarkAsk | null = null;
  private mark: SameMark | null = null;
  private busy = false;
  private timer = 0;
  /** The count asked for last: one of an older state of the score says nothing. */
  private turn = 0;

  constructor(host: SameMarkHost) {
    this.host = host;
    this.el.className = 'same-mark score-only';
    this.el.id = 'same-mark';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', st('title'));
    const text = document.createElement('div');
    text.className = 'same-mark-text';
    this.said.className = 'same-mark-said';
    this.said.setAttribute('role', 'status');
    text.append(this.said, Object.assign(document.createElement('p'), { className: 'same-mark-hint', textContent: st('hint') }));
    const does = document.createElement('div');
    does.className = 'same-mark-does';
    Object.assign(this.out, { type: 'button', className: 'btn', textContent: st('out') });
    this.out.addEventListener('click', () => void this.takeOut());
    const right = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: st('right') });
    right.addEventListener('click', () => this.isRight());
    does.append(this.out, right);
    const row = document.createElement('div');
    row.className = 'same-mark-row';
    row.append(text, does);
    this.el.append(row);
    host.view.watch(({ kind }) => {
      if (kind === 'reload' || kind === 'show') this.look();
    });
  }

  /** Looks at this score, or at none. */
  show(ask: SameMarkAsk | null): void {
    if (ask === this.ask) return;
    this.ask = ask;
    this.set(null);
    if (ask) this.look();
  }

  private look(): void {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.refresh(), PAUSE);
  }

  private set(mark: SameMark | null): void {
    this.mark = mark;
    this.el.hidden = !mark;
    // (said again only when it says something else)
    const text = mark ? st(mark.has === mark.chords ? 'all' : 'almost', st(mark.name ?? 'other')) : '';
    if (this.said.textContent !== text) this.said.textContent = text;
  }

  /** The score changed: whether a mark is on almost all its notes now. */
  private async refresh(): Promise<void> {
    const { ask } = this;
    if (!ask || this.busy) return;
    const turn = ++this.turn;
    const found = readCount(await this.host.run(COUNT(Math.max(FEWEST, bareIn(ask.chords)))).catch(() => null));
    if (ask !== this.ask || this.busy || turn !== this.turn || !found) return;
    if (found.chords !== null) ask.chords = found.chords;
    this.set(found.mark && !ask.right.has(found.mark.symbol) ? found.mark : null);
  }

  /** Said right, or left for later: not asked again about this mark. */
  isRight(): void {
    if (this.busy || !this.mark) return;
    this.ask?.right.add(this.mark.symbol);
    this.leave(null);
  }

  private async takeOut(): Promise<void> {
    const { ask, mark } = this;
    if (this.busy || !ask || !mark) return;
    this.busy = true;
    this.out.setAttribute('aria-busy', 'true');
    const taken = await this.host.run(TAKE_OUT(mark.symbol), true).catch(() => null);
    this.out.removeAttribute('aria-busy');
    this.busy = false;
    if (ask !== this.ask) return;
    if (!taken) {
      this.host.tell(st('failed'));
      return;
    }
    this.leave(null);
    this.host.tell(st('done'));
    this.look();
  }

  private leave(mark: SameMark | null): void {
    const held = this.el.contains(document.activeElement);
    this.set(mark);
    if (held) this.host.leave();
  }
}
