// "What do you want to do?" (item L48): the small model as the panel uses it. Its worker starts when the
// search opens, always: its file (17 or 18 MB, once) is already here where it could come ahead (askAhead.ts), or comes then, and
// the dictionary answers meanwhile.
import type { Lang } from '../languages';
import type { AskQuestion, AskReply } from './ask.worker';
import type { Guess } from './askMix';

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
  private readonly lang: Lang;
  private readonly known = new Map<string, Guess>();

  constructor(lang: Lang, changed: () => void) {
    this.lang = lang;
    this.changed = changed;
  }

  /** The search opened: the model comes */
  open(): void {
    clearTimeout(this.rest);
    if (!this.on) this.start();
  }

  /** The search closed */
  close(): void {
    clearTimeout(this.rest);
    if (this.on) this.rest = window.setTimeout(() => this.stop({ is: 'off' }), REST_MS);
  }

  private get on(): boolean {
    return this.state.is === 'coming' || this.state.is === 'ready';
  }

  private start(): void {
    this.stop({ is: 'coming', part: 0 });
    let worker: Worker;
    try {
      worker = new Worker(new URL('./ask.worker.ts', import.meta.url), { type: 'module', name: this.lang });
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
