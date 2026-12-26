// "What do you want to do?" (item L45): the small model as the panel uses it. Its worker starts, and its file is downloaded
// (17 MB, once), only when the search is first opened with it on; the choice is kept in this browser. Where the browser
// asks for less data (Save-Data) it starts off, and the person can turn it on.
import type { AskQuestion, AskReply } from './ask.worker';
import type { Guess } from './askMix';

export const ASK_STORE = 'leve.askModel';
/** The search does not wait longer than this for the model: the dictionary answers */
const PATIENCE_MS = 1500;
/** With the search closed, the model's memory (some 70 MB) is given back after this; it comes again from the browser's cache */
const REST_MS = 60_000;

export type AiState = { is: 'off' } | { is: 'coming'; part: number } | { is: 'ready' } | { is: 'failed' };

export class AskAi {
  state: AiState = { is: 'off' };
  /** The last answer's time, in the worker */
  ms = 0;
  private worker: Worker | null = null;
  private next = 0;
  private rest = 0;
  private readonly waiting = new Map<number, (guess: Guess | null) => void>();
  private readonly changed: () => void;
  private readonly known = new Map<string, Guess>();

  constructor(changed: () => void) {
    this.changed = changed;
  }

  private wanted(): boolean {
    try {
      const kept = localStorage.getItem(ASK_STORE);
      if (kept) return kept === 'true';
    } catch {
      // (no storage: as at first)
    }
    return !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  }

  /** The search opened: the model comes, if it is on */
  open(): void {
    clearTimeout(this.rest);
    if (this.state.is === 'failed' || (this.state.is === 'off' && this.wanted())) this.start();
  }

  /** The search closed */
  close(): void {
    clearTimeout(this.rest);
    if (this.on) this.rest = window.setTimeout(() => this.stop({ is: 'off' }), REST_MS);
  }

  get on(): boolean {
    return this.state.is === 'coming' || this.state.is === 'ready';
  }

  turn(on: boolean): void {
    try {
      localStorage.setItem(ASK_STORE, String(on));
    } catch {
      // (for this visit only)
    }
    if (on) this.start();
    else this.stop({ is: 'off' });
  }

  private start(): void {
    this.stop({ is: 'coming', part: 0 });
    let worker: Worker;
    try {
      worker = new Worker(new URL('./ask.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      this.stop({ is: 'failed' });
      return;
    }
    this.worker = worker;
    worker.addEventListener('error', () => {
      if (this.worker === worker) this.stop({ is: 'failed' });
    });
    worker.addEventListener('message', ({ data }: MessageEvent<AskReply>) => {
      if (this.worker !== worker) return;
      if (data.type === 'failed') this.stop({ is: 'failed' });
      else if (data.type === 'guess') {
        this.ms = data.ms;
        this.waiting.get(data.id)?.(data.guess);
      } else {
        this.state = data.type === 'ready' ? { is: 'ready' } : { is: 'coming', part: data.part };
        this.changed();
      }
    });
  }

  private stop(state: AiState): void {
    this.worker?.terminate();
    this.worker = null;
    for (const done of [...this.waiting.values()]) done(null);
    this.state = state;
    this.changed();
  }

  /** What the model says of a text, or null when it is not here or takes too long */
  guess(text: string): Promise<Guess | null> {
    const had = this.known.get(text);
    if (this.state.is !== 'ready' || !this.worker) return Promise.resolve(null);
    if (had) return Promise.resolve(had);
    const id = (this.next += 1);
    return new Promise((resolve) => {
      const done = (guess: Guess | null) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        if (guess) this.known.set(text, guess);
        resolve(guess);
      };
      const timer = setTimeout(() => done(null), PATIENCE_MS);
      this.waiting.set(id, done);
      this.worker!.postMessage({ id, text } satisfies AskQuestion);
    });
  }
}
