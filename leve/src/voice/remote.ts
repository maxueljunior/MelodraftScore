// Item L26h: the ear, on our own server (tools/leve/voz/servico/ear.py): a phrase goes there while it is being said, each request with what was
// said since the last one, and each answer has the text of all of it so far. Nothing is kept there.
import { VOICE_ADDRESS } from '../addresses';
import type { Kind } from './intent';
import { RATE } from './resample';

/** Why it does not answer: too many people are speaking, or it cannot be reached. */
export type Lost = 'busy' | 'off';

export interface HearingHost {
  /** The text of a phrase so far; `all`: it is over, and this is the text of all of it. `since`: how many seconds of sound there were from
   *  its last word on. `asks`: once it is over, what kind of thing it asks for (intent.ts). */
  said(id: number, text: string, all: boolean, since: number, asks?: Kind): void;
  /** What was being said is lost, and so is what comes, until it answers again. */
  lost(why: Lost): void;
}

/** Milliseconds: the longest an answer may take, and before asking once more. */
const PATIENCE = 6000;
const AGAIN = 250;
/** What the model sometimes begins a phrase with ("RKA4JL Vamos subir"): the mark of whoever revised the subtitles it learned from. */
const MADE_UP = /^\s*RKA\d+[A-Z]*\b[\s,.:-]*/i;
/** The least sound worth asking about while the phrase goes on. */
const LEAST = RATE * 0.12;

interface Going {
  name: string;
  lang: 'pt' | 'en';
  cut: number;
  sound: Float32Array;
  /** Samples it has there. */
  sent: number;
  text: string;
  since: number;
  /** It is at a pause: worth hearing with more care. */
  well: boolean;
  /** It was told so there, for this very sound. */
  told: boolean;
  over: boolean;
  asking: boolean;
  /** How many times in a row it did not come out right. */
  tries: number;
}

const newName = (): string => crypto.randomUUID();
const wait = (time: number): Promise<void> => new Promise((done) => setTimeout(done, time));

export class Remote {
  private readonly host: HearingHost;
  private readonly going = new Map<number, Going>();
  /** Milliseconds each of the last answers took, for whoever measures it. */
  readonly took: number[] = [];

  constructor(host: HearingHost) {
    this.host = host;
  }

  /** Opens the connection before the first word, and tells whether there is room.
   *  @returns null when there is */
  async ready(): Promise<Lost | null> {
    try {
      const answer = await fetch(`${VOICE_ADDRESS}/health`, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(PATIENCE) });
      if (!answer.ok) return 'off';
      return ((await answer.json()) as { room: boolean }).room ? null : 'busy';
    } catch {
      return 'off';
    }
  }

  /** What was said of a phrase so far.
   *  @param cut another one than before: the phrase begins somewhere else
   *  @param where `more` it goes on; `pause` it may be over; `end` nothing more comes of it */
  hear(id: number, sound: Float32Array, cut: number, lang: 'pt' | 'en', where: 'more' | 'pause' | 'end'): void {
    const over = where === 'end';
    let one = this.going.get(id);
    if (!one) this.going.set(id, (one = { name: newName(), lang, cut, sound, sent: 0, text: '', since: 0, well: false, told: false, over, asking: false, tries: 0 }));
    if (one.cut !== cut) Object.assign(one, { name: newName(), cut, sent: 0 });
    one.sound = sound;
    one.well = where !== 'more';
    one.over ||= over;
    void this.ask(id, one);
  }

  forget(id: number): void {
    this.going.delete(id);
  }

  clear(): void {
    this.going.clear();
  }

  private async ask(id: number, one: Going): Promise<void> {
    const { going, host } = this;
    while (!one.asking && going.get(id) === one) {
      const { name, sent, sound, lang, well } = one;
      const left = sound.length - sent;
      const { over } = one;
      // (at a pause it goes even with nothing new: the careful hearing is then done by the time the phrase ends)
      if (!over && left < LEAST && (!well || one.told)) return;
      one.asking = true;
      const body = Int16Array.from(sound.subarray(sent), (value) => Math.max(-1, Math.min(1, value)) * 32767);
      const began = performance.now();
      const answer = await fetch(`${VOICE_ADDRESS}/hear?phrase=${name}&from=${sent}&lang=${lang}${well ? '&well=1' : ''}${over ? '&end=1' : ''}`, {
        method: 'POST',
        // (as plain text the browser asks nothing before it: half the time)
        headers: { 'Content-Type': 'text/plain' },
        body,
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(PATIENCE),
      })
        .then(async (response) => ({ status: response.status, said: (await response.json()) as { text?: string; since?: number; have?: number; asks?: Kind } }))
        .catch(() => null);
      one.asking = false;
      if (going.get(id) !== one) return;
      // (it began somewhere else meanwhile)
      if (one.name !== name) continue;
      if (answer?.status === 200) {
        this.took.push(performance.now() - began);
        if (this.took.length > 50) this.took.shift();
        one.tries = 0;
        one.sent = Math.max(sent, sound.length);
        one.told = well;
        one.text = (answer.said.text ?? '').replace(MADE_UP, '');
        one.since = answer.said.since ?? 0;
        const all = over && one.sound.length <= one.sent;
        if (all) going.delete(id);
        host.said(id, one.text, all, one.since, all ? answer.said.asks : undefined);
        continue;
      }
      one.tries += 1;
      if (answer?.status === 503 || one.tries > 3) {
        going.clear();
        host.lost(answer?.status === 503 ? 'busy' : 'off');
        return;
      }
      // (it has another part of it, or nothing any more)
      if (answer?.status === 409 && answer.said.have && answer.said.have <= one.sound.length) one.sent = answer.said.have;
      else if (answer) Object.assign(one, { name: newName(), sent: 0 });
      else {
        // (the answer may have been lost and not the request: it says what it has)
        one.asking = true;
        await wait(AGAIN);
        one.asking = false;
      }
    }
  }
}
