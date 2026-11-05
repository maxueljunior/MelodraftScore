/**
 * One MusicXML bar as a timeline: per-voice events with a start and a length, plus the
 * other elements (directions, attributes, harmony...) at their positions. Reading uses
 * backup and forward to find where things are; writing puts them back in order.
 */
import { readTuplet, tupletMarks, type Tuplet } from './tuplets';

const childrenOf = (element: Element, name?: string): Element[] => {
  const all = Array.from(element.children);
  return name ? all.filter((child) => child.localName === name) : all;
};
const childText = (element: Element, name: string): string | undefined => childrenOf(element, name)[0]?.textContent?.trim();

/** A chord or a rest. */
export interface BarEvent {
  start: number;
  duration: number;
  voice: string;
  /** The first has no `<chord/>`; the rest do. */
  notes: Element[];
  /** Grace notes written before it. */
  graces: Element[];
  /** Grace notes written after it with nothing following in the bar. */
  trailing: Element[];
  /** Shared by every event of the same tuplet. */
  tuplet: Tuplet | null;
}

interface Positioned {
  tick: number;
  element: Element;
}

const noteDuration = (note: Element): number => Number(childText(note, 'duration')) || 0;
const isGrace = (note: Element): boolean => childrenOf(note, 'grace').length > 0;

export const voiceOf = (note: Element): string => childText(note, 'voice') || '1';
export const isRestEvent = (event: BarEvent): boolean => childrenOf(event.notes[0], 'rest').length > 0;
export const eventEnd = (event: BarEvent): number => event.start + event.duration;

export class BarTimeline {
  events: BarEvent[] = [];
  /** Kept in document order. */
  private readonly others: Positioned[] = [];
  /** How far any voice or element reaches. */
  readonly contentLength: number;

  constructor(readonly measure: Element) {
    let cursor = 0;
    let longest = 0;
    let current: BarEvent | null = null;
    const pendingGraces = new Map<string, Element[]>();
    /** Each voice's open tuplets, innermost last. */
    const open = new Map<string, Tuplet[]>();
    const closeTuplets = (note: Element): void => {
      const stack = open.get(voiceOf(note)) ?? [];
      for (const mark of tupletMarks(note)) if (mark.getAttribute('type') === 'stop') stack.pop();
    };

    for (const child of childrenOf(measure)) {
      if (child.localName === 'backup') {
        cursor -= noteDuration(child);
      } else if (child.localName === 'forward') {
        cursor += noteDuration(child);
      } else if (child.localName === 'note') {
        const voice = voiceOf(child);
        if (isGrace(child)) {
          pendingGraces.set(voice, [...(pendingGraces.get(voice) ?? []), child]);
        } else if (childrenOf(child, 'chord').length > 0 && current) {
          current.notes.push(child);
          closeTuplets(child);
        } else {
          const stack = open.get(voice) ?? [];
          open.set(voice, stack);
          if (tupletMarks(child).some((mark) => mark.getAttribute('type') === 'start')) {
            const tuplet = readTuplet(child);
            if (stack.length > 0) {
              tuplet.foreign = true;
              stack.forEach((outer) => (outer.foreign = true));
            }
            stack.push(tuplet);
          }
          let tuplet = stack.at(-1) ?? null;
          if (!tuplet && childrenOf(child, 'time-modification').length > 0) {
            tuplet = { ...readTuplet(child), foreign: true };
          }
          current = {
            start: cursor,
            duration: noteDuration(child),
            voice,
            notes: [child],
            graces: pendingGraces.get(voice) ?? [],
            trailing: [],
            tuplet,
          };
          pendingGraces.delete(voice);
          this.events.push(current);
          cursor += current.duration;
          closeTuplets(child);
        }
      } else {
        this.others.push({ tick: cursor, element: child });
      }
      longest = Math.max(longest, cursor);
    }

    // A tuplet still open at the end of the bar is one input doesn't understand.
    for (const stack of open.values()) stack.forEach((tuplet) => (tuplet.foreign = true));

    for (const [voice, graces] of pendingGraces) {
      const last = this.eventsIn(voice).at(-1);
      if (last) last.trailing = graces;
    }
    this.contentLength = longest;
  }

  /** In time order. */
  eventsIn(voice: string): BarEvent[] {
    return this.events.filter((event) => event.voice === voice).sort((a, b) => a.start - b.start);
  }

  /** Attributes in the bar, with where they take effect. */
  attributes(): Positioned[] {
    return this.others.filter((other) => other.element.localName === 'attributes');
  }

  /** Puts everything back. Voices follow one another with backup and forward, like an export. */
  write(): void {
    const doc = this.measure.ownerDocument;
    const output: Element[] = [];
    let cursor = 0;

    const moveTo = (tick: number): void => {
      if (tick === cursor) return;
      const move = doc.createElement(tick < cursor ? 'backup' : 'forward');
      const duration = doc.createElement('duration');
      duration.textContent = String(Math.abs(tick - cursor));
      move.append(duration);
      output.push(move);
      cursor = tick;
    };

    const emitEvent = (event: BarEvent): void => {
      moveTo(event.start);
      output.push(...event.graces, ...event.notes, ...event.trailing);
      cursor = eventEnd(event);
    };

    const isRightBarline = (element: Element): boolean =>
      element.localName === 'barline' && (element.getAttribute('location') ?? 'right') === 'right';
    const placed = this.others.filter((other) => !isRightBarline(other.element));
    const voices = [...new Set(this.events.map((event) => event.voice))].sort((a, b) => Number(a) - Number(b));

    // Other elements travel with the first voice, ahead of anything starting at the same tick.
    let next = 0;
    const emitOthersUpTo = (tick: number): void => {
      while (next < placed.length && placed[next].tick <= tick) {
        moveTo(placed[next].tick);
        output.push(placed[next].element);
        next++;
      }
    };
    placed.sort((a, b) => a.tick - b.tick);

    voices.forEach((voice, index) => {
      for (const event of this.eventsIn(voice)) {
        if (index === 0) emitOthersUpTo(event.start);
        emitEvent(event);
      }
      if (index === 0) emitOthersUpTo(Infinity);
    });
    if (voices.length === 0) emitOthersUpTo(Infinity);

    output.push(...this.others.filter((other) => isRightBarline(other.element)).map((other) => other.element));
    this.measure.replaceChildren(...output);
  }
}
