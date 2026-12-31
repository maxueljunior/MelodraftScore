// "Number every measure" under a converted score (item L49 of docs/LEVE.md): one checkbox, off at first, in a row of its
// own over the band of what there is to check (tempoBar.ts, measureBar.ts, doubtBar.ts, sameMarkBar.ts), so that both can
// be there. It says what the score has: an undo, or Format > Style, changes it too. Closed, it stays closed. Downloaded
// with a converted score. Item L78: in a score of several movements, also whether each one is counted from 1 (movements.ts).
import './numberBar.css';
import { NUMBERS, onEvery, readNumbers, setNumbers, type NumberStyle } from './numberMeasures';
import type { Movements } from './movements';
import { nt } from './numberTexts';
import type { ScoreView } from './scoreView';

/** What the score's tab keeps. */
export interface NumberAsk {
  closed: boolean;
  /** The score's own numbers, to go back to. */
  before?: NumberStyle;
  /** Whether they were all numbered when it was last looked at. */
  on?: boolean;
  /** Its movements then (item L78) */
  movements?: Movements;
}

export interface NumberHost {
  view: ScoreView;
  /** A script on the score shown; null when it can't be run now: a part shown, a text being edited. */
  run(source: string, changes?: boolean): Promise<unknown>;
  /** Item L78: its movements, and how they are counted; and counted by movement, or not */
  movements(wanted?: boolean): Promise<Movements | null>;
  tell(text: string): void;
  /** The keyboard goes back to the score. */
  leave(): void;
}

/** The movements are looked for in the whole score: once it stops changing */
const QUIET_MS = 400;

/** A box to mark and its words: short ones, where there is no width for the whole */
function choice(box: HTMLInputElement, text: string, short?: string): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'dlg-check';
  box.type = 'checkbox';
  label.append(box, Object.assign(document.createElement('span'), { textContent: text }));
  if (short) label.append(Object.assign(document.createElement('span'), { className: 'number-all-short', textContent: short }));
  return label;
}

export class NumberBar {
  readonly el = document.createElement('section');
  private readonly box = document.createElement('input');
  private readonly each = document.createElement('input');
  /** Only there with more than one movement */
  private readonly eachLabel = choice(this.each, nt('each'), nt('eachShort'));
  private readonly host: NumberHost;
  private ask: NumberAsk | null = null;
  /** What was asked for last, while the score is not there yet. */
  private wanted: boolean | null = null;
  private wantedEach: boolean | null = null;
  private timer = 0;
  private busy = false;

  constructor(host: NumberHost) {
    this.host = host;
    this.el.className = 'number-all score-only';
    this.el.id = 'number-all';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', nt('number'));
    this.box.addEventListener('change', () => void this.set(this.box.checked));
    this.each.addEventListener('change', () => {
      this.wantedEach = this.each.checked;
      void this.work();
    });
    this.eachLabel.classList.add('number-all-each');
    const label = choice(this.box, nt('number'));
    const place = Object.assign(document.createElement('p'), { className: 'number-all-place', textContent: nt('place') });
    const close = document.createElement('button');
    Object.assign(close, { type: 'button', className: 'b ic', title: nt('close') });
    close.setAttribute('aria-label', nt('close'));
    close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close" /></svg>';
    close.addEventListener('click', () => {
      if (this.ask) this.ask.closed = true;
      this.show(null);
      host.leave();
    });
    this.el.append(label, place, close);
    host.view.watch(({ kind }) => {
      if (kind === 'reload' || kind === 'show') {
        void this.refresh();
        this.lookLater();
      }
    });
  }

  /** The option of this score, or of none. */
  show(ask: NumberAsk | null): void {
    if (ask === this.ask) return;
    this.ask = ask;
    this.wanted = this.wantedEach = null;
    this.box.checked = !!ask?.on;
    this.el.hidden = !ask;
    this.showMovements(ask?.movements ?? null);
    void this.refresh();
    void this.look();
  }

  /** The score changed: whether all its measures are numbered now. */
  private async refresh(): Promise<void> {
    const { ask } = this;
    if (!ask || this.busy) return;
    const style = readNumbers(await this.host.run(NUMBERS).catch(() => null));
    if (!style || ask !== this.ask || this.busy) return;
    this.box.checked = ask.on = onEvery(style);
  }

  private lookLater(): void {
    clearTimeout(this.timer);
    if (this.ask) this.timer = window.setTimeout(() => void this.look(), QUIET_MS);
  }
  /** Whether the score has movements to count one by one, and whether they are. */
  private async look(): Promise<void> {
    const { ask } = this;
    if (!ask || this.busy) return;
    const found = await this.host.movements().catch(() => null);
    if (found && ask === this.ask && !this.busy) this.showMovements((ask.movements = found));
  }
  private showMovements(found: Movements | null): void {
    if (!found?.starts.length) {
      // (the keyboard is not left nowhere)
      if (this.eachLabel.contains(document.activeElement)) this.box.focus();
      this.eachLabel.remove();
      return;
    }
    this.each.checked = found.each === true;
    this.each.indeterminate = found.each === null;
    if (!this.eachLabel.isConnected) this.box.parentElement!.after(this.eachLabel);
  }

  /** Numbers them all, or puts back what the score had. Pressed again meanwhile, the last one holds. */
  async set(on: boolean): Promise<void> {
    this.wanted = on;
    this.box.checked = on;
    await this.work();
  }
  private async work(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const { ask } = this;
    let failed = false;
    while (ask && ask === this.ask && (this.wanted ?? this.wantedEach) !== null) {
      if (this.wantedEach !== null) {
        const now = this.wantedEach;
        this.wantedEach = null;
        const found = await this.host.movements(now).catch(() => null);
        if (found) ask.movements = found;
        failed = !found;
        continue;
      }
      const now = this.wanted!;
      this.wanted = null;
      const had = readNumbers(await this.host.run(NUMBERS).catch(() => null));
      if (had && onEvery(had) === now) continue;
      if (had && now) ask.before = had;
      failed = !had || !readNumbers(await this.host.run(setNumbers(now, ask.before), true).catch(() => null));
    }
    this.busy = false;
    if (failed && ask === this.ask) {
      this.box.checked = !!ask?.on;
      this.host.tell(nt('failed'));
    }
    if (ask === this.ask) this.showMovements(ask?.movements ?? null);
    void this.refresh();
    this.lookLater();
  }
}
