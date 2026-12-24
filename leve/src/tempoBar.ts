// The tempo to choose (item L33 of docs/LEVE.md): a score converted from a photo or a PDF whose tempo the converter did
// not find, or was not sure of, asks for it in a band under the score, where the notes to check (doubtBar.ts) come next.
// The marking goes over the first note, as one step to undo. Once there is a tempo at the beginning (this one, or one
// added by hand) the band goes; undone, it is back; closed, it stays closed. Downloaded when a score needs it.
import './tempoBar.css';
import { lang } from './i18n';
import { NEW_SCORE_TEMPO } from './newScoreData';
import { tt } from './tempoTexts';
import type { ScoreView } from './scoreView';

/** What the score's tab keeps: closed by the person. */
export interface TempoAsk {
  closed: boolean;
}

/** As in the New score dialog (AdditionalInfoModel): the numbers it takes */
const RANGE = [20, 400] as const;
/** The figures: the name (New score's), the icon, the engine's character and its quarter notes */
const FIGURES = [
  { name: 'Quarter note', icon: 'i-n4', sym: 'metNoteQuarterUp', quarters: 1 },
  { name: 'Eighth note', icon: 'i-n8', sym: 'metNote8thUp', quarters: 0.5 },
  { name: 'Half note', icon: 'i-n2', sym: 'metNoteHalfUp', quarters: 2 },
  { name: 'Dotted quarter note', icon: 'i-n4', sym: 'metNoteQuarterUp', quarters: 1.5 },
  { name: 'Dotted eighth note', icon: 'i-n8', sym: 'metNote8thUp', quarters: 0.75 },
  { name: 'Dotted half note', icon: 'i-n2', sym: 'metNoteHalfUp', quarters: 3 },
] as const;
const dotted = (figure: (typeof FIGURES)[number]): boolean => figure.name.startsWith('Dotted');

/** The first place of the score notes go to, in the plugins' interface (pluginRuntime.ts). */
const FIRST = `
let s = curScore.firstMeasure.firstSegment;
while (s && s.segmentType !== Segment.ChordRest) s = s.nextInMeasure;`;
/** Whether there is a tempo there. */
export const HAS_TEMPO = `${FIRST}
out.value = !!s && [...s.annotations].some((a) => a.type === Element.TEMPO_TEXT);`;
/** Adds one, in one step to undo: what Add > Text > Tempo marking makes, with its text. */
export function addTempo(figure: number, number: number): string {
  const of = FIGURES[figure];
  const text = `<sym>${of.sym}</sym>${dotted(of) ? '<sym>space</sym><sym>metAugmentationDot</sym>' : ''} = ${number}`;
  return `
curScore.startCmd('Add tempo marking');
const tempo = newElement(Element.TEMPO_TEXT);
tempo.text = ${JSON.stringify(text)};
const cursor = curScore.newCursor();
cursor.rewind(Cursor.SCORE_START);
cursor.add(tempo);
tempo.tempo = ${(number * of.quarters) / 60};
tempo.tempoFollowText = true;
curScore.endCmd();
${HAS_TEMPO}`;
}

export interface TempoHost {
  view: ScoreView;
  /** A script on the score shown; null when it can't be run now: a part shown, a text being edited. */
  run(source: string, changes?: boolean): Promise<unknown>;
  tell(text: string): void;
  /** The keyboard goes back to the score. */
  leave(): void;
}

export class TempoBar {
  readonly el = document.createElement('form');
  private readonly figure = document.createElement('select');
  private readonly number = document.createElement('input');
  private readonly host: TempoHost;
  private ask: TempoAsk | null = null;
  private busy = false;

  constructor(host: TempoHost) {
    this.host = host;
    this.el.className = 'tempo-ask score-only';
    this.el.id = 'tempo-ask';
    this.el.hidden = true;
    this.el.noValidate = true;
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', tt('title'));
    const text = document.createElement('div');
    text.className = 'tempo-ask-text';
    const title = Object.assign(document.createElement('p'), { className: 'tempo-ask-title', textContent: tt('ask') });
    title.setAttribute('role', 'status');
    text.append(title, Object.assign(document.createElement('p'), { className: 'tempo-ask-hint', textContent: tt('hint') }));

    const picked = document.createElement('span');
    picked.className = 'tempo-ask-note';
    const icon = () => {
      const of = FIGURES[this.figure.selectedIndex] ?? FIGURES[0];
      picked.innerHTML = `<svg class="i" aria-hidden="true"><use href="#${of.icon}" /></svg>${dotted(of) ? '<span class="tempo-ask-dot"></span>' : ''}`;
    };
    this.figure.setAttribute('aria-label', tt('note'));
    this.figure.append(...FIGURES.map(({ name }, i) => new Option(NEW_SCORE_TEMPO[name][lang], String(i))));
    this.figure.addEventListener('change', icon);
    icon();
    const equals = Object.assign(document.createElement('span'), { textContent: '=' });
    equals.setAttribute('aria-hidden', 'true');
    Object.assign(this.number, { type: 'number', inputMode: 'numeric', min: String(RANGE[0]), max: String(RANGE[1]), step: '1', value: '120' });
    this.number.setAttribute('aria-label', tt('number'));
    this.number.addEventListener('focus', () => this.number.select());
    this.number.addEventListener('change', () => this.read());
    const put = document.createElement('button');
    Object.assign(put, { type: 'submit', className: 'btn go', textContent: tt('put'), title: tt('putLong') });
    put.setAttribute('aria-label', tt('putLong'));
    const fields = document.createElement('div');
    fields.className = 'tempo-ask-fields';
    fields.append(picked, this.figure, equals, this.number, put);

    const close = document.createElement('button');
    Object.assign(close, { type: 'button', className: 'b ic', title: tt('close') });
    close.setAttribute('aria-label', tt('close'));
    close.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-close" /></svg>';
    close.addEventListener('click', () => this.close());
    const row = document.createElement('div');
    row.className = 'tempo-ask-row';
    row.append(text, fields, close);
    this.el.append(row);
    this.el.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.add();
    });
    host.view.watch(({ kind }) => {
      if (kind === 'reload' || kind === 'show') void this.refresh();
    });
  }

  /** Asks about this score, or about none. */
  show(ask: TempoAsk | null): void {
    if (ask === this.ask) return;
    this.ask = ask;
    this.figure.selectedIndex = 0;
    this.figure.dispatchEvent(new Event('change'));
    this.number.value = '120';
    if (!ask) this.el.hidden = true;
    else void this.refresh();
  }

  /** The person goes on without it. */
  close(): void {
    if (this.ask) this.ask.closed = true;
    const held = this.el.contains(document.activeElement);
    this.ask = null;
    this.el.hidden = true;
    if (held) this.host.leave();
  }

  /** The score changed: whether it has a tempo now. */
  private async refresh(): Promise<void> {
    const { ask } = this;
    if (!ask || this.busy) return;
    const has = await this.host.run(HAS_TEMPO).catch(() => null);
    if (ask !== this.ask || this.busy || has === null || this.el.hidden === !!has) return;
    this.el.hidden = !!has;
  }

  /** The number, within what the score takes. */
  private read(): number | null {
    const typed = Math.round(this.number.valueAsNumber);
    if (!Number.isFinite(typed)) return null;
    const number = Math.min(RANGE[1], Math.max(RANGE[0], typed));
    this.number.value = String(number);
    return number;
  }

  private async add(): Promise<void> {
    const number = this.read();
    if (number === null) {
      this.number.focus();
      return;
    }
    if (this.busy || !this.ask) return;
    const { ask } = this;
    this.busy = true;
    const held = this.el.contains(document.activeElement);
    const done = await this.host.run(addTempo(this.figure.selectedIndex, number), true).catch(() => null);
    this.busy = false;
    if (ask !== this.ask) return;
    if (!done) {
      this.host.tell(tt('failed'));
      return;
    }
    this.el.hidden = true;
    this.host.tell(tt('done'));
    if (held) this.host.leave();
  }
}
