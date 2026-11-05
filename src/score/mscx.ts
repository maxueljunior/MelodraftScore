/**
 * Converts the MuseScore native score format (.mscx, the XML inside .mscz) to
 * MusicXML for the renderer. Measures, rehearsal marks and manual breaks, which
 * Find / Go to depends on, are exact. Notation the converter does not handle is
 * reported in `warnings` rather than dropped silently.
 */

export interface ConversionResult {
  musicxml: string;
  title: string;
  warnings: string[];
}

const DURATION_IN_QUARTERS: Record<string, number> = {
  long: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 1 / 2, '16th': 1 / 4,
  '32nd': 1 / 8, '64th': 1 / 16, '128th': 1 / 32, '256th': 1 / 64, '512th': 1 / 128, '1024th': 1 / 256,
};

export const CLEFS: Record<string, { sign: string; line: number; octave?: number }> = {
  G: { sign: 'G', line: 2 }, G8va: { sign: 'G', line: 2, octave: 1 }, G8vb: { sign: 'G', line: 2, octave: -1 },
  G15ma: { sign: 'G', line: 2, octave: 2 }, G15mb: { sign: 'G', line: 2, octave: -2 },
  F: { sign: 'F', line: 4 }, F8va: { sign: 'F', line: 4, octave: 1 }, F8vb: { sign: 'F', line: 4, octave: -1 },
  F15ma: { sign: 'F', line: 4, octave: 2 }, F15mb: { sign: 'F', line: 4, octave: -2 },
  C1: { sign: 'C', line: 1 }, C2: { sign: 'C', line: 2 }, C3: { sign: 'C', line: 3 }, C4: { sign: 'C', line: 4 },
  C5: { sign: 'C', line: 5 }, PERC: { sign: 'percussion', line: 2 }, TAB: { sign: 'G', line: 2 },
};

const ACCIDENTALS: Record<string, string> = {
  accidentalSharp: 'sharp', accidentalFlat: 'flat', accidentalNatural: 'natural',
  accidentalDoubleSharp: 'double-sharp', accidentalDoubleFlat: 'flat-flat',
};

const ARTICULATIONS: [RegExp, string][] = [
  [/staccatissimo/i, 'staccatissimo'], [/staccato/i, 'staccato'], [/tenuto/i, 'tenuto'],
  [/marcato/i, 'strong-accent'], [/accent/i, 'accent'],
];

const DYNAMICS = new Set([
  'p', 'pp', 'ppp', 'pppp', 'ppppp', 'pppppp', 'f', 'ff', 'fff', 'ffff', 'fffff', 'ffffff',
  'mp', 'mf', 'sf', 'sfp', 'sfpp', 'fp', 'rf', 'rfz', 'sfz', 'sffz', 'fz',
]);

const SYMBOL_TEXT: Record<string, string> = {
  metNoteQuarterUp: '♩', metNoteHalfUp: '𝅗𝅥', metNote8thUp: '♪', metAugmentationDot: '.', space: ' ',
};

const DRUM_HEADS: Record<string, string> = { cross: 'x', xcircle: 'circle-x', diamond: 'diamond', slash: 'slash', triangle: 'triangle' };

const DIATONIC_STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
/** MusicXML places the top line of a one-line staff at E4 (octave 4, step 2). */
const ONE_LINE_STAFF_POSITION = 4 * 7 + 2;

interface Drum {
  line: number;
  head?: string;
}

interface StaffInfo {
  lines: number;
  /** Set for percussion staves, which map each pitch to a position on the staff. */
  drums: Map<number, Drum> | null;
}

const IGNORED_VOICE_ELEMENTS = new Set(['eid', 'linkedMain', 'linked', 'Beam', 'BarLine', 'trailingSpace', 'visible']);

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function childrenOf(element: Element, name?: string): Element[] {
  const all = Array.from(element.children);
  return name ? all.filter((child) => child.localName === name) : all;
}

function child(element: Element, name: string): Element | undefined {
  return childrenOf(element, name)[0];
}

function childText(element: Element, name: string): string | undefined {
  return child(element, name)?.textContent?.trim();
}

/** Text with inline formatting removed, as EngravingItem::plainText does. */
function plainText(element: Element | undefined): string {
  if (!element) return '';
  let text = '';
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent ?? '';
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const inner = node as Element;
      text += inner.localName === 'sym' ? (SYMBOL_TEXT[inner.textContent?.trim() ?? ''] ?? '') : plainText(inner);
    }
  }
  return text;
}

/** tpc numbers the line of fifths: C=14, G=15, F=13. */
function spellTpc(tpc: number): { step: string; alter: number } {
  const steps = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const offset = tpc + 1;
  return { step: steps[((offset % 7) + 7) % 7], alter: Math.floor(offset / 7) - 2 };
}

function fractionInQuarters(text: string | undefined): number {
  const [numerator, denominator] = (text ?? '').split('/').map(Number);
  return numerator && denominator ? (numerator * 4) / denominator : 0;
}

interface NoteEvent {
  position: number;
  duration: number;
  xml: (beam: string) => string;
  beamable: boolean;
  beamBreak: boolean;
  notations: string[];
  isRest: boolean;
}

class Converter {
  private readonly unsupported = new Set<string>();
  private readonly division: number;
  private readonly score: Element;
  private readonly staves: Element[];

  constructor(score: Element) {
    this.score = score;
    this.division = Number(childText(score, 'Division')) || 480;
    this.staves = childrenOf(score, 'Staff');
  }

  private ticks(quarters: number): number {
    return Math.round(quarters * this.division);
  }

  convert(): ConversionResult {
    const parts = childrenOf(this.score, 'Part');
    if (parts.length === 0 || this.staves.length === 0) throw new Error('This file does not contain a score.');

    const concertPitch = this.score.querySelector(':scope > Style > concertPitch')?.textContent?.trim() === '1';
    const title = this.findFrameText('title');
    const composer = this.findFrameText('composer');
    const measureCount = childrenOf(this.staves[0], 'Measure').length;
    const breaks = this.readBreaks();
    const numbers = this.measureNumbers();

    let staffCursor = 0;
    const partList: string[] = [];
    const partXml: string[] = [];
    parts.forEach((part, partIndex) => {
      const staffCount = Math.max(childrenOf(part, 'Staff').length, 1);
      const staves = this.staves.slice(staffCursor, staffCursor + staffCount);
      staffCursor += staffCount;
      const instrument = child(part, 'Instrument');
      const name = plainText(instrument && child(instrument, 'longName')) || childText(part, 'trackName') || `Part ${partIndex + 1}`;
      const id = `P${partIndex + 1}`;
      partList.push(`<score-part id="${id}"><part-name>${escapeXml(name.trim())}</part-name></score-part>`);
      partXml.push(this.convertPart(id, part, staves, measureCount, breaks, numbers, concertPitch));
    });

    const identification = composer ? `<identification><creator type="composer">${escapeXml(composer)}</creator></identification>` : '';
    const musicxml =
      `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0">` +
      `<work><work-title>${escapeXml(title)}</work-title></work>${identification}` +
      `<part-list>${partList.join('')}</part-list>${partXml.join('')}</score-partwise>`;

    return { musicxml, title, warnings: Array.from(this.unsupported).sort() };
  }

  private findFrameText(style: string): string {
    for (const frame of childrenOf(this.staves[0], 'VBox')) {
      for (const text of childrenOf(frame, 'Text')) {
        if (childText(text, 'style')?.toLowerCase() === style) return plainText(child(text, 'text')).trim();
      }
    }
    return '';
  }

  /** A LayoutBreak ends the system of its measure, so it lands on the next measure. */
  private readBreaks(): Map<number, 'page' | 'line'> {
    const breaks = new Map<number, 'page' | 'line'>();
    let measureIndex = 0;
    for (const item of Array.from(this.staves[0].children)) {
      const subtype = child(item, 'LayoutBreak') && childText(child(item, 'LayoutBreak')!, 'subtype');
      if (item.localName === 'Measure') measureIndex++;
      if (subtype === 'page' || subtype === 'section') breaks.set(measureIndex, 'page');
      else if (subtype === 'line') breaks.set(measureIndex, 'line');
    }
    return breaks;
  }

  private measureNumbers(): { number: number; implicit: boolean }[] {
    let counter = 0;
    return childrenOf(this.staves[0], 'Measure').map((measure) => {
      const implicit = childText(measure, 'irregular') === '1';
      counter += Number(childText(measure, 'noOffset')) || 0;
      if (implicit) return { number: Math.max(counter, 0), implicit };
      counter += 1;
      return { number: counter, implicit };
    });
  }

  private convertPart(
    id: string,
    part: Element,
    staves: Element[],
    measureCount: number,
    breaks: Map<number, 'page' | 'line'>,
    numbers: { number: number; implicit: boolean }[],
    concertPitch: boolean,
  ): string {
    const instrument = child(part, 'Instrument');
    const transposition = concertPitch || !instrument ? 0 : Number(childText(instrument, 'transposeChromatic')) || 0;
    const defaultClefs = this.defaultClefs(part, instrument, staves.length, concertPitch);
    const staffInfo = this.staffInfo(part, instrument, staves.length);
    const measures = staves.map((staff) => childrenOf(staff, 'Measure'));
    const meter = { numerator: 4, denominator: 4 };
    let xml = `<part id="${id}">`;

    for (let m = 0; m < measureCount; m++) {
      const info = numbers[m];
      xml += `<measure number="${info.number}"${info.implicit ? ' implicit="yes"' : ''}>`;
      const pageBreak = breaks.get(m);
      if (pageBreak) xml += pageBreak === 'page' ? '<print new-page="yes"/>' : '<print new-system="yes"/>';

      const first = measures[0][m];
      if (first && child(first, 'startRepeat')) {
        xml += '<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>';
      }

      if (m === 0) {
        const clefs = defaultClefs
          .map((clef, s) => (this.firstMeasureHasClef(measures[s][0]) ? '' : this.clefXml(clef, s + 1, staves.length)))
          .join('');
        const details = staffInfo
          .map((info, s) =>
            info.lines === 5
              ? ''
              : `<staff-details${staves.length > 1 ? ` number="${s + 1}"` : ''}><staff-lines>${info.lines}</staff-lines></staff-details>`,
          )
          .join('');
        xml += `<attributes><divisions>${this.division}</divisions>${staves.length > 1 ? `<staves>${staves.length}</staves>` : ''}${clefs}${details}</attributes>`;
      }

      let cursor = 0;
      let barStyle: string | undefined;
      measures.forEach((staffMeasures, s) => {
        const measure = staffMeasures[m];
        if (!measure) return;
        childrenOf(measure, 'voice').forEach((voice, v) => {
          const result = this.convertVoice(voice, v + 1 + s * 4, s + 1, staves.length, cursor, transposition, concertPitch, meter, staffInfo[s]);
          xml += result.xml;
          cursor = result.cursor;
          barStyle = barStyle ?? result.barStyle;
        });
      });

      const repeatEnd = first && child(first, 'endRepeat');
      if (repeatEnd) {
        const times = Number(repeatEnd.textContent) || 2;
        xml += `<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"${times > 2 ? ` times="${times}"` : ''}/></barline>`;
      } else if (barStyle) {
        xml += `<barline location="right"><bar-style>${barStyle}</bar-style></barline>`;
      }
      xml += '</measure>';
    }
    return `${xml}</part>`;
  }

  /** A staff clef wins over its instrument's. Octave-transposing parts store two of each. */
  private defaultClefs(part: Element, instrument: Element | undefined, staffCount: number, concertPitch: boolean): string[] {
    const partStaves = childrenOf(part, 'Staff');
    const staffTags = concertPitch ? ['defaultConcertClef', 'defaultClef'] : ['defaultTransposingClef', 'defaultClef', 'defaultConcertClef'];
    const instrumentTags = concertPitch ? ['concertClef', 'clef'] : ['transposingClef', 'clef', 'concertClef'];

    return Array.from({ length: staffCount }, (_, s) => {
      const staff = partStaves[s];
      for (const tag of staffTags) {
        const clef = staff && childText(staff, tag);
        if (clef) return clef;
      }
      for (const tag of instrumentTags) {
        const clefs = instrument ? childrenOf(instrument, tag) : [];
        const clef = clefs.find((candidate) => (Number(candidate.getAttribute('staff')) || 1) === s + 1)?.textContent?.trim();
        if (clef) return clef;
      }
      return 'G';
    });
  }

  private staffInfo(part: Element, instrument: Element | undefined, staffCount: number): StaffInfo[] {
    const partStaves = childrenOf(part, 'Staff');
    const drums = new Map<number, Drum>();
    for (const drum of instrument ? childrenOf(instrument, 'Drum') : []) {
      drums.set(Number(drum.getAttribute('pitch')), {
        line: Number(childText(drum, 'line')) || 0,
        head: DRUM_HEADS[childText(drum, 'head') ?? ''],
      });
    }
    return Array.from({ length: staffCount }, (_, s) => {
      const staffType = partStaves[s] && child(partStaves[s], 'StaffType');
      return {
        lines: Number(staffType && childText(staffType, 'lines')) || 5,
        drums: staffType?.getAttribute('group') === 'percussion' ? drums : null,
      };
    });
  }

  private firstMeasureHasClef(measure: Element | undefined): boolean {
    const voice = measure && child(measure, 'voice');
    if (!voice) return false;
    for (const item of Array.from(voice.children)) {
      if (item.localName === 'Clef') return true;
      if (item.localName === 'Chord' || item.localName === 'Rest') return false;
    }
    return false;
  }

  private clefXml(type: string, staff: number, staffCount: number): string {
    const clef = CLEFS[type] ?? CLEFS.G;
    const number = staffCount > 1 ? ` number="${staff}"` : '';
    const octave = clef.octave ? `<clef-octave-change>${clef.octave}</clef-octave-change>` : '';
    const line = clef.sign === 'percussion' ? '' : `<line>${clef.line}</line>`;
    return `<clef${number}><sign>${clef.sign}</sign>${line}${octave}</clef>`;
  }

  private convertVoice(
    voice: Element,
    voiceNumber: number,
    staff: number,
    staffCount: number,
    startCursor: number,
    transposition: number,
    concertPitch: boolean,
    meter: { numerator: number; denominator: number },
    staffInfo: StaffInfo,
  ): { xml: string; cursor: number; barStyle?: string } {
    const staffTag = staffCount > 1 ? `<staff>${staff}</staff>` : '';
    const output: (string | NoteEvent)[] = [];
    let cursor = startCursor;
    let position = 0;
    let tupletStack: { actual: number; normal: number }[] = [];
    let tupletStartPending = false;
    let lastNote: NoteEvent | undefined;
    let fermataPending = false;
    let barStyle: string | undefined;

    const moveTo = (target: number): void => {
      if (cursor > target) output.push(`<backup><duration>${cursor - target}</duration></backup>`);
      else if (cursor < target) output.push(`<forward><duration>${target - cursor}</duration><voice>${voiceNumber}</voice>${staffTag}</forward>`);
      cursor = target;
    };
    const direction = (type: string, placement: string, sound = ''): void => {
      moveTo(position);
      output.push(`<direction placement="${placement}"><direction-type>${type}</direction-type>${staffTag}${sound}</direction>`);
    };
    const attributes = (content: string): void => {
      moveTo(position);
      output.push(`<attributes>${content}</attributes>`);
    };

    for (const item of Array.from(voice.children)) {
      switch (item.localName) {
        case 'location':
          position += this.ticks(fractionInQuarters(childText(item, 'fractions')));
          break;
        case 'Clef': {
          const type = concertPitch
            ? childText(item, 'concertClefType')
            : childText(item, 'transposingClefType') ?? childText(item, 'concertClefType');
          attributes(this.clefXml(type ?? childText(item, 'subtype') ?? 'G', staff, staffCount));
          break;
        }
        case 'KeySig': {
          const fifths = (!concertPitch && childText(item, 'actualKey')) || childText(item, 'concertKey') || childText(item, 'accidental') || '0';
          attributes(`<key${staffCount > 1 ? ` number="${staff}"` : ''}><fifths>${Number(fifths) || 0}</fifths></key>`);
          break;
        }
        case 'TimeSig': {
          meter.numerator = Number(childText(item, 'sigN')) || meter.numerator;
          meter.denominator = Number(childText(item, 'sigD')) || meter.denominator;
          attributes(`<time><beats>${meter.numerator}</beats><beat-type>${meter.denominator}</beat-type></time>`);
          break;
        }
        case 'RehearsalMark':
          direction(`<rehearsal>${escapeXml(plainText(child(item, 'text')).trim())}</rehearsal>`, 'above');
          break;
        case 'Tempo': {
          const bps = Number(childText(item, 'tempo'));
          const sound = bps ? `<sound tempo="${Math.round(bps * 60)}"/>` : '';
          direction(`<words>${escapeXml(plainText(child(item, 'text')).trim())}</words>`, 'above', sound);
          break;
        }
        case 'Dynamic': {
          const subtype = childText(item, 'subtype') ?? '';
          if (DYNAMICS.has(subtype)) direction(`<dynamics><${subtype}/></dynamics>`, 'below');
          else direction(`<words>${escapeXml(plainText(child(item, 'text')) || subtype)}</words>`, 'below');
          break;
        }
        case 'StaffText':
        case 'SystemText':
        case 'Expression':
          direction(`<words>${escapeXml(plainText(child(item, 'text')).trim())}</words>`, item.localName === 'Expression' ? 'below' : 'above');
          break;
        case 'Harmony':
          moveTo(position);
          output.push(this.harmonyXml(item, staffTag));
          break;
        case 'Fermata':
          fermataPending = true;
          break;
        case 'Tuplet':
          tupletStack.push({
            actual: Number(childText(item, 'actualNotes')) || 3,
            normal: Number(childText(item, 'normalNotes')) || 2,
          });
          tupletStartPending = true;
          break;
        case 'endTuplet':
          tupletStack = tupletStack.slice(0, -1);
          lastNote?.notations.push('<tuplet type="stop"/>');
          break;
        case 'BarLine':
          barStyle = this.barStyle(childText(item, 'subtype'));
          break;
        case 'Spanner':
          this.unsupported.add(item.getAttribute('type') ?? 'Line');
          break;
        case 'Chord':
        case 'Rest': {
          const event = this.convertChordRest(item, position, voiceNumber, staffTag, tupletStack, transposition, concertPitch, staffInfo);
          if (tupletStartPending) {
            event.notations.push('<tuplet type="start"/>');
            tupletStartPending = false;
          }
          if (fermataPending) {
            event.notations.push('<fermata/>');
            fermataPending = false;
          }
          moveTo(position);
          output.push(event);
          position += event.duration;
          cursor += event.duration;
          lastNote = event;
          break;
        }
        default:
          if (!IGNORED_VOICE_ELEMENTS.has(item.localName)) this.unsupported.add(item.localName);
      }
    }

    const beams = assignBeams(output.filter((entry): entry is NoteEvent => typeof entry !== 'string'), meter, this.division);
    const xml = output.map((entry) => (typeof entry === 'string' ? entry : entry.xml(beams.get(entry) ?? ''))).join('');
    return { xml, cursor, barStyle };
  }

  private barStyle(subtype: string | undefined): string | undefined {
    const styles: Record<string, string> = {
      end: 'light-heavy', double: 'light-light', dashed: 'dashed', dotted: 'dotted', tick: 'tick', short: 'short', heavy: 'heavy',
    };
    return subtype ? styles[subtype] : undefined;
  }

  private harmonyXml(item: Element, staffTag: string): string {
    const root = childText(item, 'root');
    const name = plainText(child(item, 'name'));
    if (root === undefined) {
      return `<direction placement="above"><direction-type><words>${escapeXml(name)}</words></direction-type>${staffTag}</direction>`;
    }
    const spelled = spellTpc(Number(root));
    const alter = spelled.alter ? `<root-alter>${spelled.alter}</root-alter>` : '';
    return `<harmony><root><root-step>${spelled.step}</root-step>${alter}</root><kind text="${escapeXml(name)}">other</kind>${staffTag}</harmony>`;
  }

  private convertChordRest(
    item: Element,
    position: number,
    voiceNumber: number,
    staffTag: string,
    tuplets: { actual: number; normal: number }[],
    transposition: number,
    concertPitch: boolean,
    staffInfo: StaffInfo,
  ): NoteEvent {
    const isRest = item.localName === 'Rest';
    const durationType = childText(item, 'durationType') ?? 'quarter';
    const isMeasureRest = durationType === 'measure';
    const dots = Number(childText(item, 'dots')) || 0;
    const type = isMeasureRest ? 'whole' : durationType;
    const ratio = tuplets.reduce((value, tuplet) => (value * tuplet.normal) / tuplet.actual, 1);
    const base = isMeasureRest
      ? fractionInQuarters(childText(item, 'duration'))
      : (DURATION_IN_QUARTERS[type] ?? 1) * (2 - 1 / 2 ** dots) * ratio;
    const isGrace = childrenOf(item).some((c) => /^(acciaccatura|appoggiatura|grace\d+(after)?)$/.test(c.localName));
    const duration = isGrace ? 0 : this.ticks(base);

    const timeModification = tuplets.length
      ? `<time-modification><actual-notes>${tuplets.at(-1)!.actual}</actual-notes><normal-notes>${tuplets.at(-1)!.normal}</normal-notes></time-modification>`
      : '';
    const dotXml = '<dot/>'.repeat(dots);
    const typeXml = isMeasureRest ? '' : `<type>${type}</type>`;
    const durationXml = isGrace ? '' : `<duration>${duration}</duration>`;
    const stem = childText(item, 'StemDirection');
    const stemXml = stem === 'up' || stem === 'down' ? `<stem>${stem}</stem>` : '';
    const graceXml = isGrace ? `<grace${child(item, 'acciaccatura') ? ' slash="yes"' : ''}/>` : '';

    const chordNotations: string[] = [];
    for (const spanner of childrenOf(item, 'Spanner')) {
      if (spanner.getAttribute('type') === 'Slur') {
        if (child(spanner, 'next')) chordNotations.push('<slur type="start"/>');
        if (child(spanner, 'prev')) chordNotations.push('<slur type="stop"/>');
      } else {
        this.unsupported.add(spanner.getAttribute('type') ?? 'Line');
      }
    }
    const articulations = childrenOf(item, 'Articulation')
      .map((articulation) => {
        const subtype = childText(articulation, 'subtype') ?? '';
        const found = ARTICULATIONS.find(([pattern]) => pattern.test(subtype));
        if (!found) this.unsupported.add(`Articulation ${subtype}`);
        return found ? `<${found[1]}/>` : '';
      })
      .join('');
    if (articulations) chordNotations.push(`<articulations>${articulations}</articulations>`);

    const lyrics = childrenOf(item, 'Lyrics')
      .map((lyric) => {
        const number = (Number(childText(lyric, 'no')) || 0) + 1;
        const syllabic = childText(lyric, 'syllabic');
        return `<lyric number="${number}">${syllabic ? `<syllabic>${syllabic}</syllabic>` : ''}<text>${escapeXml(plainText(child(lyric, 'text')))}</text></lyric>`;
      })
      .join('');

    const event: NoteEvent = {
      position,
      duration,
      isRest,
      notations: chordNotations,
      beamable: !isRest && !isGrace && (DURATION_IN_QUARTERS[type] ?? 1) <= 1 / 2,
      beamBreak: isRest || childText(item, 'BeamMode') === 'no',
      xml: () => '',
    };

    if (isRest) {
      const hidden = childText(item, 'visible') === '0' ? ' print-object="no"' : '';
      event.xml = () => {
        const notations = event.notations.length ? `<notations>${event.notations.join('')}</notations>` : '';
        return `<note${hidden}><rest${isMeasureRest ? ' measure="yes"' : ''}/>${durationXml}<voice>${voiceNumber}</voice>${typeXml}${dotXml}${timeModification}${staffTag}${notations}</note>`;
      };
      return event;
    }

    const notes = childrenOf(item, 'Note');
    event.xml = (beam) =>
      notes
        .map((note, index) => {
          const ties = childrenOf(note, 'Spanner').filter((spanner) => spanner.getAttribute('type') === 'Tie');
          const tieStart = ties.some((tie) => child(tie, 'next'));
          const tieStop = ties.some((tie) => child(tie, 'prev'));
          const tieXml = `${tieStop ? '<tie type="stop"/>' : ''}${tieStart ? '<tie type="start"/>' : ''}`;
          const tied = `${tieStop ? '<tied type="stop"/>' : ''}${tieStart ? '<tied type="start"/>' : ''}`;
          const notations = index === 0 ? event.notations.join('') : '';
          const notationsXml = tied || notations ? `<notations>${tied}${notations}</notations>` : '';
          const lyricXml = index === 0 ? lyrics : '';
          const noteBeam = index === 0 ? beam : '';
          const accidental = ACCIDENTALS[childText(child(note, 'Accidental') ?? note, 'subtype') ?? ''];
          const accidentalXml = accidental ? `<accidental>${accidental}</accidental>` : '';
          const drum = staffInfo.drums?.get(Number(childText(note, 'pitch')));
          const pitch = staffInfo.drums
            ? this.unpitchedXml(drum, staffInfo.lines)
            : this.pitchXml(note, transposition, concertPitch);
          const headXml = drum?.head ? `<notehead>${drum.head}</notehead>` : '';
          return `<note>${index > 0 ? '<chord/>' : ''}${graceXml}${pitch}${durationXml}${tieXml}<voice>${voiceNumber}</voice>${typeXml}${dotXml}${accidentalXml}${timeModification}${stemXml}${headXml}${staffTag}${noteBeam}${notationsXml}${lyricXml}</note>`;
        })
        .join('');
    return event;
  }

  /** Staff lines count half-spaces down from the top line. An unknown drum sits mid-staff. */
  private unpitchedXml(drum: Drum | undefined, lines: number): string {
    // A one-line staff has only one position, so the drum table is not needed there.
    if (!drum && lines > 1) this.unsupported.add('Drum without a staff position');
    const line = drum?.line ?? lines - 1;
    const position = ONE_LINE_STAFF_POSITION + 2 * (lines - 1) - line;
    const step = DIATONIC_STEPS[((position % 7) + 7) % 7];
    return `<unpitched><display-step>${step}</display-step><display-octave>${Math.floor(position / 7)}</display-octave></unpitched>`;
  }

  private pitchXml(note: Element, transposition: number, concertPitch: boolean): string {
    const midi = Number(childText(note, 'pitch')) - transposition;
    const tpc = Number((!concertPitch && childText(note, 'tpc2')) || childText(note, 'tpc') || 14);
    const { step, alter } = spellTpc(tpc);
    const octave = Math.floor((midi - alter) / 12) - 1;
    return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch>`;
  }
}

/** The native format leaves beaming to layout, so derive it from the meter. */
function assignBeams(
  events: NoteEvent[],
  meter: { numerator: number; denominator: number },
  division: number,
): Map<NoteEvent, string> {
  const compound = meter.denominator === 8 && meter.numerator % 3 === 0 && meter.numerator > 3;
  const quartersPerGroup = compound ? 3 / 2 : meter.denominator === 4 && meter.numerator === 4 ? 2 : 4 / meter.denominator;
  const groupLength = Math.max(1, Math.round(quartersPerGroup * division));

  const beams = new Map<NoteEvent, string>();
  let run: NoteEvent[] = [];
  const flush = (): void => {
    if (run.length > 1) {
      run.forEach((event, index) => {
        const value = index === 0 ? 'begin' : index === run.length - 1 ? 'end' : 'continue';
        beams.set(event, `<beam number="1">${value}</beam>`);
      });
    }
    run = [];
  };

  for (const event of events) {
    if (event.duration === 0) continue;
    const sameGroup = run.length > 0 && Math.floor(run[0].position / groupLength) === Math.floor(event.position / groupLength);
    if (!event.beamable || event.beamBreak) {
      flush();
      continue;
    }
    if (!sameGroup) flush();
    run.push(event);
  }
  flush();
  return beams;
}

export function mscxToMusicXml(text: string): ConversionResult {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror')[0]) throw new Error('This score file is damaged and could not be read.');
  const score = doc.documentElement && child(doc.documentElement, 'Score');
  if (!score) throw new Error('This file does not contain a score.');
  return new Converter(score).convert();
}
