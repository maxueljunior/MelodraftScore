// Item L26h: the browser's own recognizer, for when ours has no room or does not answer. The browser sends the sound to the company that makes
// it (Google, Apple), so it is used only after the person says so. It opens the microphone by itself.
import type { HearingHost } from './remote';

interface Result {
  readonly isFinal: boolean;
  readonly 0: { transcript: string };
}
interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
}
type Maker = new () => Recognition;

const maker = (): Maker | undefined => {
  const own = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker };
  return own.SpeechRecognition ?? own.webkitSpeechRecognition;
};
export const hasNative = (): boolean => !!maker();

export class Native {
  private readonly host: HearingHost;
  private readonly next: () => number;
  private one: Recognition | null = null;

  /** @param next begins a phrase, and gives its number */
  constructor(host: HearingHost, next: () => number) {
    this.host = host;
    this.next = next;
  }

  get open(): boolean {
    return !!this.one;
  }

  start(lang: 'pt' | 'en'): void {
    const Maker = maker();
    if (!Maker || this.one) return;
    const one = new Maker();
    this.one = one;
    one.lang = lang === 'pt' ? 'pt-BR' : 'en-US';
    one.continuous = true;
    one.interimResults = true;
    /** The phrases that go on, by their place among the results: their number, and what was heard of each. */
    const going = new Map<number, { id: number; text: string }>();
    one.addEventListener('result', (event) => {
      const { results, resultIndex } = event as Event & { results: ArrayLike<Result>; resultIndex: number };
      for (let i = resultIndex; i < results.length; i += 1) {
        const text = results[i][0].transcript.trim();
        const { isFinal } = results[i];
        if (!going.has(i) && !text) continue;
        const { id } = going.get(i) ?? { id: this.next() };
        if (isFinal) going.delete(i);
        else going.set(i, { id, text });
        this.host.said(id, text, isFinal, 0);
      }
    });
    let failed = false;
    one.addEventListener('error', (event) => {
      const { error } = event as Event & { error: string };
      if (error !== 'no-speech' && error !== 'aborted') failed = true;
    });
    // (it stops by itself after a while; what it had not finished counts as it is)
    one.addEventListener('end', () => {
      for (const { id, text } of going.values()) this.host.said(id, text, true, 0);
      going.clear();
      if (one !== this.one) return;
      if (failed) {
        this.one = null;
        this.host.lost('off');
      } else one.start();
    });
    one.start();
  }

  stop(): void {
    const { one } = this;
    this.one = null;
    one?.stop();
  }
}
