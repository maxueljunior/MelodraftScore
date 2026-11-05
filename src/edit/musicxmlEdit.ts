/**
 * Edits on a MusicXML document. Each function changes the document in place and
 * returns whether anything changed. Selection indices are physical measures, the
 * same numbering Find / Go to uses.
 */
import { CLEFS } from '../score/mscx';

export interface EditRange {
  first: number;
  last: number;
  /** Zero-based staff across the whole score. */
  staff: number;
}

export interface InstrumentToAdd {
  id: string;
  name: string;
  staves: number;
  clefs: string[];
  chromatic?: number;
  diatonic?: number;
}

const ATTRIBUTE_ORDER = ['footnote', 'level', 'divisions', 'key', 'time', 'staves', 'part-symbol', 'instruments', 'clef', 'staff-details', 'transpose', 'directive', 'measure-style'];
export const NOTE_ORDER_AFTER_ACCIDENTAL = ['time-modification', 'stem', 'notehead', 'notehead-text', 'staff', 'beam', 'notations', 'lyric', 'play', 'listen'];

function fragment(doc: Document, markup: string): Element {
  const parsed = new DOMParser().parseFromString(markup, 'application/xml').documentElement;
  return doc.importNode(parsed, true) as Element;
}

function childrenOf(element: Element, name?: string): Element[] {
  const all = Array.from(element.children);
  return name ? all.filter((child) => child.localName === name) : all;
}

function childText(element: Element, name: string): string | undefined {
  return childrenOf(element, name)[0]?.textContent?.trim();
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const partsOf = (doc: Document): Element[] => childrenOf(doc.documentElement, 'part');
export const measuresOf = (part: Element): Element[] => childrenOf(part, 'measure');

function staffCount(part: Element): number {
  return Number(part.getElementsByTagName('staves')[0]?.textContent) || 1;
}

/** Finds the part holding a score-wide staff index, and that staff's number inside it. */
export function locateStaff(doc: Document, staff: number): { part: Element; number: number; multi: boolean } | null {
  let remaining = staff;
  for (const part of partsOf(doc)) {
    const count = staffCount(part);
    if (remaining < count) return { part, number: remaining + 1, multi: count > 1 };
    remaining -= count;
  }
  return null;
}

const STAFF_START_TAGS = new Set(['print', 'attributes']);

function isLeadingElement(child: Element): boolean {
  return STAFF_START_TAGS.has(child.localName) || (child.localName === 'barline' && child.getAttribute('location') === 'left');
}

/** Puts a node where the bar's music begins, after any layout and attribute changes. */
function insertAtBarStart(measure: Element, node: Element): void {
  const firstMusic = childrenOf(measure).find((child) => !isLeadingElement(child)) ?? null;
  measure.insertBefore(node, firstMusic);
}

function attributesAtBarStart(measure: Element): Element {
  for (const child of childrenOf(measure)) {
    if (child.localName === 'attributes') return child;
    if (!isLeadingElement(child)) break;
  }
  const attributes = measure.ownerDocument.createElement('attributes');
  insertAtBarStart(measure, attributes);
  return attributes;
}

function insertOrdered(parent: Element, node: Element, order: string[]): void {
  const rank = order.indexOf(node.localName);
  const later = childrenOf(parent).find((child) => order.indexOf(child.localName) > rank) ?? null;
  parent.insertBefore(node, later);
}

function noteStaff(note: Element): number {
  return Number(childText(note, 'staff')) || 1;
}

function notesOnStaff(measure: Element, staffNumber: number): Element[] {
  return childrenOf(measure, 'note').filter((note) => noteStaff(note) === staffNumber);
}

const isSounding = (note: Element): boolean => childrenOf(note, 'rest').length === 0;
const isChordMember = (note: Element): boolean => childrenOf(note, 'chord').length > 0;

function notations(note: Element): Element {
  const existing = childrenOf(note, 'notations')[0];
  if (existing) return existing;
  const created = note.ownerDocument.createElement('notations');
  const lyric = childrenOf(note, 'lyric')[0] ?? null;
  note.insertBefore(created, lyric);
  return created;
}

function grouped(parent: Element, name: string): Element {
  const existing = childrenOf(parent, name)[0];
  if (existing) return existing;
  const created = parent.ownerDocument.createElement(name);
  parent.append(created);
  return created;
}

function direction(doc: Document, type: string, placement: 'above' | 'below', staffNumber: number | null, sound = ''): Element {
  const staff = staffNumber ? `<staff>${staffNumber}</staff>` : '';
  return fragment(doc, `<direction placement="${placement}"><direction-type>${type}</direction-type>${staff}${sound}</direction>`);
}

// Marks and text

const STANDARD_DYNAMICS = new Set(['p', 'pp', 'ppp', 'pppp', 'ppppp', 'pppppp', 'f', 'ff', 'fff', 'ffff', 'fffff', 'ffffff', 'mp', 'mf', 'sf', 'sfp', 'sfpp', 'fp', 'rf', 'rfz', 'sfz', 'sffz', 'fz', 'n', 'pf', 'sfzp']);

export function addDynamic(doc: Document, range: EditRange, subtype: string): boolean {
  const location = locateStaff(doc, range.staff);
  const measure = location && measuresOf(location.part)[range.first];
  if (!location || !measure) return false;
  const mark = STANDARD_DYNAMICS.has(subtype) ? `<${subtype}/>` : `<other-dynamics>${escapeXml(subtype)}</other-dynamics>`;
  insertAtBarStart(measure, direction(doc, `<dynamics>${mark}</dynamics>`, 'below', location.multi ? location.number : null));
  return true;
}

export function addStaffText(doc: Document, range: EditRange, text: string, placement: 'above' | 'below' = 'above'): boolean {
  const location = locateStaff(doc, range.staff);
  const measure = location && measuresOf(location.part)[range.first];
  if (!location || !measure) return false;
  insertAtBarStart(measure, direction(doc, `<words>${escapeXml(text)}</words>`, placement, location.multi ? location.number : null));
  return true;
}

/** System-wide items live on the first part, which is how the formats store them. */
export function addSystemText(doc: Document, range: EditRange, text: string): boolean {
  const measure = measuresOf(partsOf(doc)[0])[range.first];
  if (!measure) return false;
  insertAtBarStart(measure, direction(doc, `<words>${escapeXml(text)}</words>`, 'above', null));
  return true;
}

export function addTempo(doc: Document, range: EditRange, words: string, bpm: number): boolean {
  const measure = measuresOf(partsOf(doc)[0])[range.first];
  if (!measure) return false;
  insertAtBarStart(measure, direction(doc, `<words>${escapeXml(words)}</words>`, 'above', null, `<sound tempo="${bpm}"/>`));
  return true;
}

/** Labels marks A, B, C... like the app's automatic sequence, skipping letters in use. */
export function addRehearsalMark(doc: Document, range: EditRange): boolean {
  const measure = measuresOf(partsOf(doc)[0])[range.first];
  if (!measure) return false;
  const used = new Set(Array.from(doc.getElementsByTagName('rehearsal')).map((mark) => mark.textContent?.trim()));
  let label = 'A';
  for (let code = 65; code <= 90; code++) {
    label = String.fromCharCode(code);
    if (!used.has(label)) break;
  }
  insertAtBarStart(measure, direction(doc, `<rehearsal>${label}</rehearsal>`, 'above', null));
  return true;
}

/** Adds to every chord in the range, as applying a palette articulation does. */
export function addArticulation(doc: Document, range: EditRange, group: 'articulations' | 'technical', names: string[]): boolean {
  const location = locateStaff(doc, range.staff);
  if (!location) return false;
  let changed = false;
  measuresOf(location.part)
    .slice(range.first, range.last + 1)
    .forEach((measure) => {
      for (const note of notesOnStaff(measure, location.number)) {
        if (!isSounding(note) || isChordMember(note)) continue;
        const holder = grouped(notations(note), group);
        for (const name of names) {
          if (childrenOf(holder, name).length === 0) holder.append(doc.createElement(name));
        }
        changed = true;
      }
    });
  return changed;
}

/** A slur needs two different chords, so a range holding one does nothing. */
export function addSlur(doc: Document, range: EditRange): boolean {
  const location = locateStaff(doc, range.staff);
  if (!location) return false;
  const chords = measuresOf(location.part)
    .slice(range.first, range.last + 1)
    .flatMap((measure) => notesOnStaff(measure, location.number))
    .filter((note) => isSounding(note) && !isChordMember(note));
  if (chords.length < 2) return false;
  notations(chords[0]).append(fragment(doc, '<slur type="start" number="1"/>'));
  notations(chords[chords.length - 1]).append(fragment(doc, '<slur type="stop" number="1"/>'));
  return true;
}

// Barlines

const BAR_STYLES: Record<string, string> = {
  NORMAL: 'regular', DOUBLE: 'light-light', BROKEN: 'dashed', END: 'light-heavy', DOTTED: 'dotted',
  REVERSE_END: 'heavy-light', HEAVY: 'heavy', DOUBLE_HEAVY: 'heavy-heavy',
};

function setBarline(doc: Document, measure: Element, location: 'left' | 'right', markup: string): void {
  childrenOf(measure, 'barline')
    .filter((barline) => (barline.getAttribute('location') ?? 'right') === location)
    .forEach((barline) => barline.remove());
  const node = fragment(doc, `<barline location="${location}">${markup}</barline>`);
  if (location === 'right') measure.append(node);
  else {
    const print = childrenOf(measure, 'print')[0];
    measure.insertBefore(node, print ? print.nextElementSibling : measure.firstElementChild);
  }
}

const REPEAT_FORWARD = '<bar-style>heavy-light</bar-style><repeat direction="forward"/>';
const REPEAT_BACKWARD = '<bar-style>light-heavy</bar-style><repeat direction="backward"/>';

/** Barlines run through every part. They go on the right edge of the range. */
export function setBarlineType(doc: Document, range: EditRange, type: string): boolean {
  let changed = false;
  for (const part of partsOf(doc)) {
    const measures = measuresOf(part);
    const first = measures[range.first];
    const last = measures[range.last];
    if (!first || !last) continue;
    changed = true;
    if (type === 'START_REPEAT') {
      setBarline(doc, first, 'left', REPEAT_FORWARD);
    } else if (type === 'END_REPEAT') {
      setBarline(doc, last, 'right', REPEAT_BACKWARD);
    } else if (type === 'END_START_REPEAT') {
      setBarline(doc, last, 'right', REPEAT_BACKWARD);
      const next = measures[range.last + 1];
      if (next) setBarline(doc, next, 'left', REPEAT_FORWARD);
    } else {
      setBarline(doc, last, 'right', `<bar-style>${BAR_STYLES[type] ?? 'regular'}</bar-style>`);
    }
  }
  return changed;
}

// Clefs

function clefMarkup(code: string, number: number | null): string {
  const clef = CLEFS[code] ?? CLEFS.G;
  const attribute = number ? ` number="${number}"` : '';
  const line = clef.sign === 'percussion' ? '' : `<line>${clef.line}</line>`;
  const octave = clef.octave ? `<clef-octave-change>${clef.octave}</clef-octave-change>` : '';
  return `<clef${attribute}><sign>${clef.sign}</sign>${line}${octave}</clef>`;
}

export function setClef(doc: Document, range: EditRange, code: string): boolean {
  const location = locateStaff(doc, range.staff);
  const measure = location && measuresOf(location.part)[range.first];
  if (!location || !measure) return false;
  const number = location.multi ? location.number : null;
  const attributes = attributesAtBarStart(measure);
  childrenOf(attributes, 'clef')
    .filter((clef) => (Number(clef.getAttribute('number')) || 1) === location.number)
    .forEach((clef) => clef.remove());
  insertOrdered(attributes, fragment(doc, clefMarkup(code, number)), ATTRIBUTE_ORDER);
  return true;
}

// Key signatures

const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

export function keyAlter(fifths: number, step: string): number {
  if (fifths > 0) return SHARP_ORDER.slice(0, fifths).includes(step) ? 1 : 0;
  if (fifths < 0) return FLAT_ORDER.slice(0, -fifths).includes(step) ? -1 : 0;
  return 0;
}

export const ACCIDENTAL_NAMES: Record<string, string> = { '-2': 'flat-flat', '-1': 'flat', '0': 'natural', '1': 'sharp', '2': 'double-sharp' };

/** Pitches stay put when the key changes, so the accidentals needed to spell them change. */
function respellAccidentals(part: Element, fromMeasure: number, fifths: number): void {
  const measures = measuresOf(part);
  for (let index = fromMeasure; index < measures.length; index++) {
    const measure = measures[index];
    if (index > fromMeasure && measure.getElementsByTagName('fifths').length > 0) return;

    const inBar = new Map<string, number>();
    for (const note of childrenOf(measure, 'note')) {
      const pitch = childrenOf(note, 'pitch')[0];
      if (!pitch) continue;
      const step = childText(pitch, 'step') ?? 'C';
      const alter = Number(childText(pitch, 'alter')) || 0;
      const key = `${noteStaff(note)}:${step}${childText(pitch, 'octave')}`;
      const expected = inBar.get(key) ?? keyAlter(fifths, step);
      const tiedOver = childrenOf(note, 'tie').some((tie) => tie.getAttribute('type') === 'stop');

      childrenOf(note, 'accidental').forEach((accidental) => accidental.remove());
      if (alter !== expected && !tiedOver && ACCIDENTAL_NAMES[String(alter)]) {
        const accidental = note.ownerDocument.createElement('accidental');
        accidental.textContent = ACCIDENTAL_NAMES[String(alter)];
        const later = childrenOf(note).find((child) => NOTE_ORDER_AFTER_ACCIDENTAL.includes(child.localName)) ?? null;
        note.insertBefore(accidental, later);
      }
      inBar.set(key, alter);
    }
  }
}

/** Semitones of transposition as a shift on the circle of fifths, in -5..6. */
export function fifthsShift(chromatic: number): number {
  const shift = (((-chromatic * 7) % 12) + 12) % 12;
  return shift > 6 ? shift - 12 : shift;
}

function partTransposition(part: Element): number {
  return Number(part.getElementsByTagName('chromatic')[0]?.textContent) || 0;
}

/** Takes concert-pitch fifths. Transposing parts get their own written key. */
export function setKeySignature(doc: Document, range: EditRange, concertFifths: number): boolean {
  let changed = false;
  for (const part of partsOf(doc)) {
    const measure = measuresOf(part)[range.first];
    if (!measure) continue;
    const fifths = concertFifths + fifthsShift(partTransposition(part));
    const attributes = attributesAtBarStart(measure);
    childrenOf(attributes, 'key').forEach((key) => key.remove());
    insertOrdered(attributes, fragment(doc, `<key><fifths>${fifths}</fifths></key>`), ATTRIBUTE_ORDER);
    respellAccidentals(part, range.first, fifths);
    changed = true;
  }
  return changed;
}

// Instruments

/** Bar length from the furthest point any voice reaches. */
function measureDuration(measure: Element): number {
  let cursor = 0;
  let longest = 0;
  for (const child of childrenOf(measure)) {
    const duration = Number(childText(child, 'duration')) || 0;
    if (child.localName === 'backup') cursor -= duration;
    else if (child.localName === 'forward' || (child.localName === 'note' && !isChordMember(child) && childrenOf(child, 'grace').length === 0)) cursor += duration;
    longest = Math.max(longest, cursor);
  }
  return longest;
}

function uniquePartId(doc: Document): string {
  const used = new Set(partsOf(doc).map((part) => part.getAttribute('id')));
  for (let number = used.size + 1; ; number++) {
    if (!used.has(`P${number}`)) return `P${number}`;
  }
}

/** Adds an empty part at the bottom of the score, following the first part's bars. */
export function addInstrument(doc: Document, instrument: InstrumentToAdd): boolean {
  const reference = partsOf(doc)[0];
  const partList = doc.getElementsByTagName('part-list')[0];
  if (!reference || !partList) return false;

  const id = uniquePartId(doc);
  const shift = fifthsShift(instrument.chromatic ?? 0) - fifthsShift(partTransposition(reference));
  const multi = instrument.staves > 1;
  let divisions = '1';
  let measures = '';
  let first = true;

  for (const measure of measuresOf(reference)) {
    const number = measure.getAttribute('number') ?? '';
    const implicit = measure.getAttribute('implicit') === 'yes' ? ' implicit="yes"' : '';
    const print = Array.from(measure.children).find((child) => child.localName === 'print');
    const attributes = childrenOf(measure, 'attributes');
    divisions = attributes.map((a) => childText(a, 'divisions')).find(Boolean) ?? divisions;

    const key = attributes.flatMap((a) => childrenOf(a, 'key'))[0];
    const fifths = key ? `<key><fifths>${(Number(childText(key, 'fifths')) || 0) + shift}</fifths></key>` : '';
    const time = attributes.flatMap((a) => childrenOf(a, 'time'))[0];
    const timeXml = time ? new XMLSerializer().serializeToString(time).replace(/ xmlns="[^"]*"/, '') : '';

    let attributeXml = first ? `<divisions>${divisions}</divisions>` : '';
    attributeXml += fifths + timeXml;
    if (first) {
      if (multi) attributeXml += `<staves>${instrument.staves}</staves>`;
      attributeXml += instrument.clefs.map((clef, s) => clefMarkup(clef, multi ? s + 1 : null)).join('');
      if (instrument.chromatic) {
        attributeXml += `<transpose><diatonic>${instrument.diatonic ?? 0}</diatonic><chromatic>${instrument.chromatic}</chromatic></transpose>`;
      }
    }

    const duration = measureDuration(measure);
    let notes = '';
    for (let staff = 1; staff <= instrument.staves; staff++) {
      if (staff > 1) notes += `<backup><duration>${duration}</duration></backup>`;
      const staffTag = multi ? `<staff>${staff}</staff>` : '';
      notes += `<note><rest measure="yes"/><duration>${duration}</duration><voice>${(staff - 1) * 4 + 1}</voice>${staffTag}</note>`;
    }

    // Barlines and repeats belong to the whole bar. A part without them makes the real
    // app drop them on import, since the last part read decides.
    const barlinesAt = (side: string): string =>
      childrenOf(measure, 'barline')
        .filter((barline) => (barline.getAttribute('location') ?? 'right') === side)
        .map((barline) => new XMLSerializer().serializeToString(barline).replace(/ xmlns="[^"]*"/, ''))
        .join('');

    const printXml = print?.getAttribute('new-system') === 'yes' ? '<print new-system="yes"/>' : '';
    const attributeBlock = attributeXml ? `<attributes>${attributeXml}</attributes>` : '';
    measures += `<measure number="${escapeXml(number)}"${implicit}>${printXml}${barlinesAt('left')}${attributeBlock}${notes}${barlinesAt('right')}</measure>`;
    first = false;
  }

  partList.append(fragment(doc, `<score-part id="${id}"><part-name>${escapeXml(instrument.name)}</part-name></score-part>`));
  doc.documentElement.append(fragment(doc, `<part id="${id}">${measures}</part>`));

  // A saved page layout no longer fits with another staff, so pages are recomputed.
  Array.from(doc.getElementsByTagName('print')).forEach((print) => print.removeAttribute('new-page'));
  return true;
}
