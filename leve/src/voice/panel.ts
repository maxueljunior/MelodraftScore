// Item L26b: the voice band, under the score where the piano keyboard goes: whoever speaks sees the five lines shake, the notes come out
// of the pen with their words, and fly to the score. The five lines come out of the microphone, at the right; under them, what was heard,
// word by word, and what came of it. Item L26h: the notes go in the score while they are being said.
//
// The band changes its shape with what it is doing (the first use, listening, the browser's recognizer in reserve) as one thing, never as windows
// over it: the behaviour of Morph Island on 21st.dev (https://21st.dev/@sajad/components/morph-island); the drawing is ours.
import './panel.css';
import { Ears, type EarsProblem } from './ears';
import { GLYPHS, headFor, noteSvg } from './glyphs';
import { follow, settled, type About } from './free';
import { decide, type Kind } from './intent';
import { Native, hasNative } from './native';
import type { PhraseEvent } from './phrases';
import { ScorePen } from './pen';
import { placesOf, spotNow, type Landing, type ScorePages, type Spot } from './places';
import { Remote, type HearingHost, type Lost } from './remote';
import { LivingStaff, type StaffInks, type StaffNote } from './staff';
import { filled, sayings, voiceTexts } from './texts';
import { octaveSaid } from './understand';
import { drawnAt, octaveEnds, OCTAVES, Writer, type ScoreHands } from './writer';

export interface VoiceHost {
  hands: Omit<ScoreHands, 'spot'>;
  pages: ScorePages;
  playing(): boolean;
  /** Downloads what writing the first note takes. */
  warm(): void;
  close(): void;
}

type State = 'intro' | 'reserve' | 'off' | 'on' | 'problem';
/** What the band is doing with what is said, or did: the word under the microphone, and the sign beside what was heard. */
type Mood = 'listening' | 'thinking' | 'writing' | 'done' | 'doubt' | 'unsure' | 'cannot';
/** What is kept: that the person agreed to have their voice sent, and the language spoken. */
interface Kept {
  agreed?: boolean;
  spoken?: 'pt' | 'en';
  /** How many of the tips were shown. */
  taught?: number;
  /** The octave the notes go to. (`octave` is no longer read: it was chosen while the middle C was "dó 4", and is one too low since.) */
  worksIn?: number;
}

/** A phrase, from its first word until all that was asked for in it is done. */
interface Said {
  /** What was heard of it so far; `fresh`: more than was looked at; `all`: nothing more comes. */
  text: string;
  /** Seconds of sound since its last word began. */
  tail: number;
  fresh: boolean;
  all: boolean;
  /** Once it is over, what kind of thing it asks for. */
  asks?: Kind;
  /** The score before it. */
  about?: About;
  /** Its notes in the score, and those last understood, which may still change. */
  mine: string[];
  before: string[];
  /** The octave and the staff before it. */
  from?: [octave: number, track: number | undefined];
  far: boolean;
  loud: number;
  /** When the voice ended. */
  since: number;
}
/** What waits for its turn: a phrase, or something done by hand meanwhile. */
type Turn = Said | { octave: number } | { point: [page: number, x: number, y: number] } | { undo: true };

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
/** Milliseconds what came of a phrase stays said, and longer when there is something to look at. */
const TOLD = 5000;
const TOLD_LONG = 12000;
/** Milliseconds after "this one is wrong" in which a note said alone is the one it should be. */
const STILL = 8000;
/** Milliseconds after what was done for which a word or two still belong to it. */
const TRAILS = 3000;
/** Milliseconds for which the browser's recognizer goes on hearing, before ours is tried again. */
const MEANWHILE = 120_000;
/** Where the recognizer that worked in the browser was kept, until 25 December 2026: its 176 MB go. */
const OLD_CACHE = 'melodraft-voice';

const kept = (): Kept => {
  try {
    return (JSON.parse(localStorage.getItem(VOICE_STORE) ?? '{}') ?? {}) as Kept;
  } catch {
    return {};
  }
};
/** The notes' names in Portuguese: a letter each. */
const NAMED: Record<string, string> = { dó: 'C', ré: 'D', mi: 'E', fá: 'F', sol: 'G', lá: 'A', si: 'B' };
const icon = (name: string): string => `<svg class="i" aria-hidden="true"><use href="#i-${name}" /></svg>`;
export class VoicePanel {
  readonly el = document.createElement('section');
  private readonly host: VoiceHost;
  private readonly texts = voiceTexts();
  private readonly staff: LivingStaff;
  private readonly ears: Ears;
  private readonly writer: Writer;
  private readonly remote: Remote;
  private readonly native: Native;
  /** The person lets the browser's recognizer hear while ours does not, and when ours last did not. */
  private viaBrowser = false;
  private lostAt = -Infinity;
  private state: State = 'intro';
  private spoken: 'pt' | 'en';
  /** The number of the phrase being said; what the person does by hand counts down from 0. */
  private phrase = 0;
  private turn = 0;
  private readonly waiting = new Map<number, Turn>();
  private working = false;
  private mood: Mood = 'listening';
  private moodTimer = 0;
  /** The pen in the score, where the next note goes. */
  private readonly pen: ScorePen;
  /** The octave asked for by the buttons: what was said before it is still written in the one before. */
  private asking: number | null = null;
  private writing: Promise<void> = Promise.resolve();
  private quietSince = 0;
  /** When something was last heard. */
  private heardAt = 0;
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
          <h2></h2>
          <p></p>
          <div class="speech-buttons">
            <button class="speech-main" type="button" data-do="start"></button>
            <button class="speech-second" type="button" data-do="again">${texts.again}</button>
          </div>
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
      <div class="speech-foot">
        <i class="speech-sign" aria-hidden="true">${icon('check')}${icon('help')}${icon('close')}</i>
        <p class="speech-heard" aria-hidden="true"><span></span></p>
        <p class="speech-hint"></p>
        <button class="speech-undo" type="button" data-do="undo">${icon('undo')}<span>${texts.undo}</span></button>
      </div>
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
    const hears: HearingHost = { said: (id, text, all, tail, asks) => this.said(id, text, all, tail, asks), lost: (why) => this.away(why) };
    this.remote = new Remote(hears);
    this.native = new Native({ ...hears, lost: () => this.trouble('unsupported') }, () => {
      this.begins();
      return this.phrase;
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
        fixed: (note, spots, many) => {
          this.notes.push(note.word);
          this.spots.push(...spots);
          const id = this.staff.fix(note, many);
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
      this.waiting.set(-this.turn, { octave: to });
      void this.work();
    });

    this.find('.speech-lang').addEventListener('click', (event) => {
      const spoken = (event.target as HTMLElement).closest<HTMLElement>('[data-spoken]')?.dataset.spoken as 'pt' | 'en' | undefined;
      if (!spoken) return;
      this.speak(spoken);
      this.keep({ spoken });
      if (this.state === 'intro') this.demo();
      if (!this.native.open) return;
      this.native.stop();
      this.native.start(spoken);
    });
    el.addEventListener('click', (event) => {
      const does = (event.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (does === 'close') this.host.close();
      else if (does === 'help') this.find('.speech-help').togglePopover();
      else if (does === 'start') this.agree();
      else if (does === 'again') {
        this.lostAt = -Infinity;
        this.show('off');
        void this.listen();
      } else if (does === 'undo') {
        this.turn += 1;
        this.waiting.set(-this.turn, { undo: true });
        void this.work();
      }
    });
    const help = this.find('.speech-help');
    help.addEventListener('toggle', (event) => {
      this.find('[data-do="help"]').setAttribute('aria-expanded', String((event as ToggleEvent).newState === 'open'));
      this.placeHelp();
    });
    this.micEvents();
    this.speak(this.spoken);
    document.addEventListener('visibilitychange', this.hidden);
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

  /** Whether someone is in the middle of a phrase. */
  get speaking(): boolean {
    return this.state === 'on' && this.saidSince > 0;
  }

  /** The band is shown: whoever agreed once is heard at once. */
  open(): void {
    this.el.hidden = false;
    if (kept().agreed) {
      this.show('off');
      void this.listen();
      return;
    }
    // (what an older version of the band kept)
    void caches?.delete(OLD_CACHE).catch(() => false);
    this.show('intro');
    this.demo();
  }

  /** The band is hidden: the microphone goes off. */
  shut(): void {
    this.quiet();
    this.find('.speech-help').hidePopover();
    this.el.hidden = true;
    clearTimeout(this.demoTimer);
  }

  /** Whether a click on the score takes the notes there (`point`), and writes none. */
  get listening(): boolean {
    return this.state === 'on';
  }

  /** Someone points at a place in the score, on a page of it: the notes go there from now on, once what was said before is written. */
  point(page: number, x: number, y: number): void {
    this.turn += 1;
    this.waiting.set(-this.turn, { point: [page, x, y] });
    this.quietSince = this.quietSince && performance.now();
    void this.work();
  }

  /** Another score is shown. */
  scoreChanged(): void {
    this.quiet();
    this.writer.forget();
    if (this.state !== 'intro') this.staff.clear();
    this.undoable();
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
    this.find('.speech-help').innerHTML = `<h2>${texts.help}</h2><p>${texts.helpFree}</p><div class="speech-says">${list(texts.helpNotes, said.notes)}${list(texts.helpMarks, said.marks)}${list(texts.helpCommands, said.commands)}${list(texts.helpScore, said.score)}</div><p>${texts.helpPen}</p>`;
    this.find('.speech-heard').lang = spoken;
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
    this.staff.setOctave(this.first ? null : drawnAt(this.writer.octave));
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
    this.hears('');
    this.feel('listening');
    if (this.first) {
      const why = state === 'reserve' && hasNative();
      this.find('.speech-first h2').textContent = title || texts.introTitle;
      this.find('.speech-first p').textContent = text || texts.introText;
      this.find('[data-do="start"]').textContent = why ? texts.useBrowser : texts.start;
      this.find('[data-do="start"]').hidden = state === 'reserve' && !why;
      this.find('[data-do="again"]').hidden = state !== 'reserve';
      this.hint('');
    } else {
      this.say(title || (on ? texts.listening : texts.off));
      this.hint(text || (on ? texts.listeningHint : texts.offHint), !text || text === texts.playing);
    }
    // (for whoever does not see the band; what is heard and written is told by `work`)
    if (text) this.tell(`${title} ${text}`);
    this.undoable();
    this.penned();
  }
  /** The band is only words and what the staff shows by itself: nothing can be said yet. */
  private get first(): boolean {
    return this.state === 'intro' || this.state === 'reserve';
  }

  /** The pen is in the score while the microphone is on, and until what was said is written. */
  private penned(): void {
    const on = this.state === 'on';
    const there = on || (this.pen.on && (this.waiting.size > 0 || this.working));
    if (there === this.pen.on) return;
    this.pen.show(there);
    this.writing = this.writing
      .then(async () => {
        if (!there) return this.writer.rest();
        await this.writer.begin();
        this.tell(await this.pointed());
      })
      .catch((error: unknown) => console.error('voice:', error));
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
    this.staff.setPlace(place(this.first ? '--beside' : '--mic-at'), place('--middle'), place('--pen'));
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

  /** What it is doing, or what came of what was said, which after a while gives way to listening. */
  private feel(mood: Mood): void {
    clearTimeout(this.moodTimer);
    this.mood = mood;
    this.el.dataset.mood = mood;
    if (this.state === 'on') this.say(this.texts[mood]);
    if (mood === 'listening' || mood === 'thinking' || mood === 'writing') return;
    this.moodTimer = window.setTimeout(
      () => {
        this.hears('');
        this.feel('listening');
      },
      mood === 'done' ? TOLD : TOLD_LONG,
    );
  }

  /** What was heard, with the names of the notes that came of it in bold; the end of it is what is seen of a long one. */
  private hears(text: string, events: string[] = []): void {
    const line = this.find('.speech-heard');
    const inside = line.firstElementChild!;
    const letters = new Set(events.flatMap((event) => (event.startsWith('@') ? [] : [...event.replace(/[@~].*/, '').matchAll(/[A-G]/g)].map(([letter]) => letter))));
    const words = text.split(/(?<=\s)/);
    const pieces = words.map((word, i) => {
      const name = word.trim().replace(/[^\p{L}]/gu, '');
      const letter = this.spoken === 'pt' ? NAMED[name.toLowerCase().normalize('NFC')] : /^[A-G]$/.test(name) ? name : undefined;
      if (!letter || !letters.has(letter)) return word;
      // ("A little run from C to G": the article)
      if (letter === 'A' && word === 'A ' && !/[^.?!\s]\s*$/.test(words[i - 1] ?? '') && !/^(?:sharp|flat|natural|major|minor|and|then|[B-G]\b)/.test(words[i + 1])) return word;
      const strong = document.createElement('b');
      strong.textContent = word;
      return strong;
    });
    inside.replaceChildren(...pieces);
    line.classList.toggle('is-long', (inside as HTMLElement).offsetWidth > line.clientWidth);
    this.el.classList.toggle('has-heard', !!text);
  }

  /** What was written last can be taken back with a press. */
  private undoable(): void {
    this.find('.speech-undo').hidden = this.first || !this.writer.canUndo;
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

  /** The person agrees to be heard: by our recognizer, or by the browser's while ours cannot. */
  private agree(): void {
    if (this.state === 'reserve') this.viaBrowser = true;
    else this.keep({ agreed: true });
    this.staff.clear();
    this.staff.levels = null;
    this.show('off');
    void this.listen();
  }

  /** Our recognizer has no room, or does not answer: the browser's goes on in its place, if the person says so. */
  private away(why: Lost): void {
    const { texts } = this;
    this.lostAt = performance.now();
    const on = this.state === 'on';
    this.quiet();
    this.remote.clear();
    // (what is in the score of a phrase stays; what was only heard of it does not count)
    for (const [id, turn] of this.waiting) {
      if (!('text' in turn)) continue;
      this.staff.sketch(id, []);
      Object.assign(turn, { all: true, fresh: true, text: turn.mine.length ? turn.text : '' });
    }
    void this.work();
    if (this.el.hidden || !on) return;
    if (this.viaBrowser && hasNative()) void this.listen();
    else this.show('reserve', why === 'busy' ? texts.fullTitle : texts.awayTitle, hasNative() ? texts.reserveText : texts.laterText);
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
    if (this.ears.open || this.native.open || this.el.hidden || document.hidden || this.first) return;
    if (this.host.playing()) {
      this.show('off', '', texts.playing);
      this.afterPlaying();
      return;
    }
    this.host.warm();
    // (the browser's opens the microphone by itself, and does not say how loud it is: the strings shake with each word that comes)
    const native = this.viaBrowser && hasNative() && performance.now() - this.lostAt < MEANWHILE;
    this.staff.levels = () => {
      const since = (performance.now() - this.heardAt) / 500;
      const levels = native ? [0.6, 0.7, 0.55, 0.4, 0.3].map((level) => level * Math.max(0, 1 - since)) : this.ears.levels();
      this.loud = Math.max(Math.max(...levels.slice(0, 3)), this.loud * 0.93);
      this.el.style.setProperty('--level', this.loud.toFixed(3));
      return levels;
    };
    if (native) {
      this.native.start(this.spoken);
      this.show('on', '', texts.browserHint);
    } else {
      // (the connection is made while the browser asks for the microphone)
      const ready = this.remote.ready();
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
      void ready.then((why) => {
        if (why && this.ears.open) this.away(why);
      });
    }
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
    this.native.stop();
    this.ears.stop();
    if (this.state !== 'on') return;
    // (what was said last is still being understood: what came of it is told all the same)
    const { mood } = this;
    const heard = this.find('.speech-heard').textContent ?? '';
    this.show('off', '', why);
    if (heard && !why) {
      this.hears(heard);
      this.feel(mood);
    }
  }

  private readonly hidden = (): void => {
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

  /** Someone begins to speak. */
  private begins(): void {
    this.phrase += 1;
    this.waiting.set(this.phrase, { text: '', tail: 0, fresh: false, all: false, mine: [], before: [], far: false, loud: 0, since: performance.now() });
    this.quietSince = 0;
    this.saidSince = performance.now();
  }

  private sound(event: PhraseEvent): void {
    if (event.type === 'start') {
      this.begins();
      return;
    }
    const said = this.waiting.get(this.phrase) as Said | undefined;
    if (event.type === 'resume' || !said) return;
    const over = event.type === 'end' || event.type === 'drop';
    if (over) {
      this.quietSince = performance.now();
      this.saidSince = 0;
    }
    if (event.type === 'drop') {
      this.remote.forget(this.phrase);
      this.said(this.phrase, '', true);
      return;
    }
    if (event.type === 'pause') said.since = performance.now() - event.silent * 1000;
    if (event.type === 'end') Object.assign(said, { loud: event.loud, far: event.far });
    // (someone else, probably: heard when they are done, for the one who dictates may only have moved away)
    if (event.far && !over) return;
    this.remote.hear(this.phrase, event.sound, event.cut, this.spoken, event.type as 'more' | 'pause' | 'end');
  }

  /** What was heard of a phrase so far. */
  private said(id: number, text: string, all: boolean, tail = 0, asks?: Kind): void {
    const turn = this.waiting.get(id);
    if (!turn || !('text' in turn)) return;
    if (text !== turn.text) this.heardAt = performance.now();
    Object.assign(turn, { text, all, tail, asks, fresh: true });
    if (this.native.open) {
      this.saidSince = all ? 0 : this.saidSince;
      this.quietSince = all ? performance.now() : 0;
      if (all) turn.since = performance.now();
    }
    if (text && !turn.far && this.waiting.keys().next().value === id) {
      if (this.mood !== 'writing') this.feel(turn.mine.length ? 'writing' : 'thinking');
      this.hears(text, turn.before);
      this.hint('');
      this.think(true);
    }
    void this.work();
  }

  /** Does what was said, in the order it was said: of the phrase whose turn it is, only the newest of what was heard counts. */
  private async work(): Promise<void> {
    if (this.working) return;
    this.working = true;
    for (let first = this.waiting.entries().next().value; first && (!('text' in first[1]) || first[1].fresh); first = this.waiting.entries().next().value) {
      const [id, turn] = first;
      this.writing = this.writing.then(() => this.take(id, turn)).catch((error: unknown) => console.error('voice:', error));
      await this.writing;
    }
    this.working = false;
    this.undoable();
    if (this.waiting.size) return;
    this.think(false);
    this.penned();
  }

  private async take(id: number, turn: Turn): Promise<void> {
    const { writer, spoken, texts } = this;
    if (!('text' in turn)) {
      this.waiting.delete(id);
      if ('point' in turn) {
        if (await writer.point(...turn.point)) this.announce(await this.pointed());
      } else if ('octave' in turn) {
        if (this.asking === turn.octave) this.asking = null;
        writer.work(turn.octave);
      } else if (await writer.write(['@undo'])) {
        this.hears('');
        this.feel('listening');
        this.announce(texts.undone);
      }
      return;
    }
    const { text, all } = turn;
    turn.fresh = false;
    if (all) this.waiting.delete(id);
    const { duration, dots } = writer.length;
    turn.about ??= { written: writer.written(), octave: writer.octave, length: `${duration}${dots ? '.' : ''}`, wrong: performance.now() - this.wrongAt < STILL };
    const rules = follow(text, spoken, turn.about, turn.mine, all);
    let step = all ? decide(rules, turn.asks, text, spoken, turn.about) : rules;
    // (of someone farther away, only what is sure)
    const far = turn.far && !turn.mine.length;
    if (far && (step.doubt || step.lost)) step = { ...step, notes: [], then: [], doubt: false, lost: false };
    const notes = all ? step.notes : settled(step.notes, turn.before, text, turn.tail, spoken);
    turn.before = step.notes;
    const [before, track] = (turn.from ??= [writer.octave, writer.track]);
    const isNote = (event: string): boolean => !event.startsWith('@');
    // In pencil at once; in ink those that will not change
    let same = 0;
    while (same < turn.mine.length && turn.mine[same] === step.notes[same]) same += 1;
    const many = step.notes.filter(isNote).length + step.then.filter(isNote).length;
    const seen = !many || this.staff.expect(many);
    this.staff.sketch(id, writer.sketch(step.notes.slice(same)));
    this.inking = id;
    this.notes = [];
    this.spots = [];
    this.phraseIn = new Promise((done) => (this.phraseIsIn = done));
    const landed = this.phraseIsIn;
    let did = true;
    if (notes.length || turn.mine.length) did = await writer.live(id, notes);
    turn.mine = notes;
    const inScore = writer.words(id);
    let refused = writer.refused;
    if (step.then.length) {
      this.staff.sketch(id, []);
      did = await writer.write(step.then);
      refused ||= writer.refused;
    }
    const places = placesOf(this.spots, this.host.pages).catch(() => []);
    if (!all) {
      void places.then(landed);
      if (notes.some(isNote)) {
        performance.mark('voice-live', { detail: notes.length });
        if (this.mood === 'thinking') this.feel('writing');
      }
      if (text) this.hears(text, step.notes);
      return;
    }
    landed(await places);
    this.staff.sketch(id, []);
    if (text) this.wrongAt = step.wrong ? performance.now() : -STILL;
    const events = [...step.notes, ...step.then];
    // ("the same again", after a key or more measures: that is what is told)
    if (did && events[0] === '@repeat') events.splice(0, 1, ...writer.repeated);
    this.ears.judge(turn.loud, events.length > 0);
    this.strays = events.length ? 0 : this.strays + 1;
    if (events.length) this.didAt = performance.now();
    // (for whoever measures it: from the end of the voice to all of it in the score)
    if (events.length) performance.measure('voice', { start: turn.since, detail: { asked: [...this.remote.took] } });
    // (someone goes on speaking: the band is theirs already)
    const next = [...this.waiting.values()].some((one) => 'text' in one && one.text);
    if (!events.length) {
      // (a word or two after what was just done, as "..., please", is the end of it: what it did stays told)
      const rest = !step.lost && performance.now() - this.didAt < TRAILS && text.split(/\s+/).length <= 3;
      if ((this.strays >= STRAYS && this.noisy(true)) || far || !text || next || rest) {
        if (!next) this.feel('listening');
        return;
      }
      this.feel(step.lost ? 'unsure' : 'listening');
      this.announce(step.lost ? texts.unsureHint : texts.nothing);
      return;
    }
    this.hears(text, events);
    // (another staff, voice or measure: the pen says which)
    const place = did && (track !== writer.track || events.some((event) => event.startsWith('@goto'))) ? await this.pointed() : '';
    const said = writer.sketch(step.notes).map(({ word }) => word);
    const words = inScore.length === said.length ? inScore : said;
    const wrote = step.then.length ? [...words, ...this.notes.slice(words.length)] : words;
    if (!did || refused) {
      this.feel('cannot');
      this.announce(this.refusal(refused));
      return;
    }
    this.feel(step.doubt ? 'doubt' : 'done');
    // ("Tempo: a little faster. Is that right?")
    const announce = (line: string): void => this.announce(step.doubt ? `${line} ${texts.isIt}` : line);
    // ("I wrote E (half). Is that right?": the note was there, and it is its length that changed)
    const length = texts.lengths[Number(/^@fix:(\d+)/.exec(step.then[0] ?? '')?.[1])];
    if (step.doubt && wrote.length) this.announce(filled(texts.doubtHint, { notes: wrote.join(', ') + (length ? ` (${length})` : '') }));
    else if (wrote.length) {
      // (the words are under the notes already: the line teaches what to say next, the first times)
      this.tell(filled(/^@(?:fix|set|mark)/.test(step.then[0] ?? '') ? texts.fixed : texts.wrote, { notes: wrote.join(', ') }));
      // (a note of another octave: the next phrase goes back to the one worked in)
      const { at, octave } = writer;
      const stay = at !== octave && sayings(spoken).octaves[octaveSaid(at, spoken) - 1];
      const taught = kept().taught ?? 0;
      const tip = stay ? filled(texts.octaveStay, { say: stay }) : taught < texts.tips.length ? filled(texts.tips[taught], sayings(spoken).say) : '';
      if (tip && !stay) this.keep({ taught: taught + 1 });
      // (a phrase longer than the staff, as on a phone: its words are read here)
      if (!seen) this.hint(wrote.join(' '), false, 4000, tip);
      else if (tip) this.hint(tip, false, 7000);
    } else if (place) {
      // (the place is beside the pen: the line says what it does not)
      const more = [
        before === writer.octave ? '' : filled(texts.octaveNow, octaveEnds(writer.octave, spoken)),
        events.some((event) => event.startsWith('@duration:')) ? filled(texts.lengthNow, { length: this.find('.speech-length').textContent ?? '' }) : '',
      ].filter(Boolean).join(' ');
      this.hint([more || place, step.doubt && texts.isIt].filter(Boolean).join(' '), false);
      this.tell([more ? `${place}. ${more}` : place, step.doubt && texts.isIt].filter(Boolean).join(' '));
    } else if (writer.octave !== before || events[0].startsWith('@octave:')) announce(filled(texts.octaveNow, octaveEnds(writer.octave, spoken)));
    else if (events.at(-1)!.startsWith('@duration:') || events[0].startsWith('@fix')) {
      // (its sign lights up: that is what was understood)
      const sign = this.find('.speech-length');
      announce(filled(texts.lengthNow, { length: sign.textContent ?? '' }));
      sign.classList.remove('is-new');
      void sign.offsetWidth;
      sign.classList.add('is-new');
    } else if (events[0] === '@undo') announce(texts.undone);
    else if (/^@(?:staff|part|voice):/.test(events[0])) announce(await this.pointed());
    else if (events[0].startsWith('@drop')) announce(writer.dropped > 1 ? filled(texts.droppedMany, { many: String(writer.dropped) }) : texts.dropped);
    else if (events[0] === '@flip') announce(texts.flipped);
    else if (/^@(?:key|time|tempo|dynamic|measures):/.test(events[0])) announce(this.ofScore(events[0]));
    else if (events[0] === '@up' || events[0] === '@down') announce(events[0] === '@up' ? texts.up : texts.down);
  }

  /** What was done to the score itself. */
  private ofScore(event: string): string {
    const { texts } = this;
    const [, what, value] = event.split(/[@:]/);
    const said = { key: texts.keyNow, time: texts.timeNow, tempo: texts.tempoNow, dynamic: texts.dynamicNow, measures: texts.measuresAdded }[what]!;
    return filled(said, { what: what === 'key' ? texts.keySigns(Number(value)) : value === '+' ? texts.faster : value === '-' ? texts.slower : value });
  }

  /** Why what was asked for was not done, by the writer's event for it. */
  private refusal(event: string): string {
    const { texts } = this;
    if (event.startsWith('@goto')) return texts.noMeasure;
    if (event.startsWith('@staff')) return texts.noHand;
    if (event === '@percussion') return texts.noNames;
    if (event.startsWith('@cannot:')) return filled(texts.notYet, { what: texts.things[event.slice(8)] ?? '' });
    if (event.startsWith('@part')) return /[+-]$/.test(event) ? texts.noOther : texts.noInstrument;
    return texts.notDone;
  }

  /** When what was asked for was last done. */
  private didAt = -TRAILS;

  /** When someone said that the last note is wrong, and nothing else. */
  private wrongAt = -STILL;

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
