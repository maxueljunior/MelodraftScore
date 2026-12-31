// The pen mode (docs/CANETA.md): what is drawn over the score waits as ink, becomes notes, and what is printed is moved,
// copied and erased with the same pen. This file joins the parts: the pointers (inkInput.ts), the ink over the pages
// (inkLayer.ts), the room to write (inkBar.ts), when to convert (inkWhen.ts), the reader (inkRead.ts), the places
// (inkPlace.ts), the score (inkWrite.ts), the corrections (inkMove.ts) and the pen's bar (inkPanel.ts). Downloaded when the
// mode is first turned on.
import { onPhone } from '../phone';
import type { ScoreView } from '../scoreView';
import { drawPaper, firstOpen, layPaper, slotsOf, type Paper } from './inkBar';
import { InkInput, type InkPoint, type Stroke } from './inkInput';
import { InkLayer, NIB, outline, svg, type Nib } from './inkLayer';
import { headAt, pick, pitchAt, rubbed, span, under, type HeadHit, type Picked } from './inkMove';
import { InkPanel, nameOf, penOnly, roomName, SIGNS } from './inkPanel';
import { barsOf, meterFor, meterOf, type Meter } from './inkFrame';
import { freeFrom, place, settleRests, printedOf, type Placed, type Why } from './inkPlace';
import { isLasso, isScratch, readInk, type Miss, type Reading, type ReadNote, type ReadRest, type Sign, type Waiting } from './inkRead';
import { it, type InkText } from './inkTexts';
import { InkWhen, type How, type Wait } from './inkWhen';
import { LOOK, MOVE, readLook, SELECT_AT, SELECT_NONE, SELECT_NOTE, SELECT_RANGE, WRITE, type LookCell, type NoteAt, type Op } from './inkWrite';

export interface InkHost {
  view: ScoreView;
  desk: HTMLElement;
  app: HTMLElement;
  /** A script of the plugins' interface run in the score shown, in turn with the other actions; null when it can't be.
   *  With `show`, the app shows what the script left selected. */
  run(source: string, show?: boolean): Promise<unknown>;
  /** Whether the app shows something selected, and whether it is a range, as the loop's notes are */
  selected(): boolean;
  ranged(): boolean;
  /** The engine's Copy, which the system's clipboard does not see, and its Paste */
  copy(): Promise<string | null>;
  paste(clip: string): Promise<boolean>;
  sound(pitch: number): void;
  /** The score's own Undo, and whether it has something to undo */
  undo(): void;
  canUndo(): boolean;
  redo(): void;
  canRedo(): boolean;
  /** The zoom of the score, where a staff space should be `px` wide and is `now` */
  zoomBy(by: number): void;
  /** Why the notation shown can't be drawn on: one of its parts */
  blocked(): 'part' | null;
  /** The mode could not go on: the app turns it off */
  fail(error: unknown): void;
}

/** A stroke that waits on the page: its points in the page's units */
interface Drawn {
  id: number;
  page: number;
  staff: number;
  measure: number;
  /** The top line it was drawn over */
  y: number;
  sp: number;
  points: Nib[];
  el: SVGPathElement;
}
/** Ink that was read and not written: why, and what it may be */
interface Doubt {
  strokes: Set<number>;
  /** The ones that are the matter: these are framed, and these are what "Erase" takes out */
  odd: Set<number>;
  staff: number;
  measure: number;
  why: Why | Miss | 'unsure' | 'failed' | 'bar' | 'meter';
  choices: Choice[];
  /** Of a barline or a time signature: what can be done, in words, and doing it; and what the words of the question need */
  acts?: { text: string; run: () => Promise<void> }[];
  about?: string[];
  /** The notes under the same beam, which go in with the choice */
  mates?: Choice[];
  /** Read, with no room in the measure for it: what, and how much time is free (ticks) */
  read?: (ReadNote | ReadRest)[];
  room?: number;
  sign?: Sign;
  /** Something not finished: read again with any new ink */
  waits?: boolean;
  /** Its words were put away: shown again when it is touched */
  quiet?: boolean;
}
interface Choice {
  item: ReadNote | ReadRest;
  origin: Origin;
  /** The time of the printed chord it changes */
  on: number | null;
}
interface Origin {
  x: number;
  y: number;
  sp: number;
}
interface Settings {
  how: How;
  wait: Wait;
  side: 'left' | 'center' | 'right' | 'top';
  /** A pen was used on this device; the fingers draw no more, but if the person says so */
  pen: boolean;
  finger: boolean;
  taught: boolean;
  /** Was told that this is still in testing */
  told: boolean;
  /** Two fingers only move the score */
  zoomLock: boolean;
}
const KEPT = 'leve-ink';
const loadSettings = (): Settings => {
  const known: Settings = { how: 'auto', wait: 'normal', side: 'center', pen: false, finger: false, taught: false, told: false, zoomLock: false };
  try {
    return { ...known, ...(JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Partial<Settings>) };
  } catch {
    return known;
  }
};

const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
const boxOf = (points: { x: number; y: number }[]): { x0: number; y0: number; x1: number; y1: number } => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) [x0, y0, x1, y1] = [Math.min(x0, p.x), Math.min(y0, p.y), Math.max(x1, p.x), Math.max(y1, p.y)];
  return { x0, y0, x1, y1 };
};
/** How far apart two boxes are */
const gapTo = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>): number => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
/** Whether a line goes along the staff, bowed as an arc or long, and not up or down as a note moved does */
const alongStaff = (points: Nib[], sp: number): boolean => {
  const [a] = points;
  const b = points[points.length - 1];
  const [dx, dy] = [Math.abs(b.x - a.x) / sp, Math.abs(b.y - a.y) / sp];
  if (dx > 0.8 && dx > 2.2 * dy) return true;
  if (dx < 1.2 || dx < 1.1 * dy) return false;
  const chord = Math.hypot(b.x - a.x, b.y - a.y);
  const far = Math.max(...points.map((p) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / chord));
  return far / chord > 0.12 || dx > 2.2;
};
/** What a staff space takes on the screen when the mode starts: room to write by hand */
const SPACE_PX = 14;
/** Under this nobody's hand fits in the staff: the score comes closer instead */
const LEAST_PX = 5;
const CLOSER_MS = 900;
/** How long the notes just written stay lit */
const LIT_MS = 900;
/** How long a note is just written, for what may still come to it */
const FRESH_MS = 6000;
/** The hand still for this long: what lacks something is told */
const HINT_MS = 3500;
/** The longest measure there can be, in ticks */
const LONGEST = 1920 * 4;
/** Strokes kept to be saved in a file, if the person asks */
const LOG = 6000;

export class InkMode {
  readonly settings = loadSettings();
  private readonly host: InkHost;
  private readonly layer: InkLayer;
  private readonly input: InkInput;
  private readonly panel: InkPanel;
  private readonly when: InkWhen;
  private readonly unwatch: () => void;
  private readonly off = new AbortController();

  private cells: LookCell[] = [];
  /** What the cells known cover */
  private known: { page: number; x0: number; x1: number }[] = [];
  private papers: Paper[] = [];
  /** The measures opened to write in; the last is the one written in now */
  private opens: { staff: number; measure: number }[] = [];
  private ink: Drawn[] = [];
  private doubts: Doubt[] = [];
  private asked: Doubt | null = null;
  /** The rests the person wrote: the others are only what the measure is filled with */
  private readonly rests = new Map<string, number>();
  private picked: Picked | null = null;

  private live: { stroke: Stroke; page: number; points: Nib[]; cell: LookCell | null; rubbed?: boolean } | null = null;
  /** The points of the eraser's stroke already seen */
  private rubbedTo = 0;
  /** The notes just written, by staff and tick */
  private readonly fresh = new Set<string>();
  private grab: { hit: HeadHit; y: number; line: number; by: number; points: Nib[] } | null = null;
  private drag: { y: number; by: number } | null = null;
  private dead = false;
  /** The eraser is in the hand: every stroke erases */
  private rubber = false;

  private queue: Promise<void> = Promise.resolve();
  private busy = 0;
  private ended = false;
  /** A pen touched the score since the mode was turned on; and the word on the fingers was said */
  private penHere = false;
  private rolledTold = false;
  private readonly log: unknown[] = [];

  constructor(host: InkHost) {
    this.host = host;
    this.layer = new InkLayer(host.view, host.desk);
    this.panel = new InkPanel(this.settings, {
      convert: () => this.when.now(),
      undo: () => {
        if (!this.undo()) host.undo();
      },
      canUndo: () => this.ink.length > 0 || host.canUndo(),
      redo: () => host.redo(),
      canRedo: () => host.canRedo(),
      set: (change) => this.set(change),
      save: () => this.saveDrawings(),
      drawings: () => this.log.length,
      rub: (on) => this.rubOn(on),
      choose: (index) => void this.choose(index),
      drop: () => this.dropAsked(),
      dismiss: () => this.dismiss(),
      duplicate: () => void this.duplicate(),
      erase: () => void this.erasePicked(),
    });
    host.app.append(this.panel.el);
    this.layer.el.append(this.panel.ask, this.panel.pick);
    this.when = new InkWhen((why) => this.convert(why), (ms) => this.panel.waiting(ms, this.layer.el), this.settings.how, this.settings.wait);
    this.layer.onPlace = () => this.placePops();
    // (what is on the page, for the tests: tests/ink/pen.ts)
    Object.assign(this.layer.el, { inkState: () => ({ cells: this.cells, papers: this.papers, busy: this.busy, ink: this.ink.length, doubts: this.doubts.map((d) => ({ why: d.why, choices: d.choices.map((c) => c.item) })), picked: this.picked?.notes.length ?? 0 }) });
    this.unwatch = host.view.watch((change) => {
      if (change.kind === 'clear') this.input.drop();
      else if (change.kind === 'reload' || change.kind === 'show') this.stale();
    });
    this.input = new InkInput({
      desk: host.desk,
      start: (stroke, target) => this.start(stroke, target),
      move: (stroke, ahead) => this.move(stroke, ahead),
      end: (stroke) => this.end(stroke),
      cancel: () => this.cancel(),
      hold: (point, drawing) => this.hold(point, drawing),
      tap: (point) => this.fingerTap(point),
      penKnown: () => penOnly(this.settings),
      rolled: () => {
        // (one who drew with a pen once and comes with a finger: why it does not draw, and where that is)
        if (this.penHere || this.rolledTold) return;
        this.rolledTold = true;
        this.say('fingerMoves', it('more'));
      },
      penSeen: () => {
        this.penHere = true;
        if (this.settings.pen) return;
        this.set({ pen: true });
        this.input.touchAction();
      },
    });
    const { signal } = this.off;
    host.desk.addEventListener('scroll', () => this.scrolled(), { passive: true, signal });
    document.addEventListener('keydown', (event) => this.key(event), { capture: true, signal });
  }

  // --- The mode

  /** Ready to draw, or the words that say why the notation shown can't be drawn on */
  async begin(): Promise<string | null> {
    const why = this.host.blocked();
    if (why) return it(why);
    // (what the note input left selected is not what the pen chose)
    this.unselect();
    let ready = false;
    await this.enqueue(async () => void (ready = await this.refresh()));
    if (!ready) return this.ended ? null : it('noRoom');
    const no = this.reasonHere();
    if (no) return it(no);
    // (where to write is chosen in what the person was seeing: closer, a big score shows only some of its staves)
    this.home();
    const px = this.cells[0].sp * this.layer.scale;
    if (px < SPACE_PX - 1.5 || px > SPACE_PX * 1.6) this.host.zoomBy(SPACE_PX / px);
    this.home();
    this.draw();
    if (!this.opens.length) this.say('noRoom');
    else if (!this.settings.taught) this.panel.teach(penOnly(this.settings));
    else if (!this.settings.told) {
      this.say('beta');
      this.set({ told: true });
    }
    // (after what it says, which takes its own room)
    this.follow(true);
    return null;
  }
  /** The first measure with room, from what is seen */
  private home(): void {
    if (this.opens.length || !this.known.length) return;
    const box = this.host.desk.getBoundingClientRect();
    const { page } = this.known[0];
    const [from, to] = [this.layer.toPage(page, box.left + 24, box.top), this.layer.toPage(page, box.right - 60, box.bottom - 76)];
    const first = firstOpen(this.cells.filter((c) => c.page === page), this.mine, { x0: from.x, y0: from.y, x1: to.x, y1: to.y });
    if (first) this.opens = [first];
    this.lay();
  }

  /** Converts what is sure, and leaves the rest as ink in doubt; for Play, Save, Export, Print and the end of the mode */
  async settle(): Promise<number> {
    if (this.live) this.input.drop();
    if (this.ink.length) this.when.now();
    await this.queue;
    return this.ink.length;
  }
  /** Once what was asked for up to now is done: a note touched is selected */
  idle(): Promise<void> {
    return this.queue;
  }
  /** A button that acts on notes was used with none selected */
  needsNote(): void {
    this.say('needsNote');
  }
  get pending(): number {
    return this.ink.length;
  }

  /** The end of the mode; what was not converted is given back, to be there when it starts again */
  stop(): InkLeft | null {
    this.ended = true;
    this.host.desk.removeAttribute('data-rubber');
    this.when.end();
    clearTimeout(this.hintTimer);
    this.input.stop();
    this.off.abort();
    this.unwatch();
    this.layer.remove();
    this.panel.remove();
    return this.ink.length || this.rests.size ? { ink: this.ink, doubts: this.doubts, rests: [...this.rests], opens: this.opens } : null;
  }
  restore(left: InkLeft): void {
    this.ink = left.ink;
    this.doubts = left.doubts;
    this.opens = left.opens;
    left.rests.forEach(([key, ticks]) => this.rests.set(key, ticks));
  }

  private set(change: Partial<Settings>): void {
    Object.assign(this.settings, change);
    if (change.how) {
      this.when.setHow(change.how);
      this.lay();
      this.draw();
      if (change.how === 'bar') this.say('teachBar');
      else if (change.how === 'hand') this.say('teachHand');
    }
    if (change.wait) this.when.setWait(change.wait);
    this.panel.show(this.settings);
    if (change.side) this.follow();
    if (change.finger !== undefined) {
      this.input.touchAction();
      this.panel.tellFingers();
    }
    if (change.zoomLock !== undefined) this.say(change.zoomLock ? 'zoomLocked' : 'zoomFree');
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.settings));
    } catch {
      // (nothing is kept in a private window)
    }
  }

  /** Whether the zoom is locked, asked as fingers (or a trackpad) would zoom: what they do says so */
  holdsZoom(): boolean {
    if (this.settings.zoomLock) this.panel.zoomHeld();
    return this.settings.zoomLock;
  }

  /** A line of the app's over the bar, which stays long enough to be read */
  note(text: string): void {
    this.panel.say(text);
  }
  private rubOn(on: boolean): void {
    this.rubber = on;
    // (what was asked is out of the way of the eraser, and of its words)
    if (on) this.dismiss();
    this.host.desk.toggleAttribute('data-rubber', on);
    this.panel.rubbing(on);
  }
  private say(text: InkText | null, ...values: (string | number)[]): void {
    const words = text ? it(text, ...values) : '';
    this.panel.say(words);
  }

  // --- What is on the page

  private readonly mine = (staff: number, tick: number, ticks: number): boolean => this.rests.get(`${staff} ${tick}`) === ticks;

  /** Reads the notes near what the desk shows, and where they are */
  private async refresh(): Promise<boolean> {
    const { view, desk } = this.host;
    const known: typeof this.known = [];
    const box = desk.getBoundingClientRect();
    for (let page = 0; ; page += 1) {
      const at = view.pageBox(page, [0, 0, 0, 0]);
      if (!at) break;
      const o = view.clientOf(page, 0, 0)!;
      const size = view.pageBoxes()[page];
      if (o.x > box.right || o.x + size.width < box.left || o.y > box.bottom || o.y + size.height < box.top) continue;
      const a = this.layer.toPage(page, box.left - desk.clientWidth, 0).x;
      const b = this.layer.toPage(page, box.right + desk.clientWidth * 1.5, 0).x;
      known.push({ page, x0: Math.round(a), x1: Math.round(b) });
    }
    const also = [...new Set([...this.ink.map((d) => d.measure), ...this.opens.flatMap((o) => [o.measure, o.measure + 1, o.measure + 2])])];
    const cells: LookCell[] = [];
    for (const [i, { page, x0, x1 }] of known.entries()) {
      const answer = readLook(await this.host.run(LOOK(page, x0, x1, i ? [] : also)));
      if (this.ended) return false;
      if (!answer) return false;
      for (const cell of answer) if (!cells.some((c) => c.measure === cell.measure && c.staff === cell.staff)) cells.push(cell);
    }
    if (!known.length) return false;
    this.known = known;
    this.cells = cells.sort((a, b) => a.staff - b.staff || a.measure - b.measure);
    for (const cell of cells) {
      for (const [key, ticks] of this.rests) {
        const [staff, tick] = key.split(' ').map(Number);
        if (staff !== cell.staff || tick < cell.tick || tick >= cell.tick + cell.ticks) continue;
        if (!cell.els.some((e) => e.rest && e.voice === 0 && e.tick === tick && e.ticks === ticks)) this.rests.delete(key);
      }
    }
    this.lay();
    return true;
  }

  /** The score changed, or shows another place: read again, once it is quiet */
  private staleTimer = 0;
  private stale(ms = 40): void {
    clearTimeout(this.staleTimer);
    this.staleTimer = window.setTimeout(() => {
      if (this.busy || this.ended) return;
      this.enqueue(async () => {
        const before = this.cells;
        const papers = this.papers;
        if (!(await this.refresh())) return;
        this.shift(before, papers, []);
        // (a dynamic put on the loop's notes is what is selected then, and the loop ends)
        if (this.picked) this.picked = this.host.ranged() ? span(this.cells, this.picked.staff, this.picked.from, this.picked.to) : null;
        this.drawPicked();
        this.home();
        this.advance();
        this.draw();
      });
    }, ms);
  }
  private scrolled(): void {
    const { desk } = this.host;
    const box = desk.getBoundingClientRect();
    const inside = this.known.some(({ page, x0, x1 }) => this.layer.toPage(page, box.left, 0).x >= x0 && this.layer.toPage(page, box.right, 0).x <= x1);
    if (!inside || this.known.length > 1 || this.host.view.pageBoxes().length > 1) this.stale(120);
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    this.busy += 1;
    this.queue = this.queue
      .then(() => (this.ended ? undefined : work()))
      .catch((error: unknown) => this.host.fail(error))
      .finally(() => (this.busy -= 1));
    return this.queue;
  }

  /** The measures of one staff on one line of music */
  private line(staff: number, page: number, y: number): LookCell[] {
    return this.cells.filter((c) => c.staff === staff && c.page === page && Math.abs(c.y - y) < 2 * c.sp);
  }

  /** The strips of paper: one for each measure opened, not over the ink of another */
  private lay(): void {
    const covers = (papers: Paper[], staff: number, measure: number): boolean => papers.some((p) => p.staff === staff && p.cells.some((c) => c.cell.measure === measure));
    const inked = this.ink.map(({ staff, measure }) => ({ staff, measure }));
    const active = this.opens[this.opens.length - 1];
    const was = this.papers;
    const keep = this.opens.filter((o) => o !== active && inked.some((d) => d.staff === o.staff && (d.measure === o.measure || was.some((p) => p.staff === o.staff && p.cells[0].cell.measure === o.measure && p.cells.some((c) => c.cell.measure === d.measure)))));
    const make = (opens: typeof this.opens): Paper[] => {
      const cellOf = (o: { staff: number; measure: number }): LookCell | undefined => this.cells.find((c) => c.staff === o.staff && c.measure === o.measure);
      return opens.flatMap((open) => {
        const edges = opens.filter((o) => o.staff === open.staff && o.measure > open.measure).map((o) => {
          const cell = cellOf(o);
          return cell ? (freeFrom(cell, this.mine)?.x ?? cell.x0) : Infinity;
        });
        const { how } = this.settings;
        // (with its barline still to come, it goes on past what was written)
        const ink = this.ink.filter((d) => d.staff === open.staff && d.measure === open.measure);
        const far = how !== 'bar' ? 0 : Math.max(1, ...ink.map((d) => boxOf(d.points).x1 + 14 * d.sp));
        const paper = layPaper(this.cells, open.staff, open.measure, how === 'auto' ? 2 : how === 'bar' ? 1 : 8, this.mine, Math.min(...edges), far);
        return paper ? [paper] : [];
      });
    };
    let opens = [...keep, ...(active ? [active] : [])];
    let papers = make(opens);
    // (the ink of a measure whose strip started in one that is full now keeps a strip of its own)
    for (const d of inked) {
      if (covers(papers, d.staff, d.measure)) continue;
      const cell = this.cells.find((c) => c.staff === d.staff && c.measure === d.measure);
      if (!cell || !freeFrom(cell, this.mine)) continue;
      opens = [d, ...opens];
      papers = make(opens);
    }
    this.opens = opens;
    this.papers = papers;
  }

  /** Where writing goes on: the measure written in, or the next one with room */
  private advance(after?: { staff: number; tick: number }): void {
    const open = this.opens[this.opens.length - 1];
    const cellOf = after ? this.cells.find((c) => c.staff === after.staff && after.tick >= c.tick && after.tick < c.tick + c.ticks) : open && this.cells.find((c) => c.staff === open.staff && c.measure === open.measure);
    if (!cellOf) return;
    const next = this.cells.find((c) => c.staff === cellOf.staff && c.measure >= cellOf.measure && freeFrom(c, this.mine));
    this.open(next ?? cellOf);
  }
  private open(cell: LookCell): void {
    this.opens = [...this.opens.filter((o) => o.staff !== cell.staff || o.measure !== cell.measure), { staff: cell.staff, measure: cell.measure }];
    this.lay();
  }

  /** Brings the place to write to where the hand is, when it is about to leave the screen; at `first`, a staff at least */
  private follow(first = false): void {
    const paper = this.papers[this.papers.length - 1];
    const { desk, view } = this.host;
    if (this.live) return;
    const box = desk.getBoundingClientRect();
    // (all the measures in view are full, as in a score just converted: up or down to the first staff)
    const near = paper || !first ? null : this.cells.find((c) => (view.clientOf(c.page, c.x1, c.y)?.x ?? 0) > box.left + 60);
    const place = paper ?? near;
    if (!place) return;
    const at = view.clientOf(place.page, place.x0, place.y);
    if (!at) return;
    const x = at.x - box.left;
    const high = 4 * place.sp * this.layer.scale;
    const y = at.y - box.top;
    // (a measure as long as one writes it needs the width)
    // (on a phone what is past the middle holds hardly a note: right after the clef that stays at the left)
    const [most, to] = desk.clientWidth < 500 ? [0.35, 118] : paper?.open ? [0.3, Math.max(90, desk.clientWidth * 0.14)] : [0.68, Math.max(170, desk.clientWidth * 0.36)];
    const left = near ? 0 : x < Math.min(150, desk.clientWidth * 0.12) || x > desk.clientWidth * most ? x - to : 0;
    // (over the pen's bar; and at first over what it says too. With the bar on top, under both)
    const bar = first ? this.panel.covers + 6 : onPhone.matches ? 24 : 96;
    const over = this.settings.side === 'top' ? bar : 0;
    const roomBelow = desk.clientHeight - (over ? 24 : bar);
    const least = first ? Math.max(4, Math.min(16, desk.clientHeight - bar - high - 30)) : 64;
    const top = y < 56 + over || y + high > roomBelow - 24 ? y - Math.max(over + least, over + (roomBelow - over - high) / 2) : 0;
    if (left || top) desk.scrollBy({ left, top, behavior: calm() ? 'instant' : 'smooth' });
  }

  // --- Drawing

  private reasonHere(): InkText | null {
    const no = this.cells.length && this.cells.every((c) => c.no) ? this.cells[0].no : '';
    return no ? (`no_${no}` as InkText) : null;
  }

  private cellAt(page: number, x: number, y: number): LookCell | null {
    let best: LookCell | null = null;
    let far = Infinity;
    const paper = this.papers.find((p) => p.page === page && x >= p.x0 && x < p.x1 + (p.open && !p.flap ? 30 * p.sp : 0) && y > p.y - 9 * p.sp && y < p.y + 13 * p.sp);
    for (const c of this.cells) {
      if (c.page !== page) continue;
      const dx = Math.max(0, c.x0 - x, x - c.x1);
      const dy = Math.abs(c.y + 2 * c.sp - y);
      const d = dy + dx * 4;
      if (d < far) [far, best] = [d, c];
    }
    // (over a strip of paper, the measure is the strip's)
    if (paper && best && (best.staff === paper.staff || Math.abs(paper.y + 2 * paper.sp - y) < Math.abs(best.y + 2 * best.sp - y))) {
      return paper.open ? paper.cells[0].cell : (paper.cells.find((c) => x >= c.x0 && x < c.x1)?.cell ?? best);
    }
    return best;
  }

  /** The staff a stroke is for: the one of the ink it is next to, or the nearest */
  private assign(page: number, points: Nib[]): LookCell | null {
    const box = boxOf(points);
    const [cx, cy] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
    const nearest = this.cellAt(page, cx, cy);
    if (!nearest) return null;
    let close: Drawn | null = null;
    let far = 1.6 * nearest.sp;
    for (const d of this.ink) {
      if (d.page !== page) continue;
      const b = boxOf(d.points);
      const gap = Math.max(b.x0 - box.x1, box.x0 - b.x1, b.y0 - box.y1, box.y0 - b.y1, 0);
      if (gap < far) [far, close] = [gap, d];
    }
    if (!close || close.staff === nearest.staff) return nearest;
    return this.cellAt(page, cx, close.y + 2 * close.sp) ?? nearest;
  }

  private start(stroke: Stroke, target: EventTarget | null): boolean {
    const { view, desk } = this.host;
    const el = target as Element | null;
    if (el?.closest?.('.ink-ui')) return false;
    const [first] = stroke.points;
    const box = desk.getBoundingClientRect();
    if (first.x > box.left + desk.clientWidth || first.y > box.top + desk.clientHeight) return false;
    const at = view.pointAt(first.x, first.y) ?? view.pointNear(first.x, first.y);
    if (!at) return false;
    // (the page does not go on under the pen)
    desk.scrollTo({ left: desk.scrollLeft, top: desk.scrollTop, behavior: 'instant' });
    this.dead = false;
    this.grab = null;
    this.drag = null;
    const cell = this.cellAt(at.page, at.x, at.y);
    if (this.rubber) stroke.tool = 'eraser';
    this.live = { stroke, page: at.page, points: [{ x: at.x, y: at.y, pressure: first.pressure, t: first.t }], cell };
    const why = this.host.blocked() ?? (cell?.no ? `no_${cell.no}` as const : null);
    if (why || !cell) {
      this.dead = true;
      if (why) this.say(why);
      return true;
    }
    this.rubbedTo = 0;
    this.when.penDown();
    if (!this.rubber) this.panel.say('');
    clearTimeout(this.hintTimer);
    // (the words by the ink are not in the way of the hand)
    this.shown = !!this.asked && !this.panel.ask.hidden;
    this.panel.ask.hidden = true;
    this.layer.begin();
    if (stroke.tool === 'pen' && !stroke.touch) this.take(at.x, at.y, 0);
    if (stroke.tool === 'pen' && !this.grab && !this.drag) this.openAt(cell, at.x, at.y);
    return true;
  }

  /** Takes the notes chosen, or a note's head, when the point is on them */
  private take(x: number, y: number, more: number): boolean {
    const { live, picked } = this;
    if (!live) return false;
    // By ink that waits, the hand goes on with what it was drawing: an accidental among tight notes starts on their heads
    const sp0 = live.cell?.sp ?? 20;
    if (this.ink.some((d) => d.page === live.page && gapTo(boxOf(d.points), { x0: x, y0: y, x1: x, y1: y }) < 1.6 * sp0)) return false;
    if (picked && picked.page === live.page && x > picked.box.x0 && x < picked.box.x1 && y > picked.box.y0 && y < picked.box.y1) {
      this.drag = { y, by: 0 };
      this.layer.el.dataset.taking = '';
      return true;
    }
    const hit = headAt(this.cells.filter((c) => c.page === live.page), x, y, more);
    if (!hit || this.covered(hit)) return false;
    // A line from the side of a whole note just written is its stem, that came late: a half note, and no note moved
    const { cell, el, note } = hit;
    if (el.base === 1 && this.fresh.has(`${cell.staff} ${el.tick}`) && Math.abs(x - note.x - note.w / 2) > 0.2 * note.w) return false;
    this.clearPicked();
    this.grab = { hit, y, line: hit.note.line, by: 0, points: [] };
    this.host.sound(hit.note.pitch);
    this.drawGrab();
    return true;
  }
  /** A note under the paper is not seen, nor taken */
  private covered({ cell, note }: HeadHit): boolean {
    return this.papers.some((p) => p.page === cell.page && note.x > p.x0 && note.x < p.x1 && Math.abs(p.y - cell.y) < p.sp);
  }

  /** The measure drawn in gets its paper */
  private openAt(cell: LookCell, x: number, y: number): void {
    if (this.papers.some((p) => p.page === cell.page && p.cells.some((c) => c.cell === cell))) return;
    const free = freeFrom(cell, this.mine);
    if (!free || x < free.x - cell.sp || Math.abs(y - cell.y - 2 * cell.sp) > 9 * cell.sp) return;
    this.pendingOpen = cell;
  }
  private pendingOpen: LookCell | null = null;

  private move(stroke: Stroke, ahead: InkPoint[]): void {
    const { live } = this;
    if (!live || this.dead) return;
    const now = stroke.points;
    const { x: ox, y: oy } = this.layer.toPage(live.page, 0, 0);
    const unit = this.host.view.pixelUnits;
    // (as many points are in the page's units already)
    for (let i = live.points.length; i < now.length; i += 1) {
      const p = now[i];
      live.points.push({ x: ox + p.x * unit, y: oy + p.y * unit, pressure: p.pressure, t: p.t });
    }
    const last = live.points[live.points.length - 1];
    if (this.grab && !stroke.touch && alongStaff(live.points, this.grab.hit.cell.sp)) {
      // A line that leaves the head along the staff is a slur, a tie or a beam: it is ink, and the note stays where it is
      this.letGo();
    }
    if (this.grab) {
      const { sp } = this.grab.hit.cell;
      const line = this.grab.hit.note.line + Math.round((last.y - this.grab.y) / (sp / 2));
      if (line !== this.grab.line && Math.abs(line - 4) < 16) {
        this.grab.line = line;
        this.grab.by = line - this.grab.hit.note.line;
        this.host.sound(pitchAt(this.grab.hit, line));
        this.drawGrab();
      }
      return;
    }
    if (this.drag && this.picked) {
      const sp = this.picked.heads[0].sp;
      const by = Math.round((last.y - this.drag.y) / (sp / 2));
      if (by !== this.drag.by) {
        this.drag.by = by;
        const { staff, tick, line } = this.picked.notes[0];
        const cell = this.cells.find((c) => c.staff === staff && tick >= c.tick && tick < c.tick + c.ticks);
        const el = cell?.els.find((e) => e.tick === tick && e.voice === 0);
        const note = el?.notes.find((n) => n.line === line);
        if (cell && el && note) this.host.sound(pitchAt({ cell, el, note }, line + by));
        this.drawPicked();
      }
      return;
    }
    // (the ink goes as the eraser goes over it)
    if (stroke.tool === 'eraser' && this.rubInk(live.page, live.points.slice(-Math.max(2, now.length - this.rubbedTo)), 0.42 * (live.cell?.sp ?? 20))) live.rubbed = true;
    this.rubbedTo = now.length;
    this.layer.draw(now, ahead, this.nib(), stroke.tool);
  }
  /** The pen's thickness on the screen */
  private nib(): number {
    const sp = this.live?.cell?.sp ?? this.cells[0]?.sp ?? 20;
    return Math.max(1.6, NIB * sp * this.layer.scale);
  }

  private hold(point: InkPoint, drawing: boolean): boolean {
    if (!drawing) {
      const at = this.host.view.pointAt(point.x, point.y);
      if (!at) return false;
      const stroke: Stroke = { id: -1, tool: 'pen', touch: true, pen: false, points: [point] };
      this.live = { stroke, page: at.page, points: [{ x: at.x, y: at.y, pressure: 0.5, t: point.t }], cell: this.cellAt(at.page, at.x, at.y) };
      this.dead = false;
      this.grab = null;
      this.drag = null;
    }
    if (!this.live || this.dead) return false;
    const { x, y } = this.live.points[0];
    const sp = this.live.cell?.sp ?? 20;
    // (a finger is wider than a head: up to 14 px around it)
    if (!this.take(x, y, Math.min(0.9, (14 * this.host.view.pixelUnits) / sp))) {
      if (!drawing) this.live = null;
      return false;
    }
    this.layer.clear();
    return true;
  }

  private cancel(): void {
    this.layer.clear();
    this.live = null;
    this.letGo();
    this.drag = null;
    this.pendingOpen = null;
    if (this.picked) this.drawPicked();
    this.when.penUp(false);
  }

  private end(stroke: Stroke): void {
    this.move(stroke, []);
    const { live, grab, drag } = this;
    this.live = null;
    if (!live || this.dead) return;
    const { points } = live;
    const sp = live.cell?.sp ?? 20;
    const flat = points.map((p) => ({ x: p.x / sp, y: p.y / sp }));
    const box = boxOf(points);
    const size = Math.max(box.x1 - box.x0, box.y1 - box.y0);
    const tap = size < 0.6 * sp && points[points.length - 1].t - points[0].t < 320;
    const opened = this.pendingOpen;
    this.pendingOpen = null;
    let drew = false;
    if (grab) {
      if (isScratch(flat)) {
        this.letGo();
        this.scratch(live.page, points, true);
      } else if (grab.by) void this.moveNotes([this.at(grab.hit)], grab.by);
      else if (!stroke.touch && size > 0.7 * sp) {
        // (a line that starts on a head and does not move it: the first of an accidental, say)
        this.letGo();
        drew = this.add(live, null);
      } else {
        this.letGo();
        this.select(this.at(grab.hit));
      }
    } else if (drag) {
      this.drag = null;
      const hit = !drag.by && tap ? headAt(this.cells.filter((c) => c.page === live.page), points[0].x, points[0].y, stroke.touch ? 0.3 : 0) : null;
      if (drag.by && this.picked) void this.moveNotes(this.picked.notes, drag.by);
      // (one of the loop's notes touched: that one alone)
      else if (hit) this.pickOne(hit);
    } else if (stroke.tool === 'eraser') {
      if (!live.rubbed) this.rub(live.page, points, 0.42 * sp);
    } else if (stroke.tool === 'lasso') {
      this.choosePicked(live.page, points);
    } else if (tap && this.tapped(live.page, points[0], live.cell, stroke.touch)) {
      // (done there)
    } else if (isScratch(flat) && this.scratch(live.page, points, false)) {
      // (done there)
    } else if (isLasso(flat) && this.choosePicked(live.page, points)) {
      // (done there)
    } else {
      drew = this.add(live, opened);
    }
    this.layer.clear();
    this.when.penUp(drew, this.settings.how === 'bar' && !!this.barIn());
    if (drew && this.shown) this.dismiss();
    else this.placePops();
  }
  private shown = false;
  /** The words by the ink put away; the ink stays, and a touch on it brings them back */
  private dismiss(): void {
    if (this.asked) this.asked.quiet = true;
    this.asked = null;
    this.placePops();
  }

  /** A stroke that waits */
  private add(live: NonNullable<typeof this.live>, opened: LookCell | null): boolean {
    const cell = this.assign(live.page, live.points) ?? live.cell;
    if (!cell || cell.no) return false;
    // (the hand goes on for a moment where the staff was)
    if (performance.now() - this.closerAt < CLOSER_MS) return false;
    if (cell.sp * this.layer.scale < LEAST_PX) {
      this.closer(cell, live.points[0]);
      return false;
    }
    this.clearPicked();
    this.unselect();
    if (opened) this.open(opened);
    const d: Drawn = { id: (this.nextId += 1), page: live.page, staff: cell.staff, measure: cell.measure, y: cell.y, sp: cell.sp, points: live.points, el: svg('path', { class: 'ink-wet' }) };
    d.el.setAttribute('d', this.shapeOf(d));
    this.ink.push(d);
    this.log.push({ at: Date.now(), staff: d.staff, measure: d.measure, points: d.points.map((p) => [(p.x - cell.x0) / d.sp, (p.y - d.y) / d.sp, p.pressure, Math.round(p.t - d.points[0].t)].map((v) => Math.round(v * 1000) / 1000)) });
    if (this.log.length > LOG) this.log.shift();
    if (!this.settings.taught) this.set({ taught: true, told: true });
    // By itself, what was written in another measure becomes notes now
    if (this.settings.how === 'auto') {
      // (an accidental over a barline is one thing)
      const box = boxOf(d.points);
      const before = this.ink.filter((o) => o !== d && (o.staff !== d.staff || o.measure !== d.measure) && !this.doubtOf(o.id) && gapTo(boxOf(o.points), box) > 1.6 * d.sp).map((o) => o.id);
      if (before.length) this.convert('wait', new Set(before));
    }
    this.draw();
    return true;
  }
  private nextId = 0;
  /** A score too small to write on comes closer, where the hand was */
  private closerAt = -Infinity;
  private closer(cell: LookCell, at: Nib): void {
    if (freeFrom(cell, this.mine)) this.open(cell);
    const { view, desk } = this.host;
    this.host.zoomBy(SPACE_PX / (cell.sp * this.layer.scale));
    const now = view.clientOf(cell.page, at.x, cell.y + 2 * cell.sp);
    const box = desk.getBoundingClientRect();
    if (now) desk.scrollBy({ left: now.x - box.left - desk.clientWidth * 0.4, top: now.y - box.top - desk.clientHeight * 0.45, behavior: 'instant' });
    this.draw();
    this.closerAt = performance.now();
    this.say('closer');
  }
  private shapeOf(d: Drawn): string {
    return outline(d.points, Math.max(NIB * d.sp, 1.6 / this.layer.scale), this.host.view.pixelUnits);
  }

  /** A touch of the pen with no line: outside the measure it converts; with notes chosen it copies them there */
  private tapped(page: number, p: Nib, cell: LookCell | null, touch: boolean): boolean {
    if (!cell) return false;
    const { sp } = cell;
    const doubt = this.doubts.find((d) => {
      const b = boxOf(this.ink.filter((i) => d.strokes.has(i.id)).flatMap((i) => i.points));
      return p.x > b.x0 - sp && p.x < b.x1 + sp && p.y > b.y0 - sp && p.y < b.y1 + sp;
    });
    if (doubt && (doubt !== this.asked || doubt.quiet)) {
      this.asked = doubt;
      doubt.quiet = false;
      this.draw();
      return true;
    }
    // (a finger that writes: its touch on a head is the pen's, which take() saw at once)
    const hit = touch ? headAt(this.cells.filter((c) => c.page === page), p.x, p.y, 0.3) : null;
    if (hit && !this.covered(hit)) {
      this.pickOne(hit);
      return true;
    }
    const nearInk = this.ink.some((d) => d.page === page && d.points.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 2 * sp));
    const nearNote = this.cells.some((c) => c.page === page && Math.abs(c.y - cell.y) < 9 * sp && c.els.some((e) => e.notes.some((n) => p.x > n.x - 1.6 * sp && p.x < n.x + n.w + 1.8 * sp && Math.abs(c.y + (n.line / 2) * sp - p.y) < 1.4 * sp)));
    if (this.picked) {
      if (nearNote) this.clearPicked();
      else void this.copyTo(cell, p.x);
      return true;
    }
    if (nearInk || nearNote) return false;
    this.unselect();
    const paper = this.papers.find((o) => o.page === page && p.x >= o.x0 && p.x < o.x1 && p.y > o.y - 4 * sp && p.y < o.y + 8 * sp);
    if (paper) return true;
    if (this.ink.length) this.when.now();
    else if (freeFrom(cell, this.mine) && p.y > cell.y - 4 * sp && p.y < cell.y + 8 * sp) {
      this.open(cell);
      this.draw();
    }
    return true;
  }

  // --- Converting

  private doubtOf(id: number): Doubt | undefined {
    return this.doubts.find((d) => d.strokes.has(id));
  }

  /** Turns the ink into notes: all of it, or the strokes in `only` */
  private convert(why: 'wait' | 'asked', only?: Set<number>): void {
    void this.enqueue(async () => {
      const held = only ? this.held() : await this.frame(why === 'asked');
      if (this.settings.how === 'bar' && why !== 'asked') return;
      const wet = this.ink.filter((d) => !this.doubtOf(d.id) && !held.has(d.id));
      // What was in doubt is read again only with new ink next to it, or when the person asks
      const touched = this.doubts.filter((g) => {
        if (g.acts || [...g.strokes].some((id) => held.has(id))) return false;
        if (why === 'asked' || (g.waits && wet.length)) return true;
        const b = boxOf(this.ink.filter((d) => g.strokes.has(d.id)).flatMap((d) => d.points));
        return wet.some((d) => {
          const o = boxOf(d.points);
          return d.staff === g.staff && o.x0 < b.x1 + d.sp && o.x1 > b.x0 - d.sp && o.y0 < b.y1 + d.sp && o.y1 > b.y0 - d.sp;
        });
      });
      const ids = new Set([...wet.filter((d) => !only || only.has(d.id)).map((d) => d.id), ...(only ? [] : touched.flatMap((g) => [...g.strokes]))]);
      const strokes = this.ink.filter((d) => ids.has(d.id));
      if (!strokes.length) {
        clearTimeout(this.hintTimer);
        if (why !== 'asked' && held.size) this.hintTimer = window.setTimeout(() => this.hint(), HINT_MS);
        return;
      }
      this.doubts = this.doubts.filter((g) => ![...g.strokes].some((id) => ids.has(id)));
      // (words already put away do not come back by themselves)
      const quiet = why === 'asked' ? [] : touched.filter((g) => g.quiet).map((g) => [...g.strokes].sort().join());
      const { ops, made, waits } = this.read(strokes, why === 'asked');
      if (why === 'asked') this.doubts.push(...waits);
      for (const g of this.doubts) if (quiet.includes([...g.strokes].sort().join())) g.quiet = true;
      await this.write(ops, made);
      clearTimeout(this.hintTimer);
      if (why !== 'asked' && (waits.length || held.size)) this.hintTimer = window.setTimeout(() => this.hint(), HINT_MS);
    });
  }

  /** Ink that waits for more, with the hand still for a while: what it lacks is said */
  private hintTimer = 0;
  private hint(): void {
    if (this.live || this.ended || !this.ink.some((d) => !this.doubtOf(d.id))) return;
    void this.enqueue(async () => {
      if (this.live) return;
      const held = await this.frame(true);
      if (this.live) return;
      // (nothing more is coming: a sharp that lacks a line is one)
      const { ops, made, waits } = this.read(this.ink.filter((d) => !this.doubtOf(d.id) && !held.has(d.id)), true);
      this.doubts.push(...waits);
      await this.write(ops, made);
    });
  }

  /** The names of what was read last, for who hears the app */
  private names: string[] = [];
  /** Reads strokes, staff by staff, and finds their places; what is in doubt is noted. `done`: the hand is still, or asked for it */
  private read(strokes: Drawn[], done: boolean, wide = -1): { ops: Op[]; made: Placed['made']; waits: Doubt[] } {
    const ops: Op[] = [];
    const made: Placed['made'] = [];
    const waits: Doubt[] = [];
    this.names = [];
    const lines = new Map<string, Drawn[]>();
    for (const d of strokes) {
      const key = `${d.staff} ${d.page} ${Math.round(d.y)}`;
      lines.set(key, [...(lines.get(key) ?? []), d]);
    }
    let group = 0;
    for (const drawn of lines.values()) {
      const [{ staff, page, y, sp }] = drawn;
      const box = boxOf(drawn.flatMap((d) => d.points));
      const origin = { x: box.x0, y, sp };
      const cells = this.line(staff, page, y);
      const { printed, els } = printedOf(cells.filter((c) => c.x1 > box.x0 - 12 * sp && c.x0 < box.x1 + 12 * sp), origin);
      const seen = printed.filter((p) => !this.covered({ cell: els[p.id].cell, el: els[p.id].el, note: els[p.id].el.notes[0] }));
      const reading = readInk(drawn.map((d) => ({ id: d.id, points: d.points.map((p) => ({ x: (p.x - origin.x) / sp, y: (p.y - y) / sp })) })), seen, done);
      // (`wide`: the measure that is as long as what is written in it)
      const slots = slotsOf(cells, this.papers).map((s) => (s.cell.measure === wide ? { ...s, x1: Infinity, cap: LONGEST } : s)).sort((a, b) => Number(!!b.cap) - Number(!!a.cap));
      settleRests(reading, slots, origin, this.mine);
      const unread = [...reading.doubts.map((d) => d.x), ...reading.waiting.map((id) => {
        const b = boxOf(drawn.find((d) => d.id === id)!.points);
        return ((b.x0 + b.x1) / 2 - origin.x) / sp;
      })];
      for (const g of this.doubts) if (g.staff === staff) {
        const b = boxOf(this.ink.filter((d) => g.strokes.has(d.id)).flatMap((d) => d.points));
        unread.push(((b.x0 + b.x1) / 2 - origin.x) / sp);
      }
      const measureOf = (ids: number[]): number => this.ink.find((d) => ids.includes(d.id))?.measure ?? cells[0].measure;
      const waitOf = ({ strokes: ids, why, sign }: Waiting): Doubt => ({ strokes: new Set(ids), odd: new Set(ids), staff, measure: measureOf(ids), why, sign, choices: [], waits: true });
      waits.push(...reading.waits.map(waitOf));
      const placed = place(reading, slots, origin, els, this.mine, unread);
      group += 1;
      ops.push(...placed.ops.map((op) => (op.k === 'note' && op.beam !== undefined ? { ...op, beam: op.beam + group * 1000 } : op)));
      made.push(...placed.made);
      const choiceOf = (item: ReadNote | ReadRest): Choice => ({ item, origin, on: item.type === 'note' && item.printed !== undefined ? els[item.printed].el.tick : null });
      for (const d of reading.doubts) {
        this.doubts.push({ strokes: new Set(d.strokes), odd: new Set(d.odd), staff, measure: measureOf(d.strokes), why: d.why ?? 'unsure', choices: d.choices.map(choiceOf), mates: d.mates.map(choiceOf) });
      }
      // (what only waits for ink at its left is still plain ink; notes under one beam are one thing to say)
      for (const l of placed.left) {
        if (l.why === 'after' || !l.strokes.length) continue;
        const known = this.doubts.find((g) => g.why === l.why && l.strokes.some((id) => g.strokes.has(id)));
        if (known) {
          l.strokes.forEach((id) => (known.strokes.add(id), known.odd.add(id)));
          if (l.item) known.read?.push(l.item);
          known.room = Math.max(known.room ?? 0, l.room ?? 0);
        } else this.doubts.push({ strokes: new Set(l.strokes), odd: new Set(l.strokes), staff, measure: measureOf(l.strokes), why: l.why, choices: [], read: l.item ? [l.item] : [], room: l.room });
      }
      this.keepReading(reading);
      this.names.push(...reading.items.flatMap((i) => (i.type === 'note' || i.type === 'rest' ? [nameOf(i)] : [])));
    }
    return { ops, made, waits };
  }
  private keepReading(reading: Reading): void {
    this.log.push({ at: Date.now(), read: reading.items.map((i) => (i.type === 'tie' || i.type === 'slur' ? [i.type, i.y] : i.type === 'rest' ? ['rest', i.base, i.dots] : ['note', i.base, i.dots, i.heads.map((h) => h.y)])), doubts: reading.doubts.length, waiting: reading.waiting.length });
  }

  /** Writes in the score, in one step to undo, and turns the ink into what was written */
  private async write(ops: Op[], made: Placed['made'], closed?: Closed): Promise<boolean> {
    if (!ops.length) {
      this.lay();
      this.draw();
      this.sayDoubt();
      return false;
    }
    const answer = (await this.edit(WRITE(ops))) as { at?: [number, number, number[]][]; failed?: string } | null;
    if (this.ended) return false;
    const used = new Set([...made.flatMap((m) => m.strokes), ...(closed?.strokes ?? [])]);
    if (!answer?.at) {
      if (answer?.failed) console.error('pen:', answer.failed, ops);
      const [first] = made;
      const measure = this.ink.find((d) => used.has(d.id))?.measure ?? 0;
      if (used.size) this.doubts.push({ strokes: used, odd: used, staff: first?.staff ?? closed!.staff, measure, why: 'failed', choices: [] });
      this.draw();
      this.sayDoubt();
      return false;
    }
    for (const m of made) {
      for (const [key, ticks] of this.rests) {
        const [staff, tick] = key.split(' ').map(Number);
        if (staff === m.staff && tick < m.tick + m.ticks && tick + ticks > m.tick) this.rests.delete(key);
      }
      if (m.rest) this.rests.set(`${m.staff} ${m.tick}`, m.ticks);
    }
    const before = this.cells;
    const papers = this.papers;
    const gone = this.ink.filter((d) => used.has(d.id));
    this.ink = this.ink.filter((d) => !used.has(d.id));
    this.doubts = this.doubts.filter((g) => ![...g.odd].every((id) => used.has(id)));
    const last = made.reduce<(typeof made)[number] | undefined>((a, m) => (!a || m.tick >= a.tick ? m : a), undefined);
    if (!(await this.refresh())) return true;
    const after = closed?.after ?? [];
    const next = closed && !closed.stay && this.cells.find((c) => c.staff === closed.staff && c.measure > closed.measure && freeFrom(c, this.mine));
    if (next) this.goOn(after, next);
    else if (last) this.advance({ staff: last.staff, tick: last.tick });
    this.shift(before, papers, made, next ? after : []);
    this.become(gone, made);
    this.draw();
    this.light(made.map((m) => ({ staff: m.staff, tick: m.tick, lines: m.rest ? null : m.heads })));
    if (!this.ink.length) this.follow();
    if (this.names.length && made.length) this.panel.hear(this.names.join(', '));
    this.sayDoubt();
    return true;
  }

  private sayDoubt(): void {
    const open = this.doubts.filter((d) => !d.quiet);
    this.asked = this.asked && open.includes(this.asked) ? this.asked : (open.find((d) => d.choices.length || d.acts) ?? open[0] ?? null);
    this.drawMarks();
    this.placePops();
    if (this.asked) this.panel.hear(this.whyOf(this.asked));
  }
  /** Exactly what is the matter with it */
  private whyOf(d: Doubt): string {
    switch (d.why) {
      case 'unsure':
        return it('whichOne');
      case 'other':
        return it('isThis');
      case 'bar':
        return it('askBar', ...(d.about ?? []));
      case 'meter':
        return it('askMeter');
      case 'full':
      case 'between': {
        if (this.settings.how === 'bar' && d.why === 'full') return it('closeIt');
        const room = roomName(d.room ?? 0);
        return room ? it(`room_${d.why}`, room) : it(`none_${d.why}`);
      }
      case 'where':
      case 'after':
      case 'failed':
        return it(`why_${d.why}`);
      default:
        return d.choices.length ? it('stray') : it(`miss_${d.why}`, d.sign ? SIGNS[d.sign] : '');
    }
  }

  /** The ink that waits goes with the music it is by, when what was written moved it; and the page, with the ink, so that
   *  it stays where the hand is */
  private shift(before: LookCell[], papers: Paper[], made: Placed['made'], gone: number[] = []): void {
    const live = this.live;
    const groups = new Map<string, Drawn[]>();
    const liveInk = live?.cell && !this.grab && !this.drag ? ({ id: -1, page: live.page, staff: live.cell.staff, measure: live.cell.measure, y: live.cell.y, sp: live.cell.sp, points: live.points } as Drawn) : null;
    for (const d of [...this.ink, ...(liveInk ? [liveInk] : [])]) if (!gone.includes(d.id)) groups.set(`${d.staff} ${d.measure}`, [...(groups.get(`${d.staff} ${d.measure}`) ?? []), d]);
    let scroll: { x: number; y: number; id: number } | null = null;
    for (const drawn of groups.values()) {
      const [{ staff, measure }] = drawn;
      const was = before.find((c) => c.staff === staff && c.measure === measure);
      const is = this.cells.find((c) => c.staff === staff && c.measure === measure);
      if (!was || !is) continue;
      const x0 = Math.min(...drawn.map((d) => boxOf(d.points).x0));
      const paperWas = papers.flatMap((p) => p.cells).find((c) => c.cell.staff === staff && c.cell.measure === measure);
      const paperIs = this.papers.flatMap((p) => p.cells).find((c) => c.cell.staff === staff && c.cell.measure === measure);
      const here = made.filter((m) => m.staff === staff && m.tick >= was.tick && m.tick < was.tick + was.ticks);
      let dx: number;
      if (paperWas && x0 >= paperWas.x0 - was.sp) {
        const start = paperIs?.x0 ?? is.x1;
        dx = here.length ? start + 0.9 * is.sp - x0 : start - paperWas.x0;
      } else {
        const by = was.els.reduce<(typeof was.els)[number] | null>((a, e) => (!a || Math.abs(e.x - x0) < Math.abs(a.x - x0) ? e : a), null);
        const now = by && is.els.find((e) => e.tick === by.tick && e.voice === by.voice);
        dx = by && now ? now.x - by.x : is.x0 - was.x0;
      }
      const dy = is.y - was.y;
      if (!dx && !dy) continue;
      for (const d of drawn) {
        for (const p of d.points) {
          p.x += dx;
          p.y += dy;
        }
        d.y += dy;
        if (d.id >= 0) d.el.setAttribute('d', this.shapeOf(d));
        if (!scroll || d.id < 0 || (scroll.id >= 0 && d.id > scroll.id)) scroll = { x: dx, y: dy, id: d.id };
      }
      for (const g of this.doubts) {
        if (g.staff !== staff || g.measure !== measure) continue;
        const moved = (c: Choice): Choice => ({ ...c, origin: { ...c.origin, x: c.origin.x + dx, y: c.origin.y + dy } });
        g.choices = g.choices.map(moved);
        g.mates = g.mates?.map(moved);
      }
    }
    if (live?.cell) live.cell = this.cells.find((c) => c.staff === live.cell!.staff && c.measure === live.cell!.measure) ?? live.cell;
    if (scroll && (live || made.length)) this.host.desk.scrollBy({ left: scroll.x * this.layer.scale, top: scroll.y * this.layer.scale, behavior: 'instant' });
  }

  /** The strokes go into the notes they became */
  private become(gone: Drawn[], made: Placed['made']): void {
    for (const d of gone) {
      const m = made.find((o) => o.strokes.includes(d.id));
      const cell = m && this.cells.find((c) => c.staff === m.staff && m.tick >= c.tick && m.tick < c.tick + c.ticks);
      const el = cell?.els.find((e) => e.tick === m!.tick && e.voice === 0);
      if (!el || !cell || calm()) {
        d.el.remove();
        continue;
      }
      const box = boxOf(gone.filter((o) => m!.strokes.includes(o.id)).flatMap((o) => o.points));
      const y = el.rest ? cell.y + 2 * cell.sp : cell.y + ((el.notes[0].line + el.notes[el.notes.length - 1].line) / 4) * cell.sp;
      const dx = el.x + el.w / 2 - (box.x0 + box.x1) / 2;
      const dy = (el.rest ? y - (box.y0 + box.y1) / 2 : 0) * 0.6;
      const move = d.el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
      const end = (): void => d.el.remove();
      move.finished.then(end, end);
    }
  }

  /** The notes just written, or moved, lit for a moment */
  private light(places: { staff: number; tick: number; lines: number[] | null }[]): void {
    for (const { staff, tick, lines } of places) {
      const cell = this.cells.find((c) => c.staff === staff && tick >= c.tick && tick < c.tick + c.ticks);
      const el = cell?.els.find((e) => e.tick === tick && e.voice === 0);
      if (!cell || !el) continue;
      const { sp } = cell;
      const key = `${staff} ${tick}`;
      this.fresh.add(key);
      setTimeout(() => this.fresh.delete(key), FRESH_MS);
      const group = svg('g', { class: 'ink-lit' });
      if (el.rest || !lines) group.append(svg('rect', { x: el.x - 0.25 * sp, y: cell.y + 0.1 * sp, width: el.w + 0.5 * sp, height: 3.8 * sp }));
      else for (const n of el.notes) if (lines.includes(n.line)) group.append(this.head(n.x + n.w / 2, cell.y + (n.line / 2) * sp, n.w, sp, el.base > 0 && el.base < 4));
      this.layer.sheet(cell.page).over.append(group);
      setTimeout(() => group.remove(), LIT_MS);
    }
  }
  private head(x: number, y: number, w: number, sp: number, open = false): SVGEllipseElement {
    const turn = `rotate(-20 ${x} ${y})`;
    return svg('ellipse', open ? { class: 'ink-hollow', cx: x, cy: y, rx: w * 0.45, ry: sp * 0.31, transform: turn, 'stroke-width': 0.24 * sp } : { cx: x, cy: y, rx: w * 0.54, ry: sp * 0.42, transform: turn });
  }

  // --- The measure drawn by hand (inkFrame.ts): its barline and its time signature

  /** The ink in the staff's own spaces, from the left of it all */
  private inSpaces(drawn: Drawn[]): { id: number; points: { x: number; y: number }[] }[] {
    const x0 = Math.min(...drawn.map((d) => boxOf(d.points).x0));
    return drawn.map((d) => ({ id: d.id, points: d.points.map((p) => ({ x: (p.x - x0) / d.sp, y: (p.y - d.y) / d.sp })) }));
  }
  private staves(ink: Drawn[]): Drawn[][] {
    const lines = new Map<string, Drawn[]>();
    for (const d of ink) lines.set(`${d.staff} ${d.page} ${Math.round(d.y)}`, [...(lines.get(`${d.staff} ${d.page} ${Math.round(d.y)}`) ?? []), d]);
    return [...lines.values()];
  }
  /** The first barline drawn, and the measure it ends */
  private barIn(): { bar: Drawn; x: number; cell: LookCell } | null {
    let first: { bar: Drawn; x: number; cell: LookCell } | null = null;
    for (const drawn of this.staves(this.ink)) {
      const [{ staff, page, y, sp }] = drawn;
      const x0 = Math.min(...drawn.map((d) => boxOf(d.points).x0));
      const line = this.line(staff, page, y);
      // (a line up by a printed whole note is its stem)
      const heads = line.flatMap((c) => c.els.filter((e) => e.base === 1 && !e.rest).flatMap((e) => e.notes.map((n) => ({ x: (n.x + n.w / 2 - x0) / sp, y: n.line / 2 }))));
      for (const found of barsOf(this.inSpaces(drawn), heads)) {
        const bar = drawn.find((d) => d.id === found.id)!;
        const x = x0 + found.x * sp;
        let cell = line.find((c) => c.measure === bar.measure);
        if (!cell) continue;
        // One over the start of a measure is the end of the one before it
        const start = this.papers.flatMap((p) => (p.staff === staff ? p.cells : [])).find((c) => c.cell === cell)?.x0 ?? cell.x0;
        const before = line.find((c) => c.measure === bar.measure - 1);
        if (before && x < Math.max(start, cell.x0) + 0.9 * sp && !this.contentOf(cell) && !this.ink.some((d) => d !== bar && d.measure === bar.measure && middle(d) < x)) cell = before;
        // (what has notes at its right, in its measure, is the first line of a sharp or a stem, and ends nothing)
        if (cell.els.some((e) => (!e.rest || this.mine(staff, e.tick, e.ticks)) && e.x + e.w / 2 > x)) continue;
        if (!first || cell.measure < first.cell.measure || (cell.measure === first.cell.measure && x < first.x)) first = { bar, x, cell };
        break;
      }
    }
    return first;
  }
  /** How much of a measure is written, in any staff that is seen (ticks from its start) */
  private contentOf(cell: LookCell, made: Placed['made'] = []): number {
    const to = this.cells.filter((c) => c.measure === cell.measure).flatMap((c) =>
      c.els.filter((e) => (!e.rest || e.tuplet || this.mine(c.staff, e.tick, e.ticks)) && !made.some((m) => m.staff === c.staff && m.tick === e.tick && m.ticks)).map((e) => e.tick + e.ticks));
    return Math.max(cell.tick, ...to, ...made.filter((m) => m.tick >= cell.tick).map((m) => m.tick + m.ticks)) - cell.tick;
  }
  /** What waits for a barline or a time signature to be settled: them, and what is at the right of a barline */
  private held(): Set<number> {
    const out = new Set(this.doubts.filter((d) => d.acts).flatMap((d) => [...d.strokes]));
    const found = this.barIn();
    if (found) for (const d of this.ink) if (d === found.bar || d.measure > found.cell.measure || (d.measure === found.cell.measure && middle(d) > found.x)) out.add(d.id);
    return out;
  }

  /** The time signatures and the barlines among the ink, one after the other, each with the notes at its left. What is not
   *  settled (`asked`: what there is to tell is told) stays: the answer is its ink, which is not to be read as notes. */
  private async frame(asked: boolean): Promise<Set<number>> {
    const quiet = this.doubts.filter((d) => d.acts && d.quiet).map((d) => [...d.odd].join());
    const waiting = this.doubts.find((d) => d.why === 'meter');
    this.doubts = this.doubts.filter((d) => d.why !== 'bar');
    if (!waiting) {
      for (let turn = 0; turn < 24 && !this.ended; turn += 1) {
        const meter = this.meterIn();
        if (meter && !(await this.setMeter(meter))) break;
        if (meter) continue;
        const found = this.barIn();
        if (!found || !(await this.close(found, asked || this.settings.how === 'bar'))) break;
      }
    }
    for (const d of this.doubts) if (d.acts && quiet.includes([...d.odd].join())) d.quiet = true;
    return this.held();
  }

  private meterIn(): { meter: Meter; cell: LookCell; drawn: Drawn[] } | null {
    for (const drawn of this.staves(this.ink)) {
      for (const measure of new Set(drawn.map((d) => d.measure))) {
        const cell = this.cells.find((c) => c.staff === drawn[0].staff && c.measure === measure);
        const mine = drawn.filter((d) => d.measure === measure);
        if (!cell || cell.no || this.contentOf(cell)) continue;
        const meter = meterOf(this.inSpaces(mine));
        if (meter) return { meter, cell, drawn: mine.filter((d) => meter.strokes.includes(d.id)) };
      }
    }
    return null;
  }
  private async setMeter({ meter, cell, drawn }: NonNullable<ReturnType<InkMode['meterIn']>>, sure = false): Promise<boolean> {
    const strokes = drawn.map((d) => d.id);
    const { staff, measure } = cell;
    if (meter.or.length && !sure) {
      const set = new Set(strokes);
      this.doubts = this.doubts.filter((g) => ![...g.strokes].some((id) => set.has(id)));
      this.doubts.push({ strokes: set, odd: set, staff, measure, why: 'meter', choices: [], acts: [meter, ...meter.or].map((m) => ({
        text: `${m.num}/${m.den}`,
        run: async () => {
          this.doubts = this.doubts.filter((g) => g.strokes !== set);
          const now = this.cells.find((c) => c.staff === staff && c.measure === measure);
          if (now) await this.setMeter({ meter: { ...m, or: [] }, cell: now, drawn }, true);
        },
      })) });
      this.draw();
      this.sayDoubt();
      return false;
    }
    // (the one it has already: nothing to change)
    const same = `${meter.num}/${meter.den}` === nameOfMeter(cell);
    if (same) {
      this.forget(new Set(strokes));
      return true;
    }
    return this.write([{ k: 'meter', staff, tick: cell.tick, meter: [meter.num, meter.den] }], [], { strokes, staff, measure, after: [], stay: true });
  }

  /** A measure ended by the barline drawn: it is written, as long as what is in it. When that is not what the time signature
   *  says, what to do is asked. False when it is not ended yet */
  private async close({ bar, x, cell }: NonNullable<ReturnType<InkMode['barIn']>>, asked: boolean, how?: 'meter' | 'once' | 'fill'): Promise<boolean> {
    const { staff, measure } = { staff: bar.staff, measure: cell.measure };
    const left = this.ink.filter((d) => d !== bar && (d.measure < measure || (d.measure === measure && middle(d) < x)));
    const after = this.ink.filter((d) => d !== bar && (d.measure === measure + (cell.measure === bar.measure ? 0 : 1) || d.measure === measure) && middle(d) >= x).map((d) => d.id);
    const ids = new Set(left.map((d) => d.id));
    const others = this.doubts.filter((g) => ![...g.strokes].some((id) => ids.has(id)));
    const known = this.doubts;
    this.doubts = others.slice();
    const read = left.length ? this.read(left, true, measure) : { ops: [], made: [], waits: [] };
    if (this.doubts.length > others.length || read.waits.length) {
      // Something in it was not understood, so how long it is can't be told: what is sure is written, and the rest is told
      this.doubts = others.slice();
      if (!asked) {
        this.doubts = known;
        return false;
      }
      const plain = this.read(left, true);
      this.doubts = this.doubts.filter((g) => others.includes(g) || g.why !== 'full');
      this.doubts.push(...plain.waits);
      await this.write(plain.ops, plain.made);
      return false;
    }
    const ticks = this.contentOf(cell, read.made.filter((m) => m.tick < cell.tick + LONGEST));
    const next: Op = { k: 'next', staff, tick: cell.tick };
    const closed: Closed = { strokes: [bar.id], staff, measure, after };
    if (ticks === cell.ticks || how === 'fill') return this.write([...read.ops, next], read.made, closed);
    if (!ticks) return asked && this.write([next], [], closed);
    const meter = meterFor(ticks, read.ops);
    if (how) return this.write(ticks > cell.ticks ? [sizeOf(), ...read.ops, next] : [...read.ops, sizeOf(), next], read.made, closed);
    if (!asked) {
      this.doubts = known;
      if (ticks < cell.ticks) await this.write(read.ops, read.made);
      return false;
    }
    if (ticks < cell.ticks && read.ops.length) await this.write(read.ops, read.made);
    const strokes = new Set([bar.id]);
    const act = (way: 'meter' | 'once' | 'fill', text: string): NonNullable<Doubt['acts']>[number] => ({
      text,
      run: async () => {
        this.doubts = this.doubts.filter((g) => g.strokes !== strokes);
        this.asked = null;
        const now = this.barIn();
        if (now?.bar === bar) await this.close(now, true, way);
      },
    });
    const name = `${meter[0]}/${meter[1]}`;
    const from = act('meter', it('barMeter', name));
    const once = act('once', it('barOnce', name));
    // (with music after it, or in a pickup, a time signature from here on is less likely what is meant)
    const alone = cell.measure === 0 && ticks < cell.ticks ? true : this.cells.some((c) => c.measure > measure && c.els.some((e) => !e.rest));
    this.doubts.push({ strokes, odd: strokes, staff, measure, why: 'bar', choices: [], about: [name, nameOfMeter(cell)], acts: [...(alone ? [once, from] : [from, once]), ...(ticks < cell.ticks ? [act('fill', it('barFill'))] : [])] });
    this.draw();
    this.sayDoubt();
    return false;

    function sizeOf(): Op {
      return { k: 'size', staff, tick: cell.tick, ticks, meter, once: how === 'once' };
    }
  }
  /** What was written after a barline goes to the start of the next measure */
  private goOn(after: number[], next: LookCell): void {
    const moved = this.ink.filter((d) => after.includes(d.id));
    for (const staff of new Set(moved.map((d) => d.staff))) {
      const cell = this.cells.find((c) => c.staff === staff && c.measure === next.measure);
      if (cell && staff !== next.staff) this.open(cell);
    }
    this.open(next);
    if (!moved.length) return;
    const paper = this.papers.find((p) => p.staff === next.staff && p.cells.some((c) => c.cell === next));
    const x0 = Math.min(...moved.map((d) => boxOf(d.points).x0));
    const dx = (paper?.x0 ?? next.start) + 0.9 * next.sp - x0;
    let scroll: { x: number; y: number } | null = null;
    for (const d of moved) {
      const cell = this.cells.find((c) => c.staff === d.staff && c.measure === next.measure) ?? next;
      const dy = cell.y - d.y;
      for (const p of d.points) [p.x, p.y] = [p.x + dx, p.y + dy];
      Object.assign(d, { measure: cell.measure, page: cell.page, y: cell.y });
      d.el.setAttribute('d', this.shapeOf(d));
      scroll = { x: dx, y: dy };
    }
    this.lay();
    if (scroll) this.host.desk.scrollBy({ left: scroll.x * this.layer.scale, top: scroll.y * this.layer.scale, behavior: 'instant' });
  }

  // --- What is in doubt

  /** One of the choices of the doubt shown */
  private async choose(index: number): Promise<void> {
    const doubt = this.asked;
    if (doubt?.acts?.[index]) {
      await this.enqueue(doubt.acts[index].run);
      if (this.ink.some((d) => !this.doubtOf(d.id))) this.convert('wait');
      return;
    }
    const choice = doubt?.choices[index];
    if (!doubt || !choice) return;
    await this.enqueue(async () => {
      this.doubts = this.doubts.filter((d) => d !== doubt);
      this.asked = null;
      const drawn = this.ink.filter((d) => doubt.strokes.has(d.id));
      if (!drawn.length) return;
      const [{ staff, page, y }] = drawn;
      const cells = this.line(staff, page, y);
      const { origin } = choice;
      const { els } = printedOf(cells, origin);
      const items: (ReadNote | ReadRest)[] = [];
      for (const c of [choice, ...(doubt.mates ?? [])]) {
        const on = c.on === null ? -1 : els.findIndex((e) => e.el.tick === c.on);
        if (c.on !== null && on < 0) return;
        items.push({ ...c.item, strokes: c === choice ? [...doubt.strokes] : c.item.strokes, ...(c.on === null ? {} : { printed: on }) } as ReadNote | ReadRest);
      }
      const placed = place({ items, doubts: [], waiting: [], waits: [] }, slotsOf(cells, this.papers), origin, els, this.mine);
      const [l] = placed.left;
      if (l) this.doubts.push({ strokes: doubt.strokes, odd: doubt.strokes, staff, measure: doubt.measure, why: l.why, choices: [], read: items, room: l.room });
      await this.write(placed.ops, placed.made);
    });
    // (what waited for it can go now)
    if (this.ink.some((d) => !this.doubtOf(d.id))) this.convert('wait');
  }
  private dropAsked(): void {
    const doubt = this.asked;
    if (!doubt) return;
    // (only what is the matter goes: the rest is read again without it)
    this.doubts = this.doubts.filter((d) => d !== doubt);
    this.asked = null;
    this.forget(new Set(doubt.odd));
    if (this.ink.some((d) => !this.doubtOf(d.id))) this.convert('wait');
  }
  /** Strokes taken out */
  private forget(ids: Set<number>): void {
    for (const d of this.ink) if (ids.has(d.id)) d.el.remove();
    this.ink = this.ink.filter((d) => !ids.has(d.id));
    for (const g of this.doubts) for (const id of ids) {
      g.strokes.delete(id);
      g.odd.delete(id);
    }
    this.doubts = this.doubts.filter((g) => g.odd.size);
    this.asked = null;
    this.when.changed(this.ink.filter((d) => !this.doubtOf(d.id)).length, this.settings.how === 'bar' && !!this.barIn());
    this.lay();
    this.draw();
    this.sayDoubt();
  }

  /** Undo with ink on the page takes out the last stroke; false when there is none */
  undo(): boolean {
    const last = this.ink[this.ink.length - 1];
    if (!last) {
      this.clearPicked();
      return false;
    }
    this.forget(new Set([last.id]));
    return true;
  }

  // --- Moving, choosing, copying, erasing

  /** The note touched, or the notes in the loop, selected in the score: the toolbar, the palettes and Properties act on
   *  them, and the pen goes on */
  private select(what: NoteAt | Picked): void {
    // (ink that waits its second is written first: writing leaves nothing selected)
    if (this.settings.how === 'auto' && this.ink.some((d) => !this.doubtOf(d.id))) this.convert('wait');
    this.marked = true;
    void this.enqueue(async () => {
      if (!this.marked) return;
      await this.host.run('from' in what ? SELECT_RANGE(what.staff, what.from, what.to) : SELECT_NOTE(what), true);
    });
  }
  private pickOne(hit: HeadHit): void {
    this.clearPicked();
    this.host.sound(hit.note.pitch);
    this.select(this.at(hit));
  }
  private unselect(): void {
    if (!this.marked && !this.host.selected()) return;
    this.marked = false;
    void this.enqueue(async () => {
      if (!this.marked) await this.host.run(SELECT_NONE, true);
    });
  }
  private marked = false;
  /** A script that writes, which leaves nothing selected, or what it moved: the app shows it so */
  private edit(source: string, leaves = false): Promise<unknown> {
    const show = leaves || this.marked || this.host.selected();
    this.marked = leaves;
    return this.host.run(source, show);
  }
  /** A finger's touch, where fingers move the page */
  private fingerTap(point: InkPoint): void {
    const at = this.host.view.pointAt(point.x, point.y);
    const cell = at && this.cellAt(at.page, at.x, at.y);
    if (!at || !cell || cell.no) return;
    const hit = headAt(this.cells.filter((c) => c.page === at.page), at.x, at.y, Math.min(0.9, (14 * this.host.view.pixelUnits) / cell.sp));
    if (hit && !this.covered(hit)) this.pickOne(hit);
    else if (!this.picked) this.unselect();
  }

  private at({ cell, el, note }: HeadHit): { staff: number; tick: number; voice: number; line: number } {
    return { staff: cell.staff, tick: el.tick, voice: el.voice, line: note.line };
  }

  private async moveNotes(notes: { staff: number; tick: number; voice: number; line: number }[], by: number): Promise<void> {
    await this.enqueue(async () => {
      const answer = (await this.edit(MOVE(notes, by), true)) as { at?: unknown; failed?: string } | null;
      if (this.ended) return;
      if (!answer?.at) {
        if (answer?.failed) console.error('pen:', answer.failed);
        this.say('notMoved');
      }
      const { picked } = this;
      await this.refresh();
      this.lay();
      if (picked) this.picked = span(this.cells, picked.staff, picked.from, picked.to);
      if (this.picked) this.select(this.picked);
      if (answer?.at && !picked) this.light(notes.map((n) => ({ staff: n.staff, tick: n.tick, lines: [n.line + by] })));
      this.draw();
    });
    // (the page is drawn again a moment after)
    setTimeout(() => {
      if (!this.live) this.letGo();
    }, 120);
  }
  private letGo(): void {
    this.grab = null;
    delete this.layer.el.dataset.taking;
    this.layer.el.querySelectorAll('.ink-ghost').forEach((el) => el.remove());
  }

  /** The head taken goes with the pen, from line to line, with the line it will be on */
  private drawGrab(): void {
    const { grab } = this;
    if (!grab) return;
    this.layer.el.querySelectorAll('.ink-ghost').forEach((el) => el.remove());
    this.layer.el.dataset.taking = '';
    const { cell, note } = grab.hit;
    this.layer.sheet(cell.page).over.append(this.ghost(cell, note, grab.line, grab.by !== 0, grab.hit.el.base > 0 && grab.hit.el.base < 4));
  }
  private ghost(cell: LookCell, note: { x: number; w: number; line: number }, line: number, moved: boolean, open: boolean): SVGGElement {
    const { sp } = cell;
    const x = note.x + note.w / 2;
    const y = (l: number): number => cell.y + (l / 2) * sp;
    const group = svg('g', { class: 'ink-ghost' });
    if (moved) {
      group.append(svg('ellipse', { class: 'ink-from', cx: x, cy: y(note.line), rx: note.w * 0.56, ry: sp * 0.46, transform: `rotate(-20 ${x} ${y(note.line)})`, 'stroke-width': 0.1 * sp }));
      let d = '';
      for (let l = -2; l >= line; l -= 2) d += `M${x - note.w * 0.8} ${y(l)}h${note.w * 1.6}`;
      for (let l = 10; l <= line; l += 2) d += `M${x - note.w * 0.8} ${y(l)}h${note.w * 1.6}`;
      if (d) group.append(svg('path', { class: 'ink-ledger', d, 'stroke-width': 0.14 * sp }));
      // Where it will fall: the line, or the space between two
      if (line % 2) group.append(svg('rect', { class: 'ink-target', x: x - 4.5 * sp, y: y(line - 1), width: 9 * sp, height: sp }));
      else group.append(svg('path', { class: 'ink-target-line', d: `M${x - 4.5 * sp} ${y(line)}h${9 * sp}`, 'stroke-width': 0.22 * sp }));
    }
    const head = this.head(x, y(line), note.w, sp, open);
    head.classList.add('ink-head');
    group.append(head);
    return group;
  }

  private choosePicked(page: number, points: Nib[]): boolean {
    const picked = pick(this.cells.filter((c) => c.page === page), points);
    if (!picked) return false;
    this.picked = picked;
    this.select(picked);
    this.drawPicked();
    this.say(null);
    this.panel.hear(it('picked', picked.notes.length));
    return true;
  }
  private clearPicked(): void {
    if (!this.picked) return;
    this.picked = null;
    this.unselect();
    this.drawPicked();
  }
  private drawPicked(): void {
    const { picked } = this;
    this.layer.el.querySelectorAll('.ink-picked').forEach((el) => el.remove());
    if (picked) {
      const by = this.drag?.by ?? 0;
      const group = svg('g', { class: 'ink-picked' });
      const [{ sp }] = picked.heads;
      const { x0, y0, x1, y1 } = picked.box;
      group.append(svg('rect', { class: 'ink-box', x: x0, y: y0 + (by / 2) * sp, width: x1 - x0, height: y1 - y0, 'stroke-width': 0.12 * sp, 'stroke-dasharray': `${0.6 * sp} ${0.45 * sp}` }));
      for (const h of picked.heads) group.append(this.head(h.x, h.y + (by / 2) * sp, h.w, h.sp, h.open));
      this.layer.sheet(picked.page).over.append(group);
    } else delete this.layer.el.dataset.taking;
    this.placePops();
  }

  /** The engine's own copy of the notes chosen, over rests only: from `tick` on, or the first place after them with room */
  private async copyTo(cell: LookCell, x: number): Promise<void> {
    const paper = this.papers.flatMap((p) => p.cells).find((c) => c.cell === cell && x >= c.x0);
    const rest = cell.els.find((e) => e.rest && e.voice === 0 && Math.abs(e.x + e.w / 2 - x) < 2 * cell.sp);
    const free = freeFrom(cell, this.mine);
    const tick = paper?.tick ?? rest?.tick ?? (free && x >= free.x - cell.sp ? free.tick : null);
    const { picked } = this;
    if (!picked) return;
    if (tick === null || !this.roomAt(cell.staff, tick, picked.to - picked.from)) return this.say('noRoomCopy');
    await this.copy(picked, cell.staff, tick);
  }
  private roomAt(staff: number, from: number, ticks: number): boolean {
    let covered = 0;
    for (const c of this.cells) {
      if (c.staff !== staff || c.tick + c.ticks <= from || c.tick >= from + ticks) continue;
      if (c.no || c.els.some((e) => (!e.rest || e.tuplet || this.mine(staff, e.tick, e.ticks)) && e.tick < from + ticks && e.tick + e.ticks > from)) return false;
      covered += Math.min(c.tick + c.ticks, from + ticks) - Math.max(c.tick, from);
    }
    return covered === ticks;
  }
  private async duplicate(): Promise<void> {
    const { picked } = this;
    if (!picked) return;
    const ticks = picked.to - picked.from;
    let tick: number | null = this.roomAt(picked.staff, picked.to, ticks) ? picked.to : null;
    if (tick === null) {
      for (const c of this.cells) {
        if (c.staff !== picked.staff || c.tick + c.ticks <= picked.to) continue;
        const free = freeFrom(c, this.mine);
        if (free && free.tick >= picked.to && this.roomAt(c.staff, free.tick, ticks)) {
          tick = free.tick;
          break;
        }
      }
    }
    if (tick === null) return this.say('noRoomCopy');
    await this.copy(picked, picked.staff, tick);
  }
  private async copy(picked: Picked, staff: number, tick: number): Promise<void> {
    await this.enqueue(async () => {
      const ticks = picked.to - picked.from;
      const clip = (await this.host.run(SELECT_RANGE(picked.staff, picked.from, picked.to))) ? await this.host.copy() : null;
      const done = clip && (await this.host.run(SELECT_AT(staff, tick))) ? await this.host.paste(clip) : false;
      await this.edit(SELECT_NONE);
      if (this.ended) return;
      if (!done) return this.say('noRoomCopy');
      // (the rests the person wrote between the notes are theirs in the copy too)
      for (const [key, length] of [...this.rests]) {
        const [s, t] = key.split(' ').map(Number);
        if (s === picked.staff && t >= picked.from && t < picked.to) this.rests.set(`${staff} ${t - picked.from + tick}`, length);
      }
      this.picked = null;
      this.drawPicked();
      const before = this.cells;
      const papers = this.papers;
      if (!(await this.refresh())) return;
      this.advance({ staff, tick: tick + ticks - 1 });
      this.shift(before, papers, []);
      this.draw();
      const made = span(this.cells, staff, tick, tick + ticks);
      if (made) this.light([...new Set(made.notes.map((n) => n.tick))].map((t) => ({ staff, tick: t, lines: made.notes.filter((n) => n.tick === t).map((n) => n.line) })));
      this.panel.hear(it('copied'));
      this.follow();
    });
  }

  private async erasePicked(): Promise<void> {
    const { picked } = this;
    if (!picked) return;
    this.clearPicked();
    await this.erase([...new Set(picked.notes.map((n) => n.tick))].map((tick) => ({ k: 'erase', staff: picked.staff, tick, voice: 0 })));
  }
  private async erase(ops: Op[]): Promise<void> {
    await this.enqueue(async () => {
      const answer = (await this.edit(WRITE(ops))) as { at?: unknown; failed?: string } | null;
      if (answer?.failed) console.error('pen:', answer.failed);
      for (const op of ops) if (op.k === 'erase') this.rests.delete(`${op.staff} ${op.tick}`);
      const before = this.cells;
      const papers = this.papers;
      if (!(await this.refresh())) return;
      const [first] = ops;
      if (first.k === 'erase' && !this.ink.length) {
        const cell = this.cells.find((c) => c.staff === first.staff && first.tick >= c.tick && first.tick < c.tick + c.ticks);
        if (cell && freeFrom(cell, this.mine)) this.open(cell);
      }
      this.shift(before, papers, []);
      this.draw();
      this.panel.hear(it('erased'));
    });
  }

  /** The zigzag takes out the ink and the notes under it; false when there is nothing under it */
  private scratch(page: number, points: Nib[], held: boolean): boolean {
    const box = boxOf(points);
    const wet = this.ink.filter((d) => {
      if (d.page !== page) return false;
      const b = boxOf(d.points);
      const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      return cx > box.x0 && cx < box.x1 && cy > box.y0 - 0.4 * d.sp && cy < box.y1 + 0.4 * d.sp;
    });
    const found = this.found(under(this.cells.filter((c) => c.page === page), points, this.mine));
    if (!wet.length && !found.length) {
      if (held) this.letGo();
      return false;
    }
    if (wet.length) this.forget(new Set(wet.map((d) => d.id)));
    if (found.length) void this.erase(found);
    return true;
  }
  private found(list: ReturnType<typeof under>): Op[] {
    return list
      .filter(({ cell, el }) => el.rest || !this.covered({ cell, el, note: el.notes[0] }))
      .map(({ cell, el, lines }) => ({ k: 'erase', staff: cell.staff, tick: el.tick, voice: el.voice, ...(lines ? { lines } : {}) }));
  }
  private rub(page: number, points: Nib[], reach: number): void {
    if (this.rubInk(page, points, reach)) return;
    const found = this.found(rubbed(this.cells.filter((c) => c.page === page), points, reach * 0.6, this.mine));
    if (found.length) void this.erase(found);
  }
  private rubInk(page: number, points: Nib[], reach: number): boolean {
    const wet = this.ink.filter((d) => d.page === page && d.points.some((q) => points.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < 1.4 * reach)));
    if (wet.length) this.forget(new Set(wet.map((d) => d.id)));
    return wet.length > 0;
  }

  // --- The page

  private draw(): void {
    const pages = new Set([...this.papers.map((p) => p.page), ...this.ink.map((d) => d.page)]);
    this.layer.el.querySelectorAll('.ink-paper').forEach((g) => g.replaceChildren());
    for (const page of pages) this.layer.sheet(page);
    this.papers.forEach((paper, i) => this.layer.sheet(paper.page).paper.append(...drawPaper(paper, i === this.papers.length - 1, this.host.view.sizes[paper.page])));
    this.layer.room = this.papers.map((p) => ({ page: p.page, x: p.x1 + 3 * p.sp }));
    this.layer.place();
    for (const d of this.ink) {
      const { ink } = this.layer.sheet(d.page);
      if (d.el.parentNode !== ink) ink.append(d.el);
    }
    this.drawMarks();
    this.drawPicked();
    this.panel.count(this.ink.length, this.ink.length > 0 || this.host.canUndo(), this.host.canRedo());
  }

  /** The measures with something in doubt, and its ink in another colour */
  private drawMarks(): void {
    this.layer.el.querySelectorAll('.ink-marks').forEach((g) => g.replaceChildren());
    const flagged = new Set(this.doubts.flatMap((d) => [...d.odd]));
    for (const d of this.ink) {
      d.el.classList.toggle('ink-wet', !flagged.has(d.id));
      d.el.classList.toggle('ink-doubt', flagged.has(d.id));
    }
    for (const g of this.doubts) {
      const drawn = this.ink.filter((d) => g.odd.has(d.id));
      if (!drawn.length) continue;
      const [{ page, sp }] = drawn;
      const b = boxOf(drawn.flatMap((d) => d.points));
      const room = 0.45 * sp;
      this.layer.sheet(page).marks.append(svg('rect', { class: 'ink-odd', x: b.x0 - room, y: b.y0 - room, width: b.x1 - b.x0 + 2 * room, height: b.y1 - b.y0 + 2 * room, rx: 0.3 * sp, 'stroke-width': 0.1 * sp }));
    }
  }

  /** The choices by the ink in doubt, and the little bar by the notes chosen */
  private placePops(): void {
    const { view, desk } = this.host;
    const put = (el: HTMLElement, page: number, box: { x0: number; y0: number; x1: number; y1: number }): void => {
      const at = view.pageBox(page, [box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0]);
      if (!at) return void (el.hidden = true);
      el.hidden = false;
      const { offsetWidth: w, offsetHeight: h } = el;
      // Under what it is about, or over it when the pen's bar is there; never out of what the desk shows
      const below = at.top + at.height + 14;
      const over = this.settings.side === 'top' ? 76 : 0;
      const foot = desk.scrollTop + desk.clientHeight - (over ? 8 : 76);
      let y = below + h + 24 > foot && at.top - h - 14 > desk.scrollTop + over ? at.top - h - 14 : below;
      const [left, right] = [desk.scrollLeft + 12, desk.scrollLeft + desk.clientWidth - w - 12];
      let x = at.left + at.width / 2 - w / 2;
      if (y === below && below + h > foot) {
        // (a phone on its side has room for neither: beside it, on the side with more room)
        y = Math.max(desk.scrollTop + over + 8, foot - h);
        x = at.left + at.width + 14 <= right ? at.left + at.width + 14 : at.left - w - 14;
      }
      x = Math.max(left, Math.min(right, x));
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    };
    const { asked, picked } = this;
    const drawn = asked ? this.ink.filter((d) => asked.odd.has(d.id)) : [];
    if (asked && drawn.length && !this.live) {
      this.panel.showAsk(this.whyOf(asked), asked.choices.map((c) => c.item), asked.acts ? [] : asked.read, asked.acts?.map((a) => a.text), asked.why === 'bar' ? 'dropBar' : 'drop');
      // (off the staff, where the hand has to draw what is missing)
      const [{ page, y, sp }] = drawn;
      const b = boxOf(drawn.flatMap((d) => d.points));
      put(this.panel.ask, page, { ...b, y0: Math.min(b.y0, y - 1.5 * sp), y1: Math.max(b.y1, y + 5.5 * sp) });
    } else this.panel.ask.hidden = true;
    if (picked && !this.drag) put(this.panel.pick, picked.page, picked.box);
    else this.panel.pick.hidden = true;
  }

  private key(event: KeyboardEvent): void {
    // (a menu, a dialog or a field open has its own Escape)
    if ((event.target as HTMLElement).closest?.('input, textarea, [contenteditable], [role="menu"], dialog, [role="dialog"]')) return;
    if (!this.picked && event.key !== 'Escape') return;
    if (event.key === 'Escape') {
      // What is over the score goes first, then what is chosen, then the eraser
      if (this.asked && !this.panel.ask.hidden) this.dismiss();
      else if (this.picked) this.clearPicked();
      else if (this.rubber) this.rubOn(false);
      else return;
    } else if (event.key === 'Delete' || event.key === 'Backspace') void this.erasePicked();
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  /** The strokes of this session in a file on this device, which nobody gets unless the person sends it */
  private saveDrawings(): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ kind: 'melodraft-ink', version: 1, unit: 'staff space', log: this.log })], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'melodraft-desenhos.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    this.say('saved');
  }
}

/** What a barline closed: the strokes that are gone with it, and the ones after it, that go on in the next measure */
interface Closed {
  strokes: number[];
  staff: number;
  measure: number;
  after: number[];
  /** (a time signature: the measure is the same) */
  stay?: boolean;
}
const middle = (d: Drawn): number => {
  const b = boxOf(d.points);
  return (b.x0 + b.x1) / 2;
};
/** A measure's time, as its time signature says it */
const nameOfMeter = (cell: LookCell): string => {
  const den = cell.beats === 720 ? 8 : 1920 / cell.beats;
  return `${(cell.ticks * den) / 1920}/${den}`;
};
export interface InkLeft {
  ink: Drawn[];
  doubts: Doubt[];
  rests: [string, number][];
  opens: { staff: number; measure: number }[];
}
