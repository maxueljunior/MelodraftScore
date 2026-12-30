// "Play and write" (item L71 of docs/LEVE.md): a MIDI keyboard played with the metronome, and what it plays goes in the
// score by itself, measure by measure, with the durations played. A measure clicked starts it: the count, then each key
// is drawn where it falls as it goes down, and when the measure ends its notes are written with their figures
// (liveRhythm.ts reads them, liveFigures.ts splits them, liveWrite.ts writes them). When it stops, all the measures
// become one change, for one Undo.
//
// The clock is the page's, which the MIDI messages come with, so what makes the page busy moves no note.
import './live.css';
import type { MidiDevices } from '../midiDevices';
import type { ScoreView } from '../scoreView';
import { LiveClick, type Tap } from './liveClick';
import { beatOf, figures, readBeat, type Meter, type Op } from './liveFigures';
import { LiveLayer } from './liveLayer';
import { LivePanel, type LiveSettings } from './livePanel';
import { Rhythm, WAIT_MS, type Key } from './liveRhythm';
import { lt } from './liveTexts';
import { AHEAD, PAGE, placeOf, readBars, SOUNDS, transposeOf, WHERE, WRITE_LIVE, type LiveBar, type LiveStaff } from './liveWrite';

export interface LiveHost {
  view: ScoreView;
  desk: HTMLElement;
  /** Where the panel goes, over the score's foot */
  app: HTMLElement;
  midi: MidiDevices;
  run(source: string): Promise<unknown>;
  /** The state of Undo's list, and back to it */
  steps(): Promise<number>;
  undoTo(index: number): Promise<void>;
  undo(): void;
  /** The keys heard, as the app plays them */
  sound(messages: number[]): void;
  /** What plays stops */
  quiet(): void;
  /** Preferences: a key is the note written, not the one that sounds */
  written(): boolean;
  sink(): string;
  /** Why nothing can be played now: a part shown, not the score */
  blocked(): boolean;
  tell(text: string): void;
  close(): void;
  /** The mode is off */
  over(): void;
}

interface Raw {
  pitch: number;
  on: number;
  /** When the finger let go, and when the sound ended (later, with the pedal) */
  up: number | null;
  off: number | null;
  staff: number;
  /** Held into the measure being read */
  over: boolean;
}
type Played = Key & { raw: Raw };
interface Going {
  bar: LiveBar;
  meter: Meter;
  start: number;
  /** Milliseconds for a tick */
  ms: number;
}
type State = 'off' | 'idle' | 'getting' | 'count' | 'play' | 'ending';

const KEPT = 'leve-live';
const FIRST: LiveSettings = { bpm: null, count: 1, two: true, split: 60, least: 16, triplets: true, click: true, hear: true, delay: 0 };
function keptSettings(): LiveSettings {
  try {
    return { ...FIRST, ...(JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Partial<LiveSettings>) };
  } catch {
    return { ...FIRST };
  }
}
/** Measures looked at ahead of the one played */
const LOOK_AHEAD = 4;
const PEDAL = 64;

export class LiveMode {
  private state: State = 'off';
  readonly settings = keptSettings();
  private readonly host: LiveHost;
  private readonly click = new LiveClick();
  private readonly layer: LiveLayer;
  private readonly panel: LivePanel;
  private readonly off: (() => void)[] = [];
  private timer = 0;

  // What is played now
  private staves: number[] = [];
  private semis = new Map<number, number>();
  private plan: LiveBar[] = [];
  /** The measures begun and not written yet; the last one is being played */
  private going: Going[] = [];
  private taps: Tap[] = [];
  private pool: Raw[] = [];
  private pedal = false;
  private rhythm = new Rhythm({ least: 16, triplets: true });
  private last: (number | null)[] = [];
  private written: { ops: Op[]; tick: number; number: number }[] = [];
  private steps = 0;
  private startIndex = 0;
  private writing: Promise<void> = Promise.resolve();
  private failed: string[] = [];
  /** Where Start begins: the measure clicked, or the one it stopped in */
  private next: { bar: LiveBar; staff: number } | null = null;
  private pages = new Map<number, Promise<LiveBar[] | null>>();
  private hover: { x: number; y: number } | null = null;
  private askedSplit = false;
  private stopping: Promise<void> = Promise.resolve();
  /** The mode is being turned off: its panel is gone, and what is said is said by the app */
  private leaving = false;

  constructor(host: LiveHost) {
    this.host = host;
    this.layer = new LiveLayer(host.view);
    this.panel = new LivePanel(this.settings, {
      set: (change) => this.set(change),
      start: () => void this.startNext(),
      stop: () => void this.stop('click'),
      close: () => host.close(),
      splitByKey: (on) => (this.askedSplit = on),
      connect: () => void this.connect(),
    });
    host.app.append(this.panel.el);
  }

  // --- On and off

  async begin(): Promise<void> {
    this.state = 'idle';
    this.host.app.setAttribute('data-live', '');
    const { desk, view, midi } = this.host;
    const on = <K extends keyof WindowEventMap>(target: EventTarget, name: K | string, run: (event: never) => void, options: AddEventListenerOptions = {}): void => {
      target.addEventListener(name, run as EventListener, options);
      this.off.push(() => target.removeEventListener(name, run as EventListener, options));
    };
    on(window, 'pointerdown', (event: PointerEvent) => this.pressed(event), { capture: true });
    for (const name of ['pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu']) {
      on(desk, name, (event: MouseEvent) => {
        if (this.onPages(event)) event.stopPropagation();
        if (name === 'contextmenu' && this.onPages(event)) event.preventDefault();
      }, { capture: true });
    }
    on(desk, 'pointermove', (event: PointerEvent) => {
      if (this.onPages(event)) event.stopPropagation();
      this.hover = { x: event.clientX, y: event.clientY };
      void this.hovered();
    }, { capture: true });
    on(desk, 'pointerleave', () => {
      this.hover = null;
      this.aim();
    });
    on(window, 'keydown', (event: KeyboardEvent) => this.key(event), { capture: true });
    on(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.stop('hidden');
    });
    this.off.push(midi.onChange(() => this.devices()));
    this.off.push(
      view.watch((change) => {
        if (change.kind !== 'layout') this.pages.clear();
        if (change.kind === 'show' || change.kind === 'layout') this.layer.place();
      }),
    );
    // (Firefox does not tell of a keyboard unplugged)
    const looking = window.setInterval(() => midi.look(), 1000);
    this.off.push(() => clearInterval(looking));
    this.devices();
    if (this.host.blocked()) this.panel.say(lt('part'), true);
    else await this.first();
    // (the pointer may be over a measure already)
    void this.hovered();
    if (!this.leaving) await this.connect();
  }

  /** Off: what was played stays, as when it stops */
  async end(): Promise<void> {
    if (this.state === 'off') return;
    this.leaving = true;
    this.off.splice(0).forEach((stop) => stop());
    const stopping = this.stop('click');
    this.panel.el.remove();
    this.host.app.removeAttribute('data-live');
    await stopping;
    this.state = 'off';
    this.host.midi.leaveInput();
    this.click.close();
    this.layer.remove();
    this.host.over();
  }

  private async connect(): Promise<void> {
    const { midi } = this.host;
    if (midi.state !== 'granted') await midi.request();
    midi.look();
    this.devices();
  }

  private devices(): void {
    this.host.midi.takeAnInput();
    const name = this.host.midi.inputName();
    this.panel.device(this.host.midi.state, name);
    if (!name && (this.state === 'count' || this.state === 'play' || this.state === 'getting')) void this.stop('unplugged');
  }

  private set(change: Partial<LiveSettings>): void {
    Object.assign(this.settings, change);
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.settings));
    } catch {
      // (a private window keeps nothing)
    }
    this.panel.show(this.settings);
    this.aim();
  }

  /** Where Start begins with nothing clicked: the selection's measure, or the first one */
  private async first(): Promise<void> {
    const at = (await this.host.run(WHERE)) as [number, number] | null;
    const bars = readBars(await this.host.run(AHEAD(Array.isArray(at) ? at[0] : 0, 1, null)));
    if (this.state !== 'idle' || !bars?.[0]) return;
    const bar = bars[0];
    const staff = bar.staves.find((s) => s.staff === (Array.isArray(at) ? at[1] : 0)) ?? bar.staves[0];
    if (staff) this.to({ bar, staff: staff.staff });
  }

  private to(next: { bar: LiveBar; staff: number }): void {
    this.next = next;
    this.panel.ready(next.bar.number, this.beats(next.bar));
    this.aim();
  }

  /** The beats of a minute, by the measure's own beat */
  private beats(bar: LiveBar): number {
    return Math.round((bar.tempo * 480) / beatOf(bar));
  }

  // --- The measure pointed at

  private onPages(event: Event): boolean {
    const target = event.target as Element | null;
    return !!target?.closest('.desk') && !target.closest('button, input, select, a, .live-panel') && !!this.host.view.pointAt((event as MouseEvent).clientX, (event as MouseEvent).clientY);
  }

  private barsOf(page: number): Promise<LiveBar[] | null> {
    let asked = this.pages.get(page);
    if (!asked) {
      asked = this.host.run(PAGE(page)).then(readBars, () => null);
      this.pages.set(page, asked);
      void asked.then((bars) => !bars && this.pages.delete(page));
    }
    return asked;
  }

  /** For the browser test: a page's measures on the screen */
  async where(page: number): Promise<{ number: number; left: number; right: number; y: number }[]> {
    const bars = (await this.barsOf(page)) ?? [];
    return bars.flatMap((bar) => {
      const [staff] = bar.staves;
      const a = this.host.view.clientOf(page, bar.x0, staff.y + 2 * staff.sp);
      const b = this.host.view.clientOf(page, bar.x1, 0);
      return a && b ? [{ number: bar.number, left: a.x, right: b.x, y: a.y }] : [];
    });
  }

  private async at(x: number, y: number): Promise<{ bar: LiveBar; staff: number } | null> {
    const point = this.host.view.pointAt(x, y);
    const bars = point && (await this.barsOf(point.page));
    if (!point || !bars) return null;
    let best: { bar: LiveBar; staff: number } | null = null;
    let near = Infinity;
    for (const bar of bars) {
      if (point.x < bar.x0 || point.x > bar.x1) continue;
      for (const s of bar.staves) {
        const away = Math.max(s.y - point.y, point.y - s.y - 4 * s.sp, 0);
        if (away < near && away < 5 * s.sp) [best, near] = [{ bar, staff: s.staff }, away];
      }
    }
    return best;
  }

  private async hovered(): Promise<void> {
    if (this.state !== 'idle' || !this.hover) return;
    const { x, y } = this.hover;
    const found = await this.at(x, y);
    if (this.state !== 'idle' || this.hover?.x !== x || this.hover.y !== y) return;
    this.aim(found);
  }

  /** The frame on the measure that would start */
  private aim(at: { bar: LiveBar; staff: number } | null = null): void {
    if (this.state !== 'idle') return;
    const shown = at ?? this.next;
    if (!shown) return this.layer.frame(null, []);
    const staves = this.stavesFor(shown.bar, shown.staff);
    this.layer.frame(shown.bar, staves, at ? 'aim' : 'next');
    const why = staves.find((s) => s.no)?.no;
    this.panel.note(at && why ? lt(`no_${why}`) : at && staves.some((s) => s.full) ? lt('full') : '');
  }

  /** The staves that are played into: the two of a piano, or the one pointed at */
  private stavesFor(bar: LiveBar, staff: number): LiveStaff[] {
    const one = bar.staves.filter((s) => s.staff === staff);
    const mine = one[0];
    if (!mine || !this.settings.two || mine.count < 2 || staff > mine.part + 1) return one;
    const two = bar.staves.filter((s) => s.staff === mine.part || s.staff === mine.part + 1);
    return two.length === 2 && !two.some((s) => s.no) ? two : one;
  }

  // --- Starting

  private async startNext(): Promise<void> {
    if (this.state !== 'idle') return;
    if (this.host.blocked()) return this.panel.say(lt('part'), true);
    if (!this.next) return;
    // (the score may have changed since)
    this.click.open(this.host.sink());
    const bars = readBars(await this.host.run(AHEAD(this.next.bar.tick, 1, null)));
    if (this.state === 'idle' && bars?.[0]) await this.start(bars[0], this.next.staff);
  }

  private pressed(event: PointerEvent): void {
    const { state } = this;
    if (state === 'off' || state === 'ending') return;
    if (state !== 'idle') {
      if ((event.target as Element | null)?.closest('.live-stop')) return;
      // A click anywhere stops; on the score or the panel, it does nothing more
      if (this.onPages(event) || this.panel.el.contains(event.target as Node)) {
        event.preventDefault();
        event.stopPropagation();
      }
      void this.stop('click');
      return;
    }
    if (!this.onPages(event)) return;
    event.stopPropagation();
    if (event.button !== 0) return;
    // (the sound starts only inside the click)
    this.click.open(this.host.sink());
    void this.at(event.clientX, event.clientY).then((found) => {
      if (this.host.blocked()) this.panel.say(lt('part'), true);
      else if (found && this.state === 'idle') void this.start(found.bar, found.staff);
    });
  }

  private key(event: KeyboardEvent): void {
    const { state } = this;
    if (state === 'idle') {
      if (event.key === 'Escape' && !(event.target as Element | null)?.closest('input, select')) {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.host.close();
      }
      return;
    }
    if (state === 'off' || state === 'ending' || event.key === 'Tab' || /^F\d/.test(event.key) || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const undo = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z';
    if (['Escape', ' ', 'Enter'].includes(event.key) || undo) void this.stop('click').then(() => undo && this.host.undo());
  }

  private async start(bar: LiveBar, staff: number): Promise<void> {
    const { host, settings } = this;
    const staves = this.stavesFor(bar, staff);
    const why = host.blocked() ? lt('part') : !host.midi.inputName() ? this.panel.noDevice(host.midi.state) : staves.find((s) => s.no) ? lt(`no_${staves.find((s) => s.no)!.no as 'tab'}`) : '';
    if (why || !staves.length) {
      this.panel.say(why, true);
      return;
    }
    this.next = { bar, staff };
    this.state = 'getting';
    this.panel.playing(bar.number, 'getting');
    this.staves = staves.map((s) => s.staff);
    this.layer.frame(bar, staves, 'play');
    if (staves.some((s) => s.full)) this.panel.note(lt('full'));
    host.quiet();
    this.pool = [];
    this.pedal = false;
    this.going = [];
    this.written = [];
    this.failed = [];
    this.steps = 0;
    this.last = staves.map(() => null);
    this.rhythm = new Rhythm({ least: settings.least, triplets: settings.triplets });
    try {
      const bars = readBars(await host.run(AHEAD(bar.tick, LOOK_AHEAD, this.staves)));
      const sounds = (await host.run(SOUNDS(this.staves, bar.tick))) as number[][] | null;
      this.semis = new Map(staves.map((s, i) => [s.staff, sounds?.[i] ? transposeOf(sounds[i], s.clef) : 0]));
      this.startIndex = await host.steps();
      if (!bars?.length) throw new Error('no measures');
      this.plan = bars;
      if (bars.length < LOOK_AHEAD) await this.grow();
    } catch (error) {
      console.error('live:', error);
      this.failed.push(String(bar.number));
      if (this.state === 'getting') await this.stop('failed');
      return;
    }
    // (stopped meanwhile)
    if ((this.state as State) !== 'getting') return;
    this.count();
  }

  /** The score gets measures after its last one, before the playing comes there */
  private async grow(): Promise<void> {
    const last = this.plan[this.plan.length - 1];
    if (!last?.last) return;
    const answer = (await this.host.run(WRITE_LIVE([], last.tick + last.ticks * LOOK_AHEAD))) as { ok?: boolean } | null;
    if (answer?.ok) this.steps += 1;
    await this.look(this.plan[0].tick);
  }

  /** The measures from here on as they are on the page now */
  private async look(tick: number): Promise<void> {
    const bars = readBars(await this.host.run(AHEAD(tick, LOOK_AHEAD, this.staves)));
    if (!bars?.length) return;
    this.plan = bars;
    for (const one of this.going) {
      const now = bars.find((b) => b.tick === one.bar.tick);
      if (now) one.bar = now;
    }
    const at = this.going[this.going.length - 1];
    if (at) this.draw(at);
  }

  private going_(bar: LiveBar, start: number): Going {
    const meter = { ticks: bar.ticks, num: bar.num, den: bar.den };
    const own = this.settings.bpm;
    return { bar, meter, start, ms: own ? 60000 / (own * beatOf(meter)) : 60000 / (bar.tempo * 480) };
  }

  /** The clicks of a measure from `from`, `ticks` long, whose first beat is `first` ticks before it */
  private beat({ meter, ms }: Going, from: number, ticks: number, first = 0): void {
    if (!this.settings.click && this.state !== 'count') return;
    const beat = beatOf(meter);
    const step = beat === 720 ? 240 : beat;
    for (let tick = Math.ceil(first / step) * step; tick < first + ticks; tick += step) {
      this.taps.push({ at: from + (tick - first) * ms, weight: tick === 0 ? 2 : tick % beat ? 0 : 1 });
    }
  }

  private count(): void {
    const { settings } = this;
    this.state = 'count';
    const one = this.going_(this.plan[0], 0);
    const nominal = (1920 * one.meter.num) / one.meter.den;
    // (a pickup comes after what its measure lacks)
    const lacks = Math.max(0, nominal - one.meter.ticks);
    const begin = performance.now() + 350;
    one.start = begin + (settings.count * nominal + lacks) * one.ms;
    this.taps = [];
    for (let n = 0; n < settings.count; n += 1) this.beat(one, begin + n * nominal * one.ms, nominal);
    if (lacks) this.beat(one, begin + settings.count * nominal * one.ms, lacks);
    this.going = [one];
    this.beat(one, one.start, one.meter.ticks, lacks);
    this.beating = null;
    this.layer.el.dataset.start = String(one.start);
    this.layer.el.dataset.tick = String(one.ms);
    this.panel.playing(one.bar.number, 'count');
    this.draw(one);
    this.host.view.showRect(...this.layer.room(one.bar));
    this.timer = window.setInterval(() => this.turn(), 20);
    this.turn();
  }

  private beating: { at: number; of: number; count: boolean } | null = null;
  /** The clock's turn: the clicks to give, the beat to show, the measures that end */
  private turn(): void {
    const now = performance.now();
    this.taps.splice(0, this.click.give(this.taps, now));
    let at = this.going[this.going.length - 1];
    if (this.state === 'count' && now >= at.start) {
      this.state = 'play';
      this.panel.playing(at.bar.number, 'play');
    }
    while (this.state === 'play' && now >= at.start + at.meter.ticks * at.ms) at = this.advance(at);
    this.showBeat(at, now);
    while (this.going.length > 1 && now >= this.going[1].start + WAIT_MS) this.close(this.going.shift()!, this.going[0]);
  }

  private showBeat(at: Going, now: number): void {
    const beat = beatOf(at.meter);
    const of = Math.max(1, Math.round((1920 * at.meter.num) / at.meter.den / beat));
    const passed = Math.floor((now - at.start) / (beat * at.ms) + 1e-6);
    const count = passed < 0;
    const lacks = Math.round(((1920 * at.meter.num) / at.meter.den - at.meter.ticks) / beat);
    const n = (((passed + Math.max(0, lacks)) % of) + of) % of;
    if (this.beating && this.beating.at === n && this.beating.count === count) return;
    this.beating = { at: n, of, count };
    this.panel.beat(n, of, count ? Math.ceil(-passed) : 0);
    this.layer.beat(count ? n + 1 : 0);
  }

  /** The next measure begins */
  private advance(from: Going): Going {
    const tick = from.bar.tick + from.bar.ticks;
    const start = from.start + from.meter.ticks * from.ms;
    // (one the engine has not told of yet goes on as the one before, with no place on the page)
    const bar = this.plan.find((b) => b.tick === tick) ?? { ...from.bar, tick, ticks: (1920 * from.bar.num) / from.bar.den, number: from.bar.number + 1, page: -1 };
    const to = this.going_(bar, start);
    this.going.push(to);
    this.beat(to, start, to.meter.ticks);
    this.panel.playing(bar.number, 'play');
    this.layer.el.dataset.start = String(start);
    this.draw(to);
    if (bar.page >= 0) this.host.view.showRect(...this.layer.room(bar));
    if (this.plan.length && this.plan[this.plan.length - 1].last && this.plan[this.plan.length - 1].tick <= tick + 2 * bar.ticks) this.queue(() => this.grow());
    return to;
  }

  // --- The keys

  /** A message of the keyboard; true when it goes no further */
  take(packed: number, time: number): boolean {
    const now = performance.now();
    const at = (Number.isFinite(time) && time > 0 && Math.abs(now - time) < 1500 ? time : now) - this.settings.delay;
    const kind = packed & 0xf0;
    const pitch = (packed >>> 8) & 0x7f;
    const value = (packed >>> 16) & 0x7f;
    if (this.settings.hear) this.host.sound([packed]);
    if (kind === 0x90 && value) this.down(pitch, at);
    else if (kind === 0x80 || kind === 0x90) this.up(pitch, at);
    else if (kind === 0xb0 && pitch === PEDAL) {
      this.pedal = value >= 64;
      if (!this.pedal) for (const raw of this.pool) if (raw.up !== null) raw.off ??= at;
    }
    return true;
  }

  private down(key: number, at: number): void {
    if (this.askedSplit && this.state === 'idle') {
      this.askedSplit = false;
      this.set({ split: key });
      this.panel.splitDone();
      return;
    }
    this.panel.heard();
    if (this.state !== 'count' && this.state !== 'play') return;
    const one = this.going[this.going.length - 1];
    // (keys tried in the count are not the music; one a little before the first beat is)
    if (at < one.start - 0.5 * readBeat(one.meter) * one.ms && this.state === 'count') return;
    const staff = this.staves.length > 1 && key < this.settings.split ? 1 : 0;
    const semis = this.host.written() ? (this.semis.get(this.staves[staff]) ?? 0) : 0;
    const pitch = key + semis;
    if (pitch < 0 || pitch > 127) return;
    // What the pedal held ends where something else begins
    for (const raw of this.pool) if (raw.off === null && raw.staff === staff && (raw.up !== null || raw.pitch === pitch)) raw.off = at;
    this.pool.push({ pitch, on: at, up: null, off: null, staff, over: false });
    this.draw(one);
  }

  private up(key: number, at: number): void {
    for (const raw of this.pool) {
      const semis = this.host.written() ? (this.semis.get(this.staves[raw.staff]) ?? 0) : 0;
      if (raw.up !== null || raw.pitch !== key + semis) continue;
      raw.up = at;
      if (!this.pedal) raw.off = at;
    }
  }

  /** What is played in the measure now, over the page: the measure's own notes give place as the first key goes down */
  private draw(one: Going): void {
    if (one.bar.page < 0) return;
    const heads = this.pool.flatMap((raw) => {
      const tick = raw.over ? 0 : (raw.on - one.start) / one.ms;
      const staff = one.bar.staves.find((s) => s.staff === this.staves[raw.staff]);
      if (!staff || tick >= one.meter.ticks || (tick < -0.5 * readBeat(one.meter) && !raw.over)) return [];
      const spot = placeOf(raw.pitch - (this.semis.get(staff.staff) ?? 0), staff.key, staff.clef);
      return [{ staff, at: Math.max(0, tick) / one.meter.ticks, ...spot }];
    });
    this.layer.frame(one.bar, one.bar.staves, this.state === 'count' ? 'count' : 'play');
    this.layer.heads(one.bar, heads);
  }

  // --- Writing

  private keysFor(one: Going): Played[] {
    const t = (time: number): number => (time - one.start) / one.ms;
    return this.pool.map((raw) => ({ raw, pitch: raw.pitch, staff: raw.staff, on: raw.over ? -Infinity : t(raw.on), off: raw.off === null ? null : t(raw.off) }));
  }

  /** A measure that ended is read and written */
  private close(one: Going, next: Going | null, until?: number): void {
    const { bar, meter, ms } = one;
    const beat = readBeat(meter);
    const keys = this.keysFor(one);
    // (a page that was busy may come here with keys of much later: they are not this measure's)
    const later = keys.filter((key) => key.on >= meter.ticks + beat);
    const read = this.rhythm.read(keys.filter((key) => !later.includes(key)), { ticks: meter.ticks, beat, ms }, this.staves.length);
    this.pool = [...(read.next as Played[]).map((key) => Object.assign(key.raw, { over: key.on === -Infinity })), ...later.map((key) => key.raw)];
    const ops: Op[] = [];
    this.staves.forEach((staff, i) => {
      const sounds = read.staves[i];
      if (!sounds.length) return void (this.last[i] = null);
      const end = sounds[sounds.length - 1];
      const to = until === undefined ? meter.ticks : Math.min(meter.ticks, Math.ceil((end.at + end.ticks) / beat) * beat);
      const made = figures(staff, bar.tick, sounds, read.thirds[i], meter, to, this.last[i]);
      ops.push(...made.ops);
      this.last[i] = made.last;
    });
    if (next) this.draw(next);
    if (!ops.length) return;
    this.layer.wait(bar);
    this.queue(async () => {
      const began = performance.now();
      const answer = (await this.host.run(WRITE_LIVE(ops, bar.tick))) as { ok?: boolean; failed?: string } | null;
      if (answer?.ok) {
        this.steps += 1;
        this.written.push({ ops, tick: bar.tick, number: bar.number });
        this.layer.el.dataset.written = String(this.written.length);
        // (tools/leve/tocar/atraso.mjs)
        this.layer.el.dataset.took = `${this.layer.el.dataset.took ?? ''} ${Math.round(performance.now() - began)}`;
      } else {
        console.error('live: measure', bar.number, answer?.failed);
        this.failed.push(String(bar.number));
      }
      if (this.state === 'play' && this.going[0]) await this.look(this.going[0].bar.tick);
      this.layer.waited(bar);
    });
  }

  private queue(work: () => Promise<void>): void {
    this.writing = this.writing.then(work).catch((error: unknown) => console.error('live:', error));
  }

  // --- Stopping

  /** It is counting, being played or being written */
  get busy(): boolean {
    return this.state !== 'idle' && this.state !== 'off';
  }

  /** Resolves when all that was played is in the score, also when it was stopping already */
  stop(why: 'click' | 'unplugged' | 'hidden' | 'failed'): Promise<void> {
    if (this.busy && this.state !== 'ending') this.stopping = this.stopNow(why);
    return this.stopping;
  }

  private async stopNow(why: 'click' | 'unplugged' | 'hidden' | 'failed'): Promise<void> {
    const { state } = this;
    const now = performance.now();
    this.state = 'ending';
    clearInterval(this.timer);
    this.taps = [];
    this.click.hush();
    this.panel.playing(this.going[this.going.length - 1]?.bar.number ?? 0, 'ending');
    let last: LiveBar | null = null;
    if (state === 'play') {
      for (const raw of this.pool) raw.off ??= Math.max(now, raw.on + 1);
      while (this.going.length) {
        const one = this.going.shift()!;
        const next = this.going[0] ?? null;
        last = one.bar;
        this.close(one, next, next ? undefined : (now - one.start) / one.ms);
      }
    }
    await this.writing;
    await this.together();
    this.layer.clear();
    for (const name of ['start', 'tick', 'written', 'took']) delete this.layer.el.dataset[name];
    this.going = [];
    this.pool = [];
    this.pages.clear();
    this.state = 'idle';
    const { written, failed } = this;
    const said =
      (why === 'unplugged' ? `${lt('unplugged')} ` : why === 'hidden' ? `${lt('hidden')} ` : '') +
      (failed.length ? lt('failed', failed.join(', ')) : written.length ? (written.length === 1 ? lt('done1') : lt('done', written.length)) : why === 'click' && state !== 'play' ? '' : lt('nothing'));
    this.panel.idle();
    if (said.trim()) {
      if (this.leaving) this.host.tell(said.trim());
      else this.panel.say(said.trim(), !!failed.length || why === 'unplugged');
    }
    if (!this.leaving && (last || this.next)) {
      const at = readBars(await this.host.run(AHEAD(Math.max(0, last?.tick ?? this.next!.bar.tick), 1, null)))?.[0];
      if (at && this.next && this.state === 'idle') this.to({ bar: at, staff: this.next.staff });
    }
  }

  /** The measures written one by one become one change; the measures added for playing that nothing was played in go */
  private async together(): Promise<void> {
    if (this.steps < 2 && !(this.steps && !this.written.length)) return;
    try {
      await this.host.undoTo(this.startIndex);
      if (!this.written.length) return;
      const all = this.written.flatMap(({ ops }) => ops);
      const answer = (await this.host.run(WRITE_LIVE(all, this.written[this.written.length - 1].tick))) as { ok?: boolean; failed?: string } | null;
      if (answer?.ok) return;
      console.error('live: together', answer?.failed);
      // (each by itself, as they were)
      for (const { ops, tick } of this.written) await this.host.run(WRITE_LIVE(ops, tick));
    } catch (error) {
      console.error('live:', error);
    }
  }
}
