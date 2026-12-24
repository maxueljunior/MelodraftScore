// Item L26b: the voice band, under the score where the piano keyboard goes: whoever speaks sees the five lines shake, the notes come out
// of the pen with their words, and fly to the score. The five lines come out of the microphone, at the right.
//
// The band changes its shape with what it is doing (the first use, the download, listening) as one thing, never as windows
// over it: the behaviour of Morph Island on 21st.dev (https://21st.dev/@sajad/components/morph-island); the drawing is ours.
import './panel.css';
import { Ears, type EarsProblem } from './ears';
import { GLYPHS, headFor, noteSvg } from './glyphs';
import { namesIn } from './instruments';
import type { PhraseEvent } from './phrases';
import { ScorePen } from './pen';
import { placesOf, spotNow, type Landing, type ScorePages, type Spot } from './places';
import { LivingStaff, type StaffInks, type StaffNote } from './staff';
import { isMusic, isNoise } from './talk';
import { filled, sayings, voiceTexts } from './texts';
import { octaveSaid, understand } from './understand';
import type { Heard } from './whisper';
import { CACHE } from './store';
import type { FromWorker, ModelIndex, ToWorker, VoiceSize } from './whisper.worker';
import { drawnAt, octaveEnds, OCTAVES, Writer, type ScoreHands, type ScoreStaff } from './writer';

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
/** Seconds after which the recognizer gives back its memory (near 1 GB for the two of them): the band closed, or the microphone off. It
 *  comes back from the browser's storage in a few seconds, and what is said meanwhile waits for it. */
const CLOSED = 30;
const IDLE = 300;

const kept = (): Kept => {
  try {
    return (JSON.parse(localStorage.getItem(VOICE_STORE) ?? '{}') ?? {}) as Kept;
  } catch {
    return {};
  }
};
const icon = (name: string): string => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;
/** On a phone the full recognizer works alone, for its memory; and so where the page, the score and two of them would share few cores or
 *  little memory (in GB; only Chrome and Edge say it). */
const phone = (): boolean => matchMedia('(pointer: coarse) and (max-width: 600px)').matches;
const memory = (): number => (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
const pairs = (size: VoiceSize): boolean => size === 'small' && !phone() && (navigator.hardwareConcurrency || 2) >= 4 && memory() >= 8;
/** Bytes to download, about, where the index did not come. */
const UNKNOWN: Record<VoiceSize, number> = { small: 140e6, base: 36e6 };
/** The recognizers that a choice needs. */
const needed = (size: VoiceSize): VoiceSize[] => (pairs(size) ? ['small', 'base'] : [size]);
const megabytes = (bytes: number): number => Math.round(bytes / 1e6);

export class VoicePanel {
  readonly el = document.createElement('section');
  private readonly host: VoiceHost;
  private readonly texts = voiceTexts();
  private readonly staff: LivingStaff;
  private readonly ears: Ears;
  private readonly writer: Writer;
  private worker: Worker | null = null;
  private state: State = 'intro';
  private spoken: 'pt' | 'en';
  private readonly sizes: Partial<Record<VoiceSize, ModelIndex>> = {};
  /** The addresses of the parts that this browser already has. */
  private here = new Set<string>();
  private restTimer = 0;
  /** The phrase being understood, its number, and the ones before it still being written. */
  private phrase = 0;
  /** The light recognizer: it gives the full one drafts of each phrase, and draws in pencil what is being said. */
  private helper: Worker | null = null;
  private helps = false;
  /** Counts what is said, from the voice's beginning to its end: a phrase with a pause in it is still one. */
  private spell = 0;
  /** How many times the octave's buttons were used, or the score pointed at: their number among what waits, under 0. */
  private turn = 0;
  private readonly waiting = new Map<number, { ended: boolean; spell?: number; since?: number; loud?: number; far?: boolean; heard?: Extract<FromWorker, { type: 'heard' }>['heard']; octave?: number; point?: [page: number, x: number, y: number] }>();
  /** The pen in the score, where the next note goes. */
  private readonly pen: ScorePen;
  /** The score's staves, for the recognizer to know which instruments may be asked for. */
  private staves: ScoreStaff[] = [];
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
      <div class="speech-set">
        <p class="speech-length" title="${texts.length}"><i></i><b></b></p>
        <div class="speech-octave" role="group" aria-label="${texts.octave}">
          <button class="speech-tool" type="button" data-octave="1" title="${texts.octaveUp}" aria-label="${texts.octaveUp}">${icon('octup')}</button>
          <p><span>${texts.octave}</span> <b></b></p>
          <button class="speech-tool" type="button" data-octave="-1" title="${texts.octaveDown}" aria-label="${texts.octaveDown}">${icon('octdown')}</button>
        </div>
      </div>
      <p class="speech-hint"></p>
      <p class="speech-said" role="status"></p>
      <div class="speech-help" id="speech-help" popover></div>`;
    this.pen = new ScorePen(host.pages.view);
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
          this.staff.write([note], (id) => void this.fly(id, note, phrase), this.inking);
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
        length: () => this.length(),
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
      else if (does === 'forget') void this.forget();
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
    if (!this.worker) this.show(kept().model ? 'off' : 'intro');
    void this.listen();
  }

  /** The band is hidden: the microphone goes off, and a download stops (what came of it is kept, and it goes on from there). */
  shut(): void {
    this.quiet();
    this.find('.speech-help').hidePopover();
    this.el.hidden = true;
    if (this.state === 'loading') {
      this.dismiss();
      this.show('intro');
    }
    clearTimeout(this.demoTimer);
    this.rest();
  }

  /** Whether a click on the score takes the notes there (`point`), and writes none. */
  get listening(): boolean {
    return this.state === 'on';
  }

  /** Someone points at a place in the score, on a page of it: the notes go there from now on, once what was said before is written. */
  point(page: number, x: number, y: number): void {
    this.turn += 1;
    this.waiting.set(-this.turn, { ended: true, point: [page, x, y] });
    this.quietSince = this.quietSince && performance.now();
    this.next();
  }

  /** Another score is shown. */
  scoreChanged(): void {
    this.quiet();
    this.writer.forget();
    if (this.state !== 'intro') this.staff.clear();
    if (this.state === 'on') void this.meet();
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
    this.find('.speech-help').innerHTML = `<h2>${texts.help}</h2>${spoken === 'en' ? `<p>${texts.trying}</p>` : ''}<div class="speech-says">${list(texts.helpNotes, said.notes)}${list(texts.helpMarks, said.marks)}${list(texts.helpCommands, said.commands)}</div><p>${texts.helpPen}</p>${kept().model && this.stored() ? `<p><button class="btn" type="button" data-do="forget">${filled(texts.forget, { size: megabytes(this.stored()) })}</button></p>` : ''}`;
    this.find('.speech-size').textContent = this.about && spoken === 'en' ? `${this.about} ${texts.trying}` : this.about;
    // (each language has its own number for it)
    this.octave();
    this.length();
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

  /** How long the next notes are, drawn beside the octave. */
  private length(): void {
    const { duration, dots } = this.writer.length;
    const { lengths, dotted } = this.texts;
    const el = this.find('.speech-length');
    const name = lengths[duration] ?? '';
    el.querySelector('i')!.innerHTML = noteSvg(duration, dots);
    el.querySelector('b')!.textContent = dots ? filled(dotted, { length: name }) : name;
  }

  /** The score's toolbar shows another length, or none. */
  barChanged(): void {
    if (this.writer.look()) this.length();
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
    this.rest();
    this.penned();
  }

  /** The pen is in the score while the microphone is on, and until what was said is written. */
  private penned(): void {
    const on = this.state === 'on';
    const there = on || (this.pen.on && (this.waiting.size > 0 || this.pendingWrites > 0));
    if (there === this.pen.on) return;
    this.pen.show(there);
    this.writing = this.writing
      .then(async () => {
        if (!there) return this.writer.rest();
        await this.meet();
        await this.writer.begin();
        this.tell(await this.pointed());
      })
      .catch((error: unknown) => console.error('voice:', error));
  }

  /** Looks at which instruments the score has now. */
  private async meet(): Promise<void> {
    this.staves = await this.host.hands.staves().catch(() => []);
  }

  private think(thinking: boolean): void {
    this.staff.setThinking(thinking);
    this.pen.setThinking(thinking);
  }

  /** Says beside the pen where the notes go now.
   *  @returns it, to be announced */
  private async pointed(): Promise<string> {
    const { texts } = this;
    const at = await this.writer.where();
    if (!at) return '';
    const { hand, measure, voice } = at;
    const name = [at.name, ...(hand ? [texts.hands[hand].toLowerCase()] : []), ...(voice > 1 ? [filled(texts.voice, { voice })] : [])].join(', ');
    const place = filled(texts.place, { name, measure });
    this.pen.say(place, !at.first);
    return place;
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
  private get offered(): VoiceSize[] {
    return phone() ? ['base', 'small'] : ['small'];
  }
  private asked: VoiceSize = 'small';
  /** What the first use says of the download. */
  private about = '';

  /** What each recognizer is now (with no network, what it was), and what this browser has of them. */
  private async look(): Promise<void> {
    // (it is not made here: whoever only looks at the band keeps nothing)
    const store = await caches.has(CACHE).then((there) => (there ? caches.open(CACHE) : null)).catch(() => null);
    await Promise.all(
      (['small', 'base'] as const).map(async (size) => {
        const url = new URL(`voice/${size}/index.json`, document.baseURI).href;
        const fresh = await fetch(url, { cache: 'no-cache' }).catch(() => null);
        const answer = fresh?.ok ? fresh : await store?.match(url);
        if (answer) this.sizes[size] = (await answer.json()) as ModelIndex;
      }),
    );
    this.here = new Set(((await store?.keys().catch(() => [])) ?? []).map(({ url }) => url));
  }

  /** Bytes to download for a choice, and those not in this browser yet. */
  private download(size: VoiceSize): number {
    return needed(size).reduce((sum, one) => sum + (this.sizes[one]?.size ?? UNKNOWN[one]), 0);
  }
  private missing(size: VoiceSize): number {
    return needed(size).reduce((sum, one) => {
      const index = this.sizes[one];
      // (the full one does without the light one's help)
      if (!index) return sum + (one === size ? UNKNOWN[one] : 0);
      const at = new URL(`voice/${one}/`, document.baseURI).href;
      return [...index.encoder, ...index.decoder].reduce((left, { file, packed }) => left + (this.here.has(`${at}${file}?v=${index.version}`) ? 0 : packed), sum);
    }, 0);
  }

  /** Bytes that the recognizer takes in this browser. */
  private stored(): number {
    return (['small', 'base'] as const).reduce((sum, one) => {
      const at = new URL(`voice/${one}/`, document.baseURI).href;
      return [...(this.sizes[one]?.encoder ?? []), ...(this.sizes[one]?.decoder ?? [])].reduce((all, { file, size }) => all + (this.here.has(`${at}${file}?v=${this.sizes[one]!.version}`) ? size : 0), sum);
    }, 0);
  }

  private offer(): void {
    const { texts, offered } = this;
    const small = offered[0] === 'base';
    const left = this.missing(offered[0]);
    const size = (bytes: number): { size: number } => ({ size: Math.max(1, megabytes(bytes)) });
    this.show('intro');
    this.demo();
    this.about =
      kept().model || left < this.download(offered[0])
        ? filled(texts.moreText, size(left))
        : filled(texts.introText, size(this.download('small'))) + (small ? ` ${filled(texts.smallNote, size(this.download('base')))}` : '');
    this.speak(this.spoken);
    this.find('[data-do="start"]').textContent = small ? texts.startSmall : texts.start;
    const other = this.find('[data-do="other"]');
    other.hidden = !small;
    other.textContent = texts.startFull;
  }

  /** The recognizer comes back from the browser's storage. What is not there is offered: nothing is downloaded that was not asked for. */
  private async wake(): Promise<boolean> {
    await this.look();
    if (this.worker) return true;
    if (this.el.hidden) return false;
    const { model } = kept();
    const size = (model ? [model] : this.offered).find((one) => !this.missing(one));
    if (!size) {
      this.offer();
      return false;
    }
    this.keep({ model: size });
    this.load(size);
    return true;
  }

  /** The recognizer gives its memory back once nobody has used it for a while. */
  private rest(): void {
    clearTimeout(this.restTimer);
    if (!this.worker || this.state === 'on' || this.state === 'loading') return;
    this.restTimer = window.setTimeout(() => {
      if (this.waiting.size || this.pendingWrites || this.ears.open) this.rest();
      else this.dismiss();
    }, (this.el.hidden ? CLOSED : IDLE) * 1000);
  }

  /** The recognizer leaves this browser, when the person asks. */
  private async forget(): Promise<void> {
    this.find('.speech-help').hidePopover();
    this.quiet();
    this.dismiss();
    this.waiting.clear();
    this.think(false);
    this.keep({ model: undefined });
    await caches.delete(CACHE).catch(() => false);
    await this.look();
    this.offer();
    this.tell(this.texts.forgotten);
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
    this.dismiss();
    const open = (name: string): Worker => new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module', name });
    const worker = open('voice');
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
    /** What came of each of the two models, in bytes. */
    const came = new Map<Worker, { loaded: number; size: number }>();
    const progress = (from: Worker, { loaded, size: whole }: { loaded: number; size: number }): void => {
      came.set(from, { loaded, size: whole });
      const all = [...came.values()];
      const done = all.reduce((sum, one) => sum + one.loaded, 0);
      const total = Math.max(this.download(size), all.reduce((sum, one) => sum + one.size, 0));
      const part = done / total;
      meter.setAttribute('aria-valuenow', String(Math.round(part * 100)));
      this.find('.speech-meter i').style.transform = `scaleX(${part})`;
      count.textContent = filled(texts.loaded, { done: megabytes(done), size: megabytes(total) });
      if (this.state === 'loading') this.staff.setInked(part);
    };
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (worker !== this.worker) return;
      if (data.type === 'progress') {
        // (the browser let go of what it kept, or there is a newer model: it is told, as the first time)
        if (!data.kept && this.state !== 'loading') downloading();
        progress(worker, data);
      } else if (data.type === 'opening') title.textContent = texts.opening;
      else if (data.type === 'ready') {
        this.keep({ model: size });
        void this.look().then(() => this.speak(this.spoken));
        this.staff.setInked(1);
        if (this.state !== 'loading') return;
        // (behind another page: nobody expects the microphone there)
        if (document.hidden) this.show('off');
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
    const base = new URL('.', document.baseURI).href;
    if (!pairs(size)) worker.postMessage({ type: 'load', base, size } satisfies ToWorker);
    else {
      // The light one's drafts go straight to the full one. Without it (it did not come, or broke) the full one works alone, as slowly as it does
      const helper = open('voice-draft');
      this.helper = helper;
      const { port1, port2 } = new MessageChannel();
      helper.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (helper !== this.helper) return;
        if (data.type === 'progress') progress(helper, data);
        else if (data.type === 'ready') this.helps = true;
        else if (data.type === 'heard') this.sketched(data.id, data.heard);
        else if (data.type === 'failed') {
          console.warn('voice, drafts:', data.message);
          this.helps = false;
        }
      };
      helper.onerror = () => void (this.helps = helper !== this.helper && this.helps);
      helper.postMessage({ type: 'load', base, size: 'base', drafts: { port: port1, gives: true } } satisfies ToWorker, [port1]);
      worker.postMessage({ type: 'load', base, size, drafts: { port: port2, gives: false } } satisfies ToWorker, [port2]);
    }
    if (first) downloading();
  }

  private dismiss(): void {
    this.worker?.terminate();
    this.helper?.terminate();
    this.worker = null;
    this.helper = null;
    this.helps = false;
  }

  private broke(offline: boolean): void {
    const { texts } = this;
    this.dismiss();
    this.staff.sketch(this.spell, []);
    this.waiting.clear();
    if (this.asking !== null) this.writer.work(this.asking);
    this.asking = null;
    this.think(false);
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
    if (!this.worker && (!(await this.wake()) || this.ears.open || this.el.hidden || document.hidden)) return;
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

  private ask(sound: Float32Array, silent = 0): void {
    const { phrase: id, spoken: lang, helps } = this;
    const played = namesIn(this.staves, lang);
    this.waiting.set(id, { ended: false, spell: this.spell, since: performance.now() - silent * 1000 });
    if (helps) this.helper?.postMessage({ type: 'hear', id, sound, lang, played } satisfies ToWorker);
    this.worker?.postMessage({ type: 'hear', id, sound, lang, played, drafted: helps } satisfies ToWorker);
  }

  /** What the light recognizer makes of a phrase, said whole or not yet. */
  private sketched(id: number, heard: Heard | null): void {
    const spell = id === this.phrase ? this.spell : this.waiting.get(id)?.spell;
    if (!spell || !heard || !isMusic(heard)) return;
    const notes = this.writer.sketch(understand(heard.music[0].text, this.spoken));
    if (notes.length) this.staff.expect(notes.length);
    this.staff.sketch(spell, notes);
  }

  private sound(event: PhraseEvent): void {
    if (event.type === 'start') {
      this.phrase += 1;
      this.spell += 1;
      this.quietSince = 0;
      this.saidSince = performance.now();
      return;
    }
    if (event.type === 'more') {
      if (this.helps && !event.far) this.helper?.postMessage({ type: 'hear', id: this.phrase, sound: event.sound, lang: this.spoken, played: namesIn(this.staves, this.spoken), sketch: true } satisfies ToWorker);
      return;
    }
    if (event.type === 'pause') {
      // It may be over: the work begins while the pause goes on. (Not of someone else, probably: the one who dictates would wait for it)
      if (event.far) return;
      this.ask(event.sound, event.silent);
      this.think(true);
      return;
    }
    if (event.type === 'resume') {
      if (this.waiting.delete(this.phrase)) for (const one of [this.worker, this.helper]) one?.postMessage({ type: 'cancel', id: this.phrase } satisfies ToWorker);
      this.phrase += 1;
      this.think(this.waiting.size > 0);
      return;
    }
    this.quietSince = performance.now();
    this.saidSince = 0;
    if (event.type === 'drop') {
      this.staff.sketch(this.spell, []);
      return;
    }
    if (!this.waiting.has(this.phrase)) this.ask(event.sound);
    const one = this.waiting.get(this.phrase)!;
    one.ended = true;
    one.loud = event.loud;
    one.far = event.far;
    this.think(true);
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
    for (const [id, { ended, loud = 0, far, heard, octave, point, spell = 0, since }] of this.waiting) {
      if (!ended || (heard === undefined && !octave && !point)) return;
      this.waiting.delete(id);
      if (point) {
        this.writing = this.writing
          .then(async () => {
            if (await this.writer.point(...point)) this.announce(await this.pointed());
          })
          .catch((error: unknown) => console.error('voice:', error));
        continue;
      }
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
          this.inking = spell;
          if (!events.length) {
            // (of a knock, the street or someone farther away, nothing is said)
            if (!this.noisy(this.strays >= STRAYS) && heard && !far && !isNoise(heard)) this.announce(this.texts.nothing);
            return;
          }
          this.phraseIn = new Promise((done) => (this.phraseIsIn = done));
          this.spots = [];
          const many = events.filter((event) => !event.startsWith('@')).length;
          const seen = !many || this.staff.expect(many);
          const { writer } = this;
          const before = writer.octave;
          const track = writer.track;
          const did = await writer.write(events);
          this.phraseIsIn(await placesOf(this.spots, this.host.pages).catch(() => []));
          const { texts } = this;
          // (another staff, voice or measure: the pen says which)
          const place = did && (track !== writer.track || events.some((event) => event.startsWith('@goto'))) ? await this.pointed() : '';
          if (!did || writer.refused) this.announce(this.refusal(writer.refused));
          else if (this.notes.length) {
            // (the words are under the notes already: the line teaches what to say next, the first times)
            this.tell(filled(/^@(?:fix|mark)/.test(events[0]) ? texts.fixed : texts.wrote, { notes: this.notes.join(', ') }));
            // (a note of another octave: the next phrase goes back to the one worked in)
            const { at, octave } = this.writer;
            const stay = at !== octave && sayings(spoken).octaves[octaveSaid(at, spoken) - 1];
            const taught = kept().taught ?? 0;
            const tip = stay ? filled(texts.octaveStay, { say: stay }) : taught < texts.tips.length ? filled(texts.tips[taught], sayings(spoken).say) : '';
            if (tip && !stay) this.keep({ taught: taught + 1 });
            // (a phrase longer than the staff, as on a phone: its words are read here)
            if (!seen) this.hint(this.notes.join(' '), false, 4000, tip);
            else if (tip) this.hint(tip, false, 7000);
          } else if (place) {
            // (the place is beside the pen: the line says what it does not)
            const more = [
              before === writer.octave ? '' : filled(texts.octaveNow, octaveEnds(writer.octave, spoken)),
              events.some((event) => event.startsWith('@duration:')) ? filled(texts.lengthNow, { length: this.find('.speech-length').textContent ?? '' }) : '',
            ].filter(Boolean).join(' ');
            this.hint(more || place, false);
            this.tell(more ? `${place}. ${more}` : place);
          } else if (this.writer.octave !== before) this.announce(filled(texts.octaveNow, octaveEnds(this.writer.octave, spoken)));
          else if (events.at(-1)!.startsWith('@duration:') || (events[0].startsWith('@fix') && !this.notes.length)) {
            // (its sign lights up: that is what was understood)
            const sign = this.find('.speech-length');
            this.announce(filled(texts.lengthNow, { length: sign.textContent ?? '' }));
            sign.classList.remove('is-new');
            void sign.offsetWidth;
            sign.classList.add('is-new');
          } else if (events[0] === '@undo') this.announce(texts.undone);
          else if (events[0].startsWith('@octave:')) this.announce(filled(texts.octaveNow, octaveEnds(this.writer.octave, spoken)));
          else if (/^@(?:staff|part|voice):/.test(events[0])) this.announce(await this.pointed());
          else if (events[0] === '@drop') this.announce(texts.dropped);
          else if (events[0] === '@flip') this.announce(texts.flipped);
          else if (events[0] === '@up' || events[0] === '@down') this.announce(events[0] === '@up' ? texts.up : texts.down);
        })
        .catch((error: unknown) => console.error('voice:', error))
        .finally(() => {
          this.staff.sketch(spell, []);
          // (for whoever measures it: from the end of the voice to the notes in the score, and what the recognizer took of it)
          if (events.length) performance.measure('voice', { start: since, detail: { times: heard?.times, steps: heard?.steps, helped: this.helps } });
          this.pendingWrites -= 1;
          this.quietSince = this.quietSince && performance.now();
          if (this.waiting.size || this.pendingWrites) return;
          this.think(false);
          this.penned();
          if (this.state === 'on') this.say(this.texts.listening);
        });
    }
  }

  /** Why what was asked for was not done, by the writer's event for it. */
  private refusal(event: string): string {
    const { texts } = this;
    if (event.startsWith('@goto')) return texts.noMeasure;
    if (event.startsWith('@staff')) return texts.noHand;
    if (event === '@percussion') return texts.noNames;
    if (event.startsWith('@part')) return /[+-]$/.test(event) ? texts.noOther : texts.noInstrument;
    return texts.notDone;
  }

  /** The words of the notes of the phrase being written, and which one it is. */
  private notes: string[] = [];
  private inking = 0;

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
    const head = GLYPHS[headFor(duration)];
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
