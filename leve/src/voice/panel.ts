// Item L26b: the voice band, under the score where the piano keyboard goes: whoever speaks sees the five lines shake, the notes come out
// of the pen with their words, and fly to the score. The five lines come out of the microphone, at the right.
//
// The band changes its shape with what it is doing (the first use, the download, listening) as one thing, never as windows
// over it: the behaviour of Morph Island on 21st.dev (https://21st.dev/@sajad/components/morph-island); the drawing is ours.
import './panel.css';
import { Ears, type EarsProblem } from './ears';
import { GLYPHS } from './glyphs';
import type { PhraseEvent } from './phrases';
import { placesOf, spotNow, type Landing, type ScorePages, type Spot } from './places';
import { LivingStaff, type StaffInks, type StaffNote } from './staff';
import { isMusic, isNoise } from './talk';
import { filled, sayings, voiceTexts } from './texts';
import { octaveSaid, understand } from './understand';
import type { FromWorker, ModelIndex, ToWorker, VoiceSize } from './whisper.worker';
import { drawnAt, octaveEnds, OCTAVES, Writer, type ScoreHands } from './writer';

export interface VoiceHost {
  hands: Omit<ScoreHands, 'spot'>;
  pages: ScorePages;
  playing(): boolean;
  close(): void;
}

type State = 'intro' | 'loading' | 'failed' | 'off' | 'on' | 'problem';
/** What is kept: the model downloaded, and the language spoken. */
interface Kept {
  model?: VoiceSize;
  version?: string;
  spoken?: 'pt' | 'en';
  /** How many of the tips were shown. */
  taught?: number;
  /** The octave the notes go to. (`octave` is no longer read: it was chosen while the middle C was "dó 4", and is one too low since.) */
  worksIn?: number;
}

export const VOICE_STORE = 'leve.voice';
/** Seconds of silence after which the microphone goes off by itself. */
const SILENCE = 20;
/** Milliseconds: a press longer than this is held to speak. */
const HOLD = 350;
/** When the noise around is told of: a phrase with no end after so many seconds, or so many in a row with no music in them; and after how
 *  many seconds it may be said again. */
const LONG = 8;
const STRAYS = 3;
const AGAIN = 60;

const kept = (): Kept => {
  try {
    return (JSON.parse(localStorage.getItem(VOICE_STORE) ?? '{}') ?? {}) as Kept;
  } catch {
    return {};
  }
};
const icon = (name: string): string => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;
const megabytes = (bytes: number): number => Math.round(bytes / 1e6);

export class VoicePanel {
  readonly el = document.createElement('section');
  private readonly host: VoiceHost;
  private readonly texts = voiceTexts();
  private readonly staff: LivingStaff;
  private readonly ears: Ears;
  private readonly writer: Writer;
  private worker: Worker | null = null;
  private ready = false;
  private state: State = 'intro';
  private spoken: 'pt' | 'en';
  private readonly sizes: Partial<Record<VoiceSize, ModelIndex>> = {};
  /** The phrase being understood, its number, and the ones before it still being written. */
  private phrase = 0;
  /** How many times the octave's buttons were used: their number among what waits, under 0. */
  private turn = 0;
  private readonly waiting = new Map<number, { ended: boolean; loud?: number; far?: boolean; heard?: Extract<FromWorker, { type: 'heard' }>['heard']; octave?: number }>();
  /** The octave asked for by the buttons: what was said before it is still written in the one before. */
  private asking: number | null = null;
  private writing: Promise<void> = Promise.resolve();
  private pendingWrites = 0;
  private quietSince = 0;
  /** When the phrase being said began (0: none is), what was heard lately with no music in it, and when the noise was last told of. */
  private saidSince = 0;
  private strays = 0;
  private toldNoisy = -Infinity;
  private guard = 0;
  private demoTimer = 0;
  private demoTurn = 0;
  private demoPulse = 0;
  private hintTimer = 0;
  private heldFrom = 0;
  private wasOn = false;
  /** How large the ring is, 0 to 1: it grows at once and shrinks slowly. */
  private loud = 0;

  constructor(host: VoiceHost) {
    this.host = host;
    this.spoken = kept().spoken ?? (voiceTexts() === sayings('pt') ? 'pt' : 'en');
    const { el, texts } = this;
    el.className = 'speech score-only';
    el.id = 'speech';
    el.setAttribute('aria-label', texts.name);
    el.innerHTML = `
      <div class="speech-side">
        <div class="speech-bar">
          <div class="speech-lang" role="group" aria-label="${texts.language}">
            <button type="button" data-spoken="pt" lang="pt" title="Português">PT</button><button type="button" data-spoken="en" title="${texts.englishName}"><span lang="en">EN</span></button>
          </div>
          <button class="speech-tool" type="button" data-do="help" aria-expanded="false" aria-controls="speech-help" title="${texts.help}" aria-label="${texts.help}">${icon('help')}</button>
          <button class="speech-tool" type="button" data-do="close" title="${texts.close}" aria-label="${texts.close}">${icon('close')}</button>
        </div>
        <div class="speech-first">
          <h2>${texts.introTitle}</h2>
          <p class="speech-size"></p>
          <div class="speech-buttons">
            <button class="speech-main" type="button" data-do="start"></button>
            <button class="speech-second" type="button" data-do="other"></button>
          </div>
        </div>
        <div class="speech-load">
          <h2></h2>
          <p class="speech-count"></p>
          <div class="speech-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>
          <button class="speech-second" type="button" data-do="again">${texts.again}</button>
        </div>
        <div class="speech-use">
          <button class="speech-mic" type="button" aria-pressed="false">${icon('mic')}</button>
          <p class="speech-state"></p>
        </div>
      </div>
      <div class="speech-octave" role="group" aria-label="${texts.octave}">
        <button class="speech-tool" type="button" data-octave="1" title="${texts.octaveUp}" aria-label="${texts.octaveUp}">${icon('octup')}</button>
        <p><span>${texts.octave}</span> <b></b></p>
        <button class="speech-tool" type="button" data-octave="-1" title="${texts.octaveDown}" aria-label="${texts.octaveDown}">${icon('octdown')}</button>
      </div>
      <p class="speech-hint"></p>
      <p class="speech-said" role="status"></p>
      <div class="speech-help" id="speech-help" popover></div>`;
    this.staff = new LivingStaff(this.inks());
    el.prepend(this.staff.canvas);
    new MutationObserver(() => this.staff.setInks(this.inks())).observe(document.documentElement, { attributeFilter: ['style', 'data-theme'] });

    this.ears = new Ears({
      heard: (event) => this.sound(event),
      lost: () => {
        this.show('off');
        this.announce(texts.lost);
      },
    });
    this.writer = new Writer(
      { ...host.hands, spot: () => spotNow(host.pages).catch(() => null) },
      {
        wrote: (note, spots) => {
          this.notes.push(note.word);
          this.spots.push(...spots);
          const phrase = this.places(spots);
          this.staff.write([note], (id) => void this.fly(id, note, phrase));
        },
        fixed: (note, spots) => {
          this.notes.push(note.word);
          this.spots.push(...spots);
          const id = this.staff.fix(note);
          if (id !== null) void this.fly(id, note, this.places(spots));
        },
        tookBack: (notes) => this.staff.undo(notes),
        moved: (steps) => this.staff.move(steps),
        octave: (octave) => {
          this.keep({ worksIn: octave });
          this.octave();
        },
      },
    );
    this.writer.octave = Math.min(OCTAVES.most, Math.max(OCTAVES.least, Math.round(Number(kept().worksIn)) || OCTAVES.usual));
    this.find('.speech-octave').addEventListener('click', (event) => {
      const by = Number((event.target as HTMLElement).closest<HTMLElement>('[data-octave]')?.dataset.octave);
      const to = (this.asking ?? this.writer.octave) + by;
      if (!by || to < OCTAVES.least || to > OCTAVES.most) return;
      this.asking = to;
      this.octave();
      this.announce(filled(texts.octaveNow, octaveEnds(to, this.spoken)));
      this.turn += 1;
      this.waiting.set(-this.turn, { ended: true, octave: to });
      this.next();
    });

    this.find('.speech-lang').addEventListener('click', (event) => {
      const spoken = (event.target as HTMLElement).closest<HTMLElement>('[data-spoken]')?.dataset.spoken as 'pt' | 'en' | undefined;
      if (!spoken) return;
      this.speak(spoken);
      this.keep({ spoken });
      if (this.state === 'intro') this.demo();
      else if (spoken === 'en') this.hint(texts.trying, false, 7000);
    });
    el.addEventListener('click', (event) => {
      const does = (event.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (does === 'close') this.host.close();
      else if (does === 'help') this.find('.speech-help').togglePopover();
      else if (does === 'start') this.load(this.offered[0]);
      else if (does === 'other') this.load(this.offered[1]);
      else if (does === 'again') this.load(this.asked);
    });
    const help = this.find('.speech-help');
    help.addEventListener('toggle', (event) => {
      this.find('[data-do="help"]').setAttribute('aria-expanded', String((event as ToggleEvent).newState === 'open'));
      this.placeHelp();
    });
    this.micEvents();
    this.speak(this.spoken);
    document.addEventListener('visibilitychange', this.away);
    new ResizeObserver(this.lay).observe(el);
  }

  /** What can be said stands on the band, at its right end. */
  private placeHelp(): void {
    const band = this.el.getBoundingClientRect();
    // (on a phone lying down there is little height: it takes the band's whole width)
    const wide = matchMedia('(max-height: 500px)').matches ? band.width : Math.min(460, band.right);
    const { style } = this.find('.speech-help');
    style.setProperty('--speech-top', `${innerHeight - band.top}px`);
    style.setProperty('--speech-left', `${band.right - wide}px`);
    style.setProperty('--speech-wide', `${wide}px`);
  }

  /** The band is shown: with the model already here, it listens at once. */
  open(): void {
    this.el.hidden = false;
    const { model } = kept();
    if (this.ready) void this.listen();
    else if (this.worker) this.show(this.state);
    else if (model) {
      this.load(model);
      void this.listen();
    } else {
      this.show('intro');
      void this.offer();
    }
  }

  /** The band is hidden: the microphone goes off. */
  shut(): void {
    this.quiet();
    this.find('.speech-help').hidePopover();
    clearTimeout(this.demoTimer);
    this.el.hidden = true;
  }

  /** Another score is shown. */
  scoreChanged(): void {
    this.quiet();
    this.writer.forget();
    if (this.state !== 'intro') this.staff.clear();
  }

  /** The app's own colours, as its appearance has them now. */
  private inks(): StaffInks {
    const css = getComputedStyle(document.documentElement);
    const ink = (name: string): string => css.getPropertyValue(name).trim();
    return { line: ink('--on-jacket'), fresh: ink('--sticker'), letters: 14 * (parseFloat(ink('--ui-scale')) || 1) };
  }

  private find<T extends HTMLElement = HTMLElement>(what: string): T {
    return this.el.querySelector<T>(what)!;
  }

  private keep(more: Kept): void {
    try {
      localStorage.setItem(VOICE_STORE, JSON.stringify({ ...kept(), ...more }));
    } catch {
      // (no storage: asked again next time)
    }
  }

  private speak(spoken: 'pt' | 'en'): void {
    this.spoken = spoken;
    this.writer.lang = spoken;
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-spoken]')) button.setAttribute('aria-pressed', String(button.dataset.spoken === spoken));
    const { texts } = this;
    const said = sayings(spoken);
    const list = (title: string, items: string[]): string => `<div><h3>${title}</h3><ul lang="${spoken}">${items.map((item) => `<li>${item}</li>`).join('')}</ul></div>`;
    this.find('.speech-help').innerHTML = `<h2>${texts.help}</h2>${spoken === 'en' ? `<p>${texts.trying}</p>` : ''}<div class="speech-says">${list(texts.helpNotes, said.notes)}${list(texts.helpCommands, said.commands)}</div>`;
    this.find('.speech-size').textContent = this.about && spoken === 'en' ? `${this.about} ${texts.trying}` : this.about;
    // (each language has its own number for it)
    this.octave();
  }

  /** The octave the notes go to, said beside the staff and lit across it. */
  private octave(): void {
    const octave = this.asking ?? this.writer.octave;
    this.find('.speech-octave b').textContent = octaveEnds(octave, this.spoken).low;
    for (const button of this.el.querySelectorAll<HTMLElement>('[data-octave]'))
      button.setAttribute('aria-disabled', String(octave === (button.dataset.octave === '1' ? OCTAVES.most : OCTAVES.least)));
    const first = this.state === 'intro' || this.state === 'loading' || this.state === 'failed';
    this.staff.setOctave(first ? null : drawnAt(this.writer.octave));
  }

  // ---- The shapes of the band

  private show(state: State, title = '', text = ''): void {
    const { el, texts } = this;
    this.state = state;
    el.dataset.state = state;
    if (state !== 'intro') clearTimeout(this.demoTimer);
    const on = state === 'on';
    const mic = this.find('.speech-mic');
    mic.setAttribute('aria-pressed', String(on));
    mic.setAttribute('aria-label', on ? texts.micOff : texts.micOn);
    mic.title = on ? texts.micOff : texts.micOn;
    this.staff.setListening(on || state === 'intro');
    this.lay();
    this.octave();
    if (state === 'on' || state === 'off' || state === 'problem') {
      this.say(title || (on ? texts.listening : texts.off));
      this.hint(text || (on ? texts.listeningHint : texts.offHint), !text || text === texts.playing);
    } else this.hint('');
    // (for whoever does not see the band; what is heard and written is told by `next`)
    if (text) this.tell(`${title} ${text}`);
  }

  /** The lines go to the middle of the microphone, or stop at the words beside them (panel.css has the places). */
  private readonly lay = (): void => {
    const css = getComputedStyle(this.el);
    const place = (name: string): number => parseFloat(css.getPropertyValue(name)) || 0;
    this.staff.setPlace(place(this.state === 'intro' || this.state === 'loading' || this.state === 'failed' ? '--beside' : '--mic-at'), place('--middle'), place('--pen'));
  };

  /** Said by a screen reader. */
  private tell(text: string): void {
    this.find('.speech-said').textContent = text;
  }

  /** The word under the microphone, which turns over when it changes. */
  private say(word: string): void {
    const line = this.find('.speech-state');
    if (line.textContent === word) return;
    line.textContent = word;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      line.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }

  /** The line under the waves; without `stays`, it goes back to what one can do after a while. */
  private hint(text: string, stays = true, time = 4500, next = ''): void {
    clearTimeout(this.hintTimer);
    this.find('.speech-hint').textContent = text;
    if (stays || !text) return;
    this.hintTimer = window.setTimeout(() => {
      if (next) this.hint(next, false, 7000);
      else if (this.state === 'on' || this.state === 'off') this.find('.speech-hint').textContent = this.state === 'on' ? this.texts.listeningHint : this.texts.offHint;
    }, time);
  }

  /** What was done, for who looks and for who hears. */
  private announce(text: string): void {
    this.hint(text, false);
    this.tell(text);
  }

  // ---- The first use

  /** The sizes offered, the first the one advised: a phone has less memory, and its connection may be paid by the byte. */
  private offered: VoiceSize[] = ['small'];
  private asked: VoiceSize = 'small';
  /** What the first use says of the download. */
  private about = '';

  private async offer(): Promise<void> {
    this.demo();
    const small = matchMedia('(pointer: coarse) and (max-width: 600px)').matches;
    this.offered = small ? ['base', 'small'] : ['small'];
    const { texts } = this;
    await Promise.all(
      this.offered.map(async (size) => {
        const answer = await fetch(`voice/${size}/index.json`).catch(() => null);
        if (answer?.ok) this.sizes[size] = (await answer.json()) as ModelIndex;
      }),
    );
    const size = (one: VoiceSize): number => megabytes(this.sizes[one]?.size ?? (one === 'small' ? 225e6 : 60e6));
    this.about = filled(texts.introText, { size: size('small') }) + (small ? ` ${filled(texts.smallNote, { size: size('base') })}` : '');
    this.speak(this.spoken);
    this.find('[data-do="start"]').textContent = small ? texts.startSmall : texts.start;
    const other = this.find('[data-do="other"]');
    other.hidden = !small;
    other.textContent = texts.startFull;
  }

  /** Before the first use the staff shows what will happen: a phrase, its waves and its notes. */
  private demo(): void {
    clearTimeout(this.demoTimer);
    this.staff.clear();
    this.staff.levels = () => {
      const since = (performance.now() - this.demoPulse) / 1000;
      const word = since < 0 || since > 1.9 ? 0 : Math.abs(Math.sin(since * 8.3)) ** 0.7;
      return [0.8, 0.95, 0.75, 0.55, 0.4].map((level, i) => level * word * (0.7 + 0.3 * Math.sin(since * 13 + i * 2)));
    };
    const { demo } = sayings(this.spoken);
    const turn = (): void => {
      const phrase = demo[this.demoTurn % demo.length];
      this.demoTurn += 1;
      this.demoPulse = performance.now();
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.demoTimer = window.setTimeout(
        () => {
          this.staff.expect(phrase.length);
          this.staff.write(phrase.map(([word, step, duration, accidental]) => ({ steps: [{ step, accidental }], duration, dots: 0, word })), (id) => window.setTimeout(() => this.staff.dry(id), 700));
          if (!calm) this.demoTimer = window.setTimeout(turn, 3400);
        },
        calm ? 0 : 1700,
      );
    };
    turn();
  }

  // ---- The recognizer

  private load(size: VoiceSize): void {
    const { texts } = this;
    this.asked = size;
    if (this.worker) this.worker.terminate();
    const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module', name: 'voice' });
    this.worker = worker;
    const first = kept().model !== size;
    const title = this.find('.speech-load h2');
    const count = this.find('.speech-count');
    const meter = this.find('.speech-meter');
    const downloading = (): void => {
      this.quiet();
      title.textContent = texts.loading;
      count.textContent = '';
      this.staff.clear();
      this.staff.levels = null;
      this.staff.setInked(0);
      this.show('loading');
    };
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (worker !== this.worker) return;
      if (data.type === 'progress') {
        // (the browser let go of what it kept, or there is a newer model: it is told, as the first time)
        if (!data.kept && this.state !== 'loading') downloading();
        const part = data.loaded / data.size;
        meter.setAttribute('aria-valuenow', String(Math.round(part * 100)));
        this.find('.speech-meter i').style.transform = `scaleX(${part})`;
        count.textContent = filled(texts.loaded, { done: megabytes(data.loaded), size: megabytes(data.size) });
        if (this.state === 'loading') this.staff.setInked(part);
      } else if (data.type === 'opening') title.textContent = texts.opening;
      else if (data.type === 'ready') {
        this.ready = true;
        this.keep({ model: size });
        this.staff.setInked(1);
        if (this.state !== 'loading') return;
        // (closed meanwhile, or behind another page: nobody expects the microphone there)
        if (this.el.hidden || document.hidden) this.show('off');
        else void this.listen();
      } else if (data.type === 'heard') this.understood(data.id, data.heard);
      else {
        console.error('voice:', data.message);
        this.broke(data.offline);
      }
    };
    worker.onerror = () => {
      if (worker === this.worker) this.broke(!navigator.onLine);
    };
    worker.postMessage({ type: 'load', base: new URL('.', document.baseURI).href, size } satisfies ToWorker);
    if (first) downloading();
  }

  private broke(offline: boolean): void {
    const { texts } = this;
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.waiting.clear();
    if (this.asking !== null) this.writer.work(this.asking);
    this.asking = null;
    this.staff.setThinking(false);
    this.quiet();
    this.show('failed');
    this.find('.speech-load h2').textContent = texts.failed;
    this.find('.speech-count').textContent = offline ? texts.offlineHint : texts.failedHint;
  }

  // ---- The microphone

  private micEvents(): void {
    const mic = this.find('.speech-mic');
    // A touch turns it on or off; held, it hears until it is let go
    mic.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      this.heldFrom = performance.now();
      this.wasOn = this.state === 'on';
      mic.setPointerCapture(event.pointerId);
      if (!this.wasOn) void this.listen();
    });
    const up = (): void => {
      if (!this.heldFrom) return;
      const held = performance.now() - this.heldFrom > HOLD;
      this.heldFrom = 0;
      if (this.wasOn || held) this.quiet();
    };
    mic.addEventListener('pointerup', up);
    mic.addEventListener('pointercancel', up);
    mic.addEventListener('contextmenu', (event) => event.preventDefault());
    // (the keyboard's Enter and Space: a click with no pointer)
    mic.addEventListener('click', (event) => {
      if (event.detail) return;
      if (this.state === 'on') this.quiet();
      else void this.listen();
    });
  }

  private async listen(): Promise<void> {
    const { texts } = this;
    if (this.ears.open || this.el.hidden || document.hidden) return;
    if (this.host.playing()) {
      this.show('off', '', texts.playing);
      this.afterPlaying();
      return;
    }
    this.staff.levels = () => {
      const levels = this.ears.levels();
      this.loud = Math.max(Math.max(...levels.slice(0, 3)), this.loud * 0.93);
      this.el.style.setProperty('--level', this.loud.toFixed(3));
      return levels;
    };
    this.staff.setInked(1);
    const problem = await this.ears.start();
    if (problem) {
      this.trouble(problem);
      return;
    }
    // (closed, or let go of, while the browser asked)
    if (!this.ears.open) return;
    if (this.el.hidden) {
      this.ears.stop();
      return;
    }
    this.show('on');
    this.quietSince = performance.now();
    this.saidSince = 0;
    this.strays = 0;
    clearInterval(this.guard);
    this.guard = window.setInterval(() => {
      if (this.host.playing()) {
        this.quiet(texts.playing);
        this.afterPlaying();
      } else if (!this.el.offsetParent && getComputedStyle(this.el).display === 'none') this.quiet();
      // (long for a phrase: it may be over, and what is around goes on)
      else if (this.saidSince && performance.now() - this.saidSince > LONG * 1000) this.noisy();
      else if (this.quietSince && performance.now() - this.quietSince > SILENCE * 1000) this.quiet(texts.silence);
    }, 400);
  }

  /** It hears again when the score stops, unless the band is closed or the page left before (`quiet`). */
  private afterPlaying(): void {
    clearInterval(this.guard);
    this.guard = window.setInterval(() => {
      if (this.host.playing()) return;
      clearInterval(this.guard);
      void this.listen();
    }, 400);
  }

  private quiet(why = ''): void {
    clearInterval(this.guard);
    this.el.style.setProperty('--level', '0');
    this.ears.stop();
    if (this.state === 'on') this.show('off', '', why);
  }

  private readonly away = (): void => {
    if (document.hidden) this.quiet();
  };

  private trouble(problem: EarsProblem): void {
    const { texts } = this;
    this.show('problem', texts[problem], texts[`${problem}Hint`]);
  }

  // ---- A phrase

  /** Says what helps when what is around covers the voice, now and then; returns whether it did. */
  private noisy(sure = false): boolean {
    if (this.state !== 'on' || this.heldFrom || !(sure || this.ears.crowded) || performance.now() - this.toldNoisy < AGAIN * 1000) return false;
    this.toldNoisy = performance.now();
    this.strays = 0;
    this.hint(this.texts.noisy, false, 9000);
    this.tell(this.texts.noisy);
    return true;
  }

  private ask(sound: Float32Array): void {
    this.waiting.set(this.phrase, { ended: false });
    this.worker?.postMessage({ type: 'hear', id: this.phrase, sound, lang: this.spoken } satisfies ToWorker);
  }

  private sound(event: PhraseEvent): void {
    if (event.type === 'start') {
      this.phrase += 1;
      this.quietSince = 0;
      this.saidSince = performance.now();
      return;
    }
    if (event.type === 'pause') {
      // It may be over: the work begins while the pause goes on. (Not of someone else, probably: the one who dictates would wait for it)
      if (event.far) return;
      this.ask(event.sound);
      this.staff.setThinking(true);
      return;
    }
    if (event.type === 'resume') {
      if (this.waiting.delete(this.phrase)) this.worker?.postMessage({ type: 'cancel', id: this.phrase } satisfies ToWorker);
      this.phrase += 1;
      this.staff.setThinking(this.waiting.size > 0);
      return;
    }
    this.quietSince = performance.now();
    this.saidSince = 0;
    if (event.type === 'drop') return;
    if (!this.waiting.has(this.phrase)) this.ask(event.sound);
    const one = this.waiting.get(this.phrase)!;
    one.ended = true;
    one.loud = event.loud;
    one.far = event.far;
    this.staff.setThinking(true);
    if (this.state === 'on') this.say(this.texts.thinking);
    this.next();
  }

  private understood(id: number, heard: Extract<FromWorker, { type: 'heard' }>['heard']): void {
    const one = this.waiting.get(id);
    if (!one) return;
    one.heard = heard;
    this.next();
  }

  /** Writes the phrases understood, in the order they were said. */
  private next(): void {
    for (const [id, { ended, loud = 0, far, heard, octave }] of this.waiting) {
      if (!ended || (heard === undefined && !octave)) return;
      this.waiting.delete(id);
      if (octave) {
        this.writing = this.writing.then(() => {
          if (this.asking === octave) this.asking = null;
          this.writer.work(octave);
        });
        continue;
      }
      const { spoken } = this;
      const events = heard && isMusic(heard, far) ? understand(heard.music[0].text, spoken) : [];
      this.ears.judge(loud, events.length > 0);
      this.strays = events.length ? 0 : this.strays + 1;
      this.pendingWrites += 1;
      this.writing = this.writing
        .then(async () => {
          this.notes = [];
          if (!events.length) {
            // (of a knock, the street or someone farther away, nothing is said)
            if (!this.noisy(this.strays >= STRAYS) && heard && !far && !isNoise(heard)) this.announce(this.texts.nothing);
            return;
          }
          this.phraseIn = new Promise((done) => (this.phraseIsIn = done));
          this.spots = [];
          const many = events.filter((event) => !event.startsWith('@')).length;
          const seen = !many || this.staff.expect(many);
          const before = this.writer.octave;
          const did = await this.writer.write(events);
          this.phraseIsIn(await placesOf(this.spots, this.host.pages).catch(() => []));
          const { texts } = this;
          if (!did) this.announce(texts.notDone);
          else if (this.notes.length) {
            // (the words are under the notes already: the line teaches what to say next, the first times)
            this.tell(filled(events[0].startsWith('@fix') ? texts.fixed : texts.wrote, { notes: this.notes.join(', ') }));
            // (a note of another octave: the next phrase goes back to the one worked in)
            const { at, octave } = this.writer;
            const stay = at !== octave && sayings(spoken).octaves[octaveSaid(at, spoken) - 1];
            const taught = kept().taught ?? 0;
            const tip = stay ? filled(texts.octaveStay, { say: stay }) : taught < texts.tips.length ? filled(texts.tips[taught], sayings(spoken).say) : '';
            if (tip && !stay) this.keep({ taught: taught + 1 });
            // (a phrase longer than the staff, as on a phone: its words are read here)
            if (!seen) this.hint(this.notes.join(' '), false, 4000, tip);
            else if (tip) this.hint(tip, false, 7000);
          } else if (this.writer.octave !== before) this.announce(filled(texts.octaveNow, octaveEnds(this.writer.octave, spoken)));
          else if (events[0] === '@undo') this.announce(texts.undone);
          else if (events[0].startsWith('@octave:')) this.announce(filled(texts.octaveNow, octaveEnds(this.writer.octave, spoken)));
          else if (events[0].startsWith('@goto:')) this.announce(filled(texts.went, { measure: events[0].slice(6) }));
          else if (events[0] === '@up' || events[0] === '@down') this.announce(events[0] === '@up' ? texts.up : texts.down);
        })
        .catch((error: unknown) => console.error('voice:', error))
        .finally(() => {
          this.pendingWrites -= 1;
          this.quietSince = this.quietSince && performance.now();
          if (this.waiting.size || this.pendingWrites) return;
          this.staff.setThinking(false);
          if (this.state === 'on') this.say(this.texts.listening);
        });
    }
  }

  /** The words of the notes of the phrase being written. */
  private notes: string[] = [];

  // ---- The flight

  /** The places in the score of the heads of the phrase being written, known when it is all in: the notes after one push it along. */
  private phraseIn: Promise<(Landing | null)[]> = Promise.resolve([]);
  private phraseIsIn: (places: (Landing | null)[]) => void = () => {};
  private spots: (Spot | null)[] = [];

  /** Those of one note, whose heads are the last of `spots`. */
  private async places(spots: (Spot | null)[]): Promise<(Landing | null)[]> {
    const from = this.spots.length - spots.length;
    return (await this.phraseIn).slice(from, from + spots.length);
  }

  /** A note written goes from the staff here to its place in the score, where the ink is still fresh. */
  private async fly(id: number, note: StaffNote, heads: Promise<(Landing | null)[]>): Promise<void> {
    const places = await heads;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    await Promise.all(
      places.map(async (to, head) => {
        const from = this.staff.headOf(id, head);
        if (!to) return;
        if (from && !calm) await this.flight(from, to, note.duration);
        to.ink();
      }),
    );
    this.staff.dry(id);
  }

  private async flight(from: { x: number; y: number; space: number }, to: Landing, duration: number): Promise<void> {
    const seen = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const head = GLYPHS[duration === 1 ? 'whole' : duration === 2 ? 'half' : 'black'];
    seen.setAttribute('viewBox', `0 -1 ${head.width} 2`);
    seen.setAttribute('class', 'speech-flight');
    seen.setAttribute('aria-hidden', 'true');
    seen.innerHTML = `<path d="${head.path}"/>`;
    const size = from.space * 2;
    seen.style.height = `${size}px`;
    seen.style.width = `${(size * head.width) / 2}px`;
    document.body.append(seen);
    const scale = to.space / from.space;
    const at = (t: number): Keyframe => {
      // Up out of the band, over, and down on its line
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * Math.min(90, 30 + Math.abs(to.x - from.x) * 0.12);
      return { offset: t, transform: `translate(${x}px, ${y - from.space}px) scale(${1 + (scale - 1) * t}) rotate(${Math.sin(t * Math.PI) * -28}deg)` };
    };
    await seen
      .animate([0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map(at), { duration: 480, easing: 'cubic-bezier(0.3, 0.1, 0.25, 1)', fill: 'both' })
      .finished.catch(() => {});
    seen.remove();
  }
}
