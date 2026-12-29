// "Number every measure" under a converted score (item L49 of docs/LEVE.md): one checkbox, off at first, in a row of its
// own over the band of what there is to check (tempoBar.ts, measureBar.ts, doubtBar.ts, sameMarkBar.ts), so that both can
// be there. It says what the score has: an undo, or Format > Style, changes it too. Closed, it stays closed. Downloaded
// with a converted score.
import './numberBar.css';
import { NUMBERS, onEvery, readNumbers, setNumbers, type NumberStyle } from './numberMeasures';
import { nt } from './numberTexts';
import type { ScoreView } from './scoreView';

/** What the score's tab keeps. */
export interface NumberAsk {
  closed: boolean;
  /** The score's own numbers, to go back to. */
  before?: NumberStyle;
  /** Whether they were all numbered when it was last looked at. */
  on?: boolean;
}

export interface NumberHost {
  view: ScoreView;
  /** A script on the score shown; null when it can't be run now: a part shown, a text being edited. */
  run(source: string, changes?: boolean): Promise<unknown>;
  tell(text: string): void;
  /** The keyboard goes back to the score. */
  leave(): void;
}

export class NumberBar {
  readonly el = document.createElement('section');
  private readonly box = document.createElement('input');
  private readonly host: NumberHost;
  private ask: NumberAsk | null = null;
  /** What was asked for last, while the score is not there yet. */
  private wanted: boolean | null = null;
  private busy = false;

  constructor(host: NumberHost) {
    this.host = host;
    this.el.className = 'number-all score-only';
    this.el.id = 'number-all';
    this.el.hidden = true;
    this.el.setAttribute('aria-label', nt('number'));
    this.box.type = 'checkbox';
    this.box.addEventListener('change', () => void this.set(this.box.checked));
    const label = document.createElement('label');
    label.className = 'dlg-check';
    label.append(this.box, Object.assign(document.createElement('span'), { textContent: nt('number') }));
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
      if (kind === 'reload' || kind === 'show') void this.refresh();
    });
  }

  /** The option of this score, or of none. */
  show(ask: NumberAsk | null): void {
    if (ask === this.ask) return;
    this.ask = ask;
    this.wanted = null;
    this.box.checked = !!ask?.on;
    this.el.hidden = !ask;
    void this.refresh();
  }

  /** The score changed: whether all its measures are numbered now. */
  private async refresh(): Promise<void> {
    const { ask } = this;
    if (!ask || this.busy) return;
    const style = readNumbers(await this.host.run(NUMBERS).catch(() => null));
    if (!style || ask !== this.ask || this.busy) return;
    this.box.checked = ask.on = onEvery(style);
  }

  /** Numbers them all, or puts back what the score had. Pressed again meanwhile, the last one holds. */
  async set(on: boolean): Promise<void> {
    this.wanted = on;
    this.box.checked = on;
    if (this.busy) return;
    this.busy = true;
    const { ask } = this;
    let failed = false;
    while (ask && ask === this.ask && this.wanted !== null) {
      const now = this.wanted;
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
    void this.refresh();
  }
}
