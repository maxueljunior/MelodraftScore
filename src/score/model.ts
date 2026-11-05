/** What Find / Go to needs to know about a score, independent of rendering. */

export interface MeasureRef {
  /** Zero-based physical position. Frames and printed numbers do not affect it. */
  index: number;
  /** Element in the rendered score. Measures inside a multimeasure rest share one. */
  renderId: string;
  /** The number printed in the score. */
  displayed: number;
  /** Beat of the last chord or rest, as reported in the status bar. */
  lastBeat: number;
  /** Physical span of the multimeasure rest covering this measure, if any. */
  covering?: { first: number; last: number };
}

export interface RehearsalMarkRef {
  id: string;
  text: string;
  measureIndex: number;
  beat: number;
  /** One-based staff number. */
  staff: number;
  staffName: string;
}

export interface PageRef {
  index: number;
  /** First measure on the page; null for a page with no measures. */
  firstMeasureIndex: number | null;
}

export interface ScoreModel {
  measures: MeasureRef[];
  /** In score order: the first match wins. */
  rehearsalMarks: RehearsalMarkRef[];
  pages: PageRef[];
  /** Zero-based page of each rendered measure. */
  pageOfRenderId: Map<string, number>;
}

export type ScoreElement =
  | { kind: 'measure'; measure: MeasureRef }
  | { kind: 'rehearsalMark'; mark: RehearsalMarkRef }
  | { kind: 'page'; page: PageRef };

export interface TimemapEntry {
  qstamp: number;
  on?: string[];
  restsOn?: string[];
  measureOn?: string;
}

const MEI_NS = 'http://www.music-encoding.org/ns/mei';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';

function xmlId(element: Element): string {
  return element.getAttributeNS(XML_NS, 'id') ?? element.getAttribute('xml:id') ?? '';
}

/**
 * Printed number, following the rule behind Measure::no(): a measure excluded
 * from the count (a pickup, MEI metcon="false") shows the next number without
 * consuming it. The real app reports the pickup and the bar after it both as 1.
 */
export function nextDisplayedNumber(
  counter: number,
  excluded: boolean,
  n: string | null,
): { displayed: number; counter: number } {
  if (excluded) return { displayed: counter + 1, counter };
  const parsed = n !== null && /^[0-9]+$/.test(n) ? Number(n) : null;
  const displayed = parsed !== null && parsed > 0 ? parsed : counter + 1;
  return { displayed, counter: displayed };
}

/** Beats in the status bar count time-signature denominators from the bar start. */
export function beatOf(quartersFromBarStart: number, meterUnit: number): number {
  const quartersPerBeat = 4 / meterUnit;
  return Math.floor(quartersFromBarStart / quartersPerBeat + 1e-6) + 1;
}

function readStaffNames(doc: Document): Map<number, string> {
  const names = new Map<number, string>();
  for (const staffDef of Array.from(doc.getElementsByTagNameNS(MEI_NS, 'staffDef'))) {
    const n = Number(staffDef.getAttribute('n'));
    if (!n || names.has(n)) continue;
    const own = Array.from(staffDef.children).find((c) => c.localName === 'label');
    const group = staffDef.parentElement;
    const inherited = group && Array.from(group.children).find((c) => c.localName === 'label');
    names.set(n, (own ?? inherited)?.textContent?.trim() ?? '');
  }
  return names;
}

export function buildScoreModel(
  meiText: string,
  pageCount: number,
  pageOfRenderId: Map<string, number>,
  timemap: TimemapEntry[],
): ScoreModel {
  const doc = new DOMParser().parseFromString(meiText, 'application/xml');
  const parseError = doc.getElementsByTagName('parsererror')[0];
  if (parseError) throw new Error(`Could not read the score: ${parseError.textContent ?? ''}`);

  const onsets = readOnsets(timemap);
  const staffNames = readStaffNames(doc);
  const measures: MeasureRef[] = [];
  const marks: (RehearsalMarkRef & { order: number })[] = [];
  let meterUnit = 4;
  let counter = 0;

  // Document order is score order. meterSig also appears in staffDef/scoreDef.
  const walker = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode() as Element | null; node; node = walker.nextNode() as Element | null) {
    if (node.localName === 'meterSig') {
      meterUnit = Number(node.getAttribute('unit')) || meterUnit;
    } else if (node.localName === 'scoreDef' || node.localName === 'staffDef') {
      meterUnit = Number(node.getAttribute('meter.unit')) || meterUnit;
    } else if (node.localName === 'measure') {
      const renderId = xmlId(node);
      const excluded = node.getAttribute('metcon') === 'false';
      const number = nextDisplayedNumber(counter, excluded, node.getAttribute('n'));
      counter = number.counter;

      const onset = onsets.get(renderId);
      const lastBeat = onset ? beatOf(onset.last - onset.start, meterUnit) : 1;
      const index = measures.length;
      const span = Number(node.getElementsByTagNameNS(MEI_NS, 'multiRest')[0]?.getAttribute('num') ?? 0);

      if (span > 1) {
        const covering = { first: index, last: index + span - 1 };
        for (let i = 0; i < span; i++) {
          measures.push({ index: index + i, renderId, displayed: number.displayed + i, lastBeat: 1, covering });
        }
        counter = number.displayed + span - 1;
      } else {
        measures.push({ index, renderId, displayed: number.displayed, lastBeat });
      }

      for (const reh of Array.from(node.getElementsByTagNameNS(MEI_NS, 'reh'))) {
        const staff = Number(reh.getAttribute('staff')?.split(' ')[0]) || 1;
        const tstamp = Number(reh.getAttribute('tstamp')) || 1;
        marks.push({
          id: xmlId(reh),
          text: (reh.textContent ?? '').replace(/\s+/g, ' ').trim(),
          measureIndex: index,
          beat: Math.floor(tstamp),
          staff,
          staffName: staffNames.get(staff) ?? '',
          order: tstamp,
        });
      }
    }
  }

  const rehearsalMarks = marks
    .map((mark, position) => ({ mark, position }))
    .sort((a, b) => a.mark.measureIndex - b.mark.measureIndex || a.mark.order - b.mark.order || a.position - b.position)
    .map(({ mark: { order: _order, ...mark } }) => mark);

  const pages: PageRef[] = Array.from({ length: pageCount }, (_, index) => ({ index, firstMeasureIndex: null }));
  for (const measure of measures) {
    const page = pages[pageOfRenderId.get(measure.renderId) ?? -1];
    if (page && page.firstMeasureIndex === null) page.firstMeasureIndex = measure.index;
  }

  return { measures, rehearsalMarks, pages, pageOfRenderId };
}

function readOnsets(timemap: TimemapEntry[]): Map<string, { start: number; last: number }> {
  const onsets = new Map<string, { start: number; last: number }>();
  let current: { start: number; last: number } | undefined;
  for (const entry of timemap) {
    if (entry.measureOn) {
      current = { start: entry.qstamp, last: entry.qstamp };
      onsets.set(entry.measureOn, current);
    }
    if (current && (entry.on?.length || entry.restsOn?.length)) current.last = entry.qstamp;
  }
  return onsets;
}
